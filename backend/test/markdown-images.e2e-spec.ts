import { AppException } from '../src/common/errors/app-exception';
import {
  EXTERNAL_IMAGE_MESSAGE, REFERENCE_IMAGE_MESSAGE, assertNoExternalImages, firstViolation, scanMarkdownImages,
} from '../src/common/utils/markdown-images';

/** Markdown 外链图片校验工具（纯函数，课程描述与后续问答模块共用） */
describe('Markdown 外链图片校验工具', () => {
  const rejected = (text: string) => {
    try {
      assertNoExternalImages(text, 'body');
    } catch (e) {
      expect(e).toBeInstanceOf(AppException);
      expect((e as AppException).code).toBe('EXTERNAL_IMAGE_NOT_ALLOWED');
      expect((e as AppException).getStatus()).toBe(400);
      return true;
    }
    return false;
  };

  it.each([
    ['https 外链图片', '看图 ![x](https://evil.example/a.png) 结束'],
    ['http 外链图片', '![](http://evil.example/a.gif)'],
    ['协议相对地址', '![x](//evil.example/a.png)'],
    ['相对路径', '![x](/uploads/a.png)'],
    ['data: 图片', '![x](data:image/png;base64,iVBORw0KGgo=)'],
    ['带 title 的外链图片', '![x](https://evil.example/a.png "标题")'],
    ['尖括号目标', '![x](<https://evil.example/a b.png>)'],
    ['目标前有换行 / 空白', '![x](\n   https://evil.example/a.png)'],
    ['alt 里带嵌套方括号', '![[a]](https://evil.example/a.png)'],
    ['引用式图片即使定义指向 attachment 也拒（与前端共用样例一致）', '![x][r]\n\n[r]: attachment://abc123'],
    ['引用式图片（完整）', '![x][r]\n\n[r]: https://evil.example/a.png'],
    ['引用式图片（折叠）', '![r][]\n\n[R]: https://evil.example/a.png'],
    ['引用式图片（快捷）', '![r]\n\n[r]: https://evil.example/a.png'],
    ['裸 HTML <img>', '文字<img src="https://evil.example/a.png">'],
    ['大写 / 混写 <IMG>', '<ImG SRC=x onerror=alert(1)>'],
    ['<img 后直接换行', '<img\nsrc=x>'],
    ['自闭合 <img/>', '<img/src=x>'],
    ['<picture> / <source> / <svg>', '<picture><source srcset="https://evil.example/a.png"></picture>'],
    ['attachment 大写协议不算合法引用', '![x](ATTACHMENT://abc)'],
    ['attachment 前缀伪装', '![x](attachment://abc.evil.example/x.png)'],
    ['javascript: 写成图片语法', '![x](javascript:alert(1))'],
    ['代码块外的裸 <img>（代码块之后）', '```html\n<img src=x>\n```\n\n<img src="https://evil.example/a.png">'],
    ['代码外的外链图片（行内代码之后）', '`![a](https://x.example/a.png)` 之后 ![b](https://evil.example/b.png)'],
    ['<pre> 是 HTML 不是代码，里面的 <img> 仍拒绝', '<pre><img src=x></pre>'],
    ['未闭合的 <img（畸形，宁可拒绝）', '看 <img src=x onerror=alert(1)'],
    ['混合：合法 attachment + 一张外链', '![a](attachment://a1b2) ![b](https://evil.example/b.png)'],
  ])('拒绝：%s', (_name, text) => {
    expect(rejected(text)).toBe(true);
  });

  it.each([
    ['空 / null / undefined', ''],
    ['纯文字', '这是一段普通文字，没有任何图片。'],
    ['文字外链', '参考 [官网](https://example.com/doc) 与 <https://example.com>'],
    ['合法 attachment 图片', '![截图](attachment://3fa85f64-5717-4562-b3fc-2c963f66afa6)'],
    ['合法 attachment + 文字链接', '![a](attachment://abc123) 见 [这里](https://example.com)'],
    ['尖括号标签但不是图片', '比较 a<b 与 <br> <imgfoo> 的写法'],
    ['标签名边界：<sourced> / <svgx> / <picturez> 不拒', '<sourced>a</sourced> <svgx> <picturez>'],
    ['引用式文字链接（没有前导 !）不是图片', '[文字][ref]\n\n[ref]: https://x.example/\n\n[快捷]  [折叠][]  [无定义][nope]'],
    ['行内代码里的引用式图片写法：代码，豁免（不在公式内）', '`![a][nope]` 与 `![ref][]` 与 `![ref]`'],
    ['围栏代码里的引用式图片写法：代码，豁免（不在公式内）', '```\n![a][nope]\n![ref][]\n![ref]\n```\n'],
    ['感叹号和方括号分开不构成图片写法', '太好了! [注] 与 ！[全角]'],
    ['奇数个反斜杠 \\![x]：转义的字面文字，不是图片写法', '\\![x]'],
    ['三个反斜杠仍是奇数', '\\\\\\![x]'],
    ['转义的 ! 后接有定义的链接引用 \\![a][ref]：!是字面字符，[a][ref] 是文字链接', '\\![a][ref]\n\n[ref]: https://x.example/'],
  ])('通过：%s', (_name, text) => {
    expect(rejected(text)).toBe(false);
  });

  /** v1.0.6 第 9 条：豁免代码（围栏、~~~、缩进、行内、多反引号），代码外仍整单拒绝 */
  describe('豁免代码（v1.0.6）、公式不豁免（v1.0.7 第 11 条）', () => {
    const IMG = '![x](https://evil.example/a.png)';
    const HTML = '<img src="https://evil.example/a.png" onerror="alert(1)">';

    it.each([
      ['正常公式 $a<b$', '设 $a<b$ 且 $b>c$'],
      ['正常公式 \\frac', '$\\frac{1}{2}$ 与 $$\\int_0^1 x\\,dx = \\frac{1}{2}$$'],
      ['公式里像链接的 $[a](b)$', '$[a](b)$'],
      ['公式里的 attachment 图片仍允许', '$$ ![ok](attachment://abc1) $$'],
      ['货币写法 $5 本身没问题', '这本书 $5，那本 $10'],
      ['公式里的 HTML 但不是被禁标签', '$a <b> c$'],
      ['<imagex> 不是 <image>（标签名边界）', '<imagex>a</imagex>'],
      ['``` 围栏里的外链图片', '```\n' + IMG + '\n```'],
      ['``` 围栏带语言标记里的裸 HTML', '```html\n' + HTML + '\n<picture><source srcset=x></picture><svg onload=x></svg>\n```'],
      ['~~~ 围栏', '~~~\n' + IMG + '\n' + HTML + '\n~~~'],
      ['围栏里有 data: 图片', '```md\n![x](data:image/png;base64,AAAA)\n```'],
      ['围栏里有引用式图片', '```\n![x][r]\n\n[r]: https://evil.example/a.png\n```'],
      ['4 个反引号围栏里嵌 3 个反引号', '````\n```\n' + IMG + '\n```\n````'],
      ['缩进代码块（4 空格）', '说明：\n\n    ' + IMG + '\n    ' + HTML + '\n\n结束'],
      ['缩进代码块（Tab）', '说明：\n\n\t' + HTML],
      ['行内代码', '用 `' + IMG + '` 写图片，用 `' + HTML + '` 写标签'],
      ['双反引号行内代码（里面带单反引号）', '写作 ``a ` ' + IMG + ' ` b`` 即可'],
      ['三反引号写在同一行的行内代码', '```' + HTML + '```'],
      ['未闭合围栏：按 CommonMark 一直到文末都是代码', '```html\n' + HTML + '\n' + IMG],
      ['未闭合的 ~~~ 围栏同样延续到文末', '正文\n\n~~~\n' + HTML + '\n' + IMG + '\n\n还是代码'],
      ['未闭合围栏：开头就是围栏、没有任何结尾', '```' + '\n' + IMG],
      ['GFM 表格单元格里的行内代码', '| 写法 | 说明 |\n| --- | --- |\n| `' + IMG + '` | 示例 |\n| `' + HTML + '` | 示例 |'],
      ['GFM 删除线里的行内代码', '~~废弃~~ 用 `' + HTML + '` 代替'],
      ['列表项里的围栏', '- 步骤\n\n  ```html\n  ' + HTML + '\n  ```\n'],
      ['引用块里的围栏', '> ```\n> ' + HTML + '\n> ```'],
      ['代码外有合法 attachment，代码里有外链', '![ok](attachment://abc1)\n\n```\n' + IMG + '\n```'],
    ])('通过：%s', (_name, text) => {
      expect(rejected(text)).toBe(false);
    });

    it('代码里的外链不计入违规，合法 attachment 仍被收集', () => {
      const scan = scanMarkdownImages('![ok](attachment://abc1)\n\n```\n' + IMG + '\n```\n行内 `' + HTML + '`');
      expect(scan.violations).toEqual([]);
      expect(scan.attachmentIds).toEqual(['abc1']);
    });

    it.each([
      ['行内公式吞掉外链图片：花了 $5 买书 ![](http://evil/x.png) 又花了 $10（v1.0.7 第 11 条的实测绕过）', '花了 $5 买书 ![](http://evil/x.png) 又花了 $10'],
      ['行内公式里的外链图片', '公式 $a ' + IMG + ' b$ 结束'],
      ['行内公式里的 data: 图片', '$x ![d](data:image/png;base64,AAAA) y$'],
      ['块级公式 $$…$$ 里的外链图片', '$$\n' + IMG + '\n$$'],
      ['单行 $$…$$ 里的外链图片', '$$ ' + IMG + ' $$'],
      ['未闭合的块级公式延续到文末，里面的外链图片仍拒', '$$\n' + IMG + '\n后面还是公式'],
      ['公式里的裸 <img>', '$$\n' + HTML + '\n$$'],
      ['行内公式里的裸 <img>', '$a ' + HTML + ' b$'],
      ['公式里的 <image>', '$$\n<image src=x>\n$$'],
      ['公式里的 <svg> / <picture> / <source>', '$<svg onload=x>$ 与 $<picture><source srcset=x></picture>$'],
      ['公式里的引用式图片 ![x][ref]', '$$\n![x][ref]\n$$\n\n[ref]: https://evil.example/a.png'],
      ['公式里的快捷式 ![x]', '$$\n![x]\n$$'],
      ['公式里的不完整图片写法 ![x](https://…', '$a ![x](https://evil.example/a.png b$'],
      ['公式里嵌代码，但原始文本里仍有 ![…]：保守正则命中即拒', '$$\n`![x](https://evil.example/a.png)`\n$$'],
      ['混合：公式里一张、公式外一张', '$$\n' + IMG + '\n$$\n\n' + IMG],
      ['公式前后各一个 $ 但外链图片在公式之外', '$a$ ' + IMG],
      ['<image> 在代码之外', '<image src=x>'],
    // ---- v1.0.7 第 14 条：引用式图片（完整 / 折叠 / 快捷）不论有无定义、不论定义指向什么，代码外与公式内一律拒绝 ----
    ['未定义的完整式 ![x][nodef]（CommonMark 解析成普通文字，靠文字扫描命中）', '![x][nodef]'],
    ['未定义的折叠式 ![ref][]', '![ref][]'],
    ['未定义的快捷式 ![ref]', '![ref]'],
    ['未定义的快捷式夹在句子里：太好了![注]', '太好了![注] 还有 a[1](2)'],
    ['未定义的完整式，alt 里有强调、文字被切开：![*a*][nope]', '![*a*][nope] 后文'],
    ['未定义的完整式出现在列表项里', '- 条目\n- ![a][nope]'],
    ['未定义的完整式出现在引用块 / 表格里', '> ![a][nope]\n\n| a | b |\n| - | - |\n| ![c][d] | x |'],
    ['偶数个反斜杠 \\\\![a][nope]：反斜杠自己被转义，![…] 仍是图片写法', '\\\\![a][nope]'],
    ['四个反斜杠仍是偶数', '\\\\\\\\![x]'],
    ['转义的 ! 但图片语法写在别处（转义不能当护身符）', '\\![x] 然后 ![y][nope]'],
    ['不完整的行内图片 ![x](https://…（没有右括号）按文字扫描拒绝', '![x](https://evil.example/a.png'],
    ['折叠式，定义为外链', '![ref][]\n\n[ref]: https://x.example/a.png'],
    ['快捷式，定义为外链', '![ref]\n\n[ref]: https://x.example/a.png'],
    ['折叠式，定义为 attachment://（引用式一律拒绝）', '![ref][]\n\n[ref]: attachment://att-1'],
    ['快捷式，定义为 attachment://（引用式一律拒绝）', '![ref]\n\n[ref]: attachment://att-1'],
    ['完整式，定义为 attachment://（引用式一律拒绝）', '![a][ref]\n\n[ref]: attachment://att-1'],
    ['公式内未定义的折叠式 $![ref][]$', '$![ref][]$'],
    ['公式内折叠式，有定义', '$![ref][]$\n\n[ref]: https://x.example/a.png'],
    ['公式内快捷式，有定义（外链）', '$![ref]$\n\n[ref]: https://x.example/a.png'],
    ['公式内快捷式，有定义（attachment://）', '$![ref]$\n\n[ref]: attachment://att-1'],
    ['公式内完整式，定义为 attachment://', '$![x][ref]$\n\n[ref]: attachment://att-1'],
    ['公式内 \\texttt 包着图片语法', '$\\texttt{![](http://x)}$'],
    ['公式内嵌代码里的未定义快捷式（公式内宁严勿松，优先于代码豁免）', '$$\n`![ref]`\n$$'],
      ['围栏之后的外链图片', '```\ncode\n```\n' + IMG],
      ['围栏之前的外链图片', IMG + '\n\n```\ncode\n```'],
      ['行内代码之外的外链图片', '`ok` ' + IMG],
      ['行内代码之外的裸 HTML', '`ok` ' + HTML],
      ['围栏已闭合，之后的缩进不构成代码（紧跟段落的 4 空格是段落延续）', '段落\n    ' + IMG],
      ['围栏内闭合不了的：``` 里夹 ~~~ 不会提前结束', '```\n~~~\n```\n' + IMG],
      ['没有配对的反引号不构成行内代码', '`a ' + IMG],
      ['反引号个数不一致：`` 没有配对的 `` 收尾', '``a ` ' + IMG],
      ['行内代码之间的外链：两段代码夹着图片', '`a` ' + IMG + ' `b`'],
      ['围栏被缩进 4 格后不是围栏而是缩进代码；紧接着的段落里的图片仍拒绝', '    ```\n\n' + IMG],
      ['混合：代码里有外链（被豁免）、代码外也有 → 整单拒绝', '```\n' + IMG + '\n```\n\n' + IMG],
      ['混合：行内代码豁免 + 代码外裸 <img>', '`' + HTML + '` 以及 ' + HTML],
      ['混合：合法 attachment + 代码里外链 + 代码外 data:', '![a](attachment://a1)\n```\n' + IMG + '\n```\n![d](data:image/png;base64,AAAA)'],
      ['未闭合围栏之前的外链图片仍拒绝', IMG + '\n\n```\n' + IMG],
      ['GFM 表格单元格里的代码外图片', '| 图 |\n| --- |\n| ' + IMG + ' |'],
      ['GFM 表格：一格代码（豁免）、另一格外链（拒绝）', '| a | b |\n| --- | --- |\n| `' + IMG + '` | ' + IMG + ' |'],
      ['围栏被缩进 ≥ 4 格后不是围栏，其中的 <img> 是缩进代码（豁免）但紧邻段落里的图片仍拒绝', '    ```\n    ' + HTML + '\n\n' + HTML],
      ['公式之外的外链图片（公式前后各一）', '$a$ ' + IMG],
      ['未闭合的 $$ 不是公式（remark-math：块级公式未闭合会延续到文末——此处闭合后的图片仍拒绝）', '$$\nx\n$$\n' + IMG],
      ['代码块外的 <picture>/<source>/<svg>', '```\nx\n```\n<svg onload=alert(1)></svg>'],
      ['代码块外的引用式图片', '```\nx\n```\n![x][r]\n\n[r]: https://evil.example/a.png'],
    ])('仍拒绝：%s', (_name, text) => {
      expect(rejected(text)).toBe(true);
    });
  });

  it('null / undefined 直接通过，返回空 id 列表', () => {
    expect(assertNoExternalImages(null)).toEqual([]);
    expect(assertNoExternalImages(undefined)).toEqual([]);
  });

  it('返回去重后的 attachment 引用 id，供附件模块做归属校验', () => {
    const ids = assertNoExternalImages('![a](attachment://id1) ![b](attachment://id2) ![c](attachment://id1)');
    expect(ids.sort()).toEqual(['id1', 'id2']);
    expect(scanMarkdownImages('![a](attachment://id1)').violations).toEqual([]);
  });

  it('错误里带 field 与提示，不回显违规地址', () => {
    try {
      assertNoExternalImages('![x](https://evil.example/secret.png)', 'body');
      fail('应抛错');
    } catch (e) {
      const ex = e as AppException;
      expect(ex.details).toEqual([{ field: 'body', message: expect.stringContaining('attachment://'), reason: 'EXTERNAL_URL' }]);
      expect(JSON.stringify(ex.getResponse())).not.toContain('evil.example');
    }
  });
  /** v1.0.7 第 14 条：400 EXTERNAL_IMAGE_NOT_ALLOWED 带 details[0].reason（EXTERNAL_URL / DATA_URI / IMAGE_REFERENCE / HTML_TAG）；多种命中取正文里最先出现的 */
  describe('被拒原因 details[0].reason 与提示文案', () => {
    const errOf = (text: string) => {
      try {
        assertNoExternalImages(text, 'body');
      } catch (e) {
        const ex = e as AppException;
        expect(ex.code).toBe('EXTERNAL_IMAGE_NOT_ALLOWED');
        expect(ex.getStatus()).toBe(400);
        return ex;
      }
      return null;
    };
    const reasonOf = (text: string) => errOf(text)?.details?.[0]?.reason ?? null;

    it.each([
      ['https 外链图片', '![x](https://evil.example/a.png)', 'EXTERNAL_URL'],
      ['协议相对地址', '![x](//evil.example/a.png)', 'EXTERNAL_URL'],
      ['相对路径', '![x](/uploads/a.png)', 'EXTERNAL_URL'],
      ['javascript: 地址', '![x](javascript:alert(1))', 'EXTERNAL_URL'],
      ['data: 图片', '![x](data:image/png;base64,AAAA)', 'DATA_URI'],
      ['DATA: 大写', '![x](DATA:image/png;base64,AAAA)', 'DATA_URI'],
      ['未定义的完整式', '![a][nope]', 'IMAGE_REFERENCE'],
      ['未定义的折叠式', '![ref][]', 'IMAGE_REFERENCE'],
      ['未定义的快捷式（后面跟着 (https://…) 但中间有空格）', '这很好![不是图片] (https://x.example/a.png)', 'IMAGE_REFERENCE'],
      ['有定义的完整式（外链）', '![a][ref]\n\n[ref]: https://x.example/a.png', 'IMAGE_REFERENCE'],
      ['有定义的快捷式（定义是 attachment://）', '![ref]\n\n[ref]: attachment://att-1', 'IMAGE_REFERENCE'],
      ['裸 <img>', '<img src="https://evil.example/a.png">', 'HTML_TAG'],
      ['<svg>', '<svg onload=x>', 'HTML_TAG'],
      ['<image>', '<image src=x>', 'HTML_TAG'],
      ['<picture> / <source>', '<picture><source srcset=x></picture>', 'HTML_TAG'],
      // 公式内保守正则命中的 ![…]：按实际写法归类（带 (url) 的按 URL / DATA，引用式按 IMAGE_REFERENCE）
      ['公式内带 (https://…) 的图片写法', '$![x](https://evil.example/a.png)$', 'EXTERNAL_URL'],
      ['公式内带 (data:…) 的图片写法', '$![x](data:image/png;base64,AAAA)$', 'DATA_URI'],
      ['公式内括号没闭合的图片写法', '$a ![x](https://evil.example/a.png b$', 'EXTERNAL_URL'],
      ['公式内引用式 ![x][ref]', '$![x][ref]$', 'IMAGE_REFERENCE'],
      ['公式内快捷式 ![x]', '$$\n![x]\n$$', 'IMAGE_REFERENCE'],
      ['公式内 \\texttt 包着外链图片写法', '$\\texttt{![](http://x)}$', 'EXTERNAL_URL'],
      ['公式内被禁标签', '$a <img src=x> b$', 'HTML_TAG'],
      ['货币写法被当成公式吞掉的外链图片', '花了 $5 买书 ![](http://evil/x.png) 又花了 $10', 'EXTERNAL_URL'],
    ])('reason：%s', (_n, text, reason) => {
      expect(reasonOf(text)).toBe(reason);
    });

    it('多种原因同时命中：取在正文中最先出现的那个', () => {
      expect(reasonOf('![a][nope] 然后 ![b](https://evil.example/b.png) 然后 <img src=x>')).toBe('IMAGE_REFERENCE');
      expect(reasonOf('<img src=x> 然后 ![a][nope] 然后 ![b](data:image/png;base64,AA)')).toBe('HTML_TAG');
      expect(reasonOf('![b](https://evil.example/b.png) 然后 ![a][nope]')).toBe('EXTERNAL_URL');
      expect(reasonOf('文字 ![d](data:image/png;base64,AA) 然后 ![b](https://evil.example/b.png)')).toBe('DATA_URI');
      // 公式在前、正文外链在后：公式内的先命中
      expect(reasonOf('$![x][ref]$ 之后 ![b](https://evil.example/b.png)')).toBe('IMAGE_REFERENCE');
      expect(reasonOf('先 ![b](https://evil.example/b.png) 之后 $![x][ref]$')).toBe('EXTERNAL_URL');
      // 引用式的定义写在文末，但图片写法的位置在前：按图片写法的位置
      expect(reasonOf('![a][ref] 再 <img src=x>\n\n[ref]: https://x.example/a.png')).toBe('IMAGE_REFERENCE');
    });

    it('同一处写法被多条检查同时命中时只会有一个 reason（不因重复命中而变）', () => {
      const scan = scanMarkdownImages('![x](https://evil.example/a.png)');
      expect(scan.violations.length).toBeGreaterThanOrEqual(1);
      expect(firstViolation(scan)?.reason).toBe('EXTERNAL_URL');
    });

    it('响应形状：details 仍是 [{ field, message, reason }]；message 引用式用专用文案，其余仍用原文案', () => {
      const ref = errOf('![a][nope]')!;
      expect(ref.message).toBe(REFERENCE_IMAGE_MESSAGE);
      expect(ref.details).toEqual([{ field: 'body', message: REFERENCE_IMAGE_MESSAGE, reason: 'IMAGE_REFERENCE' }]);
      for (const t of ['![x](https://evil.example/a.png)', '![x](data:image/png;base64,AA)', '<img src=x>']) {
        const e = errOf(t)!;
        expect(e.message).toBe(EXTERNAL_IMAGE_MESSAGE);
        expect(e.details).toEqual([{ field: 'body', message: EXTERNAL_IMAGE_MESSAGE, reason: e.details![0].reason }]);
      }
      // 混合时 message 跟第一个 reason 走
      expect(errOf('![b](https://evil.example/b.png) ![a][nope]')!.message).toBe(EXTERNAL_IMAGE_MESSAGE);
      expect(errOf('![a][nope] ![b](https://evil.example/b.png)')!.message).toBe(REFERENCE_IMAGE_MESSAGE);
    });

    it('通过时无违规；专用文案原文固定', () => {
      expect(firstViolation(scanMarkdownImages('![x](attachment://a1)'))).toBeNull();
      expect(REFERENCE_IMAGE_MESSAGE).toBe(
        '正文含有引用式图片写法（如 ![文字] 或 ![文字][ref]），不允许使用。如果这里的「!」不是要插图，请把 ! 换成全角「！」、在 ! 和 [ 之间加空格，或写成 \\!；如需插图，请上传图片后插入。',
      );
    });
  });
});
