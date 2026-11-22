/** 附件签名 URL 的内存缓存，供编辑器预览与详情渲染共用。 */

const cache = new Map<string, { url: string; expiresAt?: number }>();

export const ATTACHMENT_SCHEME = "attachment://";

/** 编辑器插图只生成 `![alt](attachment://id)`（规则 v1.0.7 第 14 条）；alt 来自文件名，去掉会破坏语法的字符 */
export function buildAttachmentImageSnippet(fileName: string, attachmentId: string): string {
  const alt = fileName
    .replace(/\.[^.]+$/, "")
    .replace(/[\[\]()<>`\\!$*_~|\r\n]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return `![${alt}](${ATTACHMENT_SCHEME}${attachmentId})`;
}

export function collectAttachmentIds(markdown: string): string[] {
  const ids = new Set<string>();
  const re = /attachment:\/\/([A-Za-z0-9_-]+)/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(markdown))) ids.add(match[1]);
  return [...ids];
}

export function rememberAttachmentUrl(id: string, url: string, expiresAt?: string | number) {
  const exp =
    typeof expiresAt === "number"
      ? expiresAt
      : expiresAt
        ? Date.parse(expiresAt)
        : undefined;
  cache.set(id, { url, expiresAt: Number.isFinite(exp) ? exp : undefined });
}

export function lookupAttachmentUrl(id: string): string | undefined {
  const entry = cache.get(id);
  if (!entry) return undefined;
  if (entry.expiresAt && Date.now() > entry.expiresAt) {
    cache.delete(id);
    return undefined;
  }
  return entry.url;
}

export function parseAttachmentId(src: string | undefined | null): string | null {
  if (!src) return null;
  if (src.startsWith(ATTACHMENT_SCHEME)) return src.slice(ATTACHMENT_SCHEME.length);
  return null;
}
