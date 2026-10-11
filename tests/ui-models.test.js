const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const ts = require("typescript");
function load(relative, context = {}) {
  const code = ts.transpileModule(
    fs.readFileSync(require.resolve(relative), "utf8"),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
    },
  ).outputText;
  const exports = {};
  vm.runInNewContext(code, { exports, require, URL, Error, ...context });
  return exports;
}
const { resolveRoute } = load("../src/lib/navigation.ts");
const { markdownParser, parseMarkdown, safeLink } = load(
  "../src/lib/markdown.ts",
);
const { highlightCode } = load("../src/lib/highlight.ts");
test("Legacy saved destinations resolve into the four hubs without losing sub-screens", () => {
  assert.equal(resolveRoute("pdfNotes").workspace, "pdf");
  assert.equal(resolveRoute("planner").hub, "workspace");
  assert.equal(resolveRoute("clipboard").memory, "clipboard");
  assert.equal(resolveRoute("permissions").settings, "permissions");
  assert.equal(resolveRoute("research").mode, "research");
  assert.equal(resolveRoute("home").hub, "chat");
  assert.equal(resolveRoute("invalid").hub, "chat");
});
test("Markdown renders code structure while disabling raw HTML and external images", () => {
  const nodes = parseMarkdown(
    "# Heading\n\n```typescript\nconst value = 1;\n```",
  );
  assert.equal(nodes[0].token.type, "heading_open");
  assert.equal(nodes[1].token.type, "fence");
  const html = markdownParser.render(
    "<script>alert(1)</script>\n\n![image](https://example.com/private.png)",
  );
  assert.doesNotMatch(html, /<script|<img/);
  assert.equal(safeLink("javascript:alert(1)"), false);
  assert.equal(safeLink("file:///private"), false);
  assert.equal(safeLink("https://user:secret@example.com/"), false);
  assert.equal(safeLink("https://example.com/source"), true);
});
test("Code highlighting escapes executable HTML even for unknown languages", () => {
  const malicious = "<img src=x onerror=alert(1)><script>alert(2)</script>";
  for (const language of ["javascript", "missing"]) {
    const result = highlightCode(malicious, language);
    assert.doesNotMatch(result, /<img|<script/);
    assert.match(result, /&lt;/);
  }
  assert.match(highlightCode("const value = 1;", "typescript"), /hljs-keyword/);
});

test("Approved links use desktop permission gates without a browser fallback on denial", async () => {
  let approved = true;
  let denied = false;
  const browserCalls = [];
  const deviceCalls = [];
  const notices = [];
  const window = {};
  const { openApprovedLink } = load("../src/lib/openLink.ts", {
    window,
    require: (name) => {
      if (name === "react-native")
        return { Linking: { openURL: async (url) => browserCalls.push(url) } };
      if (name === "./api")
        return {
          executeBackendAction: async (type, payload) => {
            if (denied) throw new Error("Website permission is off.");
            deviceCalls.push({ type, payload });
            return { ok: true };
          },
        };
      if (name === "./dialogs")
        return {
          confirmAction: async () => approved,
          notifyUser: (...args) => notices.push(args),
        };
      if (name === "./markdown") return { safeLink };
      throw new Error(`Unexpected import ${name}`);
    },
  });
  const url = "https://example.com/source";
  await openApprovedLink(url);
  assert.deepEqual(browserCalls, [url]);
  window.tokyoDesktop = {};
  await openApprovedLink(url);
  assert.equal(deviceCalls[0].type, "open_website");
  assert.equal(deviceCalls[0].payload.url, url);
  denied = true;
  await openApprovedLink(url);
  assert.match(notices.at(-1)[1], /permission is off/);
  assert.equal(browserCalls.length, 1);
  approved = false;
  await openApprovedLink(url);
  await openApprovedLink("javascript:alert(1)");
  assert.equal(deviceCalls.length, 1);
  assert.equal(notices.at(-1)[0], "Link blocked");
});
