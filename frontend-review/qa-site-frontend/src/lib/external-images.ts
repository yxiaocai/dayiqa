/**
 * 外链图片校验（规则 v1.0.7 第 1、10、11、12 条）：以 CommonMark + GFM + remark-math 的解析结果（mdast）为准。
 * 与 MarkdownViewer 使用同一套 remark 插件（remark-parse + remark-gfm + remark-math）。
 *
 * 豁免（只保留给代码，按纯文本显示、不会出图）：code（``` / ~~~ 围栏、未闭合围栏、缩进代码块）、inlineCode。
 *
 * 公式不再豁免（第 11 条，撤销原第 7 条）：remark-math 会把成对 $ 之间整段当公式，例如
 * 「花了 $5 买书 ![](http://evil/x.png) 又花了 $10」。math / inlineMath 节点的值（node.value）这样检查，任一命中即整单拒绝：
 *   1. html 标签名边界正则 FORBIDDEN_HTML 直接扫原始值；
 *   2. 保守扫描 MATH_IMAGE_SCAN = /!\[[^\]]*\](?!\(\s*attachment:\/\/)/ 扫原始值（命中 `![…]` 且其后不是 `(attachment://`：覆盖行内非附件图、![x][ref]、![x] 快捷式）；
 *   3. 把原始值当 Markdown，用 remark-parse + remark-gfm（不含 remark-math）重新解析，
 *      对结果套用与正文相同的 image / imageReference / html·text 标签规则（代码仍豁免；其中不再有公式节点）。
 *   正常公式如 $a<b$、$a < b$、$x^2$ 不受影响。
 *
 * 拒绝（代码之外，含公式内）：
 *  - image：URL 不是 attachment://（含 http(s)、//、data:、相对路径、空 URL）
 *  - imageReference：一律拒绝
 *  - html 节点含 <img、<picture、<source、<svg、<image（不分大小写，按标签名边界判定：<sourced> 不算 <source>，第 10、12 条）
 *  - 同一判定也用于 text 节点：形如 `<img` 结尾、`<svg/onload=x>`、`< img src=x>` 的畸形写法不会被 CommonMark 解析成 html 节点，
 *    而是文本（渲染时只是转义文字），但后端对「畸形的 <img 文本」同样拒绝（api.md 6.5），为口径一致一并拒绝
 *
 * 使用 processor.parse（同步）；不用正则剥代码。
 */

import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import type { Root } from "mdast";

const markdownProcessor = unified().use(remarkParse).use(remarkGfm).use(remarkMath);
/** 公式值重新解析用：同一套 remark-parse + remark-gfm，不含 remark-math */
const mathValueProcessor = unified().use(remarkParse).use(remarkGfm);

export function parseMarkdown(markdown: string): Root {
  return markdownProcessor.parse(markdown ?? "") as Root;
}

type MdNode = {
  type: string;
  url?: string;
  value?: string;
  children?: MdNode[];
};

const ATTACHMENT_PREFIX = "attachment://";
/** 解析为代码的节点：整棵子树豁免（公式不再豁免，见 checkMarkdown） */
const EXEMPT_TYPES = new Set(["code", "inlineCode"]);
const MATH_TYPES = new Set(["math", "inlineMath"]);
/** 公式原始值的保守扫描：`![…]` 之后不是 `(attachment://` 即命中（行内非附件图、![x][ref]、![x] 快捷式） */
export const MATH_IMAGE_SCAN = /!\[[^\]]*\](?!\(\s*attachment:\/\/)/;
/** 标签名边界（规则 v1.0.7 第 10、12 条，前后端统一）：<sourced>、<imgx> 不算 */
const FORBIDDEN_HTML = /<\s*(img|picture|source|svg|image)(?=[\s/>]|$)/i;

function isAttachmentUrl(url: string | undefined | null): boolean {
  const value = (url ?? "").trim();
  return value.startsWith(ATTACHMENT_PREFIX) && value.length > ATTACHMENT_PREFIX.length;
}

function walkMarkdown(node: MdNode, visit: (node: MdNode) => boolean | void) {
  if (EXEMPT_TYPES.has(node.type)) return;
  if (visit(node) === false) return;
  for (const child of node.children ?? []) {
    walkMarkdown(child, visit);
  }
}

/** 对一棵 mdast 套规则；mathValue 为 true 表示这是公式值的重新解析（其中没有公式节点） */
function scanTree(tree: MdNode): boolean {
  let found = false;
  walkMarkdown(tree, (node) => {
    if (node.type === "image" && !isAttachmentUrl(node.url)) found = true;
    else if (node.type === "imageReference") found = true;
    else if ((node.type === "html" || node.type === "text") && FORBIDDEN_HTML.test(node.value ?? "")) found = true;
    else if (MATH_TYPES.has(node.type)) found = mathValueRejected(node.value ?? "");
    if (found) return false;
  });
  return found;
}

function mathValueRejected(value: string): boolean {
  if (FORBIDDEN_HTML.test(value) || MATH_IMAGE_SCAN.test(value)) return true;
  return scanTree(mathValueProcessor.parse(value) as unknown as MdNode);
}

function checkMarkdown(markdown: string): boolean {
  return scanTree(parseMarkdown(markdown ?? "") as unknown as MdNode);
}

/** 代码之外（含公式内）是否含外链图片、data: 图片、imageReference，或裸 HTML 图片类标签 */
export function hasExternalImages(markdown: string): boolean {
  return checkMarkdown(markdown ?? "");
}

/** 正文中（代码外）引用的 attachment:// id，用于提交时归属校验 */
export function collectReferencedAttachmentIds(markdown: string): string[] {
  const tree = parseMarkdown(markdown ?? "") as unknown as MdNode;
  const ids = new Set<string>();
  walkMarkdown(tree, (node) => {
    if (node.type === "image" && isAttachmentUrl(node.url)) {
      const id = (node.url ?? "").trim().slice(ATTACHMENT_PREFIX.length).trim();
      if (id) ids.add(id);
    }
  });
  return [...ids];
}
