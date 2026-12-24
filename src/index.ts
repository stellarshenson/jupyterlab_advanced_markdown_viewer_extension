/**
 * Live updates, marks and notes for open Markdown previews.
 *
 * When a process outside JupyterLab rewrites a Markdown file, the open preview
 * follows it: the new content appears without a reload, the text the change
 * added and removed is highlighted and then fades, and the document tab says
 * that something arrived. The server reports file events over one change
 * channel shared by every open preview; a slow batched check stands in where
 * events cannot arrive.
 *
 * The reader marks passages of the rendered preview and writes notes on them.
 * A mark is a pair of HTML comments in the file itself, so the document alone
 * carries the whole conversation and any Markdown renderer ignores it. This
 * module is the wiring: it creates the three pieces per document (the live
 * controller, the notes controller and the notes panel), declares the commands
 * the context menu and the palette call, and reads the settings all three
 * share.
 *
 * The scope is the rendered preview. A Markdown file open only in the editor
 * is not touched.
 */

import {
  JupyterFrontEnd,
  JupyterFrontEndPlugin
} from '@jupyterlab/application';
import {
  IMarkdownViewerTracker,
  MarkdownDocument
} from '@jupyterlab/markdownviewer';
import {
  Clipboard,
  ICommandPalette,
  IThemeManager
} from '@jupyterlab/apputils';
import { PageConfig } from '@jupyterlab/coreutils';
import { MimeData } from '@lumino/coreutils';
import { ISettingRegistry } from '@jupyterlab/settingregistry';
import { ITranslator, nullTranslator } from '@jupyterlab/translation';
import { Menu } from '@lumino/widgets';

// eslint-disable-next-line jupyter/prefer-lazy-imports -- activate needs it at once
import { ChangeChannel } from './channel';
// eslint-disable-next-line jupyter/prefer-lazy-imports -- the copy must run inside the click
import { contentOfRange, copiedContent, selectedContent } from './content';
import { linkAddress } from './link';
import { copiesAsImage, imageAsPng } from './image';
// eslint-disable-next-line jupyter/prefer-lazy-imports -- activate needs it at once
import { readFormat } from './format';
// eslint-disable-next-line jupyter/prefer-lazy-imports -- the copy must run inside the click
import { renderedToDomRange } from './anchor';
// eslint-disable-next-line jupyter/prefer-lazy-imports -- activate needs it at once
import {
  COPY_ICON,
  IMAGE_ICON,
  LINK_ICON,
  MARK_ICONS,
  MARK_MENU_ICON,
  NOTE_ICON,
  PANEL_ICONS
} from './icons';
// eslint-disable-next-line jupyter/prefer-lazy-imports -- activate needs it at once
import {
  DEFAULT_SETTINGS,
  HIGHLIGHT_VISIBILITIES,
  HighlightVisibility,
  ILiveViewSettings,
  LiveViewController
} from './controller';
// eslint-disable-next-line jupyter/prefer-lazy-imports -- activate needs it at once
import {
  DEFAULT_COLOUR,
  HIDE_MINIMAP_LABEL,
  MARK_COLOURS,
  MarkColour,
  PANEL_LABELS,
  PanelState
} from './marks';
import { NotesController, SELECTING_CLASS } from './notes';
// eslint-disable-next-line jupyter/prefer-lazy-imports -- activate needs it at once
import { applySwatchColours } from './swatch';
// eslint-disable-next-line jupyter/prefer-lazy-imports -- activate needs it at once
import { NoteHandle } from './handle';
import {
  installNotesPanel,
  NotesPanel,
  PANEL_CLASS,
  ROW_CLASS
} from './notes-panel';

/**
 * The plugin identifier, which is also the settings identifier.
 */
const PLUGIN_ID =
  '@stellarshenson/jupyterlab-advanced-markdown-viewer-extension:plugin';

/**
 * The commands the context menu and the palette call.
 */
export const COMMANDS = {
  /** Mark the selected passage in the colour named by the `colour` argument. */
  mark: 'advanced-markdown-viewer:mark',
  /**
   * The same from the palette and the keyboard: listed always and enabled
   * only with a selection, where the menu entry is hidden without one.
   */
  markSelection: 'advanced-markdown-viewer:mark-selection',
  /** Mark the selected passage and open the note entry on it. */
  addNote: 'advanced-markdown-viewer:add-note',
  /** Put the notes panel into the state named by the `state` argument. */
  panel: 'advanced-markdown-viewer:notes-panel',
  /** Copy the identifier of the mark whose panel row the menu was opened on. */
  copyMarkId: 'advanced-markdown-viewer:copy-mark-id',
  /** Copy the rendered document as basic HTML, for a mail client. */
  copyContent: 'advanced-markdown-viewer:copy-content',
  /** Ask for the handle note lines are signed with. */
  setHandle: 'advanced-markdown-viewer:set-note-handle',
  /** Copy the address of the link the context menu was opened on. */
  copyLinkAddress: 'advanced-markdown-viewer:copy-link-address',
  /** Copy the picture the context menu was opened on. */
  copyImage: 'advanced-markdown-viewer:copy-image'
};

/**
 * The element a context-menu entry of this extension is offered over, and the
 * one a mark is made in.
 */
const RENDERED_CLASS = 'jp-RenderedMarkdown';

/**
 * Selector the context-menu entries are registered on: the rendered output of
 * a Markdown preview, not of a notebook cell or any other rendered Markdown.
 */
const CONTEXT_SELECTOR = `.jp-MarkdownViewer .${RENDERED_CLASS}`;

/**
 * Where the Mark submenu is offered: the same, while the document widget
 * says a selection is held. A submenu entry is visible whenever its menu
 * exists, so the selector is what hides it without a selection.
 */
const MARKING_SELECTOR = `.${SELECTING_CLASS} ${CONTEXT_SELECTOR}`;

/** A row of the notes panel, where the identifier of its mark is offered. */
const ROW_SELECTOR = `.${PANEL_CLASS} .${ROW_CLASS}`;

/** A link in the rendered Markdown of a preview, where its address is offered. */
const LINK_SELECTOR = `${CONTEXT_SELECTOR} a[href]`;

/** A picture in the rendered Markdown of a preview, where Copy image is offered. */
const IMAGE_SELECTOR = `${CONTEXT_SELECTOR} img`;

/**
 * The order the context menu offers the three states in.
 */
const PANEL_ORDER: PanelState[] = ['expanded', 'minimap', 'hidden'];

/**
 * The page config key the server extension puts the options an administrator
 * set in the Jupyter server configuration under.
 */
const PAGE_CONFIG_KEY = 'advancedMarkdownViewer';

/**
 * The lowest value this code accepts for each numeric server option. A number
 * below its minimum is refused here and the default stands in; the server
 * configuration does not check it, so a minimum is written here and nowhere
 * else.
 */
const MINIMUMS: Record<
  'pollInterval' | 'fadeDuration' | 'animationSpeed' | 'animationJitter',
  number
> = {
  pollInterval: 1,
  fadeDuration: 0,
  animationSpeed: 0,
  animationJitter: 0
};

/**
 * Values read from the user settings or from the server options.
 */
type SettingValues = Partial<Record<keyof ILiveViewSettings, unknown>>;

/**
 * Read settings, falling back to a default for anything missing or invalid.
 *
 * The 28 the settings editor lists come from the user settings and the
 * other seven from the server options only: the registry keeps a key the
 * schema no longer declares in its composite, so a removed setting still in a
 * user file would otherwise keep applying.
 */
function readSettings(
  user: SettingValues,
  server: SettingValues
): ILiveViewSettings {
  const bool = (
    values: SettingValues,
    key: keyof ILiveViewSettings
  ): boolean => {
    const value = values[key];
    return typeof value === 'boolean'
      ? value
      : (DEFAULT_SETTINGS[key] as boolean);
  };
  const num = (key: keyof typeof MINIMUMS): number => {
    const value = server[key];
    return typeof value === 'number' &&
      Number.isFinite(value) &&
      value >= MINIMUMS[key]
      ? value
      : (DEFAULT_SETTINGS[key] as number);
  };
  const str = (key: keyof ILiveViewSettings): string => {
    const value = user[key];
    return typeof value === 'string'
      ? value
      : (DEFAULT_SETTINGS[key] as string);
  };
  // A choice outside the list is refused, so a server configuration cannot
  // leave the stylesheet keyed off a value no rule matches.
  const visibility = (): HighlightVisibility => {
    const value = server.highlightVisibility;
    return HIGHLIGHT_VISIBILITIES.includes(value as HighlightVisibility)
      ? (value as HighlightVisibility)
      : DEFAULT_SETTINGS.highlightVisibility;
  };
  return {
    ...readFormat(user),
    enabled: bool(user, 'enabled'),
    pollInterval: num('pollInterval'),
    fadeDuration: num('fadeDuration'),
    animation: bool(user, 'animation'),
    animationSpeed: num('animationSpeed'),
    // A share above the whole is read as the whole.
    animationJitter: Math.min(1, num('animationJitter')),
    highlight: bool(user, 'highlight'),
    highlightVisibility: visibility(),
    tabCue: bool(server, 'tabCue'),
    notes: bool(server, 'notes'),
    author: str('author')
  };
}

/**
 * The three pieces attached to one open preview.
 */
interface IAttachment {
  widget: MarkdownDocument;
  live: LiveViewController;
  notes: NotesController;
  panel: NotesPanel;
}

/** A colour as the Mark submenu names it. */
function colourLabel(colour: MarkColour): string {
  return colour[0].toUpperCase() + colour.slice(1);
}

/**
 * The colour a mark command was asked for, falling back to the default
 * colour so an entry added without an argument still marks.
 */
function colourOf(value: unknown): MarkColour {
  return MARK_COLOURS.includes(value as MarkColour)
    ? (value as MarkColour)
    : DEFAULT_COLOUR;
}

/**
 * Initialization data for the jupyterlab_advanced_markdown_viewer_extension
 * extension.
 */
const plugin: JupyterFrontEndPlugin<void> = {
  id: PLUGIN_ID,
  description:
    'Keeps an open Markdown preview current with its file, highlighting what an external change added and removed, and holds the reader marks and notes the file itself carries',
  autoStart: true,
  requires: [IMarkdownViewerTracker],
  optional: [ISettingRegistry, ICommandPalette, ITranslator, IThemeManager],
  activate: (
    app: JupyterFrontEnd,
    tracker: IMarkdownViewerTracker,
    settingRegistry: ISettingRegistry | null,
    palette: ICommandPalette | null,
    translator: ITranslator | null,
    themeManager: IThemeManager | null
  ) => {
    // The swatches are worked out against the background the page carries and
    // again whenever the theme changes (ACC-NOTES-177). themeChanged is
    // emitted after the theme stylesheet has loaded, so the new background is
    // there to be read and nothing waits on a timer.
    applySwatchColours(document.body);
    themeManager?.themeChanged.connect(() => applySwatchColours(document.body));
    const trans = (translator ?? nullTranslator).load(
      'jupyterlab_advanced_markdown_viewer_extension'
    );
    // A note is signed with the handle the reader set, and the reader is
    // asked for one the first time they write a note (ACC-NOTES-178).
    const handle = new NoteHandle(trans);
    // The language the lab itself is set to, which the note stamps are
    // written in (ACC-NOTES-175).
    const language = (translator ?? nullTranslator).languageCode;
    const contents = app.serviceManager.contents;
    const channel = new ChangeChannel(app.serviceManager.serverSettings);
    const attachments = new Map<MarkdownDocument, IAttachment>();
    // The server options are read once: they change only at server start.
    const server: SettingValues = JSON.parse(
      PageConfig.getOption(PAGE_CONFIG_KEY) || '{}'
    );
    let current = readSettings({}, server);
    // Set before the first registration starts the poll, whose armed tick a
    // later interval does not move.
    channel.interval = current.pollInterval;

    const attach = (widget: MarkdownDocument): void => {
      if (attachments.has(widget)) {
        return;
      }
      const live = new LiveViewController({
        widget,
        contents,
        channel,
        settings: current
      });
      const notes = new NotesController({
        widget,
        settled: live.settled,
        // A change waiting on disk is applied before a marker is written, so
        // the save that follows the write cannot report the file as changed.
        refresh: () => live.refresh(),
        serverSettings: app.serviceManager.serverSettings,
        settings: current
      });
      const root = (): HTMLElement | null =>
        widget.node.querySelector(`.${RENDERED_CLASS}`);
      const panel = new NotesPanel({
        root,
        handlers: {
          addNote: async (id, text) => {
            await handle.askIfUnset();
            return notes.addNote(id, text);
          },
          editNote: (id, note, text) => notes.editNote(id, note, text),
          removeNote: (id, note) => void notes.removeNote(id, note),
          setColour: (id, colour) => void notes.setColour(id, colour),
          setClosed: (id, closed) => void notes.setClosed(id, closed),
          setShowClosed: on => notes.setShowClosed(on),
          removeMark: id => void notes.remove(id),
          removeEmptyDocument: id => void notes.removeEmptyDocument(id),
          markDocument: () => notes.markDocument(),
          setState: state => void notes.setPanelState(state)
        },
        state: notes.panelState,
        trans,
        locale: language
      });
      // Nothing is added to the document toolbar: one visible item would make
      // JupyterLab open the toolbar to its full height on every preview, where
      // it stays a two-pixel strip while empty. The context menu and the
      // panel's own header are the controls.
      installNotesPanel(widget, panel);

      // The panel holds no model: every change of the marks or of the state is
      // read back out of the controller and handed to it whole.
      const sync = (): void => {
        // With the feature off nothing of it is offered, and the document
        // keeps the markers it already carries: no write path is reachable.
        panel.state = current.notes ? notes.panelState : 'hidden';
        // The badge is the feature's one control outside the panel: off with
        // the setting, else shown with the hidden state as _apply has it.
        panel.badge.hidden = !current.notes || panel.state !== 'hidden';
        panel.showClosed = notes.showClosed;
        panel.setMarks(
          notes.marks.map(mark => ({
            mark,
            passage: mark.text,
            anchored: !mark.unanchored,
            diagram: mark.diagram,
            position: mark.position
          }))
        );
      };
      notes.changed.connect(sync);
      notes.activated.connect((_, id) => panel.openFromPassage(id));
      sync();

      attachments.set(widget, { widget, live, notes, panel });
      widget.disposed.connect(() => {
        attachments.delete(widget);
      });
    };

    tracker.forEach(attach);
    tracker.widgetAdded.connect((_, widget) => attach(widget));

    /**
     * The preview a command acts on: the one the context menu was opened
     * over, else the one in front, which a right click or a Tab focused.
     *
     * The hit test walks up from the node the menu was opened over, and a
     * render between the menu and the choice replaces that node, so the walk
     * then reaches no preview; the preview in front is the same one.
     */
    const preview = (): IAttachment | null => {
      const node = app.contextMenuHitTest(candidate =>
        candidate.classList.contains(RENDERED_CLASS)
      );
      let found: IAttachment | undefined;
      if (node) {
        for (const attachment of attachments.values()) {
          if (attachment.widget.node.contains(node)) {
            found = attachment;
          }
        }
      }
      const widget = found?.widget ?? tracker.currentWidget;
      return (widget && attachments.get(widget)) ?? null;
    };

    /**
     * The same preview for the marks and the notes, which are offered only
     * while they are switched on. The copy is not one of them: it reads the
     * rendered view and writes nothing, so it stands whatever the setting
     * says (ACC-COPY-160).
     */
    const target = (): IAttachment | null => (current.notes ? preview() : null);

    /**
     * The preview to mark, for the commands that need a selection: the
     * target while its controller holds one. Null hides the menu entries and
     * disables the palette command.
     */
    const marking = (): IAttachment | null => {
      const attachment = target();
      return attachment && attachment.notes.selection ? attachment : null;
    };

    app.commands.addCommand(COMMANDS.mark, {
      label: args => colourLabel(colourOf(args.colour)),
      icon: args => MARK_ICONS[colourOf(args.colour)],
      describedBy: {
        args: {
          type: 'object',
          properties: { colour: { type: 'string', enum: MARK_COLOURS } }
        }
      },
      isVisible: () => marking() !== null,
      execute: async args => {
        await marking()?.notes.mark(colourOf(args.colour));
      }
    });

    app.commands.addCommand(COMMANDS.markSelection, {
      label: trans.__('Mark the selected passage'),
      icon: args => MARK_ICONS[colourOf(args.colour)],
      describedBy: {
        args: {
          type: 'object',
          properties: { colour: { type: 'string', enum: MARK_COLOURS } }
        }
      },
      isEnabled: () => marking() !== null,
      execute: async args => {
        await marking()?.notes.mark(colourOf(args.colour));
      }
    });

    app.commands.addCommand(COMMANDS.addNote, {
      label: trans.__('Add Comment'),
      icon: NOTE_ICON,
      describedBy: { args: { type: 'object', properties: {} } },
      isVisible: () => marking() !== null,
      execute: async () => {
        const attachment = marking();
        if (!attachment) {
          return;
        }
        // The Kindle model: the note is written on a mark, so a note on
        // unmarked text marks it first and opens the entry on the new mark.
        const id = await attachment.notes.mark(DEFAULT_COLOUR);
        if (id) {
          attachment.panel.selectMark(id, true);
        }
      }
    });

    // The handle is not a property of a document, so the command is offered
    // whether or not a preview is open (ACC-NOTES-179).
    // The settings arrive after the plugin starts, and the handle has no
    // store to write until they do, so the entry is greyed rather than
    // listed and dead (ACC-NOTES-179).
    app.commands.addCommand(COMMANDS.setHandle, {
      label: trans.__('Set note handle'),
      caption: trans.__('Set the handle your notes are signed with'),
      describedBy: { args: { type: 'object', properties: {} } },
      isEnabled: () => handle.ready,
      execute: () => handle.change()
    });

    // The mark's identifier is what an agent or a script is told to find the
    // mark by, so a row hands it over as text (ACC-NOTES-157).
    const rowUnderMenu = (): string | null =>
      app.contextMenuHitTest(node => node.classList.contains(ROW_CLASS))
        ?.dataset.mark ?? null;
    app.commands.addCommand(COMMANDS.copyMarkId, {
      label: trans.__('Copy mark ID'),
      describedBy: { args: { type: 'object', properties: {} } },
      isVisible: () => rowUnderMenu() !== null,
      execute: () => {
        const id = rowUnderMenu();
        if (id) {
          Clipboard.copyToSystem(id);
        }
      }
    });

    // The browser's own copy carries the theme's colours and this extension's
    // paint into the email written from it; this one carries the tags and the
    // words alone (ACC-COPY-160).
    app.commands.addCommand(COMMANDS.copyContent, {
      label: trans.__('Copy Content'),
      icon: COPY_ICON,
      describedBy: { args: { type: 'object', properties: {} } },
      isEnabled: () => preview() !== null,
      execute: () => {
        const attachment = preview();
        // Where the reader's selection is, read before anything disturbs it:
        // completeTyping below writes whole values into the typed nodes, which
        // moves every live range boundary to the front of its node and empties
        // the record with it (DEF-COPY-102).
        const held = attachment?.notes.selection ?? null;
        // A change still being typed in holds half a word in the view, and the
        // copy reads the view (ACC-COPY-160).
        attachment?.live.completeTyping();
        const root = attachment?.widget.node.querySelector<HTMLElement>(
          `.${RENDERED_CLASS}`
        );
        if (!root) {
          return;
        }
        // The reader's selection is what they asked for; the whole document is
        // the answer only when there is nothing in the selection it can copy
        // (DEF-COPY-99, DEF-COPY-104). The browser loses that selection in
        // ways the reader never sees - the palette's search field takes the
        // focus and empties it, the typing above rewrites the nodes under it -
        // and the recorded offsets outlive all of them, so they answer when
        // the live selection cannot (DEF-COPY-102, DEF-COPY-103).
        const recorded = held && renderedToDomRange(held, root);
        const chosen =
          selectedContent(root) ??
          (recorded ? contentOfRange(root, recorded) : null);
        const copied = copiedContent(chosen ?? root);
        const data = new MimeData();
        data.setData('text/html', copied.html);
        data.setData('text/plain', copied.text);
        Clipboard.copyToSystem(data);
      }
    });

    // The lab's context menu takes the place of the browser's, and with it the
    // browser's own Copy link address (ACC-COPY-163).
    //
    // The node the menu was opened over can leave the document before the
    // choice: a fade unwraps the paint on added text, and a mark's paint or a
    // typing run goes the same way (highlight.ts undecorate). The walk up from
    // a detached node reaches no link, so the link found while that node was
    // in the document answers for as long as the same node is out of it.
    let heldLink: { over: HTMLElement; link: HTMLAnchorElement | null } | null =
      null;
    const linkUnderMenu = (): HTMLAnchorElement | null => {
      // The walk hands the callback the node the menu was opened over first.
      const walked: HTMLElement[] = [];
      const found =
        (app.contextMenuHitTest(node => {
          walked.push(node);
          return (
            node instanceof HTMLAnchorElement && !!node.getAttribute('href')
          );
        }) as HTMLAnchorElement | undefined) ?? null;
      const over = walked[0];
      if (!over) {
        return null;
      }
      if (!over.isConnected && heldLink?.over === over) {
        return heldLink.link;
      }
      heldLink = { over, link: found };
      return found;
    };
    app.commands.addCommand(COMMANDS.copyLinkAddress, {
      label: trans.__('Copy link address'),
      icon: LINK_ICON,
      describedBy: { args: { type: 'object', properties: {} } },
      isVisible: () => linkUnderMenu() !== null,
      execute: () => {
        const link = linkUnderMenu();
        const attachment = preview();
        if (link && attachment) {
          Clipboard.copyToSystem(
            linkAddress(link, attachment.widget.context.localPath)
          );
        }
      }
    });

    // The browser's Copy image goes with its menu too (ACC-COPY-198). A picture
    // holds no other node, so the menu is opened over the picture itself, and
    // a picture a render has taken out of the document still holds its pixels.
    const imageUnderMenu = (): HTMLImageElement | null =>
      (app.contextMenuHitTest(node => node instanceof HTMLImageElement) as
        HTMLImageElement | undefined) ?? null;
    app.commands.addCommand(COMMANDS.copyImage, {
      label: trans.__('Copy image'),
      icon: IMAGE_ICON,
      describedBy: { args: { type: 'object', properties: {} } },
      isVisible: () => {
        const image = imageUnderMenu();
        // A page served over plain http from another host has no clipboard to
        // write a picture to, and the entry would do nothing (DEF-COPY-169).
        return (
          !!image &&
          copiesAsImage(image) &&
          !!navigator.clipboard &&
          typeof ClipboardItem !== 'undefined'
        );
      },
      execute: async () => {
        const image = imageUnderMenu();
        if (image && copiesAsImage(image)) {
          // The PNG is handed over while it is still being drawn, so the write
          // starts inside the click that chose the entry.
          await navigator.clipboard.write([
            new ClipboardItem({ 'image/png': imageAsPng(image) })
          ]);
        }
      }
    });

    app.commands.addCommand(COMMANDS.panel, {
      label: args => {
        const state = args.state as PanelState;
        return state === 'hidden' && target()?.panel.state === 'minimap'
          ? HIDE_MINIMAP_LABEL
          : PANEL_LABELS[state];
      },
      icon: args => PANEL_ICONS[args.state as PanelState],
      describedBy: {
        args: {
          type: 'object',
          properties: { state: { type: 'string', enum: PANEL_ORDER } }
        }
      },
      isVisible: args => {
        const attachment = target();
        return !!attachment && attachment.panel.state !== args.state;
      },
      execute: async args => {
        await target()?.notes.setPanelState(args.state as PanelState);
      }
    });

    // The menu hides the marking entries without a selection; the palette
    // must list the command to be found, so it greys it instead.
    palette?.addItem({
      command: COMMANDS.markSelection,
      category: trans.__('Markdown Viewer')
    });
    palette?.addItem({
      command: COMMANDS.copyContent,
      category: trans.__('Markdown Viewer')
    });
    // The panel has no toolbar item, so the palette is the route to it that
    // the keyboard reaches without the context menu; listed while a preview
    // is the target, since the command's visibility rules the palette too.
    palette?.addItem({
      command: COMMANDS.panel,
      args: { state: 'expanded' },
      category: trans.__('Markdown Viewer')
    });
    // The handle belongs to the reader, not to a document, so the palette is
    // its only listing (ACC-NOTES-179).
    palette?.addItem({
      command: COMMANDS.setHandle,
      category: trans.__('Markdown Viewer')
    });

    // Marking needs a selection, so its entry leads: one Mark entry opening
    // the six colours, so the menu is not six entries long before the
    // reader reaches the rest. The panel entries follow and are offered with
    // or without a selection.
    const markMenu = new Menu({ commands: app.commands });
    markMenu.title.label = trans.__('Mark');
    markMenu.title.icon = MARK_MENU_ICON;
    for (const colour of MARK_COLOURS) {
      markMenu.addItem({ command: COMMANDS.mark, args: { colour } });
    }
    app.contextMenu.addItem({
      type: 'submenu',
      submenu: markMenu,
      selector: MARKING_SELECTOR,
      rank: 10
    });
    app.contextMenu.addItem({
      command: COMMANDS.addNote,
      selector: CONTEXT_SELECTOR,
      rank: 20
    });
    app.contextMenu.addItem({
      command: COMMANDS.copyContent,
      selector: CONTEXT_SELECTOR,
      rank: 25
    });
    app.contextMenu.addItem({
      command: COMMANDS.copyLinkAddress,
      selector: LINK_SELECTOR,
      rank: 26
    });
    app.contextMenu.addItem({
      command: COMMANDS.copyImage,
      selector: IMAGE_SELECTOR,
      rank: 27
    });
    PANEL_ORDER.forEach((state, index) => {
      app.contextMenu.addItem({
        command: COMMANDS.panel,
        args: { state },
        selector: CONTEXT_SELECTOR,
        rank: 30 + index
      });
    });
    app.contextMenu.addItem({
      command: COMMANDS.copyMarkId,
      selector: ROW_SELECTOR,
      rank: 40
    });

    if (settingRegistry) {
      settingRegistry
        .load(PLUGIN_ID)
        .then(settings => {
          const apply = () => {
            current = readSettings(settings.composite as SettingValues, server);
            for (const attachment of attachments.values()) {
              attachment.live.updateSettings(current);
              // The notes controller reports the change, which is what puts
              // the panel into the state the new settings ask for.
              attachment.notes.updateSettings(current);
            }
          };
          handle.settings = settings;
          // The entry was greyed while there was no store to write; the
          // palette repaints it from this.
          app.commands.notifyCommandChanged(COMMANDS.setHandle);
          apply();
          settings.changed.connect(apply);
        })
        .catch(reason => {
          console.error(
            `Failed to load settings for ${PLUGIN_ID}, using defaults.`,
            reason
          );
        });
    }
  }
};

export default plugin;
