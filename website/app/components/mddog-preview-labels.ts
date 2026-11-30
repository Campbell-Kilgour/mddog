import { whyMarkdown } from '@/components/why-mddog-data';

/**
 * What each live preview shows. The previews use these as their screen-reader
 * labels, and the Markdown export puts them where the preview tags were.
 */
export const previewLabels = {
  TablesPreview: 'mddog showing a tip alert and a table',
  CodePreview: 'A Rust code block with syntax colors, a warning alert, and a diff',
  DiagramPreview: 'A Mermaid flowchart and a typeset formula in mddog',
  FindPreview: 'walk is typed after /, Enter highlights every match with the current one in orange, then n and N move between them and Esc clears them',
  TocPreview: 't opens the table of contents, J jumps section by section, a click on Squirrels jumps to it, and t closes the sidebar',
  FileListPreview: 'The file list in ~/goodboy: the arrow keys move the selection and the preview follows, typing log narrows it to three files, and Enter opens notes/walk-log.md',
  MarkdownPreview: 'A release plan in mddog with front matter, a note, a task list, tables, lists, a quote, a diff, and a footnote',
  WideTablePreview: 'A pointer drags the scroll bar under a wide table to the right to show its last columns, then drags it back',
  ClaudeCodePreview: 'Claude Code opens plan.md in the mddog pane, then adds a rollout diagram to it, and the pane shows the diagram once Claude saves the file',
  SelectPreview: 'A pointer drags across a phrase to select it, Cmd-c copies it and the status bar says Copied the selection, then a double-click selects one word',
  CodeCopyPreview: 'A pointer hovers the copy button on a code block, a tip says Copy code to clipboard, and a click turns the button into a check and says Copied',
  DiagramButtonsPreview: 'A pointer clicks the expand button on a Mermaid flowchart to show it alone, Esc goes back, then the copy button copies its source',
  LinksPreview: 'A pointer clicks the onboarding guide link in README.md to open docs/onboarding.md, Backspace goes back, then a click on the walk log link opens walk-log.md at its Tuesday heading and Ctrl-o goes back again',
  DetailsPreview: 'A pointer clicks the summary of a details block under Open questions to open it, then clicks again to close it',
  ReloadPreview: 'Neovim on the left types a new line into plan.md and saves it, and mddog on the right reloads to show the new line',
  HeadingsPreview: 'Headings 1 to 3 in glow and in mddog. glow puts heading 1 in a colored box and draws headings 2 and 3 at the same size, told apart only by their # signs. mddog draws each heading at its real size',
  ThemesPreview: 'One page shown in the four built-in themes: Obsidian light and dark, GitHub light and dark',
} as const;

/**
 * Turns the live components in MDX source into text for the Markdown export. Each `<...Preview />` tag
 * becomes a line naming what it shows, `<WhyMddogTable />` becomes its Markdown table, and `<Yes />` and
 * `<No />` become words.
 */
export function previewsToText(markdown: string) {
  return markdown
    .replace(/<WhyMddogTable\b[^>]*\/>/g, whyMarkdown)
    .replace(/<Yes \/>/g, 'Yes')
    .replace(/<No \/>/g, 'No')
    .replace(/<(\w+Preview)\b[^>]*\/>/g, (tag, name: string) =>
    name in previewLabels ? `(Picture: ${previewLabels[name as keyof typeof previewLabels]}.)` : tag,
  );
}
