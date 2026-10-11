import MarkdownIt from "markdown-it";
export const markdownParser = new MarkdownIt({
  html: false,
  linkify: true,
  breaks: true,
});
markdownParser.disable("image");
export type MarkdownToken = ReturnType<typeof markdownParser.parse>[number];
export type MarkdownNode = { token: MarkdownToken; children: MarkdownNode[] };
export function parseMarkdown(content: string): MarkdownNode[] {
  const root: MarkdownNode[] = [];
  const stack: MarkdownNode[][] = [root];
  for (const token of markdownParser.parse(content, {})) {
    if (token.nesting === -1) {
      stack.pop();
      continue;
    }
    const node: MarkdownNode = { token, children: [] };
    stack.at(-1)!.push(node);
    if (token.nesting === 1) stack.push(node.children);
  }
  return root;
}
export function safeLink(href: string): boolean {
  try {
    const url = new URL(href);
    return (
      ["https:", "http:"].includes(url.protocol) &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}
