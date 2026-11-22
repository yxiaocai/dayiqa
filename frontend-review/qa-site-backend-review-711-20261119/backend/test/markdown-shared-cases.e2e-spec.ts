import { readFileSync } from 'fs';
import { join } from 'path';
import { scanMarkdownImages } from '../src/common/utils/markdown-images';

/**
 * 前后端共用的 Markdown 外链图片判定样例：/workspace/dayi-qa/shared/markdown-image-cases.json
 * （字段 id / markdown / expectReject / note）。前端与后端必须对每一条给出相同的判定，避免一边当代码、一边当正文。
 * 文件不存在时（例如只单独拿到 backend 目录）整组跳过。
 */
const FILE = process.env.MARKDOWN_CASES_FILE || join(__dirname, '..', '..', 'shared', 'markdown-image-cases.json');

interface SharedCase { id: string; markdown: string; expectReject: boolean; note?: string }
let cases: SharedCase[] = [];
try {
  cases = JSON.parse(readFileSync(FILE, 'utf8'));
} catch {
  cases = [];
}

(cases.length > 0 ? describe : describe.skip)('Markdown 外链图片：前后端共用样例', () => {
  it('样例文件结构合法，id 唯一', () => {
    expect(cases.length).toBeGreaterThan(0);
    for (const c of cases) {
      expect(typeof c.id).toBe('string');
      expect(typeof c.markdown).toBe('string');
      expect(typeof c.expectReject).toBe('boolean');
    }
    expect(new Set(cases.map((c) => c.id)).size).toBe(cases.length);
  });

  it.each(cases.map((c) => [c.id, c] as const))('%s', (_id, c) => {
    const scan = scanMarkdownImages(c.markdown);
    const rejected = scan.violations.length > 0;
    // 失败信息里带上 note，方便定位
    expect({ id: c.id, rejected, note: c.note }).toEqual({ id: c.id, rejected: c.expectReject, note: c.note });
  });
});
