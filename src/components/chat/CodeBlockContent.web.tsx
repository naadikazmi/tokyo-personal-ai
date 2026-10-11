import { useMemo } from "react";
import { highlightCode } from "../../lib/highlight";
import { theme } from "../../lib/theme";
export function CodeBlockContent({
  code,
  language,
}: {
  code: string;
  language: string;
}) {
  const html = useMemo(() => highlightCode(code, language), [code, language]);
  return (
    <>
      <style>
        {
          ".tokyo-code .hljs-keyword,.tokyo-code .hljs-literal{color:#F0ABFC}.tokyo-code .hljs-string{color:#6EE7B7}.tokyo-code .hljs-number{color:#FCD34D}.tokyo-code .hljs-title,.tokyo-code .hljs-property{color:#67E8F9}.tokyo-code .hljs-comment{color:#9CA3AF}.tokyo-code .hljs-built_in{color:#93C5FD}"
        }
      </style>
      <pre
        className="tokyo-code"
        style={{
          margin: 0,
          color: theme.colors.text,
          fontFamily: theme.typography.fontMono,
          fontSize: 13,
          lineHeight: "20px",
          whiteSpace: "pre",
          tabSize: 2,
        }}
      >
        <code dangerouslySetInnerHTML={{ __html: html }} />
      </pre>
    </>
  );
}
