import hljs from "highlight.js/lib/core";
import javascript from "highlight.js/lib/languages/javascript";
import typescript from "highlight.js/lib/languages/typescript";
import python from "highlight.js/lib/languages/python";
import json from "highlight.js/lib/languages/json";
import css from "highlight.js/lib/languages/css";
import bash from "highlight.js/lib/languages/bash";
import sql from "highlight.js/lib/languages/sql";
import plaintext from "highlight.js/lib/languages/plaintext";
for (const [name, definition] of Object.entries({
  javascript,
  typescript,
  python,
  json,
  css,
  bash,
  sql,
  plaintext,
}))
  hljs.registerLanguage(name, definition);
export function highlightCode(code: string, language: string) {
  const selected = language.trim().split(/\s/)[0].toLowerCase();
  return hljs.highlight(code, {
    language: hljs.getLanguage(selected) ? selected : "plaintext",
    ignoreIllegals: true,
  }).value;
}
