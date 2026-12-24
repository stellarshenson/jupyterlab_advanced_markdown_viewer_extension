/**
 * Galata tests of the Markdown formatting settings (ACC-FORMAT-224 to
 * ACC-FORMAT-259). One test per E2E criterion; the jest suites cover the
 * schema, the invalid-value fallback, the colour ban and the node ban.
 *
 * The settings are driven through the settings editor, the reader's own
 * route: a save there is what the extension listens to. For the live tests
 * the preview is brought back to the front before the field is written, so
 * the restyle and the reading-position guard run with the document in view.
 *
 * The core values asserted in ACC-FORMAT-224 come from @jupyterlab/rendermime
 * 4.6.5 style/base.css, cited by line in each assertion.
 */
import { expect, test } from '@jupyterlab/galata';

import { PLUGIN_ID, labFixtures, settings } from './helpers';

test.use({ ...labFixtures, mockSettings: settings() });

/** The core Markdown Preview plugin, for its fontSize and lineWidth settings. */
const CORE_VIEWER = '@jupyterlab/markdownviewer-extension:plugin';

/** The id prefix the settings editor gives the fields of each plugin. */
const FIELD_PREFIX = `jp-SettingsEditor-${PLUGIN_ID}_`;
const CORE_PREFIX = `jp-SettingsEditor-${CORE_VIEWER}_`;

/** The seven themes ACC-FORMAT-225 runs under. */
const THEMES = [
  'JupyterLab Light',
  'JupyterLab Dark',
  'Galaxa Dark Theme - Steel',
  'Galaxa Light Theme - Steel',
  'Galaxa Dark Theme - Titanium',
  'Galaxa Light Theme - Titanium',
  'Mechanicum Dark Theme'
];

/** Body text of the core content style, in px. */
const BODY = 14;

const WIDE = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="600"><rect width="1200" height="600" fill="#336699"/></svg>`;
const MID = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120"><rect width="240" height="120" fill="#336699"/></svg>`;
const ICON = `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><rect width="20" height="20" fill="#993366"/></svg>`;

/** A line long enough to overflow any text column. */
const CODE_LINE = `const long_line = '${'x'.repeat(300)}';`;

/** A document holding every element the defaults test covers. */
const ALL = [
  '# Top heading',
  '',
  'First paragraph with [a link](https://example.com) and `inline code`.',
  '',
  '## Heading two',
  '',
  'Second paragraph.',
  '',
  '### Heading three',
  '',
  'Third paragraph.',
  '',
  '#### Heading four',
  '',
  'Fourth paragraph.',
  '',
  '##### Heading five',
  '',
  'Fifth paragraph.',
  '',
  '###### Heading six',
  '',
  'Sixth paragraph.',
  '',
  '- first item',
  '- second item',
  '  - nested item',
  '',
  '1. ordered one',
  '2. ordered two',
  '',
  '- [ ] task open',
  '- [x] task done',
  '',
  '```js',
  CODE_LINE,
  '```',
  '',
  '> A quoted paragraph.',
  '',
  '| Plain | Left | Right |',
  '| --- | :--- | ----: |',
  '| p1 | l1 | r1 |',
  '| p2 | l2 | r2 |',
  '',
  '![wide picture](wide.svg)',
  '',
  'A paragraph with an inline ![inline picture](icon.svg) picture.',
  '',
  '---',
  '',
  'The last paragraph.',
  ''
].join('\n');

/** The document ACC-FORMAT-225 restyles under each theme. */
const THEMED = [
  '# Theme check',
  '',
  'A paragraph.',
  '',
  '| A | B |',
  '| --- | --- |',
  '| a | b |',
  '',
  '> A quote.',
  ''
].join('\n');

/** Lists of every kind, for the indentation and marker settings. */
const LISTS = [
  '# Lists',
  '',
  '- alpha',
  '- beta',
  '  - beta one',
  '',
  '1. one',
  '2. two',
  '',
  '- [ ] open task',
  '- [x] done task',
  '',
  'A closing paragraph.',
  ''
].join('\n');

/** Code, for wrapping, indent, size and line spacing. */
const CODE = [
  '# Code',
  '',
  'Inline `inline code` here.',
  '',
  'Plain text here.',
  '',
  '```js',
  CODE_LINE,
  '```',
  ''
].join('\n');

/** Pictures standing alone and beside text, in a list, a quote and a cell. */
const PICTURES = [
  '# Pictures',
  '',
  '![standing picture](mid.svg)',
  '',
  'Text with an inline ![inline picture](icon.svg) picture.',
  '',
  '- item with ![list picture](icon.svg)',
  '',
  '> quote with ![quote picture](icon.svg)',
  '',
  '| Cell |',
  '| --- |',
  '| ![cell picture](icon.svg) |',
  '',
  'Closing paragraph.',
  ''
].join('\n');

/** A raw-HTML paragraph carrying an align attribute and only a picture. */
const RAW_PICTURE = [
  '# Raw picture',
  '',
  '<p align="center"><img src="mid.svg" alt="raw picture"></p>',
  '',
  'Closing paragraph.',
  ''
].join('\n');

/** One picture wider than the text column, for the maximum width. */
const WIDE_PICTURE = [
  '# Width',
  '',
  '![wide picture](wide.svg)',
  '',
  'Closing paragraph.',
  ''
].join('\n');

/** Tables, for alignment, padding, width and header alignment. */
const TABLES = [
  '# Tables',
  '',
  '| Plain | Left | Right |',
  '| --- | :--- | ----: |',
  '| p1 | l1 | r1 |',
  '| p2 | l2 | r2 |',
  '',
  'Closing paragraph.',
  ''
].join('\n');

/** Every block whose gap core sets to 1em, and nothing else. */
const BLOCKS = [
  '# Blocks',
  '',
  'First paragraph.',
  '',
  '- list item',
  '  - nested item',
  '',
  '```js',
  'code',
  '```',
  '',
  '| A | B |',
  '| --- | --- |',
  '| a | b |',
  '',
  '> A quote.',
  '',
  '---',
  '',
  'Last paragraph.',
  ''
].join('\n');

/** Headings of every level; the document starts and ends with a heading. */
const HEADINGS = [
  '# Top heading',
  '',
  'Intro paragraph.',
  '',
  '## Middle heading',
  '',
  'Middle paragraph.',
  '',
  '### Small heading',
  '',
  'Small paragraph.',
  '',
  '#### Tiny heading',
  '',
  'Tiny paragraph.',
  '',
  '##### Five heading',
  '',
  'Five paragraph.',
  '',
  '###### Six heading',
  '',
  'Six paragraph.',
  '',
  '## End heading',
  ''
].join('\n');

/** A document long enough to scroll a heading to the top. */
const LONG = (() => {
  const lines = ['# Long document'];
  for (let i = 2; i <= 14; i++) {
    lines.push('', `## Heading ${i}`, '', `Paragraph ${i} with words in it.`);
  }
  return lines.concat(['']).join('\n');
})();

/** LONG with one paragraph inserted above Heading 5. */
const INSERTED = LONG.replace(
  'Paragraph 4 with words in it.\n\n## Heading 5',
  'Paragraph 4 with words in it.\n\nAn inserted paragraph.\n\n## Heading 5'
);

/** One link, for the underline setting. */
const LINK = '# Link\n\nA [link](https://example.com) here.\n';

/** A notebook holding one Markdown cell with a table, for the viewer-only test. */
const NOTEBOOK = JSON.stringify({
  cells: [
    {
      cell_type: 'markdown',
      id: 'cell-1',
      metadata: {},
      source: [
        '## Cell heading\n',
        '\n',
        '| A | B |\n',
        '| --- | --- |\n',
        '| a | b |\n'
      ]
    }
  ],
  metadata: {
    kernelspec: {
      name: 'python3',
      display_name: 'Python 3',
      language: 'python'
    },
    language_info: { name: 'python', version: '3.14.10' }
  },
  nbformat: 4,
  nbformat_minor: 5
});

/** Write a text file through the contents API, outside anything watching. */
async function upload(page: any, path: string, text: string): Promise<void> {
  await page.contents.uploadContent(text, 'text', path);
}

/** Open a document with a named factory. */
async function openDocument(
  page: any,
  path: string,
  factory: string
): Promise<void> {
  await page.evaluate(
    async ({ path, factory }: { path: string; factory: string }) => {
      await (window as any).jupyterapp.commands.execute('docmanager:open', {
        path,
        factory
      });
    },
    { path, factory }
  );
}

/** Open the Markdown viewer on a path and wait for the text it renders. */
async function openViewer(
  page: any,
  path: string,
  text: string
): Promise<void> {
  await openDocument(page, path, 'Markdown Preview');
  await expect(
    page.locator('.jp-MarkdownViewer .jp-RenderedMarkdown:visible')
  ).toContainText(text);
}

/** Open the settings editor on a plugin's page. */
async function openEditor(page: any, query: string): Promise<void> {
  await page.evaluate(async (q: string) => {
    await (window as any).jupyterapp.commands.execute('settingeditor:open', {
      query: q
    });
  }, query);
}

/** The raw settings the mocked registry holds for a plugin. */
function stored(page: any, plugin: string): Promise<Record<string, unknown>> {
  return page.evaluate(async (id: string) => {
    const server = (window as any).jupyterapp.serviceManager.serverSettings;
    const reply = await fetch(`${server.baseUrl}lab/api/settings/${id}`);
    return JSON.parse((await reply.json()).raw);
  }, plugin);
}

/**
 * Write settings through the settings editor, the reader's route, and wait
 * until the registry holds them. The editor stays open; opening a document
 * afterwards brings that document to the front.
 */
async function applySettings(
  page: any,
  values: Record<string, unknown>,
  core = false
): Promise<void> {
  await openEditor(page, core ? 'Markdown Viewer' : 'Advanced Markdown Viewer');
  const prefix = core ? CORE_PREFIX : FIELD_PREFIX;
  for (const [key, value] of Object.entries(values)) {
    const field = page.locator(`[id="${prefix}${key}"]`);
    await field.waitFor({ state: 'visible', timeout: 20000 });
    if (await field.evaluate((el: HTMLElement) => el.localName === 'select')) {
      // A choice declared as oneOf labels each option with its title and
      // keeps the option's index as the DOM value, so select the label the
      // reader sees: Right for right.
      const text = String(value);
      await field.selectOption({
        label: text[0].toUpperCase() + text.slice(1)
      });
    } else if (typeof value === 'boolean') {
      await field.setChecked(value);
    } else {
      await field.fill(String(value));
      await field.press('Tab');
    }
  }
  await expect
    .poll(
      async () => {
        try {
          const raw = await stored(page, core ? CORE_VIEWER : PLUGIN_ID);
          return Object.entries(values).every(
            ([key, value]) => raw[key] === value
          );
        } catch {
          return false;
        }
      },
      { timeout: 20000 }
    )
    .toBe(true);
}

/** Bring the open Markdown viewer to the front and wait until it is visible. */
async function activateViewer(page: any): Promise<void> {
  await page.evaluate(async () => {
    const app = (window as any).jupyterapp;
    const widget = Array.from(app.shell.widgets('main') as Iterable<any>).find(
      (w: any) => w.node.querySelector('.jp-MarkdownViewer')
    );
    if (widget) {
      app.shell.activateById(widget.id);
    }
    for (let i = 0; i < 60; i++) {
      await new Promise(resolve => setTimeout(resolve, 100));
      const visible = Array.from(
        document.querySelectorAll<HTMLElement>(
          '.jp-MarkdownViewer .jp-RenderedMarkdown'
        )
      ).some(root => root.checkVisibility());
      if (visible) {
        return;
      }
    }
    throw new Error('the Markdown viewer did not come to the front');
  });
}

/**
 * Change a number setting while the viewer is visible: writing the field of
 * the settings editor, which is mounted behind the viewer, fires the same
 * save the reader's typing does.
 */
async function liveNumber(
  page: any,
  key: string,
  value: number
): Promise<void> {
  await openEditor(page, 'Advanced Markdown Viewer');
  // The open command returns before the editor is there, and the editor takes
  // the front when it arrives.
  await page
    .locator(`[id="${FIELD_PREFIX}${key}"]`)
    .waitFor({ state: 'visible', timeout: 20000 });
  await activateViewer(page);
  await page.evaluate(
    ({ id, value }: { id: string; value: string }) => {
      const input = document.getElementById(id) as HTMLInputElement;
      const setter = Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype,
        'value'
      )!.set!;
      setter.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    },
    { id: `${FIELD_PREFIX}${key}`, value: String(value) }
  );
  await expect
    .poll(
      async () => {
        try {
          return (await stored(page, PLUGIN_ID))[key] === value;
        } catch {
          return false;
        }
      },
      { timeout: 20000 }
    )
    .toBe(true);
}

/** The computed style of an element inside the visible Markdown viewer. */
function style(
  page: any,
  selector: string,
  props: string[]
): Promise<Record<string, string>> {
  return page.evaluate(
    ({ selector, props }: { selector: string; props: string[] }) => {
      const root = Array.from(
        document.querySelectorAll<HTMLElement>(
          '.jp-MarkdownViewer .jp-RenderedMarkdown'
        )
      ).find(node => node.checkVisibility());
      if (!root) {
        throw new Error('no Markdown viewer is on screen');
      }
      const element = root.querySelector<HTMLElement>(selector);
      if (!element) {
        throw new Error(`no ${selector} in the viewer`);
      }
      const computed = getComputedStyle(element);
      const values: Record<string, string> = {
        'font-size': computed.fontSize
      };
      for (const prop of props) {
        values[prop] = computed.getPropertyValue(prop);
      }
      return values;
    },
    { selector, props }
  );
}

/** Read a computed property and wait until it is within a tolerance of expected. */
async function expectNear(
  page: any,
  selector: string,
  prop: string,
  expected: number,
  tolerance = 1.5
): Promise<void> {
  await expect
    .poll(
      async () => {
        try {
          const values = await style(page, selector, [prop]);
          return Math.abs(parseFloat(values[prop]) - expected) <= tolerance;
        } catch {
          return false;
        }
      },
      { timeout: 20000 }
    )
    .toBe(true);
}

/** The same for a property in em of the element's own font size. */
async function expectRatio(
  page: any,
  selector: string,
  prop: string,
  expected: number,
  tolerance = 0.02
): Promise<void> {
  await expect
    .poll(
      async () => {
        try {
          const values = await style(page, selector, [prop]);
          const ratio =
            parseFloat(values[prop]) / parseFloat(values['font-size']);
          return Math.abs(ratio - expected) <= tolerance;
        } catch {
          return false;
        }
      },
      { timeout: 20000 }
    )
    .toBe(true);
}

/** A heading's font size as a ratio of the document text size. */
function fontRatio(page: any, selector: string): Promise<number> {
  return page.evaluate((selector: string) => {
    const root = Array.from(
      document.querySelectorAll<HTMLElement>(
        '.jp-MarkdownViewer .jp-RenderedMarkdown'
      )
    ).find(node => node.checkVisibility());
    if (!root) {
      throw new Error('no Markdown viewer is on screen');
    }
    const element = root.querySelector<HTMLElement>(selector);
    if (!element) {
      throw new Error(`no ${selector} in the viewer`);
    }
    return (
      parseFloat(getComputedStyle(element).fontSize) /
      parseFloat(getComputedStyle(root).fontSize)
    );
  }, selector);
}

/** Wait until an element's font size is expected times the text size. */
async function expectFontRatio(
  page: any,
  selector: string,
  expected: number,
  tolerance = 0.01
): Promise<void> {
  await expect
    .poll(
      async () => {
        try {
          return (
            Math.abs((await fontRatio(page, selector)) - expected) <= tolerance
          );
        } catch {
          return false;
        }
      },
      { timeout: 20000 }
    )
    .toBe(true);
}

/** The box of an element and the content box of the visible viewer. */
function geometry(
  page: any,
  selector: string
): Promise<Record<string, number>> {
  return page.evaluate((selector: string) => {
    const root = Array.from(
      document.querySelectorAll<HTMLElement>(
        '.jp-MarkdownViewer .jp-RenderedMarkdown'
      )
    ).find(node => node.checkVisibility());
    if (!root) {
      throw new Error('no Markdown viewer is on screen');
    }
    const element = root.querySelector<HTMLElement>(selector);
    if (!element) {
      throw new Error(`no ${selector} in the viewer`);
    }
    const box = element.getBoundingClientRect();
    const rootBox = root.getBoundingClientRect();
    const computed = getComputedStyle(root);
    const contentLeft = rootBox.left + parseFloat(computed.paddingLeft);
    const contentRight =
      rootBox.left + root.clientWidth - parseFloat(computed.paddingRight);
    return {
      left: box.left,
      right: box.right,
      width: box.width,
      height: box.height,
      top: box.top,
      rootTop: rootBox.top,
      contentLeft,
      contentRight,
      contentWidth: contentRight - contentLeft
    };
  }, selector);
}

/** The margins of the direct children named, and of the last child. */
function blockMargins(page: any): Promise<Record<string, any>> {
  return page.evaluate(() => {
    const root = Array.from(
      document.querySelectorAll<HTMLElement>(
        '.jp-MarkdownViewer .jp-RenderedMarkdown'
      )
    ).find(node => node.checkVisibility());
    if (!root) {
      throw new Error('no Markdown viewer is on screen');
    }
    const margins = (tag: string) => {
      const element = Array.from(root.children).find(
        child => child.localName === tag
      ) as HTMLElement | undefined;
      if (!element) {
        throw new Error(`no top-level ${tag}`);
      }
      const computed = getComputedStyle(element);
      return {
        top: parseFloat(computed.marginTop),
        bottom: parseFloat(computed.marginBottom)
      };
    };
    const last = root.lastElementChild as HTMLElement;
    return {
      p: margins('p'),
      ul: margins('ul'),
      table: margins('table'),
      hr: margins('hr'),
      blockquote: margins('blockquote'),
      pre: margins('pre'),
      lastTag: last.localName,
      lastBottom: parseFloat(getComputedStyle(last).marginBottom)
    };
  });
}

/** Reset the window scroll and bring a heading to the top of the viewer. */
async function scrollHeadingToTop(page: any, text: string): Promise<number> {
  return page.evaluate((text: string) => {
    const root = Array.from(
      document.querySelectorAll<HTMLElement>(
        '.jp-MarkdownViewer .jp-RenderedMarkdown'
      )
    ).find(node => node.checkVisibility());
    if (!root) {
      throw new Error('no Markdown viewer is on screen');
    }
    const heading = Array.from(root.querySelectorAll('h2')).find(heading =>
      (heading.textContent ?? '').includes(text)
    ) as HTMLElement | undefined;
    if (!heading) {
      throw new Error(`no heading holding "${text}"`);
    }
    root.scrollTop = heading.offsetTop - root.offsetTop;
    return (
      heading.getBoundingClientRect().top - root.getBoundingClientRect().top
    );
  }, text);
}

/** The distance of a heading from the top of the viewer now. */
function headingOffset(page: any, text: string): Promise<number> {
  return page.evaluate((text: string) => {
    const root = Array.from(
      document.querySelectorAll<HTMLElement>(
        '.jp-MarkdownViewer .jp-RenderedMarkdown'
      )
    ).find(node => node.checkVisibility());
    const heading = Array.from(root!.querySelectorAll('h2')).find(heading =>
      (heading.textContent ?? '').includes(text)
    ) as HTMLElement;
    return (
      heading.getBoundingClientRect().top - root!.getBoundingClientRect().top
    );
  }, text);
}

test.describe('the formatting settings in a real browser', () => {
  test('ACC-FORMAT-224-DEFAULTS keeps the core layout at every default, with tables at the left edge', async ({
    page,
    tmpPath
  }) => {
    const dir = `${tmpPath}`;
    await upload(page, `${dir}/wide.svg`, WIDE);
    await upload(page, `${dir}/icon.svg`, ICON);
    await upload(page, `${dir}/all.md`, ALL);
    await openViewer(page, `${dir}/all.md`, 'First paragraph');

    // Whether .jp-ThemedContainer is an ancestor decides whether the core
    // code rules apply, so the three code defaults are core only under it.
    const themed = await page.evaluate(() => {
      const root = Array.from(
        document.querySelectorAll<HTMLElement>(
          '.jp-MarkdownViewer .jp-RenderedMarkdown'
        )
      ).find(node => node.checkVisibility()) as HTMLElement;
      const container = root.closest('.jp-ThemedContainer');
      return container
        ? `${container.localName}.${Array.from(container.classList)
            .slice(0, 6)
            .join('.')}`
        : null;
    });
    expect(themed).not.toBeNull();
    console.log(`ACC-FORMAT-224 ThemedContainer ancestor: ${themed}`);

    // Page padding: 32px on all four sides (mv-css:7, 10-16).
    const text = await style(page, 'p', []);
    expect(parseFloat(text['font-size'])).toBe(BODY);
    const rootPadding = await page.evaluate(() => {
      const root = Array.from(
        document.querySelectorAll<HTMLElement>(
          '.jp-MarkdownViewer .jp-RenderedMarkdown'
        )
      ).find(node => node.checkVisibility()) as HTMLElement;
      const cs = getComputedStyle(root);
      return [cs.paddingTop, cs.paddingRight, cs.paddingBottom, cs.paddingLeft];
    });
    expect(rootPadding).toEqual(['32px', '32px', '32px', '32px']);

    // Paragraphs: margin-bottom 1em, margin-top 0 (rm:481-485); the last
    // top-level paragraph keeps 0.5em (rm:628-630).
    await expectRatio(page, 'p', 'margin-bottom', 1);
    await expectNear(page, 'p', 'margin-top', 0);
    const blocks = await blockMargins(page);
    expect(blocks.lastTag).toBe('p');
    expect(blocks.lastBottom).toBeCloseTo(0.5 * BODY, 1);

    // Headings: sizes 1.2em to the fourth power, margin 1.2em/0.8em,
    // weight 500, scroll margin 1.2em (rm:290-331).
    for (const [selector, step] of [
      ['h4', 1],
      ['h3', 2],
      ['h2', 3],
      ['h1', 4]
    ] as Array<[string, number]>) {
      await expectFontRatio(page, selector, 1.2 ** step);
    }
    await expectRatio(page, 'h2', 'margin-top', 1.2);
    await expectRatio(page, 'h2', 'margin-bottom', 0.8);
    await expectRatio(page, 'h2', 'scroll-margin-top', 1.2);
    await expectNear(page, 'h2', 'font-weight', 500);

    // Lists: padding-left 2em (rm:345-348), no gap between items (rm:350-360
    // gives every item the bullet), a task item shows its bullet.
    await expectRatio(page, 'ul', 'padding-left', 2);
    await expectNear(page, 'li + li', 'margin-top', 0);
    const markers = await page.evaluate(() => {
      const root = Array.from(
        document.querySelectorAll<HTMLElement>(
          '.jp-MarkdownViewer .jp-RenderedMarkdown'
        )
      ).find(node => node.checkVisibility()) as HTMLElement;
      const task = root.querySelector(
        'li:has(input[type="checkbox"])'
      ) as HTMLElement;
      const plain = Array.from(root.querySelectorAll('li')).find(
        li => !li.querySelector('input[type="checkbox"]')
      ) as HTMLElement;
      return {
        task: getComputedStyle(task).listStyleType,
        plain: getComputedStyle(plain).listStyleType
      };
    });
    expect(markers.task).toBe('disc');
    expect(markers.plain).toBe('disc');

    // Code: white-space pre-wrap, 1em size, 1.3077 line height, 2em side
    // margins, 1.5em top and bottom (rm:403-416).
    await expectNear(page, 'pre', 'font-size', BODY);
    await expectRatio(page, 'pre', 'line-height', 1.3077);
    await expectRatio(page, 'pre', 'margin-left', 2);
    await expectRatio(page, 'pre', 'margin-right', 2);
    await expectRatio(page, 'pre', 'margin-top', 1.5);
    const pre = await style(page, 'pre', ['white-space']);
    expect(pre['white-space']).toBe('pre-wrap');
    await expectNear(page, 'p code', 'font-size', BODY);

    // Pictures: max-width 100% (rm:508-514); the standing picture's
    // paragraph is marked and aligned left (rm:482).
    const maxWidth = await style(page, 'img', ['max-width']);
    expect(maxWidth['max-width']).toBe('100%');
    const figure = await page.evaluate(() => {
      const root = Array.from(
        document.querySelectorAll<HTMLElement>(
          '.jp-MarkdownViewer .jp-RenderedMarkdown'
        )
      ).find(node => node.checkVisibility()) as HTMLElement;
      const paragraph = root.querySelector(
        '[data-jp-advancedmd-figure]'
      ) as HTMLElement;
      return getComputedStyle(paragraph).textAlign;
    });
    expect(figure).toBe('left');

    // Tables: font-size 13px (rm:431), cell padding 0.5em and vertical-align
    // middle (rm:443-452), plain header centred (the browser default the
    // setting spells out), and the ruled default at the left edge, where
    // core centres them (rm:433, 435).
    await expectNear(page, 'table', 'font-size', 13);
    await expectNear(page, 'td', 'padding-top', 0.5 * 13);
    await expectNear(page, 'th', 'padding-top', 0.5 * 13);
    const vertical = await style(page, 'td', ['vertical-align']);
    expect(vertical['vertical-align']).toBe('middle');
    const header = await page.evaluate(() => {
      const root = Array.from(
        document.querySelectorAll<HTMLElement>(
          '.jp-MarkdownViewer .jp-RenderedMarkdown'
        )
      ).find(node => node.checkVisibility()) as HTMLElement;
      const plain = Array.from(root.querySelectorAll('th')).find(
        th => !th.hasAttribute('align')
      ) as HTMLElement;
      return getComputedStyle(plain).textAlign;
    });
    expect(header).toBe('center');
    const table = await geometry(page, 'table');
    expect(Math.abs(table.left - table.contentLeft)).toBeLessThanOrEqual(1);
    expect(table.width).toBeLessThan(table.contentWidth - 1);

    // Block quotes: margin 1em 2em (rm:590-594).
    await expectRatio(page, 'blockquote', 'margin-left', 2);
    await expectRatio(page, 'blockquote', 'margin-right', 2);
    await expectRatio(page, 'blockquote', 'margin-top', 1);
    await expectRatio(page, 'blockquote', 'margin-bottom', 1);

    // Links: text-decoration none at rest (rm:267-280).
    const link = await style(page, 'a', ['text-decoration-line']);
    expect(link['text-decoration-line']).toBe('none');

    // Horizontal rules: margin 1em top and bottom (rm:399-400).
    await expectRatio(page, 'hr', 'margin-top', 1);
    await expectRatio(page, 'hr', 'margin-bottom', 1);
  });

  test('ACC-FORMAT-225-OVERRIDE wins over each theme under all seven themes', async ({
    page,
    tmpPath
  }) => {
    const dir = `${tmpPath}`;
    const path = `${dir}/themed.md`;
    await upload(page, path, THEMED);
    // The three properties the themes also set or could win on.
    await applySettings(page, {
      tableAlignment: 'right',
      blockquoteIndent: 1,
      paragraphSpacing: 2
    });
    await openViewer(page, path, 'A paragraph.');

    for (const theme of THEMES) {
      await page.theme.setTheme(theme);
      await expect
        .poll(() => page.evaluate(() => document.body.dataset.jpThemeName))
        .toBe(theme);
      // Mechanism: the choice is the attribute and the number the custom
      // property, both on the document widget node.
      const mechanism = await page.evaluate(() => {
        const root = Array.from(
          document.querySelectorAll<HTMLElement>(
            '.jp-MarkdownViewer .jp-RenderedMarkdown'
          )
        ).find(node => node.checkVisibility()) as HTMLElement;
        const doc = root.closest('.jp-Document') as HTMLElement;
        return {
          table: doc.getAttribute('data-jp-advancedmd-table-alignment'),
          blockquote: doc.style.getPropertyValue(
            '--jp-AdvancedMd-blockquote-indent'
          ),
          paragraph: doc.style.getPropertyValue(
            '--jp-AdvancedMd-paragraph-spacing'
          )
        };
      });
      expect(mechanism.table).toBe('right');
      expect(mechanism.blockquote).toBe('1em');
      expect(mechanism.paragraph).toBe('2em');

      // The table sits at the right edge over the theme's own margin rule,
      // the block quote keeps 1em over mechanicum's 0, the paragraph gap is
      // 2em over the theme's 1em.
      await expectNear(page, 'table', 'margin-right', 0);
      const table = await geometry(page, 'table');
      expect(Math.abs(table.right - table.contentRight)).toBeLessThanOrEqual(2);
      await expectRatio(page, 'blockquote', 'margin-left', 1);
      await expectRatio(page, 'blockquote', 'margin-right', 1);
      await expectRatio(page, 'p', 'margin-bottom', 2);
    }
  });

  test('ACC-FORMAT-226-VIEWER-ONLY leaves a notebook Markdown cell to the theme', async ({
    page,
    tmpPath
  }) => {
    const dir = `${tmpPath}`;
    await upload(page, `${dir}/viewer.md`, TABLES);
    await upload(page, `${dir}/cell.ipynb`, NOTEBOOK);
    // A sibling theme sets table margin-left: inherit, so its notebook cell
    // sits at the left while the viewer follows the setting.
    await page.theme.setTheme('Galaxa Dark Theme - Steel');
    await applySettings(page, { tableAlignment: 'right' });

    await openViewer(page, `${dir}/viewer.md`, 'Closing paragraph.');
    const viewerTable = await geometry(page, 'table');
    expect(
      Math.abs(viewerTable.right - viewerTable.contentRight)
    ).toBeLessThanOrEqual(2);
    expect(viewerTable.width).toBeLessThan(viewerTable.contentWidth - 1);

    await openDocument(page, `${dir}/cell.ipynb`, 'Notebook');
    await expect(
      page.locator('.jp-MarkdownCell .jp-RenderedMarkdown')
    ).toContainText('Cell heading');
    const cell = await page.evaluate(() => {
      const table = document.querySelector(
        '.jp-MarkdownCell .jp-RenderedMarkdown table'
      ) as HTMLElement;
      return {
        marginLeft: getComputedStyle(table).marginLeft,
        marginRight: getComputedStyle(table).marginRight
      };
    });
    expect(cell.marginLeft).toBe('0px');
    expect(parseFloat(cell.marginRight)).toBeGreaterThan(0);
  });

  test('ACC-FORMAT-228-LIVE restyles every open viewer at once without a reload', async ({
    page,
    tmpPath
  }) => {
    const dir = `${tmpPath}`;
    await upload(page, `${dir}/one.md`, '# One\n\nFirst viewer.\n');
    await upload(page, `${dir}/two.md`, '# Two\n\nSecond viewer.\n');
    await openViewer(page, `${dir}/one.md`, 'First viewer.');
    await openViewer(page, `${dir}/two.md`, 'Second viewer.');

    await liveNumber(page, 'pagePadding', 64);

    await expect
      .poll(() =>
        page.evaluate(() =>
          Array.from(
            document.querySelectorAll<HTMLElement>(
              '.jp-MarkdownViewer .jp-RenderedMarkdown'
            )
          ).map(root => getComputedStyle(root).paddingTop)
        )
      )
      .toEqual(['64px', '64px']);

    // Both open previews restyled, not just the one in front; the tab switch
    // below is the only thing that changes which is on screen.
    await activateViewer(page);
    await expect
      .poll(() =>
        page.evaluate(() =>
          Array.from(
            document.querySelectorAll<HTMLElement>(
              '.jp-MarkdownViewer .jp-RenderedMarkdown'
            )
          ).map(root => ({
            visible: root.checkVisibility(),
            padding: getComputedStyle(root).paddingTop
          }))
        )
      )
      .toEqual([
        { visible: true, padding: '64px' },
        { visible: false, padding: '64px' }
      ]);
  });

  test('ACC-FORMAT-229-SCROLL keeps the block at the top of the viewer in place', async ({
    page,
    tmpPath
  }) => {
    const dir = `${tmpPath}`;
    await upload(page, `${dir}/long.md`, LONG);
    await openViewer(page, `${dir}/long.md`, 'Paragraph 2');
    const before = await scrollHeadingToTop(page, 'Heading 5');
    expect(Math.abs(before)).toBeLessThanOrEqual(2);

    await liveNumber(page, 'paragraphSpacing', 2);

    // The restyle ran (the paragraph gap is 2em) and the heading stayed at
    // the top of the view.
    await expectRatio(page, 'p', 'margin-bottom', 2);
    const after = await headingOffset(page, 'Heading 5');
    expect(Math.abs(after)).toBeLessThanOrEqual(2);
    expect(Math.abs(after - before)).toBeLessThanOrEqual(2);
  });

  test('ACC-FORMAT-229-HIDDEN keeps the block in place when the setting is changed behind the editor', async ({
    page,
    tmpPath
  }) => {
    const dir = `${tmpPath}`;
    await upload(page, `${dir}/long.md`, LONG);
    await openViewer(page, `${dir}/long.md`, 'Paragraph 2');
    const before = await scrollHeadingToTop(page, 'Heading 5');
    expect(Math.abs(before)).toBeLessThanOrEqual(2);

    // The reader's route: the Settings Editor is opened over the preview and
    // the field written while the viewer is behind it, then the viewer is
    // brought back to the front.
    await openEditor(page, 'Advanced Markdown Viewer');
    await page
      .locator(`[id="${FIELD_PREFIX}paragraphSpacing"]`)
      .waitFor({ state: 'visible', timeout: 20000 });

    // The file changes while the preview is behind the editor: the hidden
    // preview renders it, so the block named by the pre-hide place has moved
    // one index down and the place must find it by its text.
    await upload(page, `${dir}/long.md`, INSERTED);
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const root = Array.from(
              document.querySelectorAll<HTMLElement>(
                '.jp-MarkdownViewer .jp-RenderedMarkdown'
              )
            ).find(node => !node.checkVisibility());
            return (
              root?.textContent?.includes('An inserted paragraph.') ?? false
            );
          }),
        { timeout: 20000 }
      )
      .toBe(true);

    await page.evaluate(
      ({ id, value }: { id: string; value: string }) => {
        const input = document.getElementById(id) as HTMLInputElement;
        const setter = Object.getOwnPropertyDescriptor(
          window.HTMLInputElement.prototype,
          'value'
        )!.set!;
        setter.call(input, value);
        input.dispatchEvent(new Event('input', { bubbles: true }));
      },
      { id: `${FIELD_PREFIX}paragraphSpacing`, value: '2' }
    );
    await expect
      .poll(
        async () => {
          try {
            return (await stored(page, PLUGIN_ID)).paragraphSpacing === 2;
          } catch {
            return false;
          }
        },
        { timeout: 20000 }
      )
      .toBe(true);

    // The hidden preview already took the setting, so the restore on show is
    // what the assertion below measures.
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const root = Array.from(
              document.querySelectorAll<HTMLElement>(
                '.jp-MarkdownViewer .jp-RenderedMarkdown'
              )
            ).find(node => !node.checkVisibility());
            const paragraph = root?.querySelector('p');
            if (!paragraph) {
              return false;
            }
            const computed = getComputedStyle(paragraph);
            return (
              Math.abs(
                parseFloat(computed.marginBottom) /
                  parseFloat(computed.fontSize) -
                  2
              ) <= 0.02
            );
          }),
        { timeout: 20000 }
      )
      .toBe(true);

    await activateViewer(page);
    const after = await headingOffset(page, 'Heading 5');
    expect(Math.abs(after)).toBeLessThanOrEqual(2);
    expect(Math.abs(after - before)).toBeLessThanOrEqual(2);
  });

  test('ACC-FORMAT-231-PAGE-PADDING sets 64px on all four sides', async ({
    page,
    tmpPath
  }) => {
    const dir = `${tmpPath}`;
    await upload(page, `${dir}/blocks.md`, BLOCKS);
    await applySettings(page, { pagePadding: 64 });
    await openViewer(page, `${dir}/blocks.md`, 'First paragraph.');
    const padding = await page.evaluate(() => {
      const root = Array.from(
        document.querySelectorAll<HTMLElement>(
          '.jp-MarkdownViewer .jp-RenderedMarkdown'
        )
      ).find(node => node.checkVisibility()) as HTMLElement;
      const cs = getComputedStyle(root);
      return [cs.paddingTop, cs.paddingRight, cs.paddingBottom, cs.paddingLeft];
    });
    expect(padding).toEqual(['64px', '64px', '64px', '64px']);
  });

  test('ACC-FORMAT-232-PADDING-LINEWIDTH leaves the side space to the core line width', async ({
    page,
    tmpPath
  }) => {
    const dir = `${tmpPath}`;
    await upload(page, `${dir}/blocks.md`, BLOCKS);
    // Core lineWidth 60 writes padding-left and padding-right inline at
    // calc(50% - 30ch); pagePadding then sets the top and the bottom.
    await applySettings(page, { lineWidth: 60 }, true);
    await applySettings(page, { pagePadding: 64 });
    await openViewer(page, `${dir}/blocks.md`, 'First paragraph.');
    const padding = await page.evaluate(() => {
      const root = Array.from(
        document.querySelectorAll<HTMLElement>(
          '.jp-MarkdownViewer .jp-RenderedMarkdown'
        )
      ).find(node => node.checkVisibility()) as HTMLElement;
      const cs = getComputedStyle(root);
      return {
        top: cs.paddingTop,
        bottom: cs.paddingBottom,
        left: cs.paddingLeft,
        inlineLeft: root.style.paddingLeft
      };
    });
    expect(padding.top).toBe('64px');
    expect(padding.bottom).toBe('64px');
    expect(padding.inlineLeft).toBe('calc(50% - 30ch)');
    expect(parseFloat(padding.left)).toBeGreaterThan(0);
    expect(parseFloat(padding.left)).not.toBe(64);
  });

  test('ACC-FORMAT-233-PARA-SPACING sets every 1em block gap to 2em', async ({
    page,
    tmpPath
  }) => {
    const dir = `${tmpPath}`;
    await upload(page, `${dir}/blocks.md`, BLOCKS);
    await applySettings(page, { paragraphSpacing: 2 });
    await openViewer(page, `${dir}/blocks.md`, 'First paragraph.');
    const blocks = await blockMargins(page);
    expect(blocks.p.bottom).toBeCloseTo(2 * BODY, 1);
    expect(blocks.ul.bottom).toBeCloseTo(2 * BODY, 1);
    // The table's em resolves against its own 13px text (rm:431).
    expect(blocks.table.bottom).toBeCloseTo(2 * 13, 1);
    expect(blocks.hr.top).toBeCloseTo(2 * BODY, 1);
    expect(blocks.hr.bottom).toBeCloseTo(2 * BODY, 1);
    expect(blocks.blockquote.top).toBeCloseTo(2 * BODY, 1);
    expect(blocks.blockquote.bottom).toBeCloseTo(2 * BODY, 1);
  });

  test('ACC-FORMAT-234-PARA-LAST keeps half a gap below the last block', async ({
    page,
    tmpPath
  }) => {
    const dir = `${tmpPath}`;
    await upload(page, `${dir}/blocks.md`, BLOCKS);
    await applySettings(page, { paragraphSpacing: 3 });
    await openViewer(page, `${dir}/blocks.md`, 'First paragraph.');
    const blocks = await blockMargins(page);
    expect(blocks.lastTag).toBe('p');
    expect(blocks.lastBottom).toBeCloseTo(0.5 * BODY, 1);
    expect(blocks.p.bottom).toBeCloseTo(3 * BODY, 1);
  });

  test('ACC-FORMAT-235-PARA-NESTED leaves nested lists at 0 and code at 1.5em', async ({
    page,
    tmpPath
  }) => {
    const dir = `${tmpPath}`;
    await upload(page, `${dir}/blocks.md`, BLOCKS);
    await applySettings(page, { paragraphSpacing: 3 });
    await openViewer(page, `${dir}/blocks.md`, 'First paragraph.');
    await expectNear(page, 'li > ul', 'margin-top', 0);
    await expectNear(page, 'li > ul', 'margin-bottom', 0);
    const blocks = await blockMargins(page);
    expect(blocks.pre.top).toBeCloseTo(1.5 * BODY, 1);
    expect(blocks.pre.bottom).toBeCloseTo(1.5 * BODY, 1);
  });

  test('ACC-FORMAT-236-PARA-ALIGN aligns paragraphs left, right and justify', async ({
    page,
    tmpPath
  }) => {
    const dir = `${tmpPath}`;
    await upload(page, `${dir}/blocks.md`, BLOCKS);
    await openViewer(page, `${dir}/blocks.md`, 'First paragraph.');
    for (const [value, expected] of [
      ['left', 'left'],
      ['right', 'right'],
      ['justify', 'justify']
    ] as Array<[string, string]>) {
      await applySettings(page, { paragraphAlign: value });
      await activateViewer(page);
      await expect
        .poll(
          async () => (await style(page, 'p', ['text-align']))['text-align']
        )
        .toBe(expected);
    }
  });

  test('ACC-FORMAT-237-HEADING-ABOVE sets 2em above a heading and 1em on a first-block heading', async ({
    page,
    tmpPath
  }) => {
    const dir = `${tmpPath}`;
    await upload(page, `${dir}/headings.md`, HEADINGS);
    await applySettings(page, { headingSpacingAbove: 2 });
    await openViewer(page, `${dir}/headings.md`, 'Intro paragraph.');
    await expectRatio(page, 'h2', 'margin-top', 2);
    // Core halves the space above a heading that opens the document
    // (rm:298-306); the setting is the value it halves.
    await expectRatio(page, 'h1', 'margin-top', 1);
  });

  test('ACC-FORMAT-238-HEADING-BELOW sets 1.6em below a heading and half on a last-block heading', async ({
    page,
    tmpPath
  }) => {
    const dir = `${tmpPath}`;
    await upload(page, `${dir}/headings.md`, HEADINGS);
    await applySettings(page, { headingSpacingBelow: 1.6 });
    await openViewer(page, `${dir}/headings.md`, 'Intro paragraph.');
    await expectRatio(page, 'h2', 'margin-bottom', 1.6);
    const last = await page.evaluate(() => {
      const root = Array.from(
        document.querySelectorAll<HTMLElement>(
          '.jp-MarkdownViewer .jp-RenderedMarkdown'
        )
      ).find(node => node.checkVisibility()) as HTMLElement;
      const heading = root.lastElementChild as HTMLElement;
      const computed = getComputedStyle(heading);
      return {
        tag: heading.localName,
        ratio: parseFloat(computed.marginBottom) / parseFloat(computed.fontSize)
      };
    });
    expect(last.tag).toBe('h2');
    expect(last.ratio).toBeCloseTo(0.8, 2);
  });

  test('ACC-FORMAT-239-HEADING-JUMP stops a heading jump at the heading space', async ({
    page,
    tmpPath
  }) => {
    const dir = `${tmpPath}`;
    await upload(page, `${dir}/long.md`, LONG);
    await applySettings(page, { headingSpacingAbove: 2 });
    await openViewer(page, `${dir}/long.md`, 'Paragraph 2');
    const jump = await page.evaluate(() => {
      const root = Array.from(
        document.querySelectorAll<HTMLElement>(
          '.jp-MarkdownViewer .jp-RenderedMarkdown'
        )
      ).find(node => node.checkVisibility()) as HTMLElement;
      const heading = Array.from(root.querySelectorAll('h2')).find(h =>
        (h.textContent ?? '').includes('Heading 5')
      ) as HTMLElement;
      root.scrollTop = 0;
      heading.scrollIntoView();
      const computed = getComputedStyle(heading);
      return {
        offset:
          heading.getBoundingClientRect().top -
          root.getBoundingClientRect().top,
        scrollMargin: parseFloat(computed.scrollMarginTop),
        margin: parseFloat(computed.fontSize) * 2
      };
    });
    expect(jump.scrollMargin).toBeCloseTo(jump.margin, 1);
    expect(Math.abs(jump.offset - jump.margin)).toBeLessThanOrEqual(2);
  });

  test('ACC-FORMAT-240-HEADING-SCALE sets each level one step above the next', async ({
    page,
    tmpPath
  }) => {
    const dir = `${tmpPath}`;
    await upload(page, `${dir}/headings.md`, HEADINGS);
    await applySettings(page, { headingScale: 1.5 });
    await openViewer(page, `${dir}/headings.md`, 'Intro paragraph.');
    for (const [selector, step] of [
      ['h4', 1],
      ['h3', 2],
      ['h2', 3],
      ['h1', 4]
    ] as Array<[string, number]>) {
      await expectFontRatio(page, selector, 1.5 ** step);
    }
    // Headings 5 and 6 keep their core size (rm:333-339).
    await expectFontRatio(page, 'h5', 1);
  });

  test('ACC-FORMAT-241-HEADING-WEIGHT sets the weight of every heading', async ({
    page,
    tmpPath
  }) => {
    const dir = `${tmpPath}`;
    await upload(page, `${dir}/headings.md`, HEADINGS);
    await applySettings(page, { headingWeight: 700 });
    await openViewer(page, `${dir}/headings.md`, 'Intro paragraph.');
    for (const selector of ['h1', 'h2', 'h3', 'h4', 'h5', 'h6']) {
      await expectNear(page, selector, 'font-weight', 700, 0);
    }
  });

  test('ACC-FORMAT-242-LIST-INDENT sets the indent of every list level', async ({
    page,
    tmpPath
  }) => {
    const dir = `${tmpPath}`;
    await upload(page, `${dir}/lists.md`, LISTS);
    await applySettings(page, { listIndent: 3 });
    await openViewer(page, `${dir}/lists.md`, 'A closing paragraph.');
    await expectRatio(page, 'ul', 'padding-left', 3);
    await expectRatio(page, 'ol', 'padding-left', 3);
    await expectRatio(page, 'li > ul', 'padding-left', 3);
  });

  test('ACC-FORMAT-242-LIST-INDENT keeps a marker gutter at pagePadding 0 and listIndent 0', async ({
    page,
    tmpPath
  }) => {
    const dir = `${tmpPath}`;
    await upload(page, `${dir}/lists.md`, LISTS);
    await applySettings(page, { pagePadding: 0, listIndent: 0 });
    await openViewer(page, `${dir}/lists.md`, 'A closing paragraph.');
    await activateViewer(page);
    const first = await page.evaluate(() => {
      const root = Array.from(
        document.querySelectorAll<HTMLElement>(
          '.jp-MarkdownViewer .jp-RenderedMarkdown'
        )
      ).find(node => node.checkVisibility()) as HTMLElement;
      const list = root.querySelector('ul') as HTMLElement;
      const item = list.querySelector('li') as HTMLElement;
      const computed = getComputedStyle(list);
      const marker = getComputedStyle(item, '::marker');
      const fontSize = parseFloat(computed.fontSize);
      const listBox = list.getBoundingClientRect();
      const itemBox = item.getBoundingClientRect();
      return {
        pagePadding: parseFloat(getComputedStyle(root).paddingLeft),
        padding: parseFloat(computed.paddingLeft) / fontSize,
        gutter: 1.5 * fontSize,
        itemFromList: itemBox.left - listBox.left,
        markerType: getComputedStyle(item).listStyleType,
        markerColor: marker.color
      };
    });
    expect(first.pagePadding).toBe(0);
    expect(first.padding).toBeCloseTo(1.5, 2);
    // The item starts after the reserved gutter, so the first marker is drawn
    // inside the list box rather than clipped at the pane edge.
    expect(first.itemFromList).toBeCloseTo(first.gutter, 1);
    expect(first.markerType).toBe('disc');
    expect(first.markerColor).not.toBe('rgba(0, 0, 0, 0)');
  });

  test('ACC-FORMAT-243-LIST-GAP sets the gap between list items', async ({
    page,
    tmpPath
  }) => {
    const dir = `${tmpPath}`;
    await upload(page, `${dir}/lists.md`, LISTS);
    await applySettings(page, { listItemSpacing: 0.5 });
    await openViewer(page, `${dir}/lists.md`, 'A closing paragraph.');
    await expectRatio(page, 'ul > li:nth-child(2)', 'margin-top', 0.5);
  });

  test('ACC-FORMAT-244-TASK-MARKER removes the bullet of a task item', async ({
    page,
    tmpPath
  }) => {
    const dir = `${tmpPath}`;
    await upload(page, `${dir}/lists.md`, LISTS);
    await applySettings(page, { taskListMarker: 'checkbox' });
    await openViewer(page, `${dir}/lists.md`, 'A closing paragraph.');
    const markers = await page.evaluate(() => {
      const root = Array.from(
        document.querySelectorAll<HTMLElement>(
          '.jp-MarkdownViewer .jp-RenderedMarkdown'
        )
      ).find(node => node.checkVisibility()) as HTMLElement;
      const task = root.querySelector(
        'li:has(input[type="checkbox"])'
      ) as HTMLElement;
      const plain = Array.from(root.querySelectorAll('li')).find(
        li => !li.querySelector('input[type="checkbox"]')
      ) as HTMLElement;
      return {
        task: getComputedStyle(task).listStyleType,
        plain: getComputedStyle(plain).listStyleType
      };
    });
    expect(markers.task).toBe('none');
    expect(markers.plain).toBe('disc');
  });

  test('ACC-FORMAT-245-CODE-WRAP keeps a long line on one line with a scrollbar', async ({
    page,
    tmpPath
  }) => {
    const dir = `${tmpPath}`;
    await upload(page, `${dir}/code.md`, CODE);
    await applySettings(page, { codeWrap: 'scroll' });
    await openViewer(page, `${dir}/code.md`, 'Inline');
    const pre = await page.evaluate(() => {
      const root = Array.from(
        document.querySelectorAll<HTMLElement>(
          '.jp-MarkdownViewer .jp-RenderedMarkdown'
        )
      ).find(node => node.checkVisibility()) as HTMLElement;
      const pre = root.querySelector('pre') as HTMLElement;
      return {
        whiteSpace: getComputedStyle(pre).whiteSpace,
        scrollWidth: pre.scrollWidth,
        clientWidth: pre.clientWidth
      };
    });
    expect(pre.whiteSpace).toBe('pre');
    expect(pre.scrollWidth).toBeGreaterThan(pre.clientWidth);
  });

  test('ACC-FORMAT-246-CODE-INDENT sets the side indent of a top-level code block', async ({
    page,
    tmpPath
  }) => {
    const dir = `${tmpPath}`;
    await upload(page, `${dir}/code.md`, CODE);
    await applySettings(page, { codeBlockIndent: 0 });
    await openViewer(page, `${dir}/code.md`, 'Inline');
    await expectNear(page, 'pre', 'margin-left', 0);
    await expectNear(page, 'pre', 'margin-right', 0);
    // The top and bottom stay at core's 1.5em (rm:403-405).
    await expectRatio(page, 'pre', 'margin-top', 1.5);
  });

  test('ACC-FORMAT-247-CODE-SIZE sets code to 0.9 times the text around it', async ({
    page,
    tmpPath
  }) => {
    const dir = `${tmpPath}`;
    await upload(page, `${dir}/code.md`, CODE);
    await applySettings(page, { codeSize: 0.9 });
    await openViewer(page, `${dir}/code.md`, 'Inline');
    const sizes = await page.evaluate(() => {
      const root = Array.from(
        document.querySelectorAll<HTMLElement>(
          '.jp-MarkdownViewer .jp-RenderedMarkdown'
        )
      ).find(node => node.checkVisibility()) as HTMLElement;
      const text = parseFloat(
        getComputedStyle(root.querySelector('p')!).fontSize
      );
      return {
        text,
        pre: parseFloat(getComputedStyle(root.querySelector('pre')!).fontSize),
        inline: parseFloat(
          getComputedStyle(root.querySelector('p code')!).fontSize
        )
      };
    });
    expect(sizes.pre / sizes.text).toBeCloseTo(0.9, 2);
    expect(sizes.inline / sizes.text).toBeCloseTo(0.9, 2);
  });

  test('ACC-FORMAT-248-CODE-LINES sets the line spacing inside code blocks', async ({
    page,
    tmpPath
  }) => {
    const dir = `${tmpPath}`;
    await upload(page, `${dir}/code.md`, CODE);
    await applySettings(page, { codeLineHeight: 1.6 });
    await openViewer(page, `${dir}/code.md`, 'Inline');
    const pre = await style(page, 'pre', ['line-height']);
    expect(
      parseFloat(pre['line-height']) / parseFloat(pre['font-size'])
    ).toBeCloseTo(1.6, 2);
    // The setting stays inside code blocks: the paragraph holding inline
    // code keeps the line box of the plain paragraph beside it.
    const heights = await page.evaluate(() => {
      const root = Array.from(
        document.querySelectorAll<HTMLElement>(
          '.jp-MarkdownViewer .jp-RenderedMarkdown'
        )
      ).find(node => node.checkVisibility()) as HTMLElement;
      return Array.from(root.querySelectorAll('p'))
        .slice(0, 2)
        .map(paragraph => paragraph.getBoundingClientRect().height);
    });
    expect(Math.abs(heights[0] - heights[1])).toBeLessThanOrEqual(1);
  });

  test('ACC-FORMAT-249-IMAGE-ALIGN centres and right-aligns a standing picture', async ({
    page,
    tmpPath
  }) => {
    const dir = `${tmpPath}`;
    await upload(page, `${dir}/mid.svg`, MID);
    await upload(page, `${dir}/icon.svg`, ICON);
    await upload(page, `${dir}/pictures.md`, PICTURES);
    await openViewer(page, `${dir}/pictures.md`, 'Closing paragraph.');

    const align = async (value: 'center' | 'right') => {
      await applySettings(page, { imageAlignment: value });
      await activateViewer(page);
      return page.evaluate((value: string) => {
        const root = Array.from(
          document.querySelectorAll<HTMLElement>(
            '.jp-MarkdownViewer .jp-RenderedMarkdown'
          )
        ).find(node => node.checkVisibility()) as HTMLElement;
        const paragraph = root.querySelector(
          '[data-jp-advancedmd-figure]'
        ) as HTMLElement;
        const image = paragraph.querySelector('img') as HTMLElement;
        const computed = getComputedStyle(paragraph);
        const box = paragraph.getBoundingClientRect();
        const picture = image.getBoundingClientRect();
        return {
          value,
          align: computed.textAlign,
          left: box.left + parseFloat(computed.paddingLeft),
          right: box.right - parseFloat(computed.paddingRight),
          pictureLeft: picture.left,
          pictureRight: picture.right
        };
      }, value);
    };

    const centered = await align('center');
    expect(centered.align).toBe('center');
    expect(
      Math.abs(
        (centered.pictureLeft + centered.pictureRight) / 2 -
          (centered.left + centered.right) / 2
      )
    ).toBeLessThanOrEqual(1.5);

    const right = await align('right');
    expect(right.align).toBe('right');
    expect(Math.abs(right.pictureRight - right.right)).toBeLessThanOrEqual(1.5);
    expect(right.pictureLeft).toBeGreaterThan(centered.pictureLeft);
  });

  test('ACC-FORMAT-249-IMAGE-ALIGN right-aligns a raw-HTML picture paragraph with an align attribute', async ({
    page,
    tmpPath
  }) => {
    const dir = `${tmpPath}`;
    await upload(page, `${dir}/mid.svg`, MID);
    await upload(page, `${dir}/raw-picture.md`, RAW_PICTURE);
    await openViewer(page, `${dir}/raw-picture.md`, 'Closing paragraph.');
    await applySettings(page, { imageAlignment: 'right' });
    await activateViewer(page);
    const placed = await page.evaluate(() => {
      const root = Array.from(
        document.querySelectorAll<HTMLElement>(
          '.jp-MarkdownViewer .jp-RenderedMarkdown'
        )
      ).find(node => node.checkVisibility()) as HTMLElement;
      const paragraph = root.querySelector('p[align]') as HTMLElement;
      const image = paragraph.querySelector('img') as HTMLElement;
      const computed = getComputedStyle(paragraph);
      const box = paragraph.getBoundingClientRect();
      const picture = image.getBoundingClientRect();
      return {
        marked: paragraph.hasAttribute('data-jp-advancedmd-figure'),
        align: computed.textAlign,
        right: box.right - parseFloat(computed.paddingRight),
        pictureRight: picture.right
      };
    });
    expect(placed.marked).toBe(true);
    expect(placed.align).toBe('right');
    expect(Math.abs(placed.pictureRight - placed.right)).toBeLessThanOrEqual(
      1.5
    );
  });

  test('ACC-FORMAT-250-IMAGE-INLINE leaves pictures beside text, in cells, lists and quotes', async ({
    page,
    tmpPath
  }) => {
    const dir = `${tmpPath}`;
    await upload(page, `${dir}/mid.svg`, MID);
    await upload(page, `${dir}/icon.svg`, ICON);
    await upload(page, `${dir}/pictures.md`, PICTURES);
    await openViewer(page, `${dir}/pictures.md`, 'Closing paragraph.');

    const offsets = () =>
      page.evaluate(() => {
        const root = Array.from(
          document.querySelectorAll<HTMLElement>(
            '.jp-MarkdownViewer .jp-RenderedMarkdown'
          )
        ).find(node => node.checkVisibility()) as HTMLElement;
        const left = (selector: string) => {
          const image = root.querySelector(selector) as HTMLElement;
          return image.getBoundingClientRect().left;
        };
        const inline = Array.from(root.querySelectorAll('p img')).find(
          image => !image.closest('[data-jp-advancedmd-figure]')
        ) as HTMLElement;
        return {
          inline: inline.getBoundingClientRect().left,
          table: left('td img'),
          list: left('li img'),
          quote: left('blockquote img')
        };
      });

    const before = await offsets();
    await applySettings(page, { imageAlignment: 'right' });
    await activateViewer(page);
    const after = await offsets();
    for (const kind of ['inline', 'table', 'list', 'quote'] as const) {
      expect(Math.abs(after[kind] - before[kind])).toBeLessThanOrEqual(1);
    }
  });

  test('ACC-FORMAT-251-IMAGE-WIDTH halves the picture width and keeps its aspect ratio', async ({
    page,
    tmpPath
  }) => {
    const dir = `${tmpPath}`;
    await upload(page, `${dir}/wide.svg`, WIDE);
    await upload(page, `${dir}/width.md`, WIDE_PICTURE);
    await applySettings(page, { imageMaxWidth: 50 });
    await openViewer(page, `${dir}/width.md`, 'Closing paragraph.');
    const image = await page.evaluate(() => {
      const root = Array.from(
        document.querySelectorAll<HTMLElement>(
          '.jp-MarkdownViewer .jp-RenderedMarkdown'
        )
      ).find(node => node.checkVisibility()) as HTMLElement;
      const picture = root.querySelector(
        '[data-jp-advancedmd-figure] img'
      ) as HTMLImageElement;
      const computed = getComputedStyle(root);
      const content =
        root.clientWidth -
        parseFloat(computed.paddingLeft) -
        parseFloat(computed.paddingRight);
      const box = picture.getBoundingClientRect();
      return {
        width: box.width,
        height: box.height,
        content,
        ratio: picture.naturalWidth / picture.naturalHeight
      };
    });
    expect(Math.abs(image.width - image.content * 0.5)).toBeLessThanOrEqual(
      1.5
    );
    expect(
      Math.abs(image.height - image.width / image.ratio)
    ).toBeLessThanOrEqual(1.5);
  });

  test('ACC-FORMAT-252-TABLE-ALIGN places a table left, centre and right', async ({
    page,
    tmpPath
  }) => {
    const dir = `${tmpPath}`;
    await upload(page, `${dir}/tables.md`, TABLES);
    await openViewer(page, `${dir}/tables.md`, 'Closing paragraph.');

    const check = async (value: 'left' | 'center' | 'right') => {
      await applySettings(page, { tableAlignment: value });
      await activateViewer(page);
      return geometry(page, 'table');
    };

    const left = await check('left');
    expect(Math.abs(left.left - left.contentLeft)).toBeLessThanOrEqual(1.5);

    const center = await check('center');
    expect(
      Math.abs(
        center.left - center.contentLeft - (center.contentRight - center.right)
      )
    ).toBeLessThanOrEqual(2);

    const right = await check('right');
    expect(Math.abs(right.right - right.contentRight)).toBeLessThanOrEqual(1.5);
    expect(right.left).toBeGreaterThan(left.left);
  });

  test('ACC-FORMAT-253-TABLE-TEXT sets table text to the document size on request', async ({
    page,
    tmpPath
  }) => {
    const dir = `${tmpPath}`;
    await upload(page, `${dir}/tables.md`, TABLES);
    // The core viewer font size 18 is what body size means; interface, the
    // default, stays at core's 13px.
    await applySettings(page, { fontSize: 18 }, true);
    await openViewer(page, `${dir}/tables.md`, 'Closing paragraph.');
    await expectNear(page, 'td', 'font-size', 13);
    await applySettings(page, { tableTextSize: 'body' });
    await activateViewer(page);
    await expectNear(page, 'td', 'font-size', 18);
    await expectNear(page, 'th', 'font-size', 18);
  });

  test('ACC-FORMAT-254-TABLE-PADDING sets 1em inside table cells', async ({
    page,
    tmpPath
  }) => {
    const dir = `${tmpPath}`;
    await upload(page, `${dir}/tables.md`, TABLES);
    await applySettings(page, { tableCellPadding: 1 });
    await openViewer(page, `${dir}/tables.md`, 'Closing paragraph.');
    // 1em of the 13px table text core sets (rm:431).
    await expectNear(page, 'td', 'padding-top', 13);
    await expectNear(page, 'td', 'padding-left', 13);
    await expectNear(page, 'th', 'padding-top', 13);
    await expectNear(page, 'th', 'padding-left', 13);
  });

  test('ACC-FORMAT-255-TABLE-WIDTH makes a table as wide as the text column', async ({
    page,
    tmpPath
  }) => {
    const dir = `${tmpPath}`;
    await upload(page, `${dir}/tables.md`, TABLES);
    await applySettings(page, { tableWidth: 'full' });
    await openViewer(page, `${dir}/tables.md`, 'Closing paragraph.');
    const table = await geometry(page, 'table');
    expect(Math.abs(table.width - table.contentWidth)).toBeLessThanOrEqual(1.5);
  });

  test('ACC-FORMAT-256-HEADER-ALIGN aligns plain header cells and keeps column alignment', async ({
    page,
    tmpPath
  }) => {
    const dir = `${tmpPath}`;
    await upload(page, `${dir}/tables.md`, TABLES);
    await applySettings(page, { tableHeaderAlign: 'left' });
    await openViewer(page, `${dir}/tables.md`, 'Closing paragraph.');
    const headers = await page.evaluate(() => {
      const root = Array.from(
        document.querySelectorAll<HTMLElement>(
          '.jp-MarkdownViewer .jp-RenderedMarkdown'
        )
      ).find(node => node.checkVisibility()) as HTMLElement;
      const cells = Array.from(root.querySelectorAll('th'));
      const plain = cells.find(cell => !cell.hasAttribute('align'));
      const right = cells.find(cell => cell.getAttribute('align') === 'right');
      return {
        plain: getComputedStyle(plain as HTMLElement).textAlign,
        right: getComputedStyle(right as HTMLElement).textAlign
      };
    });
    expect(headers.plain).toBe('left');
    // The renderer writes a column alignment as an align attribute, which
    // any stylesheet rule would override; the setting leaves it alone.
    expect(headers.right).toMatch(/right$/);
  });

  test('ACC-FORMAT-257-TABLE-VALIGN aligns cell text to the top', async ({
    page,
    tmpPath
  }) => {
    const dir = `${tmpPath}`;
    await upload(page, `${dir}/tables.md`, TABLES);
    await applySettings(page, { tableCellVerticalAlign: 'top' });
    await openViewer(page, `${dir}/tables.md`, 'Closing paragraph.');
    await expect
      .poll(
        async () =>
          (await style(page, 'td', ['vertical-align']))['vertical-align']
      )
      .toBe('top');
  });

  test('ACC-FORMAT-258-QUOTE-INDENT sets the block quote indent to 0.5em', async ({
    page,
    tmpPath
  }) => {
    const dir = `${tmpPath}`;
    await upload(page, `${dir}/blocks.md`, BLOCKS);
    await applySettings(page, { blockquoteIndent: 0.5 });
    await openViewer(page, `${dir}/blocks.md`, 'First paragraph.');
    await expectNear(page, 'blockquote', 'margin-left', 0.5 * BODY);
    await expectNear(page, 'blockquote', 'margin-right', 0.5 * BODY);
  });

  test('ACC-FORMAT-259-LINK-UNDERLINE underlines every link at rest', async ({
    page,
    tmpPath
  }) => {
    const dir = `${tmpPath}`;
    await upload(page, `${dir}/link.md`, LINK);
    await applySettings(page, { linkUnderline: true });
    await openViewer(page, `${dir}/link.md`, 'A link');
    await expect
      .poll(
        async () =>
          (await style(page, 'a', ['text-decoration-line']))[
            'text-decoration-line'
          ]
      )
      .toBe('underline');
    // The rule names both link states, so a visited link is underlined too.
    const selector = await page.evaluate(() => {
      const rules: string[] = [];
      for (const sheet of Array.from(document.styleSheets)) {
        let list: CSSRuleList;
        try {
          list = sheet.cssRules;
        } catch {
          continue;
        }
        for (const rule of Array.from(list)) {
          const text = rule.cssText ?? '';
          if (text.includes('link-underline')) {
            rules.push(text);
          }
        }
      }
      return rules.join('\n');
    });
    expect(selector).toContain(':visited');
  });
});
