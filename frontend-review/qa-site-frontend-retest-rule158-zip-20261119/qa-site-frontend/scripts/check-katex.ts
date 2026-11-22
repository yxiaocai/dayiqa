/**
 * KaTeX 安全配置回归（规则 v1.0.7 第 7 条）：
 * 使用 src/lib/katex-options.ts，渲染会加载外部资源或生成链接/属性的命令，
 * 断言输出中没有 <img、href=，也没有 'https://x'；并断言选项与规定值一致。
 * 说明：trust:false 时 KaTeX 把不支持的命令渲染为红色的命令名文本，同时 MathML 的
 * <annotation encoding="application/x-tex"> 会原样回显 TeX 源码（惰性文本，不是属性、不加载资源）。
 * 因此「输出中没有 https://x」按「去掉 <annotation> 后的输出」断言；
 * 另外严格断言：任何标签属性里都不得出现 https://x。
 * 同时检查整条渲染管线（MarkdownViewer）。
 *
 * 运行：npm run check:katex
 */
import katex from "katex";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { katexOptions } from "@/lib/katex-options";
import { MarkdownViewer } from "@/components/MarkdownViewer";

let failed = 0;
const fail = (m: string) => {
  failed += 1;
  console.log(`FAIL  ${m}`);
};

const expected = { trust: false, throwOnError: false, strict: "ignore", maxSize: 50, maxExpand: 1000, output: "htmlAndMathml" };
if (JSON.stringify(Object.entries(katexOptions).sort()) === JSON.stringify(Object.entries(expected).sort())) {
  console.log(`PASS  katexOptions = ${JSON.stringify(katexOptions)}`);
} else {
  fail(`katexOptions 与规定值不一致: ${JSON.stringify(katexOptions)}`);
}

/** 去掉 MathML 的 TeX 源码注释（惰性文本回显） */
const stripAnnotation = (html: string) => html.replace(/<annotation\b[^>]*>[\s\S]*?<\/annotation>/gi, "");
/** 任一标签的属性中是否含 needle */
const inAttributes = (html: string, needle: string) => (html.match(/<[^>]+>/g) ?? []).some((tag) => tag.includes(needle));
const exprs = [
  "\\includegraphics{https://x/y.png}",
  "\\href{https://x}{a}",
  "\\url{https://x}",
  "\\htmlClass{a}{b}",
  "\\htmlData{a=b}{c}",
];

let passed = 0;
for (const expr of exprs) {
  const html = katex.renderToString(expr, { ...katexOptions });
  const problems: string[] = [];
  if (/<img\b/i.test(html)) problems.push("含 <img");
  if (/href=/i.test(html)) problems.push("含 href=");
  if (stripAnnotation(html).includes("https://x")) problems.push("含 https://x（去掉 <annotation> 后）");
  if (inAttributes(html, "https://x")) problems.push("标签属性含 https://x");
  if (/\bsrc=/i.test(html)) problems.push("含 src=");
  if (/data-a=/i.test(html)) problems.push("含 data-a=");
  if (problems.length) fail(`${expr}: ${problems.join(", ")}`);
  else {
    passed += 1;
    console.log(`PASS  ${expr}`);
  }
}

// 整条管线（remark-math → rehype-katex → sanitize）
let pipePassed = 0;
for (const expr of exprs) {
  for (const md of [`$${expr}$`, `$$\n${expr}\n$$`]) {
    const html = renderToStaticMarkup(createElement(MarkdownViewer, { content: md }));
    if (/<img\b/i.test(html) || /href=/i.test(html) || /\bsrc=/i.test(html) || inAttributes(html, "https://x")) {
      fail(`pipeline ${JSON.stringify(md)}: ${html.slice(0, 300)}`);
    } else pipePassed += 1;
  }
}

console.log(`\nKaTeX 直接渲染: ${passed}/${exprs.length} 通过；MarkdownViewer 管线: ${pipePassed}/${exprs.length * 2} 通过`);
if (failed) {
  console.error(`${failed} 项失败`);
  process.exit(1);
}
// 保证 rehype-katex 实际渲染用的 KaTeX 与声明一致（只装一份，npm overrides 锁定）
{
  const { createRequire: cr } = await import("node:module");
  const used = cr(process.cwd() + "/node_modules/rehype-katex/index.js")("katex/package.json").version;
  const declared = cr(process.cwd() + "/package.json")("katex/package.json").version;
  if (used !== "0.19.1" || used !== declared) {
    console.error(`FAIL  rehype-katex 实际使用 katex ${used}，声明 ${declared}`);
    process.exit(1);
  }
  console.log(`PASS  rehype-katex 实际使用 katex ${used}`);
}

console.log("All KaTeX checks passed");

