import type { Element, Root, RootContent } from "hast";

/**
 * 规则 v1.0.7 第 11 条：公式解析失败（KaTeX throwOnError:false）时只能按纯文本显示公式源码，不得回退成 Markdown 渲染。
 * KaTeX 的错误输出是 <span class="katex-error" title="ParseError: …源码片段…" style="color:…">源码</span>。
 * 这里把它收敛为只含源码文本的 <span class="katex-error">：去掉 title / style 等所有属性，子节点只保留文本。
 * 必须放在 rehype-katex 之后、rehype-sanitize 之前。
 */
function hasClass(el: Element, name: string): boolean {
  const c = el.properties?.className;
  return Array.isArray(c) && c.includes(name);
}

function textOf(node: RootContent | Element): string {
  if (node.type === "text") return node.value;
  if (node.type === "element") return node.children.map((c) => textOf(c as RootContent)).join("");
  return "";
}

function walk(node: Root | Element) {
  for (const child of node.children as RootContent[]) {
    if (child.type !== "element") continue;
    if (hasClass(child, "katex-error")) {
      child.properties = { className: ["katex-error"] };
      child.children = [{ type: "text", value: textOf(child) }];
    } else {
      walk(child);
    }
  }
}

export default function rehypeKatexPlainError() {
  return (tree: Root) => {
    walk(tree);
  };
}
