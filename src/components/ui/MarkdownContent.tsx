import { useMemo, type ReactNode } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import {
  parseMarkdown,
  safeLink,
  type MarkdownNode,
  type MarkdownToken,
} from "../../lib/markdown";
import { openApprovedLink } from "../../lib/openLink";
import { colors, spacing } from "../../lib/theme";
import { CodeBlock } from "../chat/CodeBlock";
function inline(tokens: MarkdownToken[], prefix: string): ReactNode[] {
  const output: ReactNode[] = [];
  for (let index = 0; index < tokens.length; index++) {
    const token = tokens[index];
    const key = `${prefix}-${index}`;
    if (token.nesting === 1) {
      let end = index + 1;
      let depth = 1;
      while (end < tokens.length) {
        depth += tokens[end].nesting;
        if (!depth) break;
        end++;
      }
      const children = inline(tokens.slice(index + 1, end), key);
      index = end;
      const href = String(token.attrGet("href") || "");
      output.push(
        <Text
          key={key}
          style={
            token.type === "strong_open"
              ? styles.bold
              : token.type === "em_open"
                ? styles.italic
                : token.type === "s_open"
                  ? styles.strike
                  : token.type === "link_open"
                    ? styles.link
                    : undefined
          }
          onPress={
            token.type === "link_open" && safeLink(href)
              ? () => {
                  void openApprovedLink(href);
                }
              : undefined
          }
        >
          {children}
        </Text>,
      );
    } else if (token.type === "softbreak" || token.type === "hardbreak")
      output.push("\n");
    else if (token.type === "code_inline")
      output.push(
        <Text key={key} style={styles.code}>
          {token.content}
        </Text>,
      );
    else output.push(token.content);
  }
  return output;
}
function blocks(nodes: MarkdownNode[], prefix = "md"): ReactNode[] {
  return nodes.map(({ token, children }, index) => {
    const key = `${prefix}-${index}`;
    if (token.type === "fence" || token.type === "code_block")
      return <CodeBlock key={key} code={token.content} language={token.info} />;
    if (token.type === "inline")
      return (
        <Text key={key} selectable style={styles.body}>
          {inline(token.children || [], key)}
        </Text>
      );
    if (token.type === "heading_open")
      return (
        <View key={key} style={styles.heading}>
          <Text
            selectable
            style={[
              styles.body,
              {
                fontWeight: "700",
                fontSize:
                  token.tag === "h1" ? 22 : token.tag === "h2" ? 18 : 16,
              },
            ]}
          >
            {children.flatMap((child) =>
              inline(child.token.children || [], key),
            )}
          </Text>
        </View>
      );
    if (token.type === "hr") return <View key={key} style={styles.rule} />;
    if (
      token.type === "bullet_list_open" ||
      token.type === "ordered_list_open"
    ) {
      const start = Number(token.attrGet("start") || 1);
      return (
        <View key={key} style={styles.list}>
          {children.map((child, item) => (
            <View key={`${key}-${item}`} style={styles.listItem}>
              <Text style={styles.marker}>
                {token.type === "ordered_list_open"
                  ? `${start + item}.`
                  : "\u2022"}
              </Text>
              <View style={{ flex: 1, minWidth: 0 }}>
                {blocks(child.children, `${key}-${item}`)}
              </View>
            </View>
          ))}
        </View>
      );
    }
    if (token.type === "table_open")
      return (
        <ScrollView horizontal key={key} style={styles.table}>
          {blocks(children, key)}
        </ScrollView>
      );
    if (token.type === "tr_open")
      return (
        <View key={key} style={{ flexDirection: "row" }}>
          {children.map((cell, i) => (
            <View key={i} style={styles.cell}>
              {blocks(cell.children, `${key}-${i}`)}
            </View>
          ))}
        </View>
      );
    return (
      <View
        key={key}
        style={
          token.type === "blockquote_open"
            ? styles.quote
            : token.type === "paragraph_open"
              ? styles.paragraph
              : undefined
        }
      >
        {blocks(children, key)}
      </View>
    );
  });
}
export function MarkdownContent({ content }: { content: string }) {
  const nodes = useMemo(() => parseMarkdown(content), [content]);
  return <View style={{ minWidth: 0, maxWidth: "100%" }}>{blocks(nodes)}</View>;
}
const styles = StyleSheet.create({
  body: { color: colors.text, fontSize: 15, lineHeight: 22 },
  paragraph: { marginBottom: spacing.sm },
  heading: { marginTop: spacing.md, marginBottom: spacing.sm },
  bold: { fontWeight: "700" },
  italic: { fontStyle: "italic" },
  strike: { textDecorationLine: "line-through" },
  link: { color: colors.primary, textDecorationLine: "underline" },
  code: {
    fontFamily: "monospace",
    backgroundColor: colors.surfaceHover,
    color: colors.primary,
  },
  quote: {
    borderLeftWidth: 2,
    borderColor: colors.muted,
    paddingLeft: spacing.md,
    marginVertical: spacing.sm,
  },
  rule: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: spacing.md,
  },
  list: { marginBottom: spacing.sm, gap: spacing.xs },
  listItem: { flexDirection: "row", gap: spacing.sm },
  marker: { color: colors.muted, lineHeight: 22, minWidth: 18 },
  table: { marginVertical: spacing.sm },
  cell: {
    width: 180,
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
});
