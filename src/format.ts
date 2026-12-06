/**
 * Markdown formatting settings: the layout and typography of the rendered
 * preview (ACC-FORMAT-221 to ACC-FORMAT-259).
 *
 * Each setting is written on the document widget node, which every element of
 * the preview is inside: a choice as a data-jp-advancedmd-* attribute, a number
 * as a --jp-AdvancedMd-* custom property, and the heading settings as the
 * core variables the core rules already read. The rules in
 * style/base.css select through .jp-MarkdownViewer .jp-RenderedMarkdown, so a
 * setting reaches the Markdown viewer alone and wins over the theme there. No
 * rule sets a colour.
 */

import { IAnchor, locate, measure } from './place';

/**
 * The 24 formatting settings, in the order the settings editor lists them.
 */
export interface IFormatSettings {
  pagePadding: number;
  paragraphSpacing: number;
  paragraphAlign: string;
  headingSpacingAbove: number;
  headingSpacingBelow: number;
  headingScale: number;
  headingWeight: number;
  listIndent: number;
  listItemSpacing: number;
  taskListMarker: string;
  codeWrap: string;
  codeBlockIndent: number;
  codeSize: number;
  codeLineHeight: number;
  imageAlignment: string;
  imageMaxWidth: number;
  tableAlignment: string;
  tableHeaderAlign: string;
  tableCellVerticalAlign: string;
  tableCellPadding: number;
  tableTextSize: string;
  tableWidth: string;
  blockquoteIndent: number;
  linkUnderline: boolean;
}

/**
 * The core JupyterLab 4.6 values, except tables, which sit at the left edge as
 * every installed theme has them.
 */
export const FORMAT_DEFAULTS: IFormatSettings = {
  pagePadding: 32,
  paragraphSpacing: 1,
  paragraphAlign: 'left',
  headingSpacingAbove: 1.2,
  headingSpacingBelow: 0.8,
  headingScale: 1.2,
  headingWeight: 500,
  listIndent: 2,
  listItemSpacing: 0,
  taskListMarker: 'bullet',
  codeWrap: 'wrap',
  codeBlockIndent: 2,
  codeSize: 1,
  codeLineHeight: 1.3077,
  imageAlignment: 'left',
  imageMaxWidth: 100,
  tableAlignment: 'left',
  tableHeaderAlign: 'center',
  tableCellVerticalAlign: 'middle',
  tableCellPadding: 0.5,
  tableTextSize: 'interface',
  tableWidth: 'auto',
  blockquoteIndent: 2,
  linkUnderline: false
};

/**
 * The range of each number setting, as the schema declares it.
 */
export const FORMAT_RANGES: Record<
  string,
  { minimum: number; maximum: number; multipleOf?: number }
> = {
  pagePadding: { minimum: 0, maximum: 200 },
  paragraphSpacing: { minimum: 0, maximum: 4 },
  headingSpacingAbove: { minimum: 0, maximum: 4 },
  headingSpacingBelow: { minimum: 0, maximum: 4 },
  headingScale: { minimum: 1, maximum: 2 },
  headingWeight: { minimum: 100, maximum: 900, multipleOf: 100 },
  listIndent: { minimum: 0, maximum: 6 },
  listItemSpacing: { minimum: 0, maximum: 2 },
  codeBlockIndent: { minimum: 0, maximum: 6 },
  codeSize: { minimum: 0.7, maximum: 1.5 },
  codeLineHeight: { minimum: 1, maximum: 2 },
  imageMaxWidth: { minimum: 1, maximum: 100 },
  tableCellPadding: { minimum: 0, maximum: 2 },
  blockquoteIndent: { minimum: 0, maximum: 6 }
};

/**
 * The choices of each choice setting, as the schema declares them.
 */
export const FORMAT_CHOICES: Record<string, string[]> = {
  paragraphAlign: ['left', 'right', 'justify'],
  taskListMarker: ['bullet', 'checkbox'],
  codeWrap: ['wrap', 'scroll'],
  imageAlignment: ['left', 'center', 'right'],
  tableAlignment: ['left', 'center', 'right'],
  tableHeaderAlign: ['left', 'center', 'right'],
  tableCellVerticalAlign: ['middle', 'top'],
  tableTextSize: ['interface', 'body'],
  tableWidth: ['auto', 'full']
};

/**
 * Attribute put on a top-level paragraph that holds only pictures, which
 * imageAlignment places (ACC-FORMAT-249).
 */
export const FIGURE_ATTRIBUTE = 'data-jp-advancedmd-figure';

/**
 * The attribute a choice setting is written on: tableAlignment is written on
 * data-jp-advancedmd-table-alignment.
 */
export function formatAttribute(key: string): string {
  return `data-jp-advancedmd-${key.replace(/[A-Z]/g, c => `-${c.toLowerCase()}`)}`;
}

/**
 * Read the formatting settings. The range and choice check is the guard for a
 * direct caller only: a hand-edited value outside its range or choices makes
 * JupyterLab's settings registry reject the whole user settings file before
 * this extension sees it, and the Settings Editor itself refuses such a value
 * (ACC-FORMAT-223-INVALID).
 */
export function readFormat(values: Record<string, unknown>): IFormatSettings {
  const read: Record<string, unknown> = {};
  for (const [key, fallback] of Object.entries(FORMAT_DEFAULTS)) {
    const value = values[key];
    const range = FORMAT_RANGES[key];
    const choices = FORMAT_CHOICES[key];
    const valid = range
      ? typeof value === 'number' &&
        value >= range.minimum &&
        value <= range.maximum &&
        (!range.multipleOf || value % range.multipleOf === 0)
      : choices
        ? choices.includes(value as string)
        : typeof value === typeof fallback;
    read[key] = valid ? value : fallback;
  }
  return read as unknown as IFormatSettings;
}

/**
 * Write the settings on the document widget node, where the stylesheet reads
 * them. The heading settings set the core variables, so core's halving of the
 * space around a first and a last heading and the scroll margin of a heading
 * jump follow them (ACC-FORMAT-237, 238, 239).
 */
export function applyFormat(
  node: HTMLElement,
  settings: IFormatSettings
): void {
  for (const key of [...Object.keys(FORMAT_CHOICES), 'linkUnderline']) {
    node.setAttribute(
      formatAttribute(key),
      String(settings[key as keyof IFormatSettings])
    );
  }
  // Heading 4 is one step above the text and each level above it one more.
  const step = (n: number): string =>
    `${Number((settings.headingScale ** n).toFixed(6))}em`;
  const properties: Record<string, string> = {
    '--jp-AdvancedMd-page-padding': `${settings.pagePadding}px`,
    '--jp-AdvancedMd-paragraph-spacing': `${settings.paragraphSpacing}em`,
    '--jp-content-heading-margin-top': `${settings.headingSpacingAbove}em`,
    '--jp-content-heading-margin-bottom': `${settings.headingSpacingBelow}em`,
    '--jp-content-font-size2': step(1),
    '--jp-content-font-size3': step(2),
    '--jp-content-font-size4': step(3),
    '--jp-content-font-size5': step(4),
    '--jp-content-heading-font-weight': `${settings.headingWeight}`,
    '--jp-AdvancedMd-list-indent': `${settings.listIndent}em`,
    '--jp-AdvancedMd-list-item-spacing': `${settings.listItemSpacing}em`,
    '--jp-AdvancedMd-code-block-indent': `${settings.codeBlockIndent}em`,
    '--jp-AdvancedMd-code-size': `${settings.codeSize}em`,
    '--jp-AdvancedMd-code-line-height': `${settings.codeLineHeight}`,
    '--jp-AdvancedMd-image-max-width': `${settings.imageMaxWidth}%`,
    '--jp-AdvancedMd-table-cell-padding': `${settings.tableCellPadding}em`,
    '--jp-AdvancedMd-blockquote-indent': `${settings.blockquoteIndent}em`
  };
  for (const [name, value] of Object.entries(properties)) {
    node.style.setProperty(name, value);
  }
}

/**
 * Apply a change of layout and put the block at the top of the view back at
 * its distance from the top (ACC-FORMAT-229). Returns the anchor measured
 * before the change, which a hidden preview cannot measure and keeps to
 * restore when it is shown again.
 *
 * @param host - the rendered Markdown node, which is the scrolling element
 */
export function keepPlace(
  host: HTMLElement | null,
  apply: () => void
): IAnchor | null {
  const anchor = host ? measure(host) : null;
  apply();
  if (host && anchor) {
    placeAt(host, anchor);
  }
  return anchor;
}

/**
 * Put the block of an anchor back at its distance from the top of the view.
 *
 * @param host - the rendered Markdown node, which is the scrolling element
 */
export function placeAt(host: HTMLElement, anchor: IAnchor): void {
  const block = locate(host, anchor);
  if (!block) {
    return;
  }
  const moved =
    block.getBoundingClientRect().top -
    host.getBoundingClientRect().top -
    anchor.offset;
  if (moved) {
    host.scrollTop += moved;
  }
}

/**
 * Mark each top-level paragraph whose only content, white space apart, is
 * pictures or links that hold only a picture. Attributes only: no node is
 * added or removed and no heading is touched (ACC-FORMAT-230-NO-NODES). A
 * raw-HTML paragraph carrying an align attribute is marked the same way and
 * imageAlignment places it (ACC-FORMAT-249-IMAGE-ALIGN).
 */
export function markFigures(root: HTMLElement): void {
  for (const child of Array.from(root.children)) {
    if (child.localName === 'p' && onlyPictures(child, true)) {
      child.setAttribute(FIGURE_ATTRIBUTE, '');
    }
  }
}

/**
 * Whether an element holds at least one picture and nothing else but white
 * space, and, where links are allowed, links that hold only a picture.
 */
function onlyPictures(parent: Element, links: boolean): boolean {
  let found = false;
  for (const node of Array.from(parent.childNodes)) {
    if (node instanceof Element) {
      const picture =
        node.localName === 'img' ||
        (links && node.localName === 'a' && onlyPictures(node, false));
      if (!picture) {
        return false;
      }
      found = true;
    } else if (node.nodeType === Node.TEXT_NODE && node.textContent?.trim()) {
      return false;
    }
  }
  return found;
}
