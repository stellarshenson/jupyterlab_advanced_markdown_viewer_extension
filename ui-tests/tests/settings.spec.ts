import { expect, test } from '@jupyterlab/galata';

import {
  FILE,
  INITIAL,
  PLUGIN_ID,
  REWRITTEN,
  SUITE_FADE_DURATION,
  SUITE_POLL_INTERVAL,
  closeMenus,
  entry,
  labFixtures,
  openMenu,
  openPreview,
  select,
  settings,
  typeInEditor
} from './helpers';

/**
 * Integration tests of the settings as the reader meets them.
 *
 * The settings editor lists the four settings this extension started with
 * and the 24 formatting settings after them (ACC-FORMAT-221-EDITOR). A user
 * settings file written before the other seven became server options still
 * holds their keys; it loads, the four in it apply and the removed keys
 * change nothing. The seven reach the page from the server configuration,
 * where the suite sets them in jupyter_server_test_config.py.
 */

test.use(labFixtures);

/** The id prefix the settings editor gives the fields of this plugin. */
const FIELD_PREFIX = `jp-SettingsEditor-${PLUGIN_ID}_`;

/** The checkbox the settings editor draws for the live-updates switch. */
const SWITCH = `[id="${FIELD_PREFIX}enabled"]`;

/** The 28 settings the editor lists, by key and title, in their order. */
const LISTED = [
  { key: 'enabled', title: 'Enabled' },
  { key: 'animation', title: 'Animate changes' },
  { key: 'highlight', title: 'Highlight changes' },
  { key: 'author', title: 'Note handle' },
  { key: 'pagePadding', title: 'Page: padding' },
  { key: 'paragraphSpacing', title: 'Paragraphs: spacing' },
  { key: 'paragraphAlign', title: 'Paragraphs: alignment' },
  { key: 'headingSpacingAbove', title: 'Headings: space above' },
  { key: 'headingSpacingBelow', title: 'Headings: space below' },
  { key: 'headingScale', title: 'Headings: size step' },
  { key: 'headingWeight', title: 'Headings: weight' },
  { key: 'listIndent', title: 'Lists: indent' },
  { key: 'listItemSpacing', title: 'Lists: item spacing' },
  { key: 'taskListMarker', title: 'Task lists: marker' },
  { key: 'codeWrap', title: 'Code: line wrapping' },
  { key: 'codeBlockIndent', title: 'Code: block indent' },
  { key: 'codeSize', title: 'Code: size' },
  { key: 'codeLineHeight', title: 'Code: line spacing' },
  { key: 'imageAlignment', title: 'Images: alignment' },
  { key: 'imageMaxWidth', title: 'Images: maximum width' },
  { key: 'tableAlignment', title: 'Tables: alignment' },
  { key: 'tableHeaderAlign', title: 'Tables: header alignment' },
  { key: 'tableCellVerticalAlign', title: 'Tables: vertical alignment' },
  { key: 'tableCellPadding', title: 'Tables: cell padding' },
  { key: 'tableTextSize', title: 'Tables: text size' },
  { key: 'tableWidth', title: 'Tables: width' },
  { key: 'blockquoteIndent', title: 'Block quotes: indent' },
  { key: 'linkUnderline', title: 'Links: underline' }
];

/** How long the editor is given to store a value the reader entered. */
const SAVE_WINDOW = 2000;

/**
 * Open the settings editor on this extension's page.
 */
async function openSettingsEditor(page: any): Promise<void> {
  await page.evaluate(async () => {
    await (window as any).jupyterapp.commands.execute('settingeditor:open', {
      query: 'Advanced Markdown Viewer'
    });
  });
  await expect(page.locator(SWITCH)).toBeVisible();
}

/**
 * The fields the settings editor draws for this plugin, in their order: the
 * key each input is drawn for and the text of the group around it, which
 * holds its title.
 */
function listedFields(
  page: any
): Promise<Array<{ key: string; text: string }>> {
  return page.evaluate(
    (prefix: string) =>
      Array.from(document.querySelectorAll('input, select, textarea'))
        .filter(element => element.id.startsWith(prefix))
        .map(element => ({
          key: element.id.slice(prefix.length),
          text: element.closest('.form-group')?.textContent ?? ''
        })),
    FIELD_PREFIX
  );
}

/**
 * The settings JupyterLab holds for this plugin now, as the editor last wrote
 * them.
 */
function storedSettings(page: any): Promise<Record<string, unknown>> {
  return page.evaluate(async (id: string) => {
    const server = (window as any).jupyterapp.serviceManager.serverSettings;
    const reply = await fetch(`${server.baseUrl}lab/api/settings/${id}`);
    return JSON.parse((await reply.json()).raw);
  }, PLUGIN_ID);
}

test.describe('the settings editor', () => {
  test.use({ mockSettings: settings() });

  test('ACC-FORMAT-221-EDITOR lists the 28 settings in their groups', async ({
    page
  }) => {
    await openSettingsEditor(page);
    const fields = await listedFields(page);
    expect(fields.map(field => field.key)).toEqual(
      LISTED.map(listed => listed.key)
    );
    LISTED.forEach((listed, index) => {
      expect(fields[index].text).toContain(listed.title);
    });
  });
});

/**
 * A user settings file from before the seven server options left the
 * settings: every removed key at a value other than the suite's, beside a
 * handle of its own.
 */
const WITH_REMOVED_KEYS = {
  pollInterval: 1,
  fadeDuration: 500,
  animationSpeed: 80,
  animationJitter: 0.5,
  highlightVisibility: 'high',
  tabCue: false,
  notes: false,
  author: 'galata'
};

/** The command that asks for the note handle, with the one in force. */
const SET_HANDLE = 'advanced-markdown-viewer:set-note-handle';

test.describe('a user settings file holding a removed key', () => {
  test.use({ mockSettings: settings(WITH_REMOVED_KEYS) });

  test('ACC-CONFIG-214-REMOVED-KEYS still loads, the four settings in it apply and the removed keys change nothing', async ({
    page,
    tmpPath
  }) => {
    // The command is offered only once the settings have loaded, and its box
    // holds the handle the file names. A file the registry refused would
    // leave it greyed.
    await expect
      .poll(() =>
        page.evaluate(
          (id: string) => (window as any).jupyterapp.commands.isEnabled(id),
          SET_HANDLE
        )
      )
      .toBe(true);
    await page.evaluate((id: string) => {
      void (window as any).jupyterapp.commands.execute(id);
    }, SET_HANDLE);
    const dialog = page.locator('.jp-Dialog');
    await expect(dialog.locator('input')).toHaveValue('galata');
    await dialog.locator('button.jp-mod-reject').click();
    await expect(dialog).toHaveCount(0);

    // The editor draws no field for a removed key.
    await openSettingsEditor(page);
    expect((await listedFields(page)).map(field => field.key)).toEqual(
      LISTED.map(listed => listed.key)
    );

    // The settings were applied before the preview opened, so it shows what
    // the removed keys would change: the suite's medium strength, not high;
    // the marking entries, not notes off; a marked tab, not the cue off.
    const path = `${tmpPath}/${FILE}`;
    await page.contents.uploadContent(INITIAL, 'text', path);
    await openPreview(page, path);
    await expect(
      page.locator('[data-jp-advancedmd-visibility]')
    ).toHaveAttribute('data-jp-advancedmd-visibility', 'medium');
    await openMenu(page, await select(page, 'first paragraph'));
    await expect(entry(page, 'Add Comment')).toHaveCount(1);
    await expect(entry(page, 'Add Comment')).not.toHaveClass(/lm-mod-hidden/);
    await closeMenus(page);
    await page.contents.uploadContent(REWRITTEN, 'text', path);
    await expect(
      page.locator('.lm-TabBar-tab.jp-AdvancedMd-tabUpdated')
    ).toHaveCount(1, { timeout: 20000 });
  });
});

test.describe('a server option', () => {
  test('ACC-CONFIG-212-SERVER-OPTIONS reaches the page', async ({ page }) => {
    // The server puts the options jupyter_server_test_config.py sets into the
    // page configuration under one key, which the frontend reads at start.
    const options = await page.evaluate(
      () =>
        JSON.parse(
          (document.getElementById('jupyter-config-data') as HTMLElement)
            .textContent as string
        ).advancedMarkdownViewer
    );
    expect(options).toEqual({
      pollInterval: SUITE_POLL_INTERVAL,
      fadeDuration: SUITE_FADE_DURATION,
      animationSpeed: 20,
      animationJitter: 0,
      highlightVisibility: 'medium',
      tabCue: true,
      notes: true
    });
  });
});

/**
 * Turn live updates on or off the way the reader does, and wait until the
 * settings JupyterLab holds say so.
 */
async function setLiveUpdates(page: any, on: boolean): Promise<void> {
  await openSettingsEditor(page);
  await page.locator(SWITCH).setChecked(on);
  await expect
    .poll(async () => (await storedSettings(page)).enabled, {
      timeout: SAVE_WINDOW * 5
    })
    .toBe(on);
}

test.describe('the live-updates switch while a change is held back', () => {
  test.use({ mockSettings: settings() });

  test('DEF-CONFIG-23 lets the held change go, and reports it again once the switch is back on', async ({
    page,
    tmpPath
  }) => {
    const target = `${tmpPath}/${FILE}`;
    await page.contents.uploadContent(INITIAL, 'text', target);
    // The reader types in the editor, the file moves on, and the preview is
    // opened over both: the text they typed over is not on disk any more, so
    // the change is held back with nothing to merge over (DEF-APPLY-90).
    await typeInEditor(page, target, 'UNSAVED WORK');
    await page.contents.uploadContent(REWRITTEN, 'text', target);
    await openPreview(page, target, 'UNSAVED WORK');

    const blocked = page.locator('.lm-TabBar-tab.jp-AdvancedMd-tabBlocked');
    await expect(blocked).toHaveCount(1, { timeout: 20000 });

    // Nothing waits behind the switch: the change held back is let go rather
    // than kept for a moment the reader did not ask for.
    await setLiveUpdates(page, false);
    await expect(blocked).toHaveCount(0);

    // The change is still on disk, so turning the switch back on finds it and
    // reports it again. A change still held would be reported by nothing,
    // which is what this half of the marker proves.
    await setLiveUpdates(page, true);
    await expect(blocked).toHaveCount(1, { timeout: 20000 });
  });
});

test.describe('the settings on the server', () => {
  // Galata answers settings requests in the browser by default. Three of the
  // four cases above still fail when the registry refuses this plugin id. This
  // case turns that answer off, so the settings load from and save to the
  // server.
  test.use({ mockSettings: false, autoGoto: false });

  test('ACC-COMPAT-216-NEWEST-LAB load, survive a reload, take effect and list the extension', async ({
    page
  }) => {
    // Siblings of the markdown-suite extra that still have an underscore in
    // their plugin ids log these failures on JupyterLab 4.6.5, so only a line
    // naming this plugin counts here.
    const failures: string[] = [];
    page.on('console', (message: any) => {
      const text = message.text();
      if (
        text.includes(PLUGIN_ID) &&
        /URI scheme is malformed|forEach is not a function/.test(text)
      ) {
        failures.push(text);
      }
    });
    await page.goto();

    const status = await page.evaluate(
      async ({ id, raw }: { id: string; raw: string }) => {
        const server = (window as any).jupyterapp.serviceManager.serverSettings;
        const reply = await fetch(`${server.baseUrl}lab/api/settings/${id}`, {
          method: 'PUT',
          body: JSON.stringify({ raw })
        });
        return reply.status;
      },
      { id: PLUGIN_ID, raw: JSON.stringify({ author: 'saved-handle' }) }
    );
    expect(status).toBe(204);
    await page.reload();

    // The command is offered only once the settings have loaded, and its box
    // holds the handle they name.
    await expect
      .poll(() =>
        page.evaluate(
          (id: string) => (window as any).jupyterapp.commands.isEnabled(id),
          SET_HANDLE
        )
      )
      .toBe(true);
    await page.evaluate((id: string) => {
      void (window as any).jupyterapp.commands.execute(id);
    }, SET_HANDLE);
    const dialog = page.locator('.jp-Dialog');
    await expect(dialog.locator('input')).toHaveValue('saved-handle');
    await dialog.locator('button.jp-mod-reject').click();
    await expect(dialog).toHaveCount(0);

    await openSettingsEditor(page);
    expect((await listedFields(page)).map(field => field.key)).toEqual(
      LISTED.map(listed => listed.key)
    );

    expect(failures).toEqual([]);
  });
});
