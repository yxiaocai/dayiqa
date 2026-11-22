/**
 * 公式渲染（KaTeX）统一配置，MarkdownViewer 与 MarkdownEditor 预览共用。
 *
 * 规则 v1.0.7 第 7 条要求 trust 必须为 false，禁用 \includegraphics、\href、\url、\htmlClass、\htmlData 等
 * 可加载外部资源或生成链接/属性的命令。第 11 条已撤销公式的外链图片校验豁免（公式值照常校验，见 external-images.ts），
 * trust:false 仍是第二道防线。解析失败时只显示源码纯文本（rehype-katex-plain-error.ts）。回归测试：npm run check:katex。
 */
export const katexOptions = {
  trust: false,
  throwOnError: false,
  strict: "ignore",
  maxSize: 50,
  maxExpand: 1000,
  output: "htmlAndMathml",
} as const;
