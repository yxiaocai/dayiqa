import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import type { Nodes, Root } from 'mdast';
import { AppException } from '../errors/app-exception';

/**
 * Markdown 图片校验工具（PRD 规则 11 / v1.0.6 第 9 条 / v1.0.7 第 1、10、11、12 条，api.md 6.5）。
 * 课程描述、提问、回答、追问 / 评论都应在保存前调用，后续问答模块直接复用。
 *
 * 规则：
 *  - 图片只允许 `attachment://<id>` 形式（小写协议）；
 *  - 在**代码之外**出现外链图片（`![](http(s)://…)`、协议相对 `//…`、相对路径、`javascript:` 等）、`data:` 图片、
 *    引用式图片（第 14 条：完整式 `![a][ref]` / 折叠式 `![ref][]` / 快捷式 `![ref]`，不论有无定义、定义指向什么，一律拒）、裸 HTML `<img>` / `<picture>` / `<source>` / `<svg>` / `<image>`
 *    （标签名边界、不分大小写，`<sourced>` 不算）一律整单拒绝：`400 EXTERNAL_IMAGE_NOT_ALLOWED`，不剥离后保存；
 *  - **只豁免代码**：围栏代码块（``` 与 ~~~，含未闭合围栏——按 CommonMark 一直到文末都是代码）、缩进代码块、
 *    行内代码（含多个反引号包裹的）里的内容按纯文本显示，不参与校验；
 *  - **公式不豁免**（v1.0.7 第 11 条，撤销第 7 条）：remark-math 会把成对 `$` 之间的整段（如「花了 $5 买书 ![](http://evil/x.png) 又花了 $10」）
 *    当作行内公式，公式没有放图片的正当需要，所以公式节点（`math` / `inlineMath`，含未闭合的块级公式延续到文末）里的文本照常校验：
 *    把公式文本用**不含 remark-math** 的 remark-parse + remark-gfm 再解析一遍，走同样的检查（其中的代码仍豁免），
 *    并对公式**原始文本**跑保守正则 `/!\[[^\]]*\](?!\(\s*attachment:\/\/)/`：出现 `![…]` 而后面不是 `(attachment://` 即拒
 *    （含 `![x]`、`![x][ref]`、`![x](https://…)`、不完整的写法；公式内嵌的代码里出现也拒——v1.0.7 第 14 条「公式内宁严勿松，优先于代码豁免」）。正常公式（`$a<b$`、`$\\frac{1}{2}$`、`$[a](b)$`）不受影响；
 *  - 区分「是不是代码 / 公式」用与前端**同一套**解析器，不用正则：unified 11.0.5 + remark-parse 11.0.0（micromark 4.0.3）
 *    + remark-gfm 4.0.1（micromark-extension-gfm 3.0.0）+ remark-math 6.0.0（micromark-extension-math 3.1.0），
 *    均为精确版本、默认配置。解析成 mdast 后遍历：跳过 `code`、`inlineCode`；`math`、`inlineMath` 按上面处理；
 *    其余节点里检查 `image`、`imageReference`（一律拒）、`html`、`text`（畸形 `<img`），以及被解析成普通文字的未定义引用式图片（对源码、代码范围置空后跑保守正则，奇数个反斜杠转义的不算，见 IMAGE_SYNTAX_GLOBAL）；
 *  - 前端 KaTeX 必须 `trust: false`；公式解析失败时只能按纯文本显示公式源码，不得回退成 Markdown 渲染；
 *  - 这些包是纯 ESM，本项目编译为 CommonJS：运行时依赖 Node 的 `require(esm)`（Node ≥ 20.19 / 22.12），
 *    jest 里用 jest.config.js 的 transformIgnorePatterns 把它们交给 ts-jest 转成 CJS；
 *  - 普通文字链接 `[文字](url)` 不在本工具范围（协议白名单见 api.md 6.5，由渲染 / 链接校验负责）。
 *
 * TODO（附件模块完成后，PRD v1.0.7 第 5 条）：`attachment://<id>` 引用的归属校验——附件存在、未删除、状态为 complete 或 ready、
 * 上传者是当前用户、`course_id` 与内容所属课程一致；任一不满足一律 `400 ATTACHMENT_INVALID`，不区分原因，整单拒绝。
 * 本工具只返回解析出的 attachmentIds，供附件模块接手，这里不伪造归属校验，也尚未定义该错误码。
 */
export const EXTERNAL_IMAGE_MESSAGE = '不可使用外链图片，请先上传后再用 attachment:// 引用';
/** 因「引用式 / 快捷式写法」被拒时的文案（PRD v1.0.7 第 14 条；错误码仍是 EXTERNAL_IMAGE_NOT_ALLOWED，另带 details[0].reason = IMAGE_REFERENCE） */
export const REFERENCE_IMAGE_MESSAGE =
  '正文含有引用式图片写法（如 ![文字] 或 ![文字][ref]），不允许使用。如果这里的「!」不是要插图，请把 ! 换成全角「！」、在 ! 和 [ 之间加空格，或写成 \\!；如需插图，请上传图片后插入。';

const ATTACHMENT_REF = /^attachment:\/\/([A-Za-z0-9][A-Za-z0-9_-]{0,63})$/;
/** HTML 里这些标签一旦出现（不论属性）即视为图片：只对 html / text 节点的内容检查，代码里的不看 */
const HTML_IMAGE_TAG = /<\s*(?:img|image|picture|source|svg)(?=[\s/>]|$)/i;
/** 公式原始文本的保守扫描：出现 `![…]` 且后面不是 `(attachment://` 即拒（行内 / 引用式 / 快捷式图片写法，哪怕不完整；与前端同一条正则） */
const IMAGE_SYNTAX_IN_FORMULA = /!\[[^\]]*\](?!\(\s*attachment:\/\/)/;

/**
 * 未定义（或写法不完整）的引用式图片 `![a][nope]` / `![ref][]` / `![ref]`：CommonMark 把它们解析成普通 text，不会出 imageReference 节点，
 * 所以对**源码**再扫一遍（PRD v1.0.7 第 14 条：引用式不论有无定义、完整 / 折叠 / 快捷一律拒绝）。与前端同一口径：
 *  - 先把解析出的 code / inlineCode（不在公式内的代码）所占的源码范围置空，代码内的 `![…]` 不算；
 *  - 对剩下的源码跑 `/!\[[^\]]*\](?!\(\s*attachment:\/\/)/`（出现 `![…]` 而后面不是 `(attachment://` 即拒）；
 *  - 转义：`!` 前连续反斜杠为**奇数**个时 `\![…]` 是转义的字面文字，不算图片；**偶数**个（`\\![a][nope]`）反斜杠自己被转义，`![…]` 仍是图片写法，拒。
 * 公式内的代码不是 code 节点（公式整体是 math 节点），所以不会被置空，公式内嵌代码里的 `![…]` 同样被拒（第 14 条，宁严勿松）。
 * 取舍：文字里恰好出现的 `x![0]`、不完整的 `![x](https://…`（无右括号）也会被拒。
 */
const IMAGE_SYNTAX_GLOBAL = /!\[[^\]]*\](?!\(\s*attachment:\/\/)/g;

/** 把 [start, end) 范围内的字符换成空格（保持长度不变） */
function blank(text: string, ranges: Array<[number, number]>): string {
  if (ranges.length === 0) return text;
  let out = '';
  let last = 0;
  for (const [a, b] of [...ranges].sort((x, y) => x[0] - y[0])) {
    if (a < last) continue;
    out += text.slice(last, a) + ' '.repeat(b - a);
    last = b;
  }
  return out + text.slice(last);
}

/** `!` 前连续反斜杠为奇数个 → 被转义（字面文字）；偶数个 → 反斜杠自己被转义，`![…]` 仍是图片写法 */
function isEscaped(source: string, bangIndex: number): boolean {
  let backslashes = 0;
  for (let i = bangIndex - 1; i >= 0 && source[i] === '\\'; i--) backslashes++;
  return backslashes % 2 === 1;
}

/** 单例处理器：CommonMark（remark-parse）+ GFM + 公式，默认配置，与前端同版本同插件 */
const processor = unified().use(remarkParse).use(remarkGfm).use(remarkMath);
/** 公式文本的再解析用：不含 remark-math，公式里不会再有「公式」，代码仍被识别 */
const formulaProcessor = unified().use(remarkParse).use(remarkGfm);

/** 这些节点的内容按「代码」处理，整棵子树跳过 */
const CODE = new Set(['code', 'inlineCode']);
const FORMULA = new Set(['math', 'inlineMath']);

/** 被拒原因（PRD v1.0.7 第 14 条，写进 400 EXTERNAL_IMAGE_NOT_ALLOWED 的 details[0].reason） */
export type ImageRejectReason = 'EXTERNAL_URL' | 'DATA_URI' | 'IMAGE_REFERENCE' | 'HTML_TAG';

export interface ImageViolation {
  reason: ImageRejectReason;
  /** 在正文中的大致位置（UTF-16 偏移），用来按文档顺序挑第一个；公式内的按公式起点 + 公式内偏移估算 */
  offset: number;
}

export interface MarkdownImageScan {
  /** 违规项（含原因与位置），按发现顺序，不回给客户端 */
  violations: ImageViolation[];
  /** 合法的 attachment:// 引用 id（去重） */
  attachmentIds: string[];
  /** 代码与公式之外是否有非空白文字（含非图片的 HTML） */
  hasText: boolean;
  /** 是否含图片 / 代码（块或行内）/ 公式——规则 11「标题 + 图片 / 代码 / 公式且正文字数为零」允许提交 */
  hasMedia: boolean;
}

/** 图片地址的分类：data: → DATA_URI，其余（http(s)、协议相对、相对路径、javascript: 等）→ EXTERNAL_URL */
function urlReason(url: string): ImageRejectReason {
  return /^data:/i.test(url.trim()) ? 'DATA_URI' : 'EXTERNAL_URL';
}

/**
 * 保守正则命中的 `![…]` 按实际写法归类：紧跟 `(` 的是行内写法（哪怕括号没闭合），看括号里的地址归 DATA_URI / EXTERNAL_URL；
 * 其余（`![a][ref]`、`![ref][]`、`![ref]`、`![ref] (…)`）归 IMAGE_REFERENCE。
 */
function looseMatchReason(source: string, m: RegExpMatchArray): ImageRejectReason {
  const end = (m.index ?? 0) + m[0].length;
  if (source[end] !== '(') return 'IMAGE_REFERENCE';
  return urlReason(source.slice(end + 1, end + 1 + 40).replace(/^[\s<]+/, ''));
}

export function scanMarkdownImages(text: string): MarkdownImageScan {
  const violations: ImageViolation[] = [];
  const ids = new Set<string>();
  let hasText = false;
  let hasMedia = false;
  const codeRanges: Array<[number, number]> = [];
  const offsetOf = (n: Nodes, base: number) => base + (n.position?.start.offset ?? 0);
  const judge = (url: string, offset: number) => {
    const u = url.trim();
    const m = ATTACHMENT_REF.exec(u);
    if (m) ids.add(m[1]);
    else violations.push({ reason: urlReason(u), offset });
  };

  // 迭代而非递归：避免极深的嵌套（如上千层引用块）撑爆调用栈。work 里的每一项是一棵待检查的树，
  // inFormula 表示它来自公式文本，base 是公式在正文中的起点（用来把公式内偏移折算成正文偏移）。
  const work: Array<{ root: Root; inFormula: boolean; base: number }> = [
    { root: processor.parse(text) as Root, inFormula: false, base: 0 },
  ];
  while (work.length > 0) {
    const { root, inFormula, base } = work.pop()!;
    const stack: Nodes[] = [root];
    while (stack.length > 0) {
      const n = stack.pop()!;
      if (CODE.has(n.type)) {
        hasMedia = true;
        const pos = n.position;
        if (!inFormula && pos?.start.offset !== undefined && pos.end.offset !== undefined) {
          codeRanges.push([pos.start.offset, pos.end.offset]);
        }
        continue;
      }
      if (FORMULA.has(n.type)) {
        // 公式节点：内容照常校验（v1.0.7 第 11 条）；再解析时不带 remark-math，所以其中的代码仍豁免（但见下面的保守正则，第 14 条）
        hasMedia = true;
        const value = (n as { value: string }).value;
        const start = offsetOf(n, base);
        const m = value.match(IMAGE_SYNTAX_IN_FORMULA);
        if (m) violations.push({ reason: looseMatchReason(value, m), offset: start + (m.index ?? 0) });
        work.push({ root: formulaProcessor.parse(value) as Root, inFormula: true, base: start });
        continue;
      }
      if (n.type === 'image') {
        hasMedia = true;
        judge(n.url, offsetOf(n, base));
      } else if (n.type === 'imageReference') {
        // 引用式图片一律拒绝（与前端共用样例一致）：只允许行内 `![](attachment://id)`
        hasMedia = true;
        violations.push({ reason: 'IMAGE_REFERENCE', offset: offsetOf(n, base) });
      } else if (n.type === 'html' || n.type === 'text') {
        // text 也查：`<img/src=x>`、`<img src=x`（未闭合）这类 CommonMark 不认作标签、但浏览器可能当图片的畸形写法，宁可拒绝
        const m = n.value.match(HTML_IMAGE_TAG);
        if (m) violations.push({ reason: 'HTML_TAG', offset: offsetOf(n, base) + (m.index ?? 0) });
      }
      if (!inFormula && (n.type === 'text' || n.type === 'html') && n.value.trim() !== '') hasText = true;
      if ('children' in n) for (const c of n.children as Nodes[]) stack.push(c);
    }
  }
  // 第 14 条：未定义 / 折叠 / 快捷式引用式图片等 CommonMark 解析成文字的写法，在源码上扫（代码范围置空后）
  const masked = blank(text, codeRanges);
  for (const m of masked.matchAll(IMAGE_SYNTAX_GLOBAL)) {
    if (isEscaped(masked, m.index ?? 0)) continue;
    violations.push({ reason: looseMatchReason(masked, m), offset: m.index ?? 0 });
  }
  return { violations, attachmentIds: [...ids], hasText, hasMedia };
}

/** 第一个违规（按正文位置；同位置先发现者优先——AST 节点先于源码扫描） */
export function firstViolation(scan: { violations: ImageViolation[] }): ImageViolation | null {
  let best: ImageViolation | null = null;
  for (const v of scan.violations) if (!best || v.offset < best.offset) best = v;
  return best;
}

const REASON_MESSAGE: Record<ImageRejectReason, string> = {
  EXTERNAL_URL: EXTERNAL_IMAGE_MESSAGE,
  DATA_URI: EXTERNAL_IMAGE_MESSAGE,
  HTML_TAG: EXTERNAL_IMAGE_MESSAGE,
  IMAGE_REFERENCE: REFERENCE_IMAGE_MESSAGE,
};

/** 扫描结果里有违规就整单拒绝：400 EXTERNAL_IMAGE_NOT_ALLOWED，details[0] = { field, message, reason }（reason 取文档顺序里第一个命中的） */
export function assertScanClean(scan: MarkdownImageScan, field = 'description'): void {
  const v = firstViolation(scan);
  if (!v) return;
  const message = REASON_MESSAGE[v.reason];
  throw new AppException(400, 'EXTERNAL_IMAGE_NOT_ALLOWED', message, [{ field, message, reason: v.reason }]);
}

/** 整单拒绝：代码之外（含公式内）发现外链 / data: / 裸 HTML 图片即抛 400 EXTERNAL_IMAGE_NOT_ALLOWED；通过则返回 attachment 引用 id。 */
export function assertNoExternalImages(text: string | null | undefined, field = 'description'): string[] {
  if (!text) return [];
  const scan = scanMarkdownImages(text);
  assertScanClean(scan, field);
  return scan.attachmentIds;
}
