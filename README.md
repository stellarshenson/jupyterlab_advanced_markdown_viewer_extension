# jupyterlab_advanced_markdown_viewer_extension

[![GitHub Actions](https://github.com/stellarshenson/jupyterlab_advanced_markdown_viewer_extension/actions/workflows/build.yml/badge.svg)](https://github.com/stellarshenson/jupyterlab_advanced_markdown_viewer_extension/actions/workflows/build.yml)
[![npm version](https://img.shields.io/npm/v/@stellarshenson/jupyterlab-advanced-markdown-viewer-extension.svg)](https://www.npmjs.com/package/@stellarshenson/jupyterlab-advanced-markdown-viewer-extension)
[![PyPI version](https://img.shields.io/pypi/v/jupyterlab-advanced-markdown-viewer-extension.svg)](https://pypi.org/project/jupyterlab-advanced-markdown-viewer-extension/)
[![Total PyPI downloads](https://static.pepy.tech/badge/jupyterlab-advanced-markdown-viewer-extension)](https://pepy.tech/project/jupyterlab-advanced-markdown-viewer-extension)
[![JupyterLab 4](https://img.shields.io/badge/JupyterLab-4-orange.svg)](https://jupyterlab.readthedocs.io/en/stable/)
[![Brought To You By KOLOMOLO](https://img.shields.io/badge/Brought%20To%20You%20By-KOLOMOLO-00ffff?style=flat)](https://kolomolo.com)
[![Donate PayPal](https://img.shields.io/badge/Donate-PayPal-blue?style=flat)](https://www.paypal.com/donate/?hosted_button_id=B4KPBJDLLXTSA)

See the changes an AI agent, or any other program, makes to a Markdown file as it makes them. The JupyterLab Markdown Preview shows each change without a reload: added text is typed in on green, and removed text is struck through on red, then deleted. While the agent works, you can mark passages and write notes on them, stored in the Markdown file itself.

## Features

- **Changes show as they are written** - the Markdown Preview shows a change to the file within half a second, with no reload
- **Watch each change happen** - added text is typed in on green; removed text is struck through on red, then deleted
- **Your place is kept** - the preview keeps the same text in view when the file changes outside it or is typed in beside it, and its pictures stay on screen instead of loading again
- **See which tab changed** - a half-filled circle that swaps sides while changes arrive, faster the more often the file changes, a dot in the theme brand colour for changes you have not looked at yet, a red square for a change held back or dropped where it met your unsaved edits, a cross for a deleted file
- **Unsaved edits are kept** - a change from disk lands around your unsaved edits; where it overlaps or sits right beside them your text stands and the tab shows a red square; when the part that is dropped adds or removes a code fence or an HTML comment marker, such as a mark, none of the change is shown; save to keep your version, or choose File, Reload Markdown File from Disk to take the file's
- **Mark and note while the agent writes** - six colours, notes on a passage or on the whole document, all listed beside the preview
- **Notes are stored in the file** - as HTML comments that other Markdown renderers do not show; a note line an agent adds appears in the thread
- **Copy the document, or one passage of it, for an email** - **Copy Content** in the preview's context menu puts the selected passage on the clipboard as basic HTML, or the whole rendered document when nothing is selected, without the theme's colours, the marks' paint or any styling
- **Copy the address of a link** - **Copy link address** in the context menu of a link puts the address the link opens on the clipboard
- **Copy a picture** - **Copy image** in the context menu of a PNG, JPEG or other raster picture puts the picture on the clipboard, ready to paste into an email or a document

## Screenshots

The screenshots use a dark theme; the colours of changes and marks change with the active JupyterLab theme.

![A change being typed into the Markdown Preview](docs/images/animation-01.png)

A change arriving from disk: "Monday." is struck through on red before it is deleted, "Tuesday." has been typed in on green, and two new lines are still being typed. The half-filled circle on the report.md tab shows that the file changed.

![The notes panel beside the preview](docs/images/notes-01-panel.png)

Notes beside the preview: a note on the whole document, then three marked passages. Each note shows who wrote it and when, and all of them are stored in report.md as HTML comments.

## Usage

- Right-click a Markdown file in the file browser and choose **Open With**, then **Markdown Preview**. From then on a change arriving from disk is highlighted, and the tab shows an icon until you look
- Select a passage in the preview, right-click and pick a colour under **Mark**; or select with caret browsing (F7) and press Ctrl Shift M (Cmd Shift M on macOS). Choose **Add Comment** to mark and write a note in one step. Shift Enter in the note box saves it; Enter on its own starts a new line. The first note you write asks for the initials your notes are signed with, and **Set note handle** in the command palette changes them afterwards
- Right-click a drawn Mermaid diagram and pick a colour under **Mark**, or choose **Add Comment**: the whole picture is covered in the mark's colour, and its row in the notes panel starts with the Mermaid icon
- Press the plus in the notes panel header for a note on the document as a whole; the panel is shown from the badge at the top right of the preview or from Show notes in the context menu. The context menu and the palette offer no entry for the document note itself
- Click a row in the panel to reveal its passage and open its thread; click the row's top line, or press Enter on the row, to close it again. The eye and the trash at the right of the top line act on the whole mark: the eye shows whether the mark is visible or hidden, and pressing it closes the mark, which hides it until the panel's Show hidden control lists it. The first entry is the comment, every entry after it a reply, listed one after another; each carries an edit icon and an x that deletes it, both shown while the pointer is on the note. The colour swatch at the left of a row rolls the other colours down: pick one to recolour the mark. The caret at the header's left edge collapses the panel to a strip of ticks, the cross hides it. With the panel hidden, the notes badge at the top right of the preview brings it back. Where a change from disk has taken a marked passage away, the row says unanchored and a thin bar stands in the preview at the place the mark began, so you can still see where the note belongs
- Right-click the preview and choose **Copy Content** to put the selected passage on the clipboard as basic HTML, or the whole rendered document when nothing is selected: headings, lists, tables, links and code, with no colours or styling, ready to paste into an email. A selected table row keeps the table its cells sit in, and a selected fenced block keeps the line breaks of its program. The same entry is in the command palette
- Right-click a link in the preview and choose **Copy link address**. A link to another file gives that file's address on the server, and the paragraph mark beside a hovered heading gives the address of that heading
- Right-click a picture in the preview and choose **Copy image** to put it on the clipboard at the size of its file. The entry is not offered on an SVG picture or a drawn Mermaid diagram, which `jupyterlab_export_svg_as_png_extension` copies and saves as PNG, nor on a picture from another website, nor in a lab opened over plain http from another computer, where the browser gives a page no clipboard for pictures; hold Shift while you right-click to get the browser's own menu, which copies it

## Agent skill

The skill in `.agents/skills/jupyterlab-advanced-markdown-viewer-extension` teaches an AI assistant the marks this extension stores in the file. With it, the assistant can:

- mark passages in the six colours
- comment on a passage or on the whole document
- answer and close your comments
- watch a file for new comments, with the bundled `scripts/watch-marks.py`

`pip install` puts the skill in `share/jupyter/agents/skills` of the Python environment, where no agent looks. Link it once, with the Python that runs JupyterLab:

```bash
mkdir -p ~/.agents/skills && ln -sfn "$(python -c 'import sys; print(sys.prefix)')/share/jupyter/agents/skills/jupyterlab-advanced-markdown-viewer-extension" ~/.agents/skills/jupyterlab-advanced-markdown-viewer-extension
```

Agents that read `.agents/skills` also find it in a clone of this repository. To use it from a clone in Claude Code, run this from the root of the clone:

```bash
mkdir -p ~/.claude/skills && ln -sfn "$PWD/.agents/skills/jupyterlab-advanced-markdown-viewer-extension" ~/.claude/skills/jupyterlab-advanced-markdown-viewer-extension
```

## Limitations

- A file open only in an editor is not followed; open it in the Markdown Preview. A preview opened over unsaved edits after the file had already changed holds that change back, and a save then meets JupyterLab's own File Changed dialog
- On network drives, Windows drives under WSL2 and other mounts that raise no file events, the first change can take up to 10 seconds (`poll_interval`) to show; after it, the file is checked every second
- A line an agent appends during the few milliseconds a mark is being written can be lost
- A program that keeps the file open while it writes has to open it for appending (`>>`, not `>`); a program that keeps the file open for plain writing overwrites its own newest text after each mark
- On a file with mixed line endings, a mark made while an agent appends can still raise the File Changed dialog
- With unsaved edits, a new mark stays in the document and reaches the file with your next save
- With live updates off, or without the server extension, a mark is saved through JupyterLab, whose File Changed dialog can appear if an agent wrote in between; Reload from Disk keeps the agent's text and drops the new mark
- Showing, collapsing or hiding the notes panel stores that state in the file as an HTML comment

## Settings

All settings live under Settings, Advanced Settings Editor, Advanced Markdown Viewer.

- `enabled` - on by default; off, the preview keeps what it showed until the document is reloaded; marks and notes still work
- `animation` - on by default; changes play out as typing
- `highlight` - green and red backgrounds on changed text
- `author` - the handle a note line opens with, without the leading @; empty writes `@user`, and the first note you write asks you for one
- **Page** - `pagePadding`: the space between the viewer edge and the text
- **Paragraphs** - `paragraphSpacing` and `paragraphAlign`: the gap below each block and the alignment of paragraph text
- **Headings** - `headingSpacingAbove`, `headingSpacingBelow`, `headingScale` and `headingWeight`: the space around a heading, the size step between levels and the font weight
- **Lists** - `listIndent` and `listItemSpacing`: the indent of each list level and the gap between list items
- **Task lists** - `taskListMarker`: keep the bullet beside a checkbox, or hide it so the checkbox alone marks the item
- **Code** - `codeWrap`, `codeBlockIndent`, `codeSize` and `codeLineHeight`: wrap or scroll long lines, indent top-level code blocks, size code and space its lines
- **Images** - `imageAlignment` and `imageMaxWidth`: place a picture that stands in a paragraph of its own and limit its width
- **Tables** - `tableAlignment`, `tableHeaderAlign`, `tableCellVerticalAlign`, `tableCellPadding`, `tableTextSize` and `tableWidth`: place a table, align and space its cells, size its text and set its width
- **Block quotes** - `blockquoteIndent`: the left and right indent of a quote
- **Links** - `linkUnderline`: underline every link in the viewer

## Server configuration

An administrator sets the other options for every user in the Jupyter server configuration. A change takes effect when the server restarts and the page is reloaded. As JSON, in `jupyter_server_config.json` or in a file under `jupyter_server_config.d/`:

```json
{ "AdvancedMarkdownViewer": { "fade_duration": 3000 } }
```

In Python, in `jupyter_server_config.py`:

```python
c.AdvancedMarkdownViewer.fade_duration = 3000
```

A value in any `jupyter_server_config.json` or `jupyter_server_config.py` takes precedence over the same option in any file under `jupyter_server_config.d/`, whichever configuration directory each file is in.

- `poll_interval` - 10 by default; the interval of the fallback check for filesystems that raise no file events, in seconds, at least 1; file events through the server extension are the primary path, so a lower value does not make updates faster
- `fade_duration` - 5000 by default; how long the highlight stays on changed text, in milliseconds; it rises over 0.5 s and fades away over the last 0.75 s
- `animation_speed` - 75 by default; typing and deletion speed in characters per second on average; 0 shows a change at once
- `animation_jitter` - 0.25 by default; how far each character's time may stray from the even time at that speed, as a share of that time, from 0 to 1; 0 types evenly
- `highlight_visibility` - `medium` by default; how strong the highlight backgrounds are: `low`, `medium` or `high`
- `tab_cue` - on by default; the markers on the document tab
- `notes` - on by default; off hides the panel, the marks and the marking entries, and leaves the markers in the file alone

## Requirements

- JupyterLab >= 4.7.0
- Python >= 3.12

## Install

To install the extension, execute:

```bash
pip install jupyterlab_advanced_markdown_viewer_extension
```

To upgrade from an earlier version, execute
`pip install -U jupyterlab_advanced_markdown_viewer_extension`, then restart the server before you
change a setting or write a note, so that settings saved under the old name carry over. A
`disabledExtensions` entry or an `overrides.json` key under the old name no longer applies: write
the new name, `@stellarshenson/jupyterlab-advanced-markdown-viewer-extension`, and in an
`overrides.json` key keep the `:plugin` ending. The six extensions of the `markdown-suite` extra
stay installed.

## The Markdown suite

The install above brings only one more extension with it:
`jupyterlab_paste_content_as_markdown_extension`, which pastes formatted clipboard content as
Markdown. The optional extra `markdown-suite` adds the six extensions in the table below.

On JupyterLab 4.6.5 and later, an extension of that table whose name in `jupyter labextension list` holds an
underscore does not load its settings: its saved file stays on disk unread, it runs on its defaults
and it is missing from the Settings Editor.

```bash
pip install -U "jupyterlab_advanced_markdown_viewer_extension[markdown-suite]"
```

Each adds one thing in JupyterLab's Markdown handling, and this extension is built to work beside
all of them:

| Extension                                       | What it adds                                                                 |
| ----------------------------------------------- | ---------------------------------------------------------------------------- |
| `jupyterlab_github_markdown_alerts_extension`   | GitHub alert blocks render, such as `> [!NOTE]` and `> [!WARNING]`           |
| `jupyterlab_edit_markdown_at_content_extension` | Opens the editor at the line you were reading in the preview                 |
| `jupyterlab_markdown_insert_content_extension`  | Inserts reusable content blocks, starting with a generated table of contents |
| `jupyterlab_export_markdown_extension`          | Exports a Markdown file to PDF, DOCX and HTML                                |
| `jupyterlab_refresh_view_extension`             | A Refresh View command reloads a file from disk, keeping the scroll position |
| `jupyterlab_colourful_tab_extension`            | Pastel tab colours, so many open documents stay tellable apart               |

Each one also works on its own. Each version floor is the first PyPI release of that sibling with a
scoped npm name, so `pip install -U` with the extra moves an older sibling to a release that loads
settings on JupyterLab 4.6.5 and later. Settings saved under the old name stay on disk unread, unless
`stellars_jupyterlab_extensions` 1.1.16 or newer is installed, which copies them at server start.
None of the six is imported, required or linked by this extension's code, so an older one degrades
rather than breaks.

## The core patches

The optional extra `core-patches` adds `jupyterlab_core_patches_extension`, which carries the fixes
for Table of Contents navigation, scrolling when switching tabs and syntax colours.

If you hold `jupyterlab_markdown_viewer_toc_fix`, `jupyterlab_markdown_switch_tab_scrolling_fix` or
`jupyterlab_markdown_syntax_rendering_fix`, remove them first, because they register the same plugins
as the core patches and JupyterLab does not start. An upgrade from 1.0.38 leaves them installed.
If you hold another package that the section
[Replace the bundle and the discrete packages](https://github.com/stellarshenson/jupyterlab_core_patches_extension#replace-the-bundle-and-the-discrete-packages)
of the project page lists, remove it too, for the same reason.

```bash
pip uninstall jupyterlab_markdown_viewer_toc_fix jupyterlab_markdown_switch_tab_scrolling_fix jupyterlab_markdown_syntax_rendering_fix
```

Then install the extra:

```bash
pip install -U "jupyterlab_advanced_markdown_viewer_extension[core-patches]"
```

To install both extras:

```bash
pip install -U "jupyterlab_advanced_markdown_viewer_extension[core-patches,markdown-suite]"
```

## Uninstall

To remove the extension, execute:

```bash
pip uninstall jupyterlab_advanced_markdown_viewer_extension
```
