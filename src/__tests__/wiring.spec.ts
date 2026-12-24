/**
 * The plugin as the lab activates it: the commands, the context menu and the
 * settings.
 *
 * The other suites cover the pieces. This one covers only what joins them, so
 * it drives the real notes controller and the real panel against a stand-in
 * document and a stand-in lab: a command registry that keeps what was declared
 * so the test can ask a command whether it is visible and then run it, a
 * context menu that keeps what was added to it, a settings registry whose
 * composite the test writes, and the page config the server options arrive in.
 */

import { Clipboard, InputDialog } from '@jupyterlab/apputils';
import { PageConfig } from '@jupyterlab/coreutils';
import { MimeData } from '@lumino/coreutils';
import { Signal } from '@lumino/signaling';
import { BoxLayout, Widget } from '@lumino/widgets';

// The plugin takes its types from these four packages and calls only
// Clipboard.copyToSystem, which the apputils mock supplies; two of the four
// ship JavaScript jest cannot parse.
jest.mock('@jupyterlab/application', () => ({}));
jest.mock('@jupyterlab/apputils', () => ({
  Clipboard: { copyToSystem: jest.fn() },
  // The one question the extension puts to the reader (ACC-NOTES-178). Each
  // case says what the reader answered; the default is a dismissal.
  InputDialog: { getText: jest.fn() }
}));
jest.mock('@jupyterlab/markdownviewer', () => ({}));
jest.mock('@jupyterlab/settingregistry', () => ({}));

/**
 * The change channel opens a WebSocket to the server, which no unit test has.
 * The stand-in keeps the interval the plugin sets.
 */
jest.mock('../channel', () => {
  const instances: any[] = [];
  class ChangeChannel {
    interval: number | undefined;
    constructor() {
      instances.push(this);
    }
    dispose(): void {
      /* nothing to close */
    }
  }
  return { ChangeChannel, __instances: instances };
});

/**
 * The file watcher polls the server. The wiring only has to reach its refresh,
 * so the stand-in records the call and answers at once.
 */
jest.mock('../watcher', () => {
  const signaling = jest.requireActual(
    '@lumino/signaling'
  ) as typeof import('@lumino/signaling');
  const instances: any[] = [];
  class FileWatcher {
    applied = new signaling.Signal<any, void>(this);
    blocked = new signaling.Signal<any, string>(this);
    unblocked = new signaling.Signal<any, void>(this);
    enabled = true;
    isDisposed = false;
    refresh = jest.fn(async () => {
      /* nothing on disk to read */
    });
    constructor() {
      instances.push(this);
    }
    dispose(): void {
      this.isDisposed = true;
    }
  }
  return { FileWatcher, EXTERNAL_ORIGIN: 'external', __instances: instances };
});

/**
 * The write route is a request to the server. The stand-in answers every
 * write as landed, so the chain from the command to the route can be watched.
 */
jest.mock('../request', () => ({
  fetchAPI: jest.fn(async () => ({
    response: { status: 200, ok: true },
    data: { hash: 'h1' }
  }))
}));

import { ISelectionRange } from '../anchor';
import {
  DEFAULT_SETTINGS,
  LiveViewController,
  VISIBILITY_ATTRIBUTE
} from '../controller';
import { MARK_COLOURS, parseMarks, parseSettings } from '../marks';
import { MARK_ORIGIN } from '../notes';
import { CLOSE_CLASS, ROW_CLASS } from '../notes-panel';
import { fetchAPI } from '../request';
import plugin, { COMMANDS } from '../index';

/** The write route stand-in. */
const route = fetchAPI as jest.Mock;

/** The watcher instances the mock has built, newest last. */
const watchers = (): any[] =>
  (jest.requireMock('../watcher') as any).__instances;

/** The change channel the mock built last. */
const channel = (): any => {
  const instances = (jest.requireMock('../channel') as any).__instances;
  return instances[instances.length - 1];
};

/**
 * A stand-in for the command registry, keeping what the plugin declared so a
 * test can ask a command its label, its visibility and its effect.
 */
class Commands {
  addCommand(id: string, options: any): { dispose(): void } {
    this.declared.set(id, options);
    return { dispose: () => undefined };
  }
  /** What the plugin calls to have the palette repaint an entry. */
  notifyCommandChanged(id: string): void {
    this.repainted.push(id);
  }
  label(id: string, args: any = {}): string {
    const options = this.declared.get(id);
    return typeof options.label === 'function'
      ? options.label(args)
      : options.label;
  }
  isVisible(id: string, args: any = {}): boolean {
    return this.declared.get(id).isVisible(args);
  }
  isEnabled(id: string, args: any = {}): boolean {
    return this.option(id, 'isEnabled', args, true);
  }
  readonly repainted: string[] = [];
  // The rest of what Lumino's menu renderer reads of a command when the Mark
  // submenu renders, answered as the registry answers them for a command
  // that declares nothing.
  isToggled(id: string, args: any = {}): boolean {
    return this.option(id, 'isToggled', args, false);
  }
  isToggleable(id: string, args: any = {}): boolean {
    return this.option(id, 'isToggleable', args, false);
  }
  caption(id: string, args: any = {}): string {
    return this.option(id, 'caption', args, '');
  }
  className(id: string, args: any = {}): string {
    return this.option(id, 'className', args, '');
  }
  dataset(id: string, args: any = {}): object {
    return this.option(id, 'dataset', args, {});
  }
  icon(id: string, args: any = {}): unknown {
    return this.option(id, 'icon', args, undefined);
  }
  iconClass(id: string, args: any = {}): string {
    return this.option(id, 'iconClass', args, '');
  }
  iconLabel(id: string, args: any = {}): string {
    return this.option(id, 'iconLabel', args, '');
  }
  mnemonic(id: string, args: any = {}): number {
    return this.option(id, 'mnemonic', args, -1);
  }
  readonly keyBindings: unknown[] = [];
  private option(id: string, name: string, args: any, fallback: any): any {
    const value = this.declared.get(id)[name];
    return typeof value === 'function' ? value(args) : (value ?? fallback);
  }
  execute(id: string, args: any = {}): Promise<void> {
    return Promise.resolve(this.declared.get(id).execute(args));
  }
  readonly declared = new Map<string, any>();
}

/**
 * A stand-in for the document toolbar, keeping the items added to it.
 */
class Toolbar extends Widget {
  addItem(name: string, item: Widget): boolean {
    this.items.push({ name, item });
    this.node.appendChild(item.node);
    return true;
  }
  readonly items: { name: string; item: Widget }[] = [];
}

/**
 * A stand-in for one open preview, shaped like the `MarkdownDocument` the
 * plugin attaches to: a top-to-bottom box over a toolbar, a content header and
 * the content, whose node holds the rendered Markdown.
 */
class Document extends Widget {
  constructor(initial: string) {
    super();
    this.addClass('jp-MarkdownViewer');
    this.layout = new BoxLayout({ spacing: 0 });
    const layout = this.layout as BoxLayout;
    this.content.node.appendChild(this.rendered);
    layout.addWidget(this.toolbar);
    layout.addWidget(this.contentHeader);
    layout.addWidget(this.content);
    document.body.appendChild(this.node);

    this.text = initial;
    const model: any = {
      toString: () => this.text,
      sharedModel: {
        transact: (fn: () => void, undoable: boolean, origin: string) => {
          this.transactions.push({ undoable, origin });
          this.order.push('transact');
          fn();
          model.contentChanged.emit(undefined);
        },
        updateSource: (start: number, end: number, value: string) => {
          this.text = this.text.slice(0, start) + value + this.text.slice(end);
        }
      }
    };
    model.contentChanged = new Signal<any, void>(model);
    this.context = {
      ready: Promise.resolve(),
      path: 'live.md',
      localPath: 'live.md',
      model,
      contentsModel: { hash: 'h0' },
      save: async () => {
        this.order.push('save');
      }
    };
  }

  /** Put a render on screen and tell the widget about it. */
  render(html: string): void {
    this.rendered.innerHTML = html;
    this.content.rendered.emit(undefined);
  }

  readonly toolbar = new Toolbar();
  readonly contentHeader = new Widget();
  readonly content: any = Object.assign(new Widget(), {
    rendered: null as any,
    update: jest.fn()
  });
  readonly rendered = document.createElement('div');
  readonly context: any;
  readonly transactions: { undoable: boolean; origin: string }[] = [];
  readonly order: string[] = [];
  text: string;
}

/**
 * Everything one activation of the plugin gives a test. `server` is what the
 * server extension put into the page config from the server configuration.
 */
function activate(
  source: string,
  composite: Record<string, unknown> = {},
  server: Record<string, unknown> = {}
) {
  const commands = new Commands();
  const menu: any[] = [];
  const palette: any[] = [];
  const widget = new Document(source);
  widget.rendered.className = 'jp-RenderedMarkdown';
  widget.content.rendered = new Signal<any, void>(widget.content);
  widget.content.renderer = {
    node: widget.rendered,
    markdownParser: null,
    setFragment: () => undefined
  };

  // The hit test walks up from the node the context menu was opened over, as
  // the lab's does. A test says which node that was, or none for a menu
  // opened elsewhere.
  let hit: HTMLElement | null = widget.rendered;
  const app: any = {
    serviceManager: {
      contents: {},
      serverSettings: {},
      user: { identity: { username: 'lab-user', name: 'Lab User' } }
    },
    commands,
    contextMenu: { addItem: (item: any) => menu.push(item) },
    contextMenuHitTest: (test: (node: HTMLElement) => boolean) => {
      let node: HTMLElement | null = hit;
      while (node) {
        if (test(node)) {
          return node;
        }
        node = node.parentElement;
      }
      return undefined;
    }
  };

  const widgetAdded = new Signal<any, any>({});
  const tracker: any = {
    forEach: (fn: (found: any) => void) => fn(widget),
    widgetAdded,
    currentWidget: widget
  };

  const changed = new Signal<any, void>({});
  const settings: any = {
    composite: { ...composite },
    changed,
    // A lab that will not keep a value at all, a read-only settings
    // directory among them.
    refuses: false,
    // A write updates the composite and reports the change, as the registry
    // does when the settings editor or a command writes a value.
    set: async (key: string, value: unknown): Promise<void> => {
      if (settings.refuses) {
        throw new Error('the settings directory is read only');
      }
      settings.composite = { ...settings.composite, [key]: value };
      changed.emit(undefined);
    }
  };
  const registry: any = { load: async () => settings };

  // The page sends the server options as JSON text, which PageConfig hands on
  // as it is.
  PageConfig.setOption('advancedMarkdownViewer', JSON.stringify(server));
  plugin.activate(app, tracker, registry, {
    addItem: (item: any) => palette.push(item)
  });

  return {
    commands,
    menu,
    palette,
    widget,
    settings,
    /** Let the settings load and the notes controller read the document. */
    ready: async (): Promise<void> => {
      for (let i = 0; i < 6; i += 1) {
        await Promise.resolve();
      }
      jest.advanceTimersByTime(20);
      await Promise.resolve();
    },
    /** Change a setting the way the settings editor would. */
    set: (values: Record<string, unknown>): void => {
      settings.composite = { ...settings.composite, ...values };
      changed.emit(undefined);
    },
    /** Say where the context menu was opened, or nowhere. */
    openedOver: (node: HTMLElement | null): void => {
      hit = node;
    },
    /** The panel the plugin installed beside the content. */
    panel: (): any => {
      const layout = widget.layout as BoxLayout;
      const box = Array.from(layout.widgets)[2] as any;
      return Array.from(box.widgets)[1];
    }
  };
}

type IActivation = ReturnType<typeof activate>;

/** Every text node of an element, in document order. */
function textNodes(root: HTMLElement): Text[] {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  let node = walker.nextNode();
  while (node) {
    nodes.push(node as Text);
    node = walker.nextNode();
  }
  return nodes;
}

/**
 * Make the window answer with this selection, and tell the document the
 * selection changed, which is what the notes controller records.
 */
function stubSelection(value: unknown): void {
  (window as any).getSelection = () => value;
  document.dispatchEvent(new Event('selectionchange'));
}

/**
 * Make the reader's selection: from the first occurrence of `from` to the end
 * of the first occurrence of `to` at or after it.
 *
 * JupyterLab's jest shim replaces `document.createRange` with a stub holding
 * no boundaries, so the selection is built as the members the controller reads
 * of a range and handed over as the window's selection.
 */
function select(root: HTMLElement, from: string, to: string): void {
  const nodes = textNodes(root);
  let start: { node: Text; offset: number } | null = null;
  let end: { node: Text; offset: number } | null = null;
  for (const node of nodes) {
    const value = node.nodeValue ?? '';
    if (!start) {
      const at = value.indexOf(from);
      if (at >= 0) {
        start = { node, offset: at };
      }
    }
    if (start) {
      const at = value.indexOf(to, node === start.node ? start.offset : 0);
      if (at >= 0) {
        end = { node, offset: at + to.length };
        break;
      }
    }
  }
  if (!start || !end) {
    throw new Error(`selection ${from}..${to} not found`);
  }
  const range: ISelectionRange & {
    commonAncestorContainer: Node;
    toString(): string;
    cloneContents(): DocumentFragment;
  } = {
    startContainer: start.node,
    startOffset: start.offset,
    endContainer: end.node,
    endOffset: end.offset,
    commonAncestorContainer: start.node === end.node ? start.node : root,
    // A live range whose nodes a render took out holds no text.
    toString: () => (start!.node.isConnected ? 'selected' : ''),
    // The browser's own range is what the copy clones from; jest's DOM has no
    // working Range, so the fake one carries an extraction of its own. What it
    // produces is judged in the browser, by the Galata case for DEF-COPY-99.
    cloneContents: () => {
      const fragment = document.createDocumentFragment();
      if (start!.node === end!.node) {
        fragment.appendChild(
          document.createTextNode(
            (start!.node.nodeValue ?? '').slice(start!.offset, end!.offset)
          )
        );
        return fragment;
      }
      let inside = false;
      for (const node of textNodes(root)) {
        inside = inside || node === start!.node;
        if (!inside) {
          continue;
        }
        const value = node.nodeValue ?? '';
        const from = node === start!.node ? start!.offset : 0;
        const to = node === end!.node ? end!.offset : value.length;
        const piece = document.createTextNode(value.slice(from, to));
        const parent = node.parentElement;
        if (parent && parent !== root) {
          const shell = parent.cloneNode(false);
          shell.appendChild(piece);
          fragment.appendChild(shell);
        } else {
          fragment.appendChild(piece);
        }
        if (node === end!.node) {
          break;
        }
      }
      return fragment;
    }
  };
  // A live range whose nodes a render took out collapses onto their parent,
  // which is what the browser's selection reports after a render.
  const first = start.node;
  stubSelection({
    get isCollapsed() {
      return !first.isConnected;
    },
    rangeCount: 1,
    get anchorNode() {
      return first.isConnected ? first : root;
    },
    getRangeAt: () => range,
    removeAllRanges: () => undefined,
    collapseToEnd: () => undefined,
    collapse: () => undefined,
    addRange: () => undefined
  });
}

/**
 * The reader dragged over whitespace: a range with two ends, holding nothing
 * a mark could be put around.
 */
function blankSelection(): void {
  const previous = (window as any).getSelection();
  const range = previous.getRangeAt(0);
  stubSelection({
    isCollapsed: false,
    rangeCount: 1,
    anchorNode: range.startContainer,
    getRangeAt: () => ({ ...range, toString: () => '  \n ' })
  });
}

/**
 * The selection is in another part of the lab, not in this rendered preview.
 */
function elsewhereSelection(): void {
  const previous = (window as any).getSelection();
  const range = previous.getRangeAt(0);
  const outside = document.createElement('div');
  document.body.appendChild(outside);
  stubSelection({
    isCollapsed: false,
    rangeCount: 1,
    anchorNode: range.startContainer,
    getRangeAt: () => ({ ...range, commonAncestorContainer: outside })
  });
}

/** Nothing is selected: the reader clicked in the text. */
function selectNothing(): void {
  stubSelection({
    isCollapsed: true,
    rangeCount: 0,
    anchorNode: document.body.firstChild,
    getRangeAt: () => null
  });
}

/**
 * Write a note the way the reader does: open the mark's row, type into the
 * entry and save it.
 */
async function writeNote(
  lab: IActivation,
  id: string,
  text: string
): Promise<void> {
  const panel = lab.panel();
  panel.selectMark(id, true);
  const area = panel.node.querySelector('textarea') as HTMLTextAreaElement;
  area.value = text;
  area.dispatchEvent(new Event('input'));
  const save = Array.from(panel.node.querySelectorAll('button')).find(
    button => (button as HTMLElement).textContent === 'Save'
  );
  (save as HTMLButtonElement).click();
  await lab.ready();
}

const SOURCE = 'Alpha beta gamma delta.\n';
const HTML = '<p>Alpha beta gamma delta.</p>';

/** A document already carrying one mark over `beta gamma`. */
const ID = '0d4b0d0a-4a4e-4f6a-9d8c-1d6b0a3c2e11';
const MARKED = `Alpha <!-- mark:${ID} note colour=yellow -->beta gamma<!-- /mark:${ID} --> delta.\n`;
const MARKED_HTML = `<p>Alpha <!-- mark:${ID} note colour=yellow -->beta gamma<!-- /mark:${ID} --> delta.</p>`;

describe('the plugin', () => {
  let live: IActivation[] = [];
  let scrolled: Element[] = [];
  let originalScroll: any;
  let originalSelection: any;

  const start = async (
    source: string,
    composite: Record<string, unknown> = {},
    server: Record<string, unknown> = {}
  ): Promise<IActivation> => {
    const activation = activate(source, composite, server);
    live.push(activation);
    await activation.ready();
    return activation;
  };

  /**
   * What the reader answers the handle dialog with: a handle, or null for
   * the named Skip button.
   */
  const answers = (handle: string | null): void => {
    (InputDialog.getText as jest.Mock).mockResolvedValue({
      button: { accept: handle !== null, label: 'Skip' },
      value: handle
    });
  };

  /**
   * The reader answers once with something a handle cannot be made of, then
   * leaves the dialog that comes back saying so. A mock that answered the
   * same way every time would never let the question end.
   */
  const answersThenLeaves = (handle: string): void => {
    (InputDialog.getText as jest.Mock)
      .mockResolvedValueOnce({
        button: { accept: true, label: 'Save' },
        value: handle
      })
      .mockResolvedValue({
        button: { accept: false, label: 'Cancel' },
        value: null
      });
  };

  /**
   * The reader leaves the dialog without pressing a button of it: Escape,
   * the close cross, or a click on the overlay. JupyterLab answers all
   * three with a cancel button of its own making.
   */
  const dismisses = (): void => {
    (InputDialog.getText as jest.Mock).mockResolvedValue({
      button: { accept: false, label: 'Cancel' },
      value: null
    });
  };

  beforeEach(() => {
    jest.useFakeTimers();
    (InputDialog.getText as jest.Mock).mockReset();
    // Unless a case says otherwise the reader dismisses the question, which
    // leaves the default handle standing (ACC-NOTES-178).
    answers(null);
    scrolled = [];
    originalScroll = Element.prototype.scrollIntoView;
    originalSelection = (window as any).getSelection;
    Element.prototype.scrollIntoView = function (this: Element) {
      scrolled.push(this);
    };
    selectNothing();
    // jsdom has no clipboard for pictures; a page in a secure context has one,
    // and Copy image is offered only there (DEF-COPY-169).
    (window as any).ClipboardItem = class {};
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { write: async () => undefined }
    });
  });

  afterEach(() => {
    delete (window as any).ClipboardItem;
    delete (navigator as any).clipboard;
    for (const activation of live) {
      activation.widget.dispose();
      activation.widget.node.remove();
    }
    live = [];
    Element.prototype.scrollIntoView = originalScroll;
    (window as any).getSelection = originalSelection;
    jest.useRealTimers();
  });

  describe('the settings it reads', () => {
    it('signs a note line with the author setting', async () => {
      const lab = await start(MARKED, { author: 'kj' });
      lab.widget.render(MARKED_HTML);

      await writeNote(lab, ID, 'This contradicts the intro.');

      const written = parseMarks(lab.widget.text)[0].notes;
      expect(written).toHaveLength(1);
      expect(written[0].author).toBe('kj');
      expect(written[0].text).toBe('This contradicts the intro.');
    });

    it('signs with user when the setting is empty', async () => {
      const lab = await start(MARKED, { author: '' });
      lab.widget.render(MARKED_HTML);

      await writeNote(lab, ID, 'A note.');

      expect(parseMarks(lab.widget.text)[0].notes[0].author).toBe('user');
    });

    it('asks for a handle at the first note, and keeps the answer (ACC-NOTES-178)', async () => {
      answers('kj');
      const lab = await start(MARKED, { author: '' });
      lab.widget.render(MARKED_HTML);

      await writeNote(lab, ID, 'A note.');

      expect(InputDialog.getText).toHaveBeenCalledTimes(1);
      // The answer goes into the setting, which is the handle's only home,
      // and the line the reader was writing is signed with it.
      expect(lab.settings.composite.author).toBe('kj');
      expect(parseMarks(lab.widget.text)[0].notes[0].author).toBe('kj');
    });

    it('asks nothing of a reader who has a handle already', async () => {
      const lab = await start(MARKED, { author: 'kj' });
      lab.widget.render(MARKED_HTML);

      await writeNote(lab, ID, 'A note.');

      expect(InputDialog.getText).not.toHaveBeenCalled();
    });

    it('asks once: a dismissal stands until the lab is loaded again', async () => {
      const lab = await start(MARKED, { author: '' });
      lab.widget.render(MARKED_HTML);

      await writeNote(lab, ID, 'A note.');
      await writeNote(lab, ID, 'And another.');

      expect(InputDialog.getText).toHaveBeenCalledTimes(1);
      const written = parseMarks(lab.widget.text)[0].notes;
      expect(written.map(note => note.author)).toEqual(['user', 'user']);
    });

    it('treats an empty answer as a refusal, and keeps it for the session', async () => {
      answers('   ');
      const lab = await start(MARKED, { author: '' });
      lab.widget.render(MARKED_HTML);

      await writeNote(lab, ID, 'A note.');
      await writeNote(lab, ID, 'And another.');

      // Nothing was stored and the question was not put twice, so a reader
      // who confirms an empty box is not asked again either.
      expect(lab.settings.composite.author).toBe('');
      expect(InputDialog.getText).toHaveBeenCalledTimes(1);
      expect(
        parseMarks(lab.widget.text)[0].notes.map(note => note.author)
      ).toEqual(['user', 'user']);
    });

    it('opens the question from the palette with the handle in force (ACC-NOTES-179)', async () => {
      answers('kjx');
      const lab = await start(MARKED, { author: 'kj' });

      await lab.commands.execute(COMMANDS.setHandle);

      expect((InputDialog.getText as jest.Mock).mock.calls[0][0].text).toBe(
        'kj'
      );
      expect(lab.settings.composite.author).toBe('kjx');
    });

    it('keeps the note when the store refuses the answer (ACC-NOTES-178)', async () => {
      answers('kj');
      const reported = jest.spyOn(console, 'error').mockImplementation();
      const lab = await start(MARKED, { author: '' });
      lab.settings.refuses = true;
      lab.widget.render(MARKED_HTML);

      await writeNote(lab, ID, 'A note.');
      await writeNote(lab, ID, 'And another.');

      // A lab that will not keep the handle still keeps the note, signed
      // with the default, and the question is not put at every note after.
      expect(
        parseMarks(lab.widget.text)[0].notes.map(note => note.author)
      ).toEqual(['user', 'user']);
      expect(InputDialog.getText).toHaveBeenCalledTimes(1);
      expect(reported).toHaveBeenCalled();
      reported.mockRestore();
    });

    it('holds a second note behind the question (ACC-NOTES-178)', async () => {
      let answer: (value: unknown) => void = () => undefined;
      (InputDialog.getText as jest.Mock).mockReturnValue(
        new Promise(resolve => {
          answer = resolve;
        })
      );
      const lab = await start(MARKED, { author: '' });
      lab.widget.render(MARKED_HTML);

      await writeNote(lab, ID, 'First.');
      await writeNote(lab, ID, 'Second.');

      // One question for the two, and neither has gone in: a note that went
      // ahead would be signed with the handle being replaced, because the
      // setting is the one place the handle is read from.
      expect(InputDialog.getText).toHaveBeenCalledTimes(1);
      expect(parseMarks(lab.widget.text)[0].notes).toHaveLength(0);

      answer({ button: { accept: true }, value: 'kj' });
      await lab.ready();
      await lab.ready();
      // Whatever lands is signed with the answer. A second Save racing the
      // first still loses one of the two notes, which it did before this
      // question existed and is not what is held here.
      const written = parseMarks(lab.widget.text)[0].notes;
      expect(written.length).toBeGreaterThan(0);
      expect(written.map(note => note.author)).toEqual(written.map(() => 'kj'));
    });

    it('leaves the question standing when the dialog is dismissed rather than skipped (ACC-NOTES-178)', async () => {
      dismisses();
      const lab = await start(MARKED, { author: '' });
      lab.widget.render(MARKED_HTML);

      await writeNote(lab, ID, 'A note.');
      answers('kj');
      await writeNote(lab, ID, 'And another.');

      // Escape, the cross and a click on the overlay - the second press of
      // a double click on Save among them - are not the reader choosing to
      // go unsigned, so the next note puts the question again.
      expect(InputDialog.getText).toHaveBeenCalledTimes(2);
      expect(
        parseMarks(lab.widget.text)[0].notes.map(note => note.author)
      ).toEqual(['user', 'kj']);
    });

    it('takes an answer carrying no handle as no answer (ACC-NOTES-178)', async () => {
      answersThenLeaves('@');
      const lab = await start(MARKED, { author: '' });
      lab.widget.render(MARKED_HTML);

      await writeNote(lab, ID, 'A note.');

      // A lone @ is what a reader types back from the panel, which shows
      // every handle with one. It leaves nothing a note can carry, so the
      // question comes back saying so rather than the answer being stored
      // or silently thrown away.
      expect(InputDialog.getText).toHaveBeenCalledTimes(2);
      expect(lab.settings.composite.author).toBe('');
      expect(parseMarks(lab.widget.text)[0].notes[0].author).toBe('user');
    });

    it('leaves a handle standing when the answer cannot be written (ACC-NOTES-179)', async () => {
      answersThenLeaves('\u041a\u0438\u0440\u0438\u043b\u043b');
      const lab = await start(MARKED, { author: 'kj' });
      lab.widget.render(MARKED_HTML);

      await lab.commands.execute(COMMANDS.setHandle);
      await writeNote(lab, ID, 'A note.');

      // A name the note grammar cannot carry is not the empty box asking
      // for the default, so the handle the reader had is not wiped; the
      // question comes back saying so, with what they typed still in it.
      const asked = (InputDialog.getText as jest.Mock).mock.calls;
      expect(asked).toHaveLength(2);
      expect(asked[1][0].text).toBe('\u041a\u0438\u0440\u0438\u043b\u043b');
      expect(asked[1][0].label).toContain('nothing a handle can carry');
      expect(lab.settings.composite.author).toBe('kj');
      expect(parseMarks(lab.widget.text)[0].notes[0].author).toBe('kj');
    });

    it('leaves the question standing when the answer cannot be written (ACC-NOTES-178)', async () => {
      answersThenLeaves('\u041a\u0438\u0440\u0438\u043b\u043b');
      const lab = await start(MARKED, { author: '' });
      lab.widget.render(MARKED_HTML);

      await writeNote(lab, ID, 'A note.');
      answers('kj');
      await writeNote(lab, ID, 'And another.');

      // Nothing was recorded, so the next note asks again rather than the
      // reader being silenced by an answer that was never kept.
      expect(InputDialog.getText).toHaveBeenCalledTimes(3);
      expect(
        parseMarks(lab.widget.text)[0].notes.map(note => note.author)
      ).toEqual(['user', 'kj']);
    });

    it('lets the reader skip the question the refusal put again (ACC-NOTES-178)', async () => {
      (InputDialog.getText as jest.Mock)
        .mockResolvedValueOnce({
          button: { accept: true, label: 'Save' },
          value: '\u041a\u0438\u0440\u0438\u043b\u043b'
        })
        .mockResolvedValue({
          button: { accept: false, label: 'Skip' },
          value: null
        });
      const lab = await start(MARKED, { author: '' });
      lab.widget.render(MARKED_HTML);

      await writeNote(lab, ID, 'A note.');
      await writeNote(lab, ID, 'And another.');

      // The dialog the refusal put again carries the same Skip, and
      // pressing it ends the asking for the session as any Skip does.
      expect(InputDialog.getText).toHaveBeenCalledTimes(2);
      expect(
        parseMarks(lab.widget.text)[0].notes.map(note => note.author)
      ).toEqual(['user', 'user']);
    });

    it('asks a reader whose setting holds no usable handle (ACC-NOTES-178)', async () => {
      answers('kj');
      const lab = await start(MARKED, { author: '@' });
      lab.widget.render(MARKED_HTML);

      await writeNote(lab, ID, 'A note.');

      expect(InputDialog.getText).toHaveBeenCalledTimes(1);
      expect(parseMarks(lab.widget.text)[0].notes[0].author).toBe('kj');
    });

    it('clears the handle when the box is emptied from the palette (ACC-NOTES-179)', async () => {
      answers('');
      const lab = await start(MARKED, { author: 'kj' });
      lab.widget.render(MARKED_HTML);

      await lab.commands.execute(COMMANDS.setHandle);
      await writeNote(lab, ID, 'A note.');

      // Emptying the box and confirming asks for the default outright, so
      // the setting is cleared and the reader is not questioned again.
      expect(lab.settings.composite.author).toBe('');
      expect(parseMarks(lab.widget.text)[0].notes[0].author).toBe('user');
      expect(InputDialog.getText).toHaveBeenCalledTimes(1);
    });

    it('leaves the first-note question standing when the command is dismissed', async () => {
      const lab = await start(MARKED, { author: '' });
      lab.widget.render(MARKED_HTML);

      await lab.commands.execute(COMMANDS.setHandle);
      answers('kj');
      await writeNote(lab, ID, 'A note.');

      // Backing out of a command the reader ran says nothing about how
      // their notes are signed, so the note still puts the question.
      expect(InputDialog.getText).toHaveBeenCalledTimes(2);
      expect(parseMarks(lab.widget.text)[0].notes[0].author).toBe('kj');
    });

    it('holds the note until the question is answered (ACC-NOTES-178)', async () => {
      let answer: (value: unknown) => void = () => undefined;
      (InputDialog.getText as jest.Mock).mockReturnValue(
        new Promise(resolve => {
          answer = resolve;
        })
      );
      const lab = await start(MARKED, { author: '' });
      lab.widget.render(MARKED_HTML);

      await writeNote(lab, ID, 'A note.');

      // The note waits on the answer rather than going in beside it, which
      // would sign it with the handle the reader is in the middle of giving.
      expect(parseMarks(lab.widget.text)[0].notes).toHaveLength(0);
      answer({ button: { accept: true }, value: 'kj' });
      await lab.ready();
      expect(parseMarks(lab.widget.text)[0].notes[0].author).toBe('kj');
    });

    it('names what leaving each question does', async () => {
      const lab = await start(MARKED, { author: '' });
      lab.widget.render(MARKED_HTML);

      await writeNote(lab, ID, 'A note.');
      await lab.commands.execute(COMMANDS.setHandle);

      const [note, command] = (InputDialog.getText as jest.Mock).mock.calls;
      // The reader has just pressed Save on a note, so the way out of the
      // question a note put must not read as cancelling that note; the
      // command changes nothing, so its way out is a cancel.
      expect(note[0].cancelLabel).toBe('Skip');
      expect(note[0].label).toContain('until you set one');
      expect(command[0].cancelLabel).toBe('Cancel');
      expect(command[0].label).toContain('Empty it');
    });

    it('offers the handle command greyed until the settings arrive (ACC-NOTES-179)', async () => {
      const activation = activate(MARKED, { author: 'kj' });
      live.push(activation);

      expect(activation.commands.isEnabled(COMMANDS.setHandle)).toBe(false);
      await activation.ready();

      expect(activation.commands.isEnabled(COMMANDS.setHandle)).toBe(true);
      // The palette is told, so the entry it already drew is repainted.
      expect(activation.commands.repainted).toContain(COMMANDS.setHandle);
    });

    it('falls back to the declared defaults for a value it cannot use', async () => {
      const lab = await start(MARKED, { author: 42 }, { notes: 'yes' });
      lab.widget.render(MARKED_HTML);

      // author fell back to the empty default, which signs the line author,
      // and notes fell back to true, so the marking entries are offered.
      await writeNote(lab, ID, 'A note.');

      expect(parseMarks(lab.widget.text)[0].notes[0].author).toBe('user');
      select(lab.widget.rendered, 'beta', 'gamma');
      expect(lab.commands.isVisible(COMMANDS.addNote)).toBe(true);
    });

    it('follows the author setting when it changes', async () => {
      const lab = await start(MARKED, { author: 'kj' });
      lab.widget.render(MARKED_HTML);

      lab.set({ author: 'claude' });
      await lab.ready();
      await writeNote(lab, ID, 'A note.');

      expect(parseMarks(lab.widget.text)[0].notes[0].author).toBe('claude');
    });
  });

  describe('the server options it reads', () => {
    /** The settings the live controller was last handed. */
    let handed: jest.SpyInstance;

    beforeEach(() => {
      handed = jest.spyOn(LiveViewController.prototype, 'updateSettings');
    });

    afterEach(() => {
      handed.mockRestore();
    });

    const last = (): unknown =>
      handed.mock.calls[handed.mock.calls.length - 1][0];

    it('takes the seven server options from the page config', async () => {
      const server = {
        pollInterval: 30,
        fadeDuration: 3000,
        animationSpeed: 20,
        animationJitter: 0,
        highlightVisibility: 'high',
        tabCue: false,
        notes: false
      };
      const user = {
        enabled: false,
        animation: false,
        highlight: false,
        author: 'kj'
      };
      const activation = activate(SOURCE, user, server);
      live.push(activation);
      // Set at activation, before the settings load and before any
      // registration starts the poll.
      expect(channel().interval).toBe(30);
      await activation.ready();

      expect(last()).toEqual({ ...DEFAULT_SETTINGS, ...server, ...user });
    });

    it('keeps the default for an option the page config leaves out', async () => {
      await start(SOURCE, {}, { fadeDuration: 3000 });

      expect(last()).toEqual({ ...DEFAULT_SETTINGS, fadeDuration: 3000 });
      expect(channel().interval).toBe(10);
    });

    it('refuses a server option it cannot use and keeps the default (ACC-CONFIG-34)', async () => {
      await start(
        SOURCE,
        {},
        {
          pollInterval: 0,
          fadeDuration: -1,
          animationSpeed: 'fast',
          animationJitter: 2,
          highlightVisibility: 'garish',
          tabCue: 'no',
          notes: 1
        }
      );

      // A share above the whole is read as the whole.
      expect(last()).toEqual({ ...DEFAULT_SETTINGS, animationJitter: 1 });
      expect(channel().interval).toBe(10);
    });

    it('ignores a removed key the user settings still hold', async () => {
      // A user settings file written by an older release keeps its keys,
      // and the registry keeps them in the composite.
      await start(SOURCE, {
        enabled: false,
        pollInterval: 1,
        fadeDuration: 1,
        animationSpeed: 20,
        animationJitter: 0,
        highlightVisibility: 'high',
        tabCue: false,
        notes: false
      });

      expect(last()).toEqual({ ...DEFAULT_SETTINGS, enabled: false });
      expect(channel().interval).toBe(10);
    });
  });

  describe('the marking commands', () => {
    it('marks the selected passage in the colour the entry names', async () => {
      const lab = await start(SOURCE);
      lab.widget.render(HTML);
      select(lab.widget.rendered, 'beta', 'gamma');

      await lab.commands.execute(COMMANDS.mark, { colour: 'pink' });

      const marks = parseMarks(lab.widget.text);
      expect(marks).toHaveLength(1);
      expect(marks[0].colour).toBe('pink');
      expect(
        lab.widget.text.slice(marks[0].passage!.start, marks[0].passage!.end)
      ).toBe('beta gamma');
      // Both markers are in the file, which is the whole store.
      expect(lab.widget.text.split(marks[0].id)).toHaveLength(3);
    });

    it('names its colour in the label so the entries read apart', async () => {
      const lab = await start(SOURCE);
      expect(
        MARK_COLOURS.map(colour =>
          lab.commands.label(COMMANDS.mark, { colour })
        )
      ).toEqual(['Yellow', 'Blue', 'Pink', 'Orange', 'Red', 'Green']);
    });

    it('writes the file through the route and a transaction of its own', async () => {
      const lab = await start(SOURCE);
      lab.widget.render(HTML);
      select(lab.widget.rendered, 'beta', 'gamma');
      route.mockClear();

      const held = lab.widget.text;
      await lab.commands.execute(COMMANDS.mark, { colour: 'yellow' });

      // The refresh reaches the watcher before the write, so a change already
      // on disk lands first, and again after it, so the watcher finds the
      // file equal to the document and syncs the revision. The route is asked
      // once per mark, with the revision the document holds, and the context
      // is not asked to save.
      const watcher = watchers()[watchers().length - 1];
      expect(watcher.refresh).toHaveBeenCalledTimes(2);
      expect(route).toHaveBeenCalledTimes(1);
      expect(route.mock.calls[0][0]).toBe('write');
      expect(JSON.parse(route.mock.calls[0][2].body)).toEqual({
        path: 'live.md',
        expected: 'h0',
        content: lab.widget.text,
        length: held.length
      });
      expect(lab.widget.order).toEqual(['transact']);
      expect(lab.widget.transactions).toEqual([
        { undoable: false, origin: MARK_ORIGIN }
      ]);
    });

    it('marks and opens the note entry for the add-note entry', async () => {
      const lab = await start(SOURCE);
      lab.widget.render(HTML);
      select(lab.widget.rendered, 'beta', 'gamma');

      await lab.commands.execute(COMMANDS.addNote);

      expect(parseMarks(lab.widget.text)).toHaveLength(1);
      expect(lab.panel().node.querySelector('textarea')).not.toBeNull();
    });

    it('is offered only over a rendered preview holding a selection', async () => {
      const lab = await start(SOURCE);
      lab.widget.render(HTML);

      selectNothing();
      expect(lab.commands.isVisible(COMMANDS.mark, { colour: 'yellow' })).toBe(
        false
      );
      expect(lab.commands.isVisible(COMMANDS.addNote)).toBe(false);

      select(lab.widget.rendered, 'beta', 'gamma');
      expect(lab.commands.isVisible(COMMANDS.mark, { colour: 'yellow' })).toBe(
        true
      );
      expect(lab.commands.isVisible(COMMANDS.addNote)).toBe(true);

      // The same selection, and the menu was opened over nothing the hit
      // test reaches: the preview in front holds the selection, so it is the
      // one marked. The menu itself lists the entries only over a preview,
      // through their selector.
      lab.openedOver(null);
      expect(lab.commands.isVisible(COMMANDS.mark, { colour: 'yellow' })).toBe(
        true
      );
      expect(lab.commands.isVisible(COMMANDS.addNote)).toBe(true);
    });

    it('executes the mark after the hit node was detached', async () => {
      const lab = await start(SOURCE);
      lab.widget.render(HTML);
      select(lab.widget.rendered, 'beta', 'gamma');
      // The menu was opened over the paragraph; a write from disk then
      // re-rendered, which replaced every node under the host, so walking up
      // from the paragraph the menu remembers no longer reaches the host.
      lab.openedOver(lab.widget.rendered.firstElementChild as HTMLElement);
      lab.widget.render(HTML);

      await lab.commands.execute(COMMANDS.mark, { colour: 'yellow' });

      const marks = parseMarks(lab.widget.text);
      expect(marks).toHaveLength(1);
      expect(
        lab.widget.text.slice(marks[0].passage!.start, marks[0].passage!.end)
      ).toBe('beta gamma');
    });

    it('the mark-selection command is enabled only while the current preview holds a selection', async () => {
      const lab = await start(SOURCE);
      lab.widget.render(HTML);
      expect(lab.commands.label(COMMANDS.markSelection)).toBe(
        'Mark the selected passage'
      );

      selectNothing();
      expect(lab.commands.isEnabled(COMMANDS.markSelection)).toBe(false);

      select(lab.widget.rendered, 'beta', 'gamma');
      expect(lab.commands.isEnabled(COMMANDS.markSelection)).toBe(true);

      await lab.commands.execute(COMMANDS.markSelection);

      const marks = parseMarks(lab.widget.text);
      expect(marks).toHaveLength(1);
      expect(marks[0].colour).toBe(MARK_COLOURS[0]);
      expect(
        lab.widget.text.slice(marks[0].passage!.start, marks[0].passage!.end)
      ).toBe('beta gamma');
    });

    it('lists the mark-selection, the copy and the panel commands in the palette, and no document note', async () => {
      const lab = await start(SOURCE);
      expect(lab.palette).toEqual([
        { command: COMMANDS.markSelection, category: 'Markdown Viewer' },
        { command: COMMANDS.copyContent, category: 'Markdown Viewer' },
        {
          command: COMMANDS.panel,
          args: { state: 'expanded' },
          category: 'Markdown Viewer'
        },
        { command: COMMANDS.setHandle, category: 'Markdown Viewer' }
      ]);
    });

    it('writes the document marker from the plus control of the panel, the one route to it', async () => {
      const lab = await start(SOURCE);
      lab.widget.render(HTML);
      lab.panel().node.querySelector('.jp-AdvancedMd-notesAdd').click();
      await lab.ready();
      await lab.ready();

      expect(lab.widget.text).toMatch(
        /^<!-- mark:[0-9a-f-]{36} document -->\n/
      );
      expect(lab.panel().state).toBe('expanded');
      expect(lab.panel().node.querySelector('textarea')).not.toBeNull();
    });

    it('is not offered for a selection holding only whitespace', async () => {
      const lab = await start(SOURCE);
      lab.widget.render(HTML);
      select(lab.widget.rendered, 'beta', 'gamma');
      blankSelection();

      expect(lab.commands.isVisible(COMMANDS.mark, { colour: 'yellow' })).toBe(
        false
      );
      expect(lab.commands.isVisible(COMMANDS.addNote)).toBe(false);
    });

    it('is not offered for a selection outside the rendered preview', async () => {
      const lab = await start(SOURCE);
      lab.widget.render(HTML);
      select(lab.widget.rendered, 'beta', 'gamma');
      elsewhereSelection();

      expect(lab.commands.isVisible(COMMANDS.mark, { colour: 'yellow' })).toBe(
        false
      );
    });

    it('writes nothing when a selection cannot be found in the source', async () => {
      const lab = await start(SOURCE);
      lab.widget.render('<p>Words this document does not carry.</p>');
      select(lab.widget.rendered, 'Words', 'carry');

      await lab.commands.execute(COMMANDS.mark, { colour: 'yellow' });

      expect(lab.widget.text).toBe(SOURCE);
      expect(lab.widget.order).toEqual([]);
    });
  });

  describe('the panel commands', () => {
    it('offers every state but the one the panel is in', async () => {
      const lab = await start(MARKED);
      lab.widget.render(MARKED_HTML);

      // A document holding marks opens expanded.
      expect(lab.panel().state).toBe('expanded');
      expect(
        lab.commands.isVisible(COMMANDS.panel, { state: 'expanded' })
      ).toBe(false);
      expect(lab.commands.isVisible(COMMANDS.panel, { state: 'minimap' })).toBe(
        true
      );
      expect(lab.commands.isVisible(COMMANDS.panel, { state: 'hidden' })).toBe(
        true
      );
    });

    it('is offered without a selection, unlike the marking entries', async () => {
      const lab = await start(MARKED);
      lab.widget.render(MARKED_HTML);
      selectNothing();

      expect(lab.commands.isVisible(COMMANDS.panel, { state: 'hidden' })).toBe(
        true
      );
      expect(lab.commands.isVisible(COMMANDS.addNote)).toBe(false);
    });

    it('names each state in its label', async () => {
      const lab = await start(SOURCE);
      expect([
        lab.commands.label(COMMANDS.panel, { state: 'expanded' }),
        lab.commands.label(COMMANDS.panel, { state: 'minimap' }),
        lab.commands.label(COMMANDS.panel, { state: 'hidden' })
      ]).toEqual(['Show notes', 'Show notes minimap', 'Hide notes']);
    });

    it('names the minimap in the hide entry while the panel is one', async () => {
      const lab = await start(MARKED);
      lab.widget.render(MARKED_HTML);
      await lab.commands.execute(COMMANDS.panel, { state: 'minimap' });
      await lab.ready();
      expect(lab.commands.label(COMMANDS.panel, { state: 'hidden' })).toBe(
        'Hide minimap'
      );
      await lab.commands.execute(COMMANDS.panel, { state: 'expanded' });
      await lab.ready();
      expect(lab.commands.label(COMMANDS.panel, { state: 'hidden' })).toBe(
        'Hide notes'
      );
    });

    it('puts the panel into the state and stores it in the document', async () => {
      const lab = await start(MARKED);
      lab.widget.render(MARKED_HTML);

      await lab.commands.execute(COMMANDS.panel, { state: 'minimap' });

      expect(lab.panel().state).toBe('minimap');
      expect(parseSettings(lab.widget.text).settings).toEqual({
        panel: 'minimap'
      });
    });
  });

  describe('the context menu', () => {
    it('names the entry that opens a note Add Comment (ACC-NOTES-184)', async () => {
      const lab = await start(SOURCE);
      expect(lab.commands.label(COMMANDS.addNote)).toBe('Add Comment');
    });

    it('offers a Mark submenu of the six colours, the note, the three copies and the three states', async () => {
      const lab = await start(SOURCE);
      expect(
        lab.menu.map(item => [
          item.type ?? 'command',
          item.command,
          item.args?.colour ?? item.args?.state
        ])
      ).toEqual([
        ['submenu', undefined, undefined],
        ['command', COMMANDS.addNote, undefined],
        ['command', COMMANDS.copyContent, undefined],
        ['command', COMMANDS.copyLinkAddress, undefined],
        ['command', COMMANDS.copyImage, undefined],
        ['command', COMMANDS.panel, 'expanded'],
        ['command', COMMANDS.panel, 'minimap'],
        ['command', COMMANDS.panel, 'hidden'],
        ['command', COMMANDS.copyMarkId, undefined]
      ]);
      const submenu = lab.menu[0].submenu;
      expect(submenu.title.label).toBe('Mark');
      expect(submenu.title.icon).toBeDefined();
      expect(
        submenu.items.map((item: any) => [item.command, item.args.colour])
      ).toEqual([
        [COMMANDS.mark, 'yellow'],
        [COMMANDS.mark, 'blue'],
        [COMMANDS.mark, 'pink'],
        [COMMANDS.mark, 'orange'],
        [COMMANDS.mark, 'red'],
        [COMMANDS.mark, 'green']
      ]);
    });

    it('offers them over the rendered Markdown of a preview and nothing else', async () => {
      const lab = await start(SOURCE);
      // A submenu entry is visible whenever its menu exists, so the Mark
      // entry is offered through a selector that needs the class the
      // controller puts on the document while a selection is held.
      expect(lab.menu[0].selector).toBe(
        '.jp-AdvancedMd-selecting .jp-MarkdownViewer .jp-RenderedMarkdown'
      );
      // The address of a link is offered on a link inside it alone, and a
      // picture on a picture.
      const inside: Record<string, string> = {
        [COMMANDS.copyLinkAddress]: ' a[href]',
        [COMMANDS.copyImage]: ' img'
      };
      for (const item of lab.menu.slice(1, -1)) {
        expect(item.selector).toBe(
          '.jp-MarkdownViewer .jp-RenderedMarkdown' +
            (inside[item.command] ?? '')
        );
      }
      // The identifier is offered on a row of the panel alone.
      expect(lab.menu[lab.menu.length - 1].selector).toBe(
        '.jp-AdvancedMd-notes .jp-AdvancedMd-notesRow'
      );
      // The marking entry leads, so a reader with a selection meets it
      // before the panel entries.
      const ranks = lab.menu.map(item => item.rank);
      expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
    });

    it('copies the identifier of the mark whose row the menu was opened on (ACC-NOTES-157)', async () => {
      const lab = await start(MARKED);
      lab.widget.render(MARKED_HTML);
      const copied = Clipboard.copyToSystem as jest.Mock;
      copied.mockClear();
      const row = lab.panel().node.querySelector('.jp-AdvancedMd-notesRow');
      expect(row.dataset.mark).toBe(ID);
      lab.openedOver(row.querySelector('.jp-AdvancedMd-notesPassage'));
      expect(lab.commands.isVisible(COMMANDS.copyMarkId)).toBe(true);
      await lab.commands.execute(COMMANDS.copyMarkId);
      expect(copied).toHaveBeenCalledWith(ID);
      // Over the preview the entry is not offered and copies nothing.
      lab.openedOver(lab.widget.rendered);
      expect(lab.commands.isVisible(COMMANDS.copyMarkId)).toBe(false);
      await lab.commands.execute(COMMANDS.copyMarkId);
      expect(copied).toHaveBeenCalledTimes(1);
    });

    it('copies the address of the link the menu was opened on (ACC-COPY-163)', async () => {
      const lab = await start(SOURCE);
      lab.widget.render(
        '<p>See <a href="https://example.com/a"><em>the site</em></a> and <a href="">nothing</a>.</p>'
      );
      const copied = Clipboard.copyToSystem as jest.Mock;
      copied.mockClear();
      const [site, empty] = Array.from(
        lab.widget.rendered.querySelectorAll('a')
      );
      // Emphasised words inside a link are still on the link.
      lab.openedOver(site.querySelector('em'));
      expect(lab.commands.isVisible(COMMANDS.copyLinkAddress)).toBe(true);
      await lab.commands.execute(COMMANDS.copyLinkAddress);
      expect(copied).toHaveBeenCalledWith('https://example.com/a');
      // A link JupyterLab could not resolve is left with an empty address, and
      // neither it nor the words around the links offer anything.
      for (const node of [empty, lab.widget.rendered.querySelector('p')]) {
        lab.openedOver(node as HTMLElement);
        expect(lab.commands.isVisible(COMMANDS.copyLinkAddress)).toBe(false);
        await lab.commands.execute(COMMANDS.copyLinkAddress);
      }
      expect(copied).toHaveBeenCalledTimes(1);
    });

    it('still copies the link when the paint the menu was opened over is unwrapped (ACC-COPY-163)', async () => {
      const lab = await start(SOURCE);
      lab.widget.render(
        '<p><a href="https://example.com/a"><span class="jp-AdvancedMd-added">the site</span></a></p>'
      );
      const copied = Clipboard.copyToSystem as jest.Mock;
      copied.mockClear();
      const paint = lab.widget.rendered.querySelector('span') as HTMLElement;
      lab.openedOver(paint);
      expect(lab.commands.isVisible(COMMANDS.copyLinkAddress)).toBe(true);
      // The fade replaces the paint with its text, as undecorate does, and the
      // menu still holds the detached span as what it was opened over.
      paint.replaceWith(document.createTextNode('the site'));
      expect(paint.isConnected).toBe(false);
      expect(lab.commands.isVisible(COMMANDS.copyLinkAddress)).toBe(true);
      await lab.commands.execute(COMMANDS.copyLinkAddress);
      expect(copied).toHaveBeenCalledWith('https://example.com/a');
    });

    it('copies the picture the menu was opened on as PNG (ACC-COPY-198)', async () => {
      const lab = await start(SOURCE);
      lab.widget.render(
        '<p>A <img src="/files/house.jpg"> and <img src="https://example.com/b.png"> and <img src="/files/gone.jpg">.</p>'
      );
      const [house, remote, gone] = Array.from(
        lab.widget.rendered.querySelectorAll('img')
      );
      // jsdom loads no picture: the two that loaded say the size of their file.
      for (const image of [house, remote]) {
        Object.defineProperty(image, 'naturalWidth', { value: 640 });
        Object.defineProperty(image, 'naturalHeight', { value: 480 });
      }
      const drawn = jest.fn();
      const context = jest
        .spyOn(HTMLCanvasElement.prototype, 'getContext')
        .mockReturnValue({ drawImage: drawn } as any);
      const png = new Blob(['png'], { type: 'image/png' });
      const sizes: number[][] = [];
      const toBlob = jest
        .spyOn(HTMLCanvasElement.prototype, 'toBlob')
        .mockImplementation(function (
          this: HTMLCanvasElement,
          done: BlobCallback
        ) {
          sizes.push([this.width, this.height]);
          done(png);
        });
      const written: any[] = [];
      (window as any).ClipboardItem = class {
        constructor(readonly data: Record<string, Promise<Blob>>) {}
      };
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { write: async (items: any[]) => written.push(...items) }
      });
      try {
        lab.openedOver(house);
        expect(lab.commands.isVisible(COMMANDS.copyImage)).toBe(true);
        await lab.commands.execute(COMMANDS.copyImage);
        expect(written).toHaveLength(1);
        expect(Object.keys(written[0].data)).toEqual(['image/png']);
        await expect(written[0].data['image/png']).resolves.toBe(png);
        expect(drawn).toHaveBeenCalledWith(house, 0, 0);
        expect(sizes).toEqual([[640, 480]]);
        // A picture from another site, one that did not load and the words
        // around them offer nothing.
        for (const node of [
          remote,
          gone,
          lab.widget.rendered.querySelector('p')
        ]) {
          lab.openedOver(node as HTMLElement);
          expect(lab.commands.isVisible(COMMANDS.copyImage)).toBe(false);
          await lab.commands.execute(COMMANDS.copyImage);
        }
        expect(written).toHaveLength(1);
      } finally {
        context.mockRestore();
        toBlob.mockRestore();
        delete (window as any).ClipboardItem;
        delete (navigator as any).clipboard;
      }
    });

    it('offers no Copy image where the page has no clipboard for pictures (DEF-COPY-169)', async () => {
      const lab = await start(SOURCE);
      lab.widget.render('<p><img src="/files/photo.png"></p>');
      const photo = lab.widget.rendered.querySelector('img')!;
      Object.defineProperty(photo, 'naturalWidth', { value: 40 });
      lab.openedOver(photo);
      expect(lab.commands.isVisible(COMMANDS.copyImage)).toBe(true);
      // A lab served over plain http from another host.
      delete (navigator as any).clipboard;
      expect(lab.commands.isVisible(COMMANDS.copyImage)).toBe(false);
    });

    it('offers Copy image on raster pictures only, not on an SVG or a drawn diagram (DEF-COPY-126)', async () => {
      const lab = await start(SOURCE);
      // An SVG file, the same with its extension in capitals, the picture
      // JupyterLab draws a mermaid fence into, then two raster pictures.
      lab.widget.render(
        '<p><img src="/files/chart.svg?_xsrf=1"> <img src="/files/CHART.SVG"> ' +
          '<img src="data:image/svg+xml,%3Csvg%3E%3C/svg%3E"> ' +
          '<img src="data:image/png;base64,iVBORw0KGgo="> <img src="/files/photo.png"></p>'
      );
      const images = Array.from(lab.widget.rendered.querySelectorAll('img'));
      for (const image of images) {
        Object.defineProperty(image, 'naturalWidth', { value: 40 });
      }
      const offered = images.map(image => {
        lab.openedOver(image);
        return lab.commands.isVisible(COMMANDS.copyImage);
      });
      expect(offered).toEqual([false, false, false, true, true]);
    });

    it('offers Mark and Add Comment after a press on an image (ACC-NOTES-215-IMAGE-NOTE)', async () => {
      const source =
        'Alpha beta gamma delta.\n\n![a photo](/files/photo.png)\n\n![a chart](/files/chart.svg)\n';
      const lab = await start(source);
      lab.widget.render(
        '<p>Alpha beta gamma delta.</p><p><img src="/files/photo.png" alt="a photo"></p>' +
          '<p><img src="/files/chart.svg" alt="a chart"></p>'
      );
      const [photo, chart] = Array.from(
        lab.widget.rendered.querySelectorAll('img')
      );
      for (const image of [photo, chart]) {
        Object.defineProperty(image, 'naturalWidth', { value: 40 });
      }
      selectNothing();
      expect(lab.commands.isVisible(COMMANDS.addNote)).toBe(false);

      // The browser's selection as the press leaves it: the one picture.
      let held: { node: Node; at: number } | null = null;
      stubSelection({
        get rangeCount() {
          return held ? 1 : 0;
        },
        get anchorNode() {
          return held?.node ?? null;
        },
        getRangeAt: () => ({
          startContainer: held!.node,
          startOffset: held!.at,
          endContainer: held!.node,
          endOffset: held!.at + 1,
          collapsed: false,
          commonAncestorContainer: held!.node,
          toString: () => ''
        }),
        setBaseAndExtent: (node: Node, at: number) => {
          held = { node, at };
        },
        containsNode: (node: Node) =>
          held?.node.childNodes[held.at].contains(node) ?? false,
        removeAllRanges: () => undefined,
        collapseToEnd: () => undefined,
        collapse: () => undefined,
        addRange: () => undefined
      });
      for (const image of [photo, chart]) {
        image.dispatchEvent(
          new MouseEvent('mousedown', { bubbles: true, button: 2 })
        );
        lab.openedOver(image);
        expect(
          lab.commands.isVisible(COMMANDS.mark, { colour: 'yellow' })
        ).toBe(true);
        expect(lab.commands.isVisible(COMMANDS.addNote)).toBe(true);
      }
      // Copy image stays where it was: on the raster picture alone.
      lab.openedOver(photo);
      expect(lab.commands.isVisible(COMMANDS.copyImage)).toBe(true);
      lab.openedOver(chart);
      expect(lab.commands.isVisible(COMMANDS.copyImage)).toBe(false);

      await lab.commands.execute(COMMANDS.addNote);

      const [mark] = parseMarks(lab.widget.text);
      expect(
        lab.widget.text.slice(mark.passage!.start, mark.passage!.end)
      ).toBe('\n![a chart](/files/chart.svg)');
      expect(lab.panel().node.querySelector('textarea')).not.toBeNull();
    });

    it('copies the rendered document as basic HTML and as text (ACC-COPY-160)', async () => {
      const lab = await start(MARKED);
      lab.widget.render(MARKED_HTML);
      const copied = Clipboard.copyToSystem as jest.Mock;
      copied.mockClear();

      lab.openedOver(lab.widget.rendered);
      await lab.commands.execute(COMMANDS.copyContent);

      expect(copied).toHaveBeenCalledTimes(1);
      const data = copied.mock.calls[0][0] as MimeData;
      expect(data.types().sort()).toEqual(['text/html', 'text/plain']);
      const html = data.getData('text/html') as string;
      // The words of the marked passage, none of the paint they carry.
      expect(html).toContain('beta gamma');
      expect(html).not.toContain('class=');
      expect(html).not.toContain('jp-AdvancedMd');
      expect(data.getData('text/plain')).not.toContain('<');
      // The copy reads the rendered view and changes nothing in it.
      expect(lab.widget.rendered.querySelectorAll('[data-mark]')).toHaveLength(
        1
      );
    });

    it('writes the clipboard inside the click that chose Copy Content (DEF-COPY-175)', async () => {
      const lab = await start(MARKED);
      lab.widget.render(MARKED_HTML);
      const copied = Clipboard.copyToSystem as jest.Mock;
      copied.mockClear();

      lab.openedOver(lab.widget.rendered);
      const done = lab.commands.execute(COMMANDS.copyContent);
      expect(copied).toHaveBeenCalledTimes(1);
      await done;
    });

    it('copies only the passage the reader selected (DEF-COPY-99)', async () => {
      const lab = await start(SOURCE);
      lab.widget.render(
        '<p>Alpha beta gamma delta.</p><p>Second paragraph stays behind.</p>'
      );
      const copied = Clipboard.copyToSystem as jest.Mock;
      copied.mockClear();
      select(lab.widget.rendered, 'beta', 'gamma');

      lab.openedOver(lab.widget.rendered);
      await lab.commands.execute(COMMANDS.copyContent);

      expect(copied).toHaveBeenCalledTimes(1);
      const data = copied.mock.calls[0][0] as MimeData;
      expect(data.getData('text/html')).toContain('beta gamma');
      expect(data.getData('text/html')).not.toContain('Second paragraph');
      expect(data.getData('text/plain')).not.toContain('Second paragraph');
    });

    it('copies the held passage when the browser has lost the selection (DEF-COPY-102, DEF-COPY-103)', async () => {
      const lab = await start(SOURCE);
      lab.widget.render(
        '<p>Alpha beta gamma delta.</p><p>Second paragraph stays behind.</p>'
      );
      const copied = Clipboard.copyToSystem as jest.Mock;
      copied.mockClear();
      select(lab.widget.rendered, 'beta', 'gamma');
      lab.openedOver(lab.widget.rendered);
      // The fallback builds a real range over the rendered nodes, which this
      // project's jest DOM stubs out; the real one is put back for this case.
      // `Document` is a widget class in this file, so the real one is reached
      // through globalThis.
      const real = document.createRange;
      document.createRange = () =>
        (globalThis as any).Document.prototype.createRange.call(document);

      // The palette taking the focus, and the write that finishes typed text,
      // both leave the browser with no selection to read. Where it was is
      // still held as offsets, so the copy asks for those rather than
      // answering with the whole document.
      selectNothing();
      await lab.commands.execute(COMMANDS.copyContent);
      document.createRange = real;

      const data = copied.mock.calls[0][0] as MimeData;
      expect(data.getData('text/html')).toContain('beta gamma');
      expect(data.getData('text/html')).not.toContain('Second paragraph');
    });

    it('copies the whole document when nothing is selected (DEF-COPY-99)', async () => {
      const lab = await start(SOURCE);
      lab.widget.render(
        '<p>Alpha beta gamma delta.</p><p>Second paragraph comes too.</p>'
      );
      const copied = Clipboard.copyToSystem as jest.Mock;
      copied.mockClear();

      lab.openedOver(lab.widget.rendered);
      await lab.commands.execute(COMMANDS.copyContent);

      const data = copied.mock.calls[0][0] as MimeData;
      expect(data.getData('text/html')).toContain('Alpha beta gamma delta');
      expect(data.getData('text/html')).toContain('Second paragraph comes too');
    });

    it('copies the document when the selection lies inside a removal ghost (DEF-COPY-99)', async () => {
      // The ghost of text a change is deleting is swept out of the copy, so a
      // selection made wholly inside one would leave the reader an empty
      // clipboard. The documented fallback is the whole document.
      const lab = await start(SOURCE);
      lab.widget.render(
        '<p>Alpha <span class="jp-AdvancedMd-removed">beta gamma</span> delta.</p>' +
          '<p>Second paragraph comes too.</p>'
      );
      const copied = Clipboard.copyToSystem as jest.Mock;
      copied.mockClear();
      select(lab.widget.rendered, 'beta', 'gamma');

      lab.openedOver(lab.widget.rendered);
      await lab.commands.execute(COMMANDS.copyContent);

      const data = copied.mock.calls[0][0] as MimeData;
      expect(data.getData('text/html')).toContain('Second paragraph comes too');
      // The deleted words are not in the document, so neither route yields them.
      expect(data.getData('text/html')).not.toContain('beta gamma');
    });

    it('copies the document while the marks and notes are switched off', async () => {
      // The copy is not one of the notes: it reads the rendered view and
      // writes nothing, so the setting that hides the marks leaves it alone.
      const lab = await start(SOURCE, {}, { notes: false });
      lab.widget.render(HTML);
      const copied = Clipboard.copyToSystem as jest.Mock;
      copied.mockClear();

      lab.openedOver(lab.widget.rendered);
      expect(lab.commands.isEnabled(COMMANDS.copyContent)).toBe(true);
      await lab.commands.execute(COMMANDS.copyContent);

      expect(copied).toHaveBeenCalledTimes(1);
    });

    it('puts the selecting class on the document while a selection is held', async () => {
      const lab = await start(SOURCE);
      lab.widget.render(HTML);
      expect(
        lab.widget.node.classList.contains('jp-AdvancedMd-selecting')
      ).toBe(false);
      select(lab.widget.rendered, 'beta', 'gamma');
      expect(
        lab.widget.node.classList.contains('jp-AdvancedMd-selecting')
      ).toBe(true);
      // A caret in text is a click in the text, which is a deselection; a
      // selection collapsed onto an element is what focusing a control
      // leaves, and keeps the record.
      stubSelection({
        isCollapsed: true,
        rangeCount: 0,
        anchorNode: document.createTextNode(''),
        getRangeAt: () => null
      });
      expect(
        lab.widget.node.classList.contains('jp-AdvancedMd-selecting')
      ).toBe(false);
    });
  });

  describe('the panel beside the preview', () => {
    it('lists the marks of the document', async () => {
      const lab = await start(MARKED);
      lab.widget.render(MARKED_HTML);

      const rows = lab.panel().node.querySelectorAll(`.${ROW_CLASS}`);
      expect(rows).toHaveLength(1);
      expect(rows[0].textContent).toContain('beta gamma');
    });

    it('closes from its own control and comes back from the menu command', async () => {
      const lab = await start(MARKED);
      lab.widget.render(MARKED_HTML);
      const panel = lab.panel();

      panel.node.querySelector(`.${CLOSE_CLASS}`).click();
      await lab.ready();
      expect(panel.state).toBe('hidden');
      expect(panel.isHidden).toBe(true);
      expect(parseSettings(lab.widget.text).settings).toEqual({
        panel: 'hidden'
      });

      // The context menu entry is outside the panel, so it is the way back.
      expect(
        lab.commands.isVisible(COMMANDS.panel, { state: 'expanded' })
      ).toBe(true);
      await lab.commands.execute(COMMANDS.panel, { state: 'expanded' });
      await lab.ready();

      expect(panel.state).toBe('expanded');
      expect(panel.node.querySelectorAll(`.${ROW_CLASS}`)).toHaveLength(1);
    });

    it('adds nothing to the document toolbar', async () => {
      const lab = await start(MARKED);
      lab.widget.render(MARKED_HTML);

      // One visible item would open the toolbar to its full height on every
      // preview; empty, JupyterLab keeps it a two-pixel strip.
      expect(lab.widget.toolbar.items).toEqual([]);
    });

    it('opens the note entry when the reader clicks a marked passage', async () => {
      const lab = await start(MARKED);
      lab.widget.render(MARKED_HTML);

      const painted = lab.widget.rendered.querySelector(
        '[data-mark]'
      ) as HTMLElement;
      expect(painted).not.toBeNull();
      painted.dispatchEvent(new MouseEvent('click', { bubbles: true }));

      expect(lab.panel().selected).toBe(ID);
      expect(lab.panel().node.querySelector('textarea')).not.toBeNull();
    });

    it('expands a minimap panel when the note entry is asked for', async () => {
      const lab = await start(
        `${MARKED}<!-- marks:settings panel=minimap -->\n`
      );
      lab.widget.render(MARKED_HTML);
      expect(lab.panel().state).toBe('minimap');

      lab.panel().selectMark(ID, true);

      expect(lab.panel().state).toBe('expanded');
      const area = lab
        .panel()
        .node.querySelector('.jp-AdvancedMd-notesForm textarea');
      expect(area).not.toBeNull();
      expect(document.activeElement).toBe(area);
    });
  });

  describe('painting the marks', () => {
    it('paints them again on every render, which rebuilt the nodes', async () => {
      const lab = await start(MARKED);
      lab.widget.render(MARKED_HTML);
      expect(lab.widget.rendered.querySelectorAll('[data-mark]')).toHaveLength(
        1
      );

      // The renderer wrote the same Markdown again, so the spans are gone and
      // the marks say exactly what they said before.
      lab.widget.render(MARKED_HTML);

      expect(lab.widget.rendered.querySelectorAll('[data-mark]')).toHaveLength(
        1
      );
    });

    it('lists a new mark before the command that made it returns', async () => {
      const lab = await start(SOURCE);
      lab.widget.render(HTML);
      select(lab.widget.rendered, 'beta', 'gamma');

      await lab.commands.execute(COMMANDS.mark, { colour: 'yellow' });

      // No frame has passed, so a panel that waited for one would be empty.
      expect(lab.panel().node.querySelectorAll(`.${ROW_CLASS}`)).toHaveLength(
        1
      );
    });
  });

  describe('the notes setting turned off', () => {
    it('hides the panel, the marks and the menu entries, and keeps the file', async () => {
      const lab = await start(MARKED, {}, { notes: false });
      lab.widget.render(MARKED_HTML);
      select(lab.widget.rendered, 'beta', 'gamma');
      await lab.ready();

      expect(lab.panel().state).toBe('hidden');
      expect(lab.panel().isHidden).toBe(true);
      expect(lab.widget.rendered.querySelectorAll('[data-mark]')).toHaveLength(
        0
      );
      expect(lab.commands.isVisible(COMMANDS.mark, { colour: 'yellow' })).toBe(
        false
      );
      expect(lab.commands.isVisible(COMMANDS.addNote)).toBe(false);
      expect(lab.commands.isVisible(COMMANDS.panel, { state: 'hidden' })).toBe(
        false
      );
      // The markers already in the document are untouched.
      expect(lab.widget.text).toBe(MARKED);
    });

    it('takes the badge away with the setting, and a press on it writes nothing', async () => {
      // The badge is the feature's one control outside the panel; with the
      // setting off it is gone, and the state write behind it is refused
      // (DEF-NOTES-63).
      // An unmarked document, so the controller's own state is hidden and
      // the badge's ask for the expanded state reaches the write guard.
      const lab = await start(SOURCE, {}, { notes: false });
      lab.widget.render(HTML);
      await lab.ready();

      expect(lab.panel().badge.hidden).toBe(true);
      lab.panel().badge.click();
      await lab.ready();
      expect(lab.panel().state).toBe('hidden');
      expect(lab.widget.text).toBe(SOURCE);
    });
  });

  describe('the live controller beside it', () => {
    it('keeps its own settings, which are the same object', async () => {
      const lab = await start(SOURCE, { enabled: false });
      expect(watchers()[watchers().length - 1].enabled).toBe(false);
      lab.set({ enabled: true });
      expect(watchers()[watchers().length - 1].enabled).toBe(true);
    });

    it('declares a default for every setting the schema declares', () => {
      expect(Object.keys(DEFAULT_SETTINGS)).toContain('notes');
      expect(Object.keys(DEFAULT_SETTINGS)).toContain('author');
    });

    it('hands it the highlight strength, and refuses one outside the three', async () => {
      const lab = await start(SOURCE, {}, { highlightVisibility: 'high' });
      expect(lab.widget.node.getAttribute(VISIBILITY_ATTRIBUTE)).toBe('high');
      // A server configuration can carry a fourth value; it falls back to the
      // default rather than leaving the stylesheet keyed off a value no rule
      // matches.
      const garish = await start(SOURCE, {}, { highlightVisibility: 'garish' });
      expect(garish.widget.node.getAttribute(VISIBILITY_ATTRIBUTE)).toBe(
        'medium'
      );
    });
  });
});
