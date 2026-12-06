/**
 * The Markdown formatting settings: the reader, the values written on the
 * document widget node, and the guarantee that finding the pictures changes
 * attributes only.
 *
 * The rules themselves are read as text where they can be, because jsdom
 * computes nothing for a custom property; a browser makes of them what the
 * Galata tests assert.
 */

import {
  applyFormat,
  FIGURE_ATTRIBUTE,
  FORMAT_CHOICES,
  FORMAT_DEFAULTS,
  FORMAT_RANGES,
  formatAttribute,
  IFormatSettings,
  markFigures,
  readFormat
} from '../format';

// The test compiler options carry the jest types alone, so the one thing the
// stylesheet check needs from the module system is declared where it is used.
declare const __dirname: string;
const { readFileSync } = jest.requireActual('fs') as {
  readFileSync(file: string, encoding: string): string;
};

describe('the formatting settings', () => {
  /**
   * ACC-FORMAT-223-INVALID. The guard readFormat applies to a direct caller:
   * a value outside its range or its choices gives the setting's default,
   * and a valid value stands. This is not the user's path through a settings
   * file: JupyterLab's settings registry rejects the whole file before this
   * extension sees it, and the Settings Editor itself refuses such a value.
   */
  it('ACC-FORMAT-223-INVALID guards a direct caller against a value outside its range or choices', () => {
    const read = readFormat({
      pagePadding: -5,
      tableAlignment: 'diagonal',
      paragraphSpacing: 9,
      headingWeight: 250,
      codeSize: 'large',
      listIndent: 4,
      linkUnderline: 'yes'
    });
    expect(read.pagePadding).toBe(FORMAT_DEFAULTS.pagePadding);
    expect(read.tableAlignment).toBe(FORMAT_DEFAULTS.tableAlignment);
    expect(read.paragraphSpacing).toBe(FORMAT_DEFAULTS.paragraphSpacing);
    expect(read.headingWeight).toBe(FORMAT_DEFAULTS.headingWeight);
    expect(read.codeSize).toBe(FORMAT_DEFAULTS.codeSize);
    expect(read.listIndent).toBe(4);
    expect(read.linkUnderline).toBe(FORMAT_DEFAULTS.linkUnderline);
    expect(readFormat({})).toEqual(FORMAT_DEFAULTS);
  });

  /**
   * ACC-FORMAT-225-OVERRIDE. The settings are written where the stylesheet
   * reads them: a choice as a data-jp-advancedmd-* attribute and a number as
   * a --jp-AdvancedMd-* custom property, both on the document widget node.
   * The heading spacing, heading scale and heading weight settings set the
   * core variables the core rules already read.
   */
  it('ACC-FORMAT-225-OVERRIDE writes every choice as an attribute and every number as a custom property', () => {
    const node = document.createElement('div');
    applyFormat(node, FORMAT_DEFAULTS);
    for (const key of [...Object.keys(FORMAT_CHOICES), 'linkUnderline']) {
      expect(node.getAttribute(formatAttribute(key))).toBe(
        String(FORMAT_DEFAULTS[key as keyof IFormatSettings])
      );
    }
    expect(node.style.getPropertyValue('--jp-AdvancedMd-page-padding')).toBe(
      '32px'
    );
    expect(
      node.style.getPropertyValue('--jp-AdvancedMd-paragraph-spacing')
    ).toBe('1em');
    expect(node.style.getPropertyValue('--jp-AdvancedMd-list-indent')).toBe(
      '2em'
    );
    expect(
      node.style.getPropertyValue('--jp-AdvancedMd-list-item-spacing')
    ).toBe('0em');
    expect(
      node.style.getPropertyValue('--jp-AdvancedMd-code-block-indent')
    ).toBe('2em');
    expect(node.style.getPropertyValue('--jp-AdvancedMd-code-size')).toBe(
      '1em'
    );
    expect(node.style.getPropertyValue('--jp-AdvancedMd-image-max-width')).toBe(
      '100%'
    );
    expect(
      node.style.getPropertyValue('--jp-AdvancedMd-table-cell-padding')
    ).toBe('0.5em');
    expect(
      node.style.getPropertyValue('--jp-AdvancedMd-blockquote-indent')
    ).toBe('2em');
    expect(node.style.getPropertyValue('--jp-content-heading-margin-top')).toBe(
      '1.2em'
    );
    expect(
      node.style.getPropertyValue('--jp-content-heading-margin-bottom')
    ).toBe('0.8em');
    expect(
      node.style.getPropertyValue('--jp-content-heading-font-weight')
    ).toBe('500');
    expect(node.style.getPropertyValue('--jp-content-font-size2')).toBe(
      '1.2em'
    );
    expect(node.style.getPropertyValue('--jp-content-font-size5')).toBe(
      '2.0736em'
    );
    expect(
      node.style.getPropertyValue('--jp-AdvancedMd-code-line-height')
    ).toBe('1.3077');

    // A change rewrites the same node: nothing is rebuilt, so the restyle is
    // immediate (ACC-FORMAT-228-LIVE).
    applyFormat(node, {
      ...FORMAT_DEFAULTS,
      pagePadding: 64,
      tableAlignment: 'right',
      linkUnderline: true,
      headingScale: 1.5,
      headingWeight: 700,
      codeLineHeight: 1.6
    });
    expect(node.style.getPropertyValue('--jp-AdvancedMd-page-padding')).toBe(
      '64px'
    );
    expect(node.getAttribute(formatAttribute('tableAlignment'))).toBe('right');
    expect(node.getAttribute(formatAttribute('linkUnderline'))).toBe('true');
    expect(node.style.getPropertyValue('--jp-content-font-size2')).toBe(
      '1.5em'
    );
    expect(node.style.getPropertyValue('--jp-content-font-size3')).toBe(
      '2.25em'
    );
    expect(node.style.getPropertyValue('--jp-content-font-size4')).toBe(
      '3.375em'
    );
    expect(node.style.getPropertyValue('--jp-content-font-size5')).toBe(
      '5.0625em'
    );
    expect(
      node.style.getPropertyValue('--jp-content-heading-font-weight')
    ).toBe('700');
    expect(
      node.style.getPropertyValue('--jp-AdvancedMd-code-line-height')
    ).toBe('1.6');
  });

  /**
   * ACC-FORMAT-227-NO-COLOUR. The formatting rules own layout and typography;
   * every colour stays the theme's. Longhands only, so a shorthand cannot
   * reset the theme's decoration or border colour.
   */
  it('ACC-FORMAT-227-NO-COLOUR declares no colour, background, border colour or colour-resetting shorthand', () => {
    const stylesheet = readFileSync(
      `${__dirname}/../../style/base.css`,
      'utf8'
    );
    const markerAt = stylesheet.indexOf(
      'Markdown formatting settings (ACC-FORMAT-221'
    );
    expect(markerAt).toBeGreaterThanOrEqual(0);
    // From the opening of the comment that names the section, so the comment
    // itself is stripped with the rest and its text cannot trip a check.
    const section = stylesheet
      .slice(stylesheet.lastIndexOf('/*', markerAt))
      .replace(/\/\*[\s\S]*?\*\//g, '');
    const blocks: string[] = [];
    const blocksPattern = /\{([^}]*)\}/g;
    let blockMatch: RegExpExecArray | null;
    while ((blockMatch = blocksPattern.exec(section)) !== null) {
      blocks.push(blockMatch[1]);
    }
    const declarations = blocks
      .reduce<string[]>((all, block) => all.concat(block.split(';')), [])
      .map(declaration => declaration.trim())
      .filter(Boolean);
    expect(declarations.length).toBeGreaterThan(40);
    for (const declaration of declarations) {
      const property = declaration
        .slice(0, declaration.indexOf(':'))
        .trim()
        .toLowerCase();
      expect(property).not.toBe('color');
      expect(property).not.toBe('background');
      expect(property).not.toBe('background-color');
      expect(property).not.toBe('border-color');
      expect(property).not.toBe('text-decoration');
      expect(property.startsWith('background-')).toBe(false);
      expect(property.endsWith('-color')).toBe(false);
      expect(property).not.toMatch(/^border(-(top|right|bottom|left))?$/);
    }
    expect(section).not.toContain('!important');
    // The formatting rules are the last section of the file, as the test
    // above assumes when it reads from the marker to the end.
  });

  /**
   * ACC-FORMAT-230-NO-NODES. Finding the pictures changes attributes only:
   * the direct children and the headings stay exactly as the renderer wrote
   * them, and only a top-level paragraph that holds pictures alone is marked.
   * An align attribute does not stop the mark (ACC-FORMAT-249-IMAGE-ALIGN).
   */
  it('ACC-FORMAT-230-NO-NODES marks image-only paragraphs without adding, removing or rewriting a node', () => {
    const root = document.createElement('div');
    root.innerHTML = [
      '<h1 id="top">Title</h1>',
      '<p><img src="one.png"></p>',
      '<p> <a href="#two"><img src="two.png"></a> </p>',
      '<p>Text <img src="three.png"></p>',
      '<p align="center"><img src="four.png"></p>',
      '<ul><li><img src="five.png"></li></ul>',
      '<blockquote><p><img src="six.png"></p></blockquote>'
    ].join('');
    const children = Array.from(root.children);
    const heading = root.querySelector('h1') as HTMLHeadingElement;

    markFigures(root);

    expect(Array.from(root.children)).toHaveLength(children.length);
    children.forEach((child, index) =>
      expect(root.children[index]).toBe(child)
    );
    expect(heading.id).toBe('top');
    expect(heading.textContent).toBe('Title');
    expect(root.children[1].getAttribute(FIGURE_ATTRIBUTE)).toBe('');
    expect(root.children[2].getAttribute(FIGURE_ATTRIBUTE)).toBe('');
    expect(root.children[3].hasAttribute(FIGURE_ATTRIBUTE)).toBe(false);
    expect(root.children[4].getAttribute(FIGURE_ATTRIBUTE)).toBe('');
    expect(root.children[5].hasAttribute(FIGURE_ATTRIBUTE)).toBe(false);
    expect(
      (root.querySelector('blockquote p') as HTMLElement).hasAttribute(
        FIGURE_ATTRIBUTE
      )
    ).toBe(false);
  });

  /**
   * ACC-FORMAT-249-IMAGE-ALIGN. A raw-HTML paragraph carrying an align
   * attribute and holding only a picture is marked like any other figure, so
   * imageAlignment places it.
   */
  it('ACC-FORMAT-249-IMAGE-ALIGN marks a raw-HTML picture paragraph with an align attribute', () => {
    const root = document.createElement('div');
    root.innerHTML = '<p align="right"><img src="one.png"></p>';
    markFigures(root);
    expect(root.children[0].getAttribute(FIGURE_ATTRIBUTE)).toBe('');
  });

  /**
   * ACC-FORMAT-242-LIST-INDENT. listIndent 0 still leaves a gutter for the
   * markers: the rule keeps the larger of the setting and 1.5em.
   */
  it('ACC-FORMAT-242-LIST-INDENT keeps a marker gutter at listIndent 0', () => {
    const stylesheet = readFileSync(
      `${__dirname}/../../style/base.css`,
      'utf8'
    );
    expect(stylesheet).toContain(
      'padding-left: max(var(--jp-AdvancedMd-list-indent, 2em), 1.5em);'
    );
  });

  it('ACC-FORMAT-221-EDITOR reads a formatting value for every declared setting', () => {
    // The reader covers exactly the 24 keys: a number, a choice or a boolean.
    const keys = [
      ...Object.keys(FORMAT_RANGES),
      ...Object.keys(FORMAT_CHOICES),
      'linkUnderline'
    ];
    expect(keys).toHaveLength(24);
    const read = readFormat(
      FORMAT_DEFAULTS as unknown as Record<string, unknown>
    );
    expect(read).toEqual(FORMAT_DEFAULTS);
  });
});
