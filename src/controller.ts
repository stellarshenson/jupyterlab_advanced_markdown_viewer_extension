/**
 * Per-document coordination of watching, decorating and signalling.
 *
 * One controller is attached to each open Markdown preview. It owns the file
 * watcher, remembers the text of the previous render so the next one can be
 * compared against it, keeps the reader's place and the preview's images
 * across a render, and marks the document tab when something arrives.
 */

import { DocumentRegistry } from '@jupyterlab/docregistry';
import { MarkdownDocument } from '@jupyterlab/markdownviewer';
import { Contents } from '@jupyterlab/services';
import { IDisposable } from '@lumino/disposable';
import { Message, MessageLoop } from '@lumino/messaging';
import { ISignal, Signal } from '@lumino/signaling';
import { Title, Widget } from '@lumino/widgets';

import { ChangeAnimator, FADE_IN_MS } from './animate';
import { ChangeChannel } from './channel';
import {
  changeRanges,
  diffWords,
  mapOffsets,
  MAX_LCS_TOKENS,
  tokenize
} from './diff';
import {
  captureText,
  decorate,
  hasVisibleChange,
  ITextSnapshot,
  undecorate
} from './highlight';
import {
  applyFormat,
  FORMAT_DEFAULTS,
  IFormatSettings,
  keepPlace,
  markFigures,
  placeAt
} from './format';
import { ImageReuse } from './imagereuse';
import {
  FOREIGN_SCROLL_GUARD_ATTRIBUTE,
  IAnchor,
  IPlaceRenderer,
  measure,
  ReadingPlace
} from './place';
import { BlockedReason, FileWatcher } from './watcher';

/**
 * Class marking a tab whose document received an external change.
 */
export const TAB_UPDATED_CLASS = 'jp-AdvancedMd-tabUpdated';

/**
 * Class marking a tab holding unsaved edits that blocked an external change.
 */
export const TAB_BLOCKED_CLASS = 'jp-AdvancedMd-tabBlocked';

/**
 * Class marking a tab whose file is gone from disk.
 *
 * A removed file and a change held behind unsaved edits both leave the view
 * behind the disk, but they ask the reader for opposite things: restore or
 * close the file, against save or revert the document. They therefore carry
 * different markers.
 */
export const TAB_MISSING_CLASS = 'jp-AdvancedMd-tabMissing';

/**
 * Class marking a tab whose document is receiving changes right now.
 *
 * Set on every applied change and cleared after a quiet period, so the tab
 * says a writer is at work and settles when it stops. How fast the marker
 * turns meanwhile is set by the frame class.
 */
export const TAB_ACTIVE_CLASS = 'jp-AdvancedMd-tabActive';

/**
 * Class marking a tab whose change the reader has not looked at: it arrived
 * while the tab was behind another, and has stopped arriving (ACC-CUE-201).
 * The marker stands there as the unread marker, which the stylesheet draws
 * as a dot in the theme brand colour, until the tab is brought to the front.
 */
export const TAB_UNREAD_CLASS = 'jp-AdvancedMd-tabUnread';

/**
 * Prefix of the class that sets how fast the updated marker turns while
 * changes arrive (ACC-CUE-200). The class names how long each of the two
 * frames shows, in milliseconds: jp-AdvancedMd-tabFrame750, -500 or -250.
 * The slowest frame is the stylesheet's own and needs no class.
 */
export const TAB_FRAME_CLASS_PREFIX = 'jp-AdvancedMd-tabFrame';

/** The slowest frame of the updated marker, in milliseconds. */
const SLOWEST_FRAME_MS = 1000;

/** The fastest frame of the updated marker, in milliseconds. */
const FASTEST_FRAME_MS = 250;

/** The step between frame lengths, one for each frame class. */
const FRAME_STEP_MS = 250;

/** How many of the latest changes of a burst the marker speed is taken from. */
const RATE_CHANGES = 5;

/**
 * How long each frame of the updated marker shows, from the times of the
 * latest changes of a burst: the mean gap between them, rounded to a quarter
 * second and held between the fastest and the slowest frame. A single change
 * has no gap and turns at the slowest.
 */
export function frameFor(arrivals: number[]): number {
  if (arrivals.length < 2) {
    return SLOWEST_FRAME_MS;
  }
  const gap =
    (arrivals[arrivals.length - 1] - arrivals[0]) / (arrivals.length - 1);
  const rounded = Math.round(gap / FRAME_STEP_MS) * FRAME_STEP_MS;
  return Math.min(SLOWEST_FRAME_MS, Math.max(FASTEST_FRAME_MS, rounded));
}

/** Whether a title class is one that only exists while changes arrive. */
function isArrivalClass(name: string): boolean {
  return name === TAB_ACTIVE_CLASS || name.startsWith(TAB_FRAME_CLASS_PREFIX);
}

/**
 * Tooltip for each marker, so the tab says in words which state it shows.
 */
const TAB_CAPTIONS: { [className: string]: string | undefined } = {
  [TAB_UPDATED_CLASS]:
    'The file changed on disk and the preview shows the new content; added and removed text is highlighted.',
  [TAB_BLOCKED_CLASS]:
    'A change on disk is held back by unsaved edits in this document. To take the change, choose Reload Markdown File from Disk in the File menu; a save keeps your version and drops the change.',
  [TAB_MISSING_CLASS]:
    'The file is gone from disk or cannot be read. This view keeps the last content that was read.'
};

/**
 * Tooltip of the unread marker: the highlight on the changed text has gone
 * by then, so the words say when the file changed (ACC-CUE-202).
 */
const UNREAD_CAPTION =
  'The file changed on disk while this tab was behind another. The preview shows the new content.';

/**
 * Tooltip of the blocked marker when it reports a conflict: the change was
 * merged around the unsaved edits and dropped where it touched them.
 */
const CONFLICT_CAPTION =
  'The file changed where, or right beside where, this document holds unsaved edits. Your text is kept there and that part of the change is not shown. A save keeps your version and drops that part from the file; to take the whole file, choose Reload Markdown File from Disk in the File menu, which drops all your unsaved edits.';

/**
 * Quiet period before an active tab settles to its static marker.
 *
 * Changes arrive as file events, within a fraction of a second of the write,
 * so how long the tab keeps animating after the last one is a fixed period
 * and not derived from the fallback interval.
 *
 * Exported so the tests measure the periods the code uses rather than restate
 * them, which would hide a change to this value instead of reporting it.
 */
export const QUIET_MS = 3000;

/**
 * How opaque the two change highlights are, low being the faintest.
 */
export type HighlightVisibility = 'low' | 'medium' | 'high';

/**
 * The choices the highlight visibility server option accepts, faintest
 * first. The plugin refuses any other value and the default stands in.
 */
export const HIGHLIGHT_VISIBILITIES: HighlightVisibility[] = [
  'low',
  'medium',
  'high'
];

/**
 * Attribute the visibility choice is written on, on the document widget node.
 *
 * The stylesheet keys the two highlight colour variables off it, so a new
 * value recolours what is already on screen: the decorations are inside the
 * node and take it on the next style pass, with nothing rebuilt and no
 * render. It is never written on the render root, whose
 * attributes and direct children sibling extensions read.
 */
export const VISIBILITY_ATTRIBUTE = 'data-jp-advancedmd-visibility';

/**
 * Settings the extension reads.
 *
 * Eight are this controller's own. The last two belong to the notes
 * controller, which is created beside this one and handed the same object, so
 * the extension has one settings shape for the four user settings and the
 * seven server options alike. The 24 formatting settings are written on the
 * document widget node by this controller too.
 */
export interface ILiveViewSettings extends IFormatSettings {
  enabled: boolean;
  pollInterval: number;
  fadeDuration: number;
  animation: boolean;
  animationSpeed: number;
  animationJitter: number;
  highlight: boolean;
  highlightVisibility: HighlightVisibility;
  tabCue: boolean;
  notes: boolean;
  author: string;
}

/**
 * The values used when neither the settings registry nor the server
 * configuration has anything to say.
 */
export const DEFAULT_SETTINGS: ILiveViewSettings = {
  ...FORMAT_DEFAULTS,
  enabled: true,
  pollInterval: 10,
  fadeDuration: 5000,
  animation: true,
  animationSpeed: 75,
  animationJitter: 0.25,
  highlight: true,
  highlightVisibility: 'medium',
  tabCue: true,
  notes: true,
  author: ''
};

/**
 * Options for {@link LiveViewController}.
 */
export interface ILiveViewControllerOptions {
  widget: MarkdownDocument;
  contents: Contents.IManager;
  channel: ChangeChannel;
  settings: ILiveViewSettings;
}

/**
 * Keeps one open Markdown preview current with its file.
 */
export class LiveViewController implements IDisposable {
  constructor(options: ILiveViewControllerOptions) {
    this._widget = options.widget;
    this._settings = options.settings;
    this._animator.jitter = options.settings.animationJitter;

    this._watcher = new FileWatcher({
      // A Markdown preview is built by the text model factory, so its model is
      // always a code model and its shared model always a shared file.
      context: options.widget
        .context as DocumentRegistry.IContext<DocumentRegistry.ICodeModel>,
      contents: options.contents,
      channel: options.channel,
      enabled: options.settings.enabled
    });
    this._watcher.applied.connect(this._onApplied, this);
    this._watcher.blocked.connect(this._onBlocked, this);
    this._watcher.unblocked.connect(this._onUnblocked, this);

    // Both run whether or not live updates are on: typing in the same file
    // re-renders the preview too.
    const renderer = this._widget.content.renderer as unknown as IPlaceRenderer;
    this._place = new ReadingPlace({
      widgetNode: this._widget.node,
      renderer,
      busy: img => this._images.busy(img)
    });
    this._images = new ImageReuse({
      host: renderer.node,
      stat: paths => options.channel.stat(paths),
      listener: this._place
    });

    this._widget.content.rendered.connect(this._onRendered, this);
    this._widget.disposed.connect(this._onWidgetDisposed, this);
    this._widget.title.changed.connect(this._onTitleChanged, this);

    this._applyVisibility();
    applyFormat(this._widget.node, this._settings);

    const node = this._widget.node;
    node.addEventListener('pointerdown', this._onAttention, true);
    node.addEventListener('keydown', this._onAttention, true);
    node.addEventListener('wheel', this._onAttention, true);
    MessageLoop.installMessageHook(this._widget, this._onMessage);
  }

  get isDisposed(): boolean {
    return this._disposed;
  }

  /**
   * The document this controller is attached to.
   */
  get widget(): MarkdownDocument {
    return this._widget;
  }

  /**
   * Emitted when the decorations of a change are complete: the fade has run,
   * the decoration markup is out and the rendered DOM is again exactly what
   * the renderer produced.
   *
   * Anything else reading the rendered text waits for this. A decoration
   * holds the text it wraps out of the text capture while it is on screen,
   * and the change animation replaces text nodes as it types, so a passage
   * inside a change can only be found once both are over.
   */
  get settled(): ISignal<this, void> {
    return this._settled;
  }

  /**
   * Read the file now and apply whatever changed on disk.
   *
   * The notes controller calls this before every marker write, so a change
   * already written by another process is in the document before the save
   * that follows and the save cannot report the file as changed. With live
   * updates turned off the watcher reads nothing here, as on every other
   * entrance.
   */
  async refresh(): Promise<void> {
    await this._watcher.refresh();
  }

  /**
   * Put a change that is still being typed in at its end at once. Copy Content
   * reads the rendered view, and the view holds half a word while the
   * animation runs (ACC-COPY-160).
   */
  completeTyping(): void {
    this._animator.finish();
  }

  /**
   * Apply changed settings without reopening the document.
   */
  updateSettings(settings: ILiveViewSettings): void {
    const speedChanged =
      settings.animationSpeed !== this._settings.animationSpeed ||
      settings.animationJitter !== this._settings.animationJitter ||
      settings.animation !== this._settings.animation;
    this._settings = settings;
    this._watcher.enabled = settings.enabled;
    if (!settings.enabled || !settings.highlight) {
      this._endFade();
    }
    if (speedChanged) {
      this._applySpeed();
    }
    // Written on every settings change: the attribute is what the stylesheet
    // reads, so the highlights already on screen take the new strength on the
    // next style pass without being rebuilt.
    this._applyVisibility();
    // Every open preview takes the formatting at once, with the block at the
    // top of the view kept there (ACC-FORMAT-228, ACC-FORMAT-229). A hidden
    // preview has no layout to measure, so the place captured before it was
    // hidden is put back when it is shown again.
    if (
      !keepPlace(this._root, () => applyFormat(this._widget.node, settings))
    ) {
      this._placePending = true;
    }
    if (!settings.enabled || !settings.tabCue) {
      this._setTabState(null);
    }
  }

  dispose(): void {
    if (this._disposed) {
      return;
    }
    this._disposed = true;
    if (this._quietTimer !== null) {
      window.clearTimeout(this._quietTimer);
      this._quietTimer = null;
    }
    if (this._cueTimer !== null) {
      window.clearTimeout(this._cueTimer);
      this._cueTimer = null;
    }
    const node = this._widget.node;
    node.removeEventListener('pointerdown', this._onAttention, true);
    node.removeEventListener('keydown', this._onAttention, true);
    node.removeEventListener('wheel', this._onAttention, true);
    MessageLoop.removeMessageHook(this._widget, this._onMessage);
    this._images.dispose();
    this._place.dispose();
    this._clearDecorations();
    this._setTabState(null);
    this._watcher.dispose();
    Signal.clearData(this);
  }

  /**
   * The element the renderer writes into, which is also the scrolling element.
   */
  private get _root(): HTMLElement | null {
    return this._widget.node.querySelector('.jp-RenderedMarkdown');
  }

  private _onWidgetDisposed(): void {
    this.dispose();
  }

  /**
   * The reader acted on the document, so an updated marker has done its job.
   */
  private _onAttention = (): void => {
    this._clearUpdatedCue();
  };

  /**
   * Watch the widget's own messages for the ones the dock panel sends when
   * the tab leaves and returns to the front. before-hide arrives before the
   * display switch, so the place can still be measured there. Every message
   * goes on to the widget.
   */
  private _onMessage = (_: unknown, msg: Message): boolean => {
    if (msg.type === 'before-hide') {
      const root = this._root;
      this._hiddenPlace = root ? measure(root) : null;
    } else if (msg.type === 'after-show') {
      this._onShown();
    }
    return true;
  };

  /**
   * The tab came to the front. A marker left on it while it was behind has
   * waited for the reader, who has now selected the tab: it goes a fade
   * duration from now, and no click in the document is needed (ACC-CUE-29).
   * While changes still arrive, the period the last one set ends later than
   * that, and it stands. An unread marker becomes the half circle at once,
   * because the tab is no longer one the reader has not opened
   * (ACC-CUE-201).
   */
  private _onShown(): void {
    // A formatting change made while the tab was behind could not keep the
    // place: put the block captured before the hide back where it was, unless
    // the switch-tab scrolling fix owns the position (ACC-COMPAT-42).
    const root = this._root;
    if (
      this._placePending &&
      root &&
      this._hiddenPlace &&
      !this._widget.node.hasAttribute(FOREIGN_SCROLL_GUARD_ATTRIBUTE)
    ) {
      placeAt(root, this._hiddenPlace);
      this._placePending = false;
      this._hiddenPlace = null;
    }
    // Opening the tab is looking at it.
    this._unseen = false;
    if (this._quietTimer === null && this._hasTabClass(TAB_UPDATED_CLASS)) {
      const title = this._widget.title;
      title.className = title.className
        .split(/\s+/)
        .filter(name => name !== TAB_UNREAD_CLASS)
        .join(' ');
      this._resetCueTimer(this._settings.fadeDuration);
    }
  }

  private _onApplied(): void {
    if (!this._settings.enabled) {
      return;
    }
    this._pending = true;
    // The viewer re-renders on its own only once its render timeout has run,
    // a second by default; asking for the render now is what puts the change
    // on screen within half a second of the write. The viewer's own render
    // follows later and is taken as a re-render of the same text.
    this._widget.content.update();
    if (this._settings.tabCue) {
      if (!this._widget.isVisible) {
        this._unseen = true;
      }
      this._arrivals = [...this._arrivals, Date.now()].slice(-RATE_CHANGES);
      this._setTabState(TAB_UPDATED_CLASS, frameFor(this._arrivals));
      this._resetQuietTimer();
      this._resetCueTimer();
    }
  }

  /**
   * Take the updated marker back a fade duration after the tab has settled,
   * unless its change arrived while the tab was behind another and the
   * reader has not brought the tab to the front since.
   *
   * A reader looking at the document has seen the change by the time its
   * highlight has gone, so the marker has done its work, whichever tab is in
   * front when the period ends. A change that arrived while the tab was
   * behind another keeps its marker, as the unread marker of a change nobody
   * has looked at, until the reader brings the tab to the front, which is
   * what the marker is for.
   *
   * The period is measured from the end of the quiet period rather than from
   * the change, so the settled marker always has a window to be seen in.
   * Both timers are armed on the same change, and a fade duration set to the
   * quiet period (3000 ms; the two were equal at the defaults of 1.0.5)
   * would, with a period measured from the change, take the marker away in
   * the tick the tab settled, and the still marker ACC-CUE-71 asks for would
   * never appear.
   *
   * @param delay - how long from now, the full period after a change and a
   *   fade duration after the tab comes to the front
   */
  private _resetCueTimer(delay = QUIET_MS + this._settings.fadeDuration): void {
    if (this._cueTimer !== null) {
      window.clearTimeout(this._cueTimer);
    }
    this._cueTimer = window.setTimeout(() => {
      this._cueTimer = null;
      // A change the reader watched, or a tab the reader has opened since,
      // needs no marker any more, whichever tab is in front now.
      if (this._widget.isVisible || !this._unseen) {
        this._clearUpdatedCue();
      }
    }, delay);
  }

  /**
   * Keep the tab animating while changes keep arriving, and settle it once
   * they stop.
   */
  private _resetQuietTimer(): void {
    if (this._quietTimer !== null) {
      window.clearTimeout(this._quietTimer);
    }
    this._quietTimer = window.setTimeout(() => {
      this._quietTimer = null;
      this._arrivals = [];
      this._setActive(false);
      this._markUnread();
    }, QUIET_MS);
  }

  /**
   * Say on the tab that nobody has looked at the change: it arrived while
   * the tab was behind another, and its arrival has ended there
   * (ACC-CUE-201). A change the reader watched and a tab in front are left
   * as they are.
   */
  private _markUnread(): void {
    if (
      !this._unseen ||
      this._widget.isVisible ||
      !this._hasTabClass(TAB_UPDATED_CLASS)
    ) {
      return;
    }
    const title = this._widget.title;
    title.className = `${title.className} ${TAB_UNREAD_CLASS}`;
    this._setCaption(UNREAD_CAPTION);
  }

  /**
   * A change was found and not applied, or not all of it: held behind
   * unsaved edits with no shadow to merge over, dropped where it touched
   * them, or the file is gone from disk. Either way the marker says the
   * preview is behind the file, and which marker with which words says what
   * the reader has to do about it.
   */
  private _onBlocked(_: unknown, reason: BlockedReason): void {
    if (!this._settings.enabled || !this._settings.tabCue) {
      return;
    }
    if (reason === 'missing') {
      this._setTabState(TAB_MISSING_CLASS);
      return;
    }
    this._setTabState(TAB_BLOCKED_CLASS);
    if (reason === 'conflict') {
      this._setCaption(CONFLICT_CAPTION);
    }
  }

  /**
   * The change the blocked marker reported is no longer waiting on disk.
   */
  private _onUnblocked(): void {
    if (this._isBlocked()) {
      this._setTabState(null);
    }
  }

  /**
   * A render finished. Compare it against the previous one and decorate the
   * difference.
   */
  private _onRendered(): void {
    if (this._disposed) {
      return;
    }
    const root = this._root;
    if (!root) {
      return;
    }
    // Before any decoration wraps a picture of this render (ACC-FORMAT-249).
    markFigures(root);
    // Every render detaches the text nodes the animator was writing to. The
    // runs are kept only for the decorations this render creates, which
    // continue them, and are forgotten when it creates none.
    this._animator.stop();

    const snapshot: ITextSnapshot = captureText(root);
    const previous = this._previousText;
    const last = this._lastRendered;
    this._lastRendered = snapshot.text;

    // A render of the text already on screen while decorations are showing,
    // the viewer's own render after an applied change or another extension's
    // re-render, only replaced the DOM: the same decorations are made again
    // and the runs continue, without the fade starting over.
    const redo =
      !this._pending && this._fadeTimer !== null && snapshot.text === last;
    const shouldDecorate =
      (this._pending || redo) &&
      this._settings.enabled &&
      this._settings.highlight &&
      previous !== null &&
      previous !== snapshot.text;
    this._pending = false;

    let decorated = false;
    if (shouldDecorate) {
      const ranges = changeRanges(diffWords(previous as string, snapshot.text));
      if (hasVisibleChange(ranges)) {
        decorated = true;
        // The renderer replaced the DOM, so decorations are always created
        // anew. While a fade is pending, only what this render changed fades
        // in; text tinted by an earlier render of the same fade keeps its
        // tint without flashing.
        const freshOps =
          this._fadeTimer !== null && last !== null
            ? diffWords(last, snapshot.text)
            : null;
        const fresh = freshOps ? changeRanges(freshOps) : undefined;
        const offsets = freshOps ? mapOffsets(freshOps) : undefined;
        // A changed middle past the diff's token bound is aligned line by
        // line, and arrives as one removal and one addition, with the
        // unchanged text inside the addition, only where no line survives or
        // the lines themselves pass the line bound (DEF-HILITE-88). Typing
        // that would take text the reader had away and bring it back, so
        // such a change lands at once, tinted as without animation. The diff
        // this render made decides: what an earlier coarse write of the same
        // fade showed stays complete anyway, and a small write after it is
        // typed.
        const scope = fresh ?? ranges;
        const past = (text: string) => tokenize(text).length > MAX_LCS_TOKENS;
        const coarse =
          scope.added.some(range =>
            past(snapshot.text.slice(range.start, range.end))
          ) || scope.removed.some(removal => past(removal.text));
        const speed = coarse ? 0 : this._speed();
        // While a fade is pending and this render animates, the ghosts are
        // what this render removed and what is still on its way out, so a
        // ghost already taken out never comes back. Otherwise every removal
        // against the held baseline is shown, as without animation.
        const ghosts =
          freshOps && offsets && speed > 0
            ? this._animator.ghosts(freshOps, offsets)
            : undefined;
        if (redo) {
          // The elements the last render made are detached already, and the
          // fade timer they were given stands.
          undecorate(this._decorations);
        } else {
          this._clearDecorations();
        }
        this._decorations = decorate(
          root,
          snapshot,
          ranges,
          this._settings.fadeDuration,
          fresh,
          this._animator.carried(),
          ghosts
        );
        const animationMs = this._animator.start(
          this._decorations,
          speed,
          offsets
        );
        if (redo) {
          // The stylesheet places the drain from the element's own creation,
          // and this render built its elements again in the middle of a fade
          // the first render timed. Each one is given the life it has left,
          // less the time its typing holds the fade-out paused, so the colour
          // still drains over the last part of the life rather than being cut
          // off part-way through by the decorations being taken out.
          const life = Math.max(0, this._fadeEndsAt - Date.now() - animationMs);
          for (const element of this._decorations) {
            element.style.setProperty(
              '--jp-AdvancedMd-fade-duration',
              `${life}ms`
            );
          }
        } else {
          this._scheduleFade(animationMs);
        }
      }
    }
    if (!decorated) {
      this._animator.clear();
    }

    // While a fade is pending the baseline is held, so a change arriving
    // before the previous one has faded is highlighted together with it
    // rather than replacing it. Tested after decorating, so the timer this
    // render started counts. The baseline advances when the fade completes.
    if (this._fadeTimer === null) {
      this._previousText = snapshot.text;
    }
  }

  /**
   * Put the visibility choice on the document widget node, where the
   * stylesheet reads it.
   */
  private _applyVisibility(): void {
    this._widget.node.setAttribute(
      VISIBILITY_ATTRIBUTE,
      this._settings.highlightVisibility
    );
  }

  /**
   * The animation speed in force: the setting, and nothing else.
   *
   * The operating system's reduced-motion preference is deliberately not read
   * here (DEF-CUE-68). A Windows host reports it to every page whenever its
   * own animation switch is off, which readers turn off for performance, and
   * that is not a request for this extension to stop saying what changed. The
   * switches that stop the motion are this extension's own: animation off, or
   * a speed of 0.
   */
  private _speed(): number {
    return this._settings.animation ? this._settings.animationSpeed : 0;
  }

  /**
   * The speed in force changed: the runs in progress take it on their next
   * frame, and the fade waits for the time they still need.
   */
  private _applySpeed = (): void => {
    this._animator.speed = this._speed();
    this._animator.jitter = this._settings.animationJitter;
    if (this._fadeTimer !== null) {
      this._scheduleFade(this._animator.remainingMs());
    }
  };

  /**
   * Take the decoration markup back out once the fade has run, so the DOM
   * returns to exactly what the renderer produced.
   *
   * The fade runs after the longest typing or deletion is over, so the
   * baseline is held until the last decoration is complete.
   *
   * @param animationMs - how long the change animation still needs
   */
  private _scheduleFade(animationMs = 0): void {
    if (this._fadeTimer !== null) {
      window.clearTimeout(this._fadeTimer);
    }
    const life = animationMs + this._settings.fadeDuration + FADE_IN_MS;
    // When the decorations go, which is what a re-render of the same text
    // aligns its drain against.
    this._fadeEndsAt = Date.now() + life;
    this._fadeTimer = window.setTimeout(() => this._endFade(), life);
  }

  /**
   * A fade is over, early or on time: the decorations go and the baseline
   * advances to what is on screen, so the next change is diffed alone.
   */
  private _endFade(): void {
    this._clearDecorations();
    this._animator.clear();
    const root = this._root;
    if (root) {
      this._previousText = captureText(root).text;
    }
    this._settled.emit();
  }

  /**
   * Take the decorations out, and the fade timer with them; a timer without
   * decorations would hold the baseline for nothing.
   */
  private _clearDecorations(): void {
    if (this._fadeTimer !== null) {
      window.clearTimeout(this._fadeTimer);
      this._fadeTimer = null;
    }
    // Typed text is completed before the decorations are unwrapped, so the
    // document that comes back is the whole one.
    this._animator.stop();
    if (!this._decorations.length) {
      return;
    }
    undecorate(this._decorations);
    this._decorations = [];
  }

  /**
   * Clear the updated marker. A blocked marker stays: the change it reports
   * is still on disk, whatever the reader did.
   */
  private _clearUpdatedCue(): void {
    if (!this._isBlocked()) {
      this._setTabState(null);
    }
  }

  /**
   * Whether the tab carries either of the markers the reader has to act on.
   */
  private _isBlocked(): boolean {
    return (
      this._hasTabClass(TAB_BLOCKED_CLASS) ||
      this._hasTabClass(TAB_MISSING_CLASS)
    );
  }

  private _hasTabClass(name: string): boolean {
    return (this._widget.title.className ?? '').split(/\s+/).includes(name);
  }

  /**
   * Set or clear the marker on the document tab.
   *
   * Written through the widget title so tab styling from other extensions
   * reconciles rather than being overwritten.
   *
   * @param state - the marker class, or null to clear every marker
   * @param frame - while changes arrive, how long each frame of the marker
   *   shows in milliseconds; null when none are arriving
   */
  private _setTabState(
    state: string | null,
    frame: number | null = null
  ): void {
    const title = this._widget.title;
    const classes = (title.className ?? '')
      .split(/\s+/)
      .filter(
        name =>
          name &&
          name !== TAB_UPDATED_CLASS &&
          name !== TAB_BLOCKED_CLASS &&
          name !== TAB_MISSING_CLASS &&
          name !== TAB_UNREAD_CLASS &&
          !isArrivalClass(name)
      );
    this._setCaption(state ? TAB_CAPTIONS[state] : undefined);
    if (state !== TAB_UPDATED_CLASS) {
      this._unseen = false;
    }
    if (state) {
      classes.push(state);
      if (frame !== null) {
        classes.push(TAB_ACTIVE_CLASS);
        if (frame < SLOWEST_FRAME_MS) {
          classes.push(`${TAB_FRAME_CLASS_PREFIX}${frame}`);
        }
      }
    }
    const next = classes.join(' ');
    if (next !== title.className) {
      title.className = next;
    }
    if (!state && this._quietTimer !== null) {
      window.clearTimeout(this._quietTimer);
      this._quietTimer = null;
      this._arrivals = [];
    }
  }

  /**
   * Put a state's tooltip on the tab, or take it back off.
   *
   * The state's words go first and the document's own caption follows,
   * because other extensions read that caption from the tab: the colourful
   * tab sibling finds a file tab by the Path line of its tooltip. The
   * caption the tab carried before the first marker is kept, so a tab that
   * stops being blocked says again whatever the document gave it.
   *
   * @param text - the tooltip, or undefined for the state having no tooltip
   */
  private _setCaption(text: string | undefined): void {
    const title = this._widget.title;
    this._stateCaption = text ?? null;
    if (text === undefined) {
      if (this._documentCaption !== null) {
        title.caption = this._documentCaption;
        this._documentCaption = null;
      }
      return;
    }
    if (this._documentCaption === null) {
      this._documentCaption = title.caption;
    }
    title.caption = this._composedCaption();
  }

  /** The state's words over the document's own caption. */
  private _composedCaption(): string {
    const text = this._stateCaption ?? '';
    const document = this._documentCaption;
    return document ? `${text}\n\n${document}` : text;
  }

  /**
   * Keep a state's tooltip on the tab while the document manager rewrites
   * the caption underneath it.
   *
   * An applied change moves the Context's record of the file, and the
   * document manager answers the file-changed signal with a fresh caption a
   * moment later, once it has listed the checkpoints. The fresh caption is
   * kept, to be given back and to stand under the state's words meanwhile.
   */
  private _onTitleChanged(title: Title<Widget>): void {
    if (
      this._stateCaption === null ||
      title.caption === this._composedCaption()
    ) {
      return;
    }
    this._documentCaption = title.caption;
    title.caption = this._composedCaption();
  }

  /**
   * Start or stop the tab animation without touching the marker itself.
   */
  private _setActive(active: boolean): void {
    const title = this._widget.title;
    const classes = (title.className ?? '')
      .split(/\s+/)
      .filter(name => name && !isArrivalClass(name));
    if (active && classes.includes(TAB_UPDATED_CLASS)) {
      classes.push(TAB_ACTIVE_CLASS);
    }
    const next = classes.join(' ');
    if (next !== title.className) {
      title.className = next;
    }
  }

  private _widget: MarkdownDocument;
  private _watcher: FileWatcher;
  private _settings: ILiveViewSettings;
  private _previousText: string | null = null;
  private _lastRendered: string | null = null;
  private _decorations: HTMLElement[] = [];
  private _animator = new ChangeAnimator();
  private _pending = false;
  private _disposed = false;
  private _fadeTimer: number | null = null;
  private _fadeEndsAt = 0;
  private _quietTimer: number | null = null;
  private _arrivals: number[] = [];
  // Whether a change arrived while the tab was behind another and the reader
  // has not opened the tab since.
  private _unseen = false;
  // The place the preview had before it was hidden, and whether a formatting
  // change made while it was hidden needs that place put back on show.
  private _hiddenPlace: IAnchor | null = null;
  private _placePending = false;
  private _cueTimer: number | null = null;
  private _documentCaption: string | null = null;
  private _stateCaption: string | null = null;
  private _images: ImageReuse;
  private _place: ReadingPlace;
  private _settled = new Signal<this, void>(this);
}
