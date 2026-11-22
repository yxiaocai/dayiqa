/**
 * 外链图片校验回归：读取共用样例（与后端共用、语言无关）并断言 hasExternalImages 的结果。
 * 另检查 MarkdownViewer 渲染：任何样例都不得渲染出真实 <img>（附件图片除外）。
 *
 * 运行：npm run check:markdown
 * 样例查找顺序：环境变量 MARKDOWN_IMAGE_CASES；/workspace/dayi-qa/shared/markdown-image-cases.json；
 * 仓库内副本 scripts/fixtures/markdown-image-cases.json（随 zip 分发）。若两份同时存在，内容必须一致。
 */
import fs from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { hasExternalImages } from "@/lib/external-images";
import { MarkdownViewer } from "@/components/MarkdownViewer";
import { buildAttachmentImageSnippet } from "@/lib/attachment-urls";
import { createRequire } from "node:module";
import { errorMessage, ERROR_MESSAGES, courseFieldClientErrors, firstFieldError, fieldErrors } from "@/lib/utils";

type Case = { id: string; markdown: string; expectReject: boolean; note: string };

const here = import.meta.dirname;
const sharedPath = "/workspace/dayi-qa/shared/markdown-image-cases.json";
const repoCopy = path.resolve(here, "fixtures/markdown-image-cases.json");
const envPath = process.env.MARKDOWN_IMAGE_CASES;
const candidates = [envPath, sharedPath, repoCopy].filter((p): p is string => !!p && fs.existsSync(p));
if (candidates.length === 0) {
  console.error("找不到 markdown-image-cases.json");
  process.exit(1);
}
const casesPath = candidates[0];
const load = (p: string) => JSON.parse(fs.readFileSync(p, "utf8")) as Case[];
const cases = load(casesPath);

let failed = 0;
const fail = (msg: string) => {
  failed += 1;
  console.log(`FAIL  ${msg}`);
};

// 共用样例与仓库副本不得漂移
if (fs.existsSync(sharedPath) && fs.existsSync(repoCopy) && !envPath) {
  if (JSON.stringify(load(sharedPath)) !== JSON.stringify(load(repoCopy))) {
    fail(`仓库副本 ${repoCopy} 与共用样例 ${sharedPath} 内容不一致，请同步`);
  }
}

if (!Array.isArray(cases) || cases.some((c) => typeof c.id !== "string" || typeof c.markdown !== "string" || typeof c.expectReject !== "boolean")) {
  console.error("样例格式错误：应为 {id, markdown, expectReject, note}[]");
  process.exit(1);
}
const ids = new Set<string>();
for (const c of cases) {
  if (ids.has(c.id)) fail(`重复的样例 id: ${c.id}`);
  ids.add(c.id);
}

console.log(`样例文件: ${casesPath}`);
console.log(`hasExternalImages（mdast）: ${cases.length} 个样例`);
let passed = 0;
for (const c of cases) {
  const actual = hasExternalImages(c.markdown);
  if (actual === c.expectReject) {
    passed += 1;
    console.log(`PASS  ${c.id}  reject=${actual}`);
  } else {
    fail(`${c.id}  expectReject=${c.expectReject} actual=${actual}  (${c.note})`);
  }
}

// 渲染：任何样例（附件图片除外）都不得渲染出真实 <img>
console.log("\nMarkdownViewer 渲染（不得出现真实 <img>）：");
let renderPassed = 0;
let renderTotal = 0;
for (const c of cases) {
  if (/attachment:\/\//.test(c.markdown) && !c.expectReject) continue;
  renderTotal += 1;
  let html = "";
  try {
    html = renderToStaticMarkup(createElement(MarkdownViewer, { content: c.markdown }));
  } catch (e) {
    fail(`render ${c.id} threw: ${(e as Error).message}`);
    continue;
  }
  if (/<img\b/i.test(html)) {
    fail(`render ${c.id} 渲染出了真实 <img>: ${html.slice(0, 300)}`);
  } else {
    renderPassed += 1;
  }
}
console.log(`  ${renderPassed}/${renderTotal} 通过`);

// 代码内 <img> 应作为文本显示
{
  const html = renderToStaticMarkup(createElement(MarkdownViewer, { content: "```\n<img src=\"https://x.example/a.png\">\n```\n" }));
  if (/&lt;img\b/i.test(html) && !/<img\b/i.test(html)) console.log("PASS  围栏内 <img> 渲染为转义文本");
  else fail(`围栏内 <img> 未渲染为文本: ${html.slice(0, 300)}`);
}

// 规则 v1.0.7 第 11 条：公式不再豁免；渲染端只把 math 节点交给 KaTeX（trust:false），解析失败只显示源码文本
console.log("\nMarkdownViewer：公式绕过与解析失败：");
{
  const render = (md: string) => renderToStaticMarkup(createElement(MarkdownViewer, { content: md }));
  // 任何标签的属性里都不得出现 needle
  const inAttrs = (html: string, needle: string) => (html.match(/<[^>]+>/g) ?? []).some((t) => t.toLowerCase().includes(needle));
  const currency = "花了 $5 买书 ![](http://evil/x.png) 又花了 $10";
  const h1 = render(currency);
  if (!/<img\b/i.test(h1) && !inAttrs(h1, "evil") && !/href=|src=/i.test(h1)) console.log("PASS  「花了 $5 …」：无 <img，任何属性不含 evil");
  else fail(`「花了 $5 …」渲染异常: ${h1.slice(0, 400)}`);
  if (hasExternalImages(currency)) console.log("PASS  「花了 $5 …」提交校验会拒绝");
  else fail("「花了 $5 …」未被校验拒绝");

  for (const md of ["$\\frac{![](http://evil/x.png)$", "$$\n\\frac{ ![](http://evil/x.png)\n$$"] ) {
    const h = render(md);
    const err = h.match(/<span class="katex-error"[^>]*>([\s\S]*?)<\/span>/);
    const problems: string[] = [];
    if (/<img\b/i.test(h)) problems.push("含 <img");
    if (inAttrs(h, "evil") || /href=|src=/i.test(h)) problems.push("属性含 evil / href / src");
    if (!err) problems.push("没有 katex-error 输出");
    else {
      if (/<span class="katex-error">/.test(h) === false) problems.push("katex-error 带有额外属性（title/style）");
      if (/[<]/.test(err[1])) problems.push("katex-error 内含标签，不是纯文本");
      if (!err[1].includes("evil/x.png")) problems.push("katex-error 应只显示公式源码文本");
    }
    if (problems.length) fail(`无效公式 ${JSON.stringify(md)}: ${problems.join("；")}  html=${h.slice(0, 300)}`);
    else console.log(`PASS  无效公式 ${JSON.stringify(md)}：只显示源码纯文本，无 <img`);
  }
}

// 规则 v1.0.7 第 12 条：代码外 <img>/<picture>/<source>/<svg>/<image> 一律不渲染（rehype-sanitize，未使用 rehype-raw）
console.log("\nMarkdownViewer：被禁 HTML 标签不渲染：");
for (const tag of ["img", "picture", "source", "svg", "image"]) {
  const samples = [
    `<${tag} src="https://evil/x.png" href="https://evil/x.png" onerror="alert(1)">`,
    `前 <${tag} src=x> 后`,
    `<${tag.toUpperCase()}\n src=x></${tag.toUpperCase()}>`,
    `<picture><source srcset="https://evil/x.webp"><img src="https://evil/x.png"></picture>`,
  ];
  for (const md of samples) {
    const h = renderToStaticMarkup(createElement(MarkdownViewer, { content: md }));
    const el = new RegExp(`<(img|picture|source|svg|image)[\\s/>]`, "i");
    if (el.test(h) || inAttrsOrText(h)) fail(`<${tag}> 样例仍被渲染: ${JSON.stringify(md)} -> ${h.slice(0, 300)}`);
    else console.log(`PASS  <${tag}> 不渲染: ${JSON.stringify(md).slice(0, 60)}`);
  }
}
function inAttrsOrText(h: string) {
  return /evil/i.test(h);
}

let passed2 = 0;
// 错误文案
const errChecks: [string, string, string][] = [
  ["ATTACHMENT_INVALID", "附件无效，请重新上传", errorMessage({ code: "ATTACHMENT_INVALID", message: "other" })],
  ["INVITE_CODE_INVALID", "邀请码无效或已过期", errorMessage({ code: "INVITE_CODE_INVALID", message: "other" })],
];
// DEF-004：按 details[0].reason 选文案（规则第 14 条），课程表单与提问/回答一致
const imgErr = (reason?: string) => ({
  code: "EXTERNAL_IMAGE_NOT_ALLOWED",
  message: "server text must not be shown",
  details: [{ field: "description", message: "server field text", ...(reason ? { reason } : {}) }],
});
const H = ERROR_MESSAGES.IMAGE_REFERENCE_HINT, U = ERROR_MESSAGES.IMAGE_UPLOAD_HINT, G = ERROR_MESSAGES.EXTERNAL_IMAGE_NOT_ALLOWED;
errChecks.push(
  ["IMAGE_REFERENCE_HINT", H, errorMessage(imgErr("IMAGE_REFERENCE"))],
  ["IMAGE_UPLOAD_HINT", U, errorMessage(imgErr("EXTERNAL_URL"))],
  ["IMAGE_UPLOAD_HINT", U, errorMessage(imgErr("DATA_URI"))],
  ["IMAGE_UPLOAD_HINT", U, errorMessage(imgErr("HTML_TAG"))],
  ["EXTERNAL_IMAGE_NOT_ALLOWED", G, errorMessage(imgErr())],
  ["IMAGE_REFERENCE_HINT", H, firstFieldError(imgErr("IMAGE_REFERENCE"), "name", "description", "term") ?? ""],
  ["IMAGE_REFERENCE_HINT", H, fieldErrors(imgErr("IMAGE_REFERENCE")).description ?? ""],
  ["IMAGE_UPLOAD_HINT", U, fieldErrors(imgErr("EXTERNAL_URL")).description ?? ""],
  ["IMAGE_REFERENCE_HINT", H, courseFieldClientErrors({ description: "这很好![不是图片] (https://example.com/a.png)" }).description ?? ""],
);
if (!H.includes("全角「！」") || !H.includes("加空格") || !H.includes("\\!")) fail("IMAGE_REFERENCE_HINT 缺少三条修改提示");
for (const [code, want, got] of errChecks) {
  if (got === want && ERROR_MESSAGES[code] === want) console.log(`PASS  errorMessage(${code}) = ${want}`);
  else fail(`errorMessage(${code}) 期望 ${want} 实际 ${got}`);
}

// 编辑器插图只产生 ![…](attachment://…)（规则 v1.0.7 第 14 条）
{
  const names = ["a.png", "[1].png", "x](http://evil/y).png", "![z].png", "a]b[c.jpg", "line\nbreak.png", "$x$ `c` <img>.png", "中文 图.JPG", "\\.png"];
  for (const n of names) {
    const snip = buildAttachmentImageSnippet(n, "att-1");
    const ok = /^!\[[^\[\]()<>`\\!$*_~|\r\n]*\]\(attachment:\/\/att-1\)$/.test(snip) && !hasExternalImages(snip) && hasExternalImages(snip) === false;
    if (ok) passed2++;
    else fail(`插图片段不合规：文件名 ${JSON.stringify(n)} → ${JSON.stringify(snip)}`);
  }
  console.log(`  插图片段: ${passed2}/${names.length} 通过（全部为 ![alt](attachment://id)，且不被校验拒绝）`);
  // 默认工具栏的 image 命令会插入 `![](url)`；MdEditorNoImage 必须把它去掉
  const { commands } = createRequire(import.meta.url)("@uiw/react-md-editor") as { commands: { getCommands(): Array<{ name?: string }> } };
  const defaultHasImage = commands.getCommands().some((c) => c.name === "image");
  const wrapper = fs.readFileSync(path.resolve("src/components/MdEditorNoImage.tsx"), "utf8");
  if (defaultHasImage && /filter\(\(c\) => c\.name !== "image"\)/.test(wrapper) && /commands=\{toolbarCommands\}/.test(wrapper)) {
    console.log("PASS  编辑器工具栏已去掉默认 image 命令（默认工具栏含 image，MdEditorNoImage 过滤）");
  } else fail("编辑器工具栏未去掉默认 image 命令");
}
if (hasExternalImages(buildAttachmentImageSnippet("a.png", "att-1") + "\n\n![](http://x/y.png)") !== true) fail("插图片段与外链图并存时应拒绝");

console.log(`\n共用样例: ${passed}/${cases.length} 通过`);
if (failed) {
  console.error(`${failed} 项失败`);
  process.exit(1);
}
console.log("All markdown checks passed");
