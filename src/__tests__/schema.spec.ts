/**
 * The settings declaration JupyterLab validates user settings against.
 *
 * The settings editor lists the four settings a reader changes for
 * themselves; the other seven are server options the frontend reads from the
 * page config. Every declared setting has a type and the default the code
 * falls back to, and a key the schema does not declare is accepted, so a
 * user settings file that still holds a removed setting loads.
 *
 * The file the package ships is read here, so this test sees exactly what
 * JupyterLab loads, and the defaults are imported from src/controller.ts
 * rather than restated, so code that stopped agreeing with the declaration
 * fails here.
 */

import plugin from '../../schema/plugin.json';

import { DEFAULT_SETTINGS, HIGHLIGHT_VISIBILITIES } from '../controller';
import { FORMAT_CHOICES, FORMAT_RANGES } from '../format';
import { COMMANDS } from '../index';
import { DEFAULT_AUTHOR } from '../notes';

// src/index.ts is the plugin declaration, so importing the commands from it
// also loads the packages the declaration names its tokens from, and one of
// those ships JavaScript jest cannot parse. The tokens are named here and
// never called, so an empty module in their place is enough.
jest.mock('@jupyterlab/application', () => ({}));
jest.mock('@jupyterlab/apputils', () => ({}));
jest.mock('@jupyterlab/markdownviewer', () => ({}));
jest.mock('@jupyterlab/settingregistry', () => ({}));

/**
 * The validator the settings registry runs over a user settings file.
 */
const { DefaultSchemaValidator } = jest.requireActual(
  '@jupyterlab/settingregistry'
) as typeof import('@jupyterlab/settingregistry');

/**
 * One declared setting, as far as this test reads it.
 */
interface IDeclaration {
  title?: string;
  type?: string;
  description?: string;
  default?: unknown;
  minimum?: number;
  maximum?: number;
  oneOf?: { const: string; title: string }[];
}

const schema = plugin as {
  'jupyter.lab.shortcuts': unknown[];
  properties: Record<string, IDeclaration>;
};

const declarations = Object.entries(schema.properties);

/**
 * The settings the editor lists, in the order it lists them: the four that
 * predate the formatting settings, then the 24 of the formatting feature
 * (ACC-FORMAT-221-EDITOR).
 */
const KEYS = [
  'enabled',
  'animation',
  'highlight',
  'author',
  'pagePadding',
  'paragraphSpacing',
  'paragraphAlign',
  'headingSpacingAbove',
  'headingSpacingBelow',
  'headingScale',
  'headingWeight',
  'listIndent',
  'listItemSpacing',
  'taskListMarker',
  'codeWrap',
  'codeBlockIndent',
  'codeSize',
  'codeLineHeight',
  'imageAlignment',
  'imageMaxWidth',
  'tableAlignment',
  'tableHeaderAlign',
  'tableCellVerticalAlign',
  'tableCellPadding',
  'tableTextSize',
  'tableWidth',
  'blockquoteIndent',
  'linkUnderline'
] as const;

const TITLES = [
  'Enabled',
  'Animate changes',
  'Highlight changes',
  'Note handle',
  'Page: padding',
  'Paragraphs: spacing',
  'Paragraphs: alignment',
  'Headings: space above',
  'Headings: space below',
  'Headings: size step',
  'Headings: weight',
  'Lists: indent',
  'Lists: item spacing',
  'Task lists: marker',
  'Code: line wrapping',
  'Code: block indent',
  'Code: size',
  'Code: line spacing',
  'Images: alignment',
  'Images: maximum width',
  'Tables: alignment',
  'Tables: header alignment',
  'Tables: vertical alignment',
  'Tables: cell padding',
  'Tables: text size',
  'Tables: width',
  'Block quotes: indent',
  'Links: underline'
];

describe('the settings schema', () => {
  it('ACC-FORMAT-221-EDITOR lists the 28 settings in order, each described in at most two sentences', () => {
    const defaults: Record<string, unknown> = {};
    const types: Record<string, string> = {};
    for (const [key, declaration] of declarations) {
      defaults[key] = declaration.default;
      types[key] = declaration.type ?? 'none';
      // A sentence ends with a full stop and a space or the end of the text.
      expect(
        declaration.description?.match(/\.(\s|$)/g)?.length
      ).toBeLessThanOrEqual(2);
    }
    expect(Object.keys(defaults)).toEqual(KEYS);
    expect(declarations.map(([, declaration]) => declaration.title)).toEqual(
      TITLES
    );
    // Every formatting title opens with its group in the settings editor.
    const groups = [
      'Page',
      'Paragraphs',
      'Headings',
      'Lists',
      'Task lists',
      'Code',
      'Images',
      'Tables',
      'Block quotes',
      'Links'
    ];
    for (const [index, key] of KEYS.entries()) {
      if (index < 4) {
        continue;
      }
      const title = schema.properties[key].title ?? '';
      expect(groups.some(group => title.startsWith(`${group}: `))).toBe(true);
    }
    for (const key of KEYS) {
      expect(defaults[key]).toEqual(DEFAULT_SETTINGS[key]);
      expect(types[key]).toBe(
        key === 'headingWeight' ? 'integer' : typeof DEFAULT_SETTINGS[key]
      );
    }
  });

  it('ACC-FORMAT-222-RANGES declares a minimum and maximum for every number setting and the choices for every choice setting', () => {
    for (const [key, range] of Object.entries(FORMAT_RANGES)) {
      expect(schema.properties[key].type).toBe(
        key === 'headingWeight' ? 'integer' : 'number'
      );
      expect(schema.properties[key].minimum).toBe(range.minimum);
      expect(schema.properties[key].maximum).toBe(range.maximum);
    }
    for (const [key, choices] of Object.entries(FORMAT_CHOICES)) {
      expect(schema.properties[key].type).toBe('string');
      const declared = schema.properties[key].oneOf ?? [];
      expect(declared.map(choice => choice.const)).toEqual(choices);
      expect(declared.map(choice => choice.title)).toEqual(
        choices.map(choice => choice[0].toUpperCase() + choice.slice(1))
      );
    }
    expect(schema.properties.linkUnderline.type).toBe('boolean');
    // Every formatting setting is a declared range, a choice or the boolean.
    const formatting = KEYS.slice(4);
    expect(
      [
        ...Object.keys(FORMAT_RANGES),
        ...Object.keys(FORMAT_CHOICES),
        'linkUnderline'
      ].sort()
    ).toEqual([...formatting].sort());
  });

  it('names the default handle in the author setting it describes', () => {
    // The description tells the reader what an empty setting writes, and
    // the word it names is the one the code writes, so retuning the
    // constant cannot leave the settings editor saying the old one.
    expect(schema.properties.author.description).toContain(
      `@${DEFAULT_AUTHOR}`
    );
  });

  it('accepts a settings file holding a removed key', () => {
    // The keys an older release declared, as a user settings file written
    // then still holds them. The registry refuses the whole file when the
    // validator reports an error, so none may be reported.
    const user = {
      enabled: false,
      pollInterval: 1,
      fadeDuration: 30000,
      animationSpeed: 80,
      animationJitter: 0.25,
      highlightVisibility: 'medium',
      tabCue: false,
      notes: false
    };
    const settings = {
      // The key the validator files the schema under; the plugin id would be
      // read as a URI whose scheme the validator's URI parser refuses.
      id: 'plugin',
      raw: JSON.stringify(user),
      schema: plugin,
      data: { composite: {}, user: {} },
      version: ''
    };

    expect(
      new DefaultSchemaValidator().validateData(settings as any)
    ).toBeNull();
    // The kept setting in the same file still applies.
    expect(settings.data.composite).toMatchObject({ enabled: false });
  });

  /**
   * ACC-ANIM-143. A fresh install animates: nothing has to be switched on and
   * the speed is not the crawl the first releases shipped. The schema carries
   * only the switch; the speed and the jitter are the code's own defaults.
   */
  it('animates a change out of the box, at 75 characters per second with a quarter of jitter', () => {
    expect(schema.properties.animation.default).toBe(true);
    expect(DEFAULT_SETTINGS.animation).toBe(true);
    expect(DEFAULT_SETTINGS.animationSpeed).toBe(75);
    expect(DEFAULT_SETTINGS.animationJitter).toBe(0.25);
  });

  /**
   * ACC-HILITE-21. The highlight stays five seconds once the change has
   * finished arriving.
   */
  it('keeps a highlight for five seconds out of the box', () => {
    expect(DEFAULT_SETTINGS.fadeDuration).toBe(5000);
  });

  /**
   * ACC-HILITE-140. The code knows the three strengths, faintest first, and
   * starts at the middle one.
   */
  it('knows the three highlight strengths and starts at the middle one', () => {
    expect(HIGHLIGHT_VISIBILITIES).toEqual(['low', 'medium', 'high']);
    expect(DEFAULT_SETTINGS.highlightVisibility).toBe('medium');
  });

  it('binds the mark-selection command over the preview', () => {
    // The keydown lands on the viewer node, which is focusable and is what a
    // click in the preview or a Tab focuses, so the binding is scoped to it.
    expect(schema['jupyter.lab.shortcuts']).toEqual([
      {
        command: COMMANDS.markSelection,
        keys: ['Accel Shift M'],
        selector: '.jp-MarkdownViewer'
      }
    ]);
  });
});
