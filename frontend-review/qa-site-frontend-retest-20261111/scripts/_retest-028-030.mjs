import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { hasExternalImages } from "@/lib/external-images";
import { MarkdownViewer } from "@/components/MarkdownViewer";

const EXT = "https://example.com/a.png";
const ATT = "attachment://att-1";

const outside = [
  ["028-完整式-无定义", "![alt][ref]", true],
  ["028-完整式-定义外链", "![alt][ref]\n\n[ref]: https://example.com/a.png", true],
  ["028-完整式-定义attachment", "![alt][ref]\n\n[ref]: attachment://att-1", true],
  ["028-折叠式-无定义", "![ref][]", true],
  ["028-折叠式-定义外链", "![ref][]\n\n[ref]: https://example.com/a.png", true],
  ["028-折叠式-定义attachment", "![ref][]\n\n[ref]: attachment://att-1", true],
  ["028-快捷式-无定义", "![ref]", true],
  ["028-快捷式-定义外链", "![ref]\n\n[ref]: https://example.com/a.png", true],
  ["028-快捷式-定义attachment", "![ref]\n\n[ref]: attachment://att-1", true],
];

const inside = [
  ["030-公式完整式-无定义", "$![alt][ref]$", true],
  ["030-公式完整式-定义外链", "$![alt][ref]$\n\n[ref]: https://example.com/a.png", true],
  ["030-公式完整式-定义attachment", "$![alt][ref]$\n\n[ref]: attachment://att-1", true],
  ["030-公式折叠式-无定义", "$![ref][]$", true],
  ["030-公式折叠式-定义外链", "$![ref][]$\n\n[ref]: https://example.com/a.png", true],
  ["030-公式折叠式-定义attachment", "$![ref][]$\n\n[ref]: attachment://att-1", true],
  ["030-公式快捷式-无定义", "$![ref]$", true],
  ["030-公式快捷式-定义外链", "$![ref]$\n\n[ref]: https://example.com/a.png", true],
  ["030-公式快捷式-定义attachment", "$![ref]$\n\n[ref]: attachment://att-1", true],
];

const controls = [
  ["对照-围栏完整式", "```\n![alt][ref]\n```\n\n[ref]: https://example.com/a.png", false],
  ["对照-围栏折叠式", "```\n![ref][]\n```\n\n[ref]: https://example.com/a.png", false],
  ["对照-围栏快捷式", "```\n![ref]\n```\n\n[ref]: https://example.com/a.png", false],
  ["对照-围栏三种无定义", "```\n![alt][ref]\n![ref][]\n![ref]\n```\n", false],
  ["对照-行内代码完整式无定义", "前 `![alt][ref]` 后", false],
];

const extras = [
  ["texttt-公式内图片语法", "$\\texttt{![](http://x)}$", true],
];

const all = [...outside, ...inside, ...controls, ...extras];
let fail = 0;
for (const [id, md, expectReject] of all) {
  const actual = hasExternalImages(md);
  let html = "";
  let img = false;
  let evil = false;
  try {
    html = renderToStaticMarkup(createElement(MarkdownViewer, { content: md }));
    img = /<img\b/i.test(html);
    evil = /evil|example\.com\/a\.png|http:\/\/x/i.test(html.replace(/<!--[\s\S]*?-->/g, ""));
    // for reject cases, also flag raw img; for control, img should still not appear (code text)
  } catch (e) {
    console.log(`FAIL  ${id}  render error: ${e instanceof Error ? e.message : e}`);
    fail++;
    continue;
  }
  const okReject = actual === expectReject;
  const okImg = !img;
  if (okReject && okImg) {
    console.log(`PASS  ${id}  reject=${actual} (期望 ${expectReject})  html无<img>`);
  } else {
    console.log(`FAIL  ${id}  reject=${actual} (期望 ${expectReject})  img=${img}  html=${html.slice(0, 180).replace(/\n/g, " ")}`);
    fail++;
  }
}
console.log(`\n合计 ${all.length}，失败 ${fail}，通过 ${all.length - fail}`);
if (fail) process.exit(1);
