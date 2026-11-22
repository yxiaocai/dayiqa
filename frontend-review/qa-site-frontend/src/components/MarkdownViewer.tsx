"use client";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";
import rehypeHighlight from "rehype-highlight";
import "highlight.js/styles/github.css";
import type { Attachment } from "@/lib/types";
import { AttachmentImage } from "@/components/AttachmentImage";
import { cn } from "@/lib/utils";
import { katexOptions } from "@/lib/katex-options";
import rehypeKatexPlainError from "@/lib/rehype-katex-plain-error";

const schema = {
  ...defaultSchema,
  tagNames: [...new Set([...(defaultSchema.tagNames ?? []), "span", "div", "section"])],
  attributes: {
    ...defaultSchema.attributes,
    code: [...(defaultSchema.attributes?.code ?? []), ["className"], ["class"]],
    pre: [...(defaultSchema.attributes?.pre ?? []), ["className"], ["class"]],
    span: [...(defaultSchema.attributes?.span ?? []), ["className"], ["class"], ["style"]],
    div: [...(defaultSchema.attributes?.div ?? []), ["className"], ["class"], ["style"]],
    section: [...(defaultSchema.attributes?.section ?? []), ["className"], ["class"]],
  },
};

function imageSrc(src: unknown): string {
  return typeof src === "string" ? src : "";
}

export function MarkdownViewer({
  content,
  attachments = [],
  className,
}: {
  content: string;
  attachments?: Attachment[];
  className?: string;
}) {
  return (
    <div className={cn("md-viewer max-w-full overflow-x-auto text-slate-800 break-words", className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[[rehypeKatex, katexOptions], rehypeKatexPlainError, [rehypeSanitize, schema], rehypeHighlight]}
        components={{
          a: ({ href, children }) => {
            const url = href ?? "";
            if (!/^https?:\/\//i.test(url)) {
              return <span>{children}</span>;
            }
            return (
              <a href={url} target="_blank" rel="noopener nofollow noreferrer">
                {children}
              </a>
            );
          },
          img: ({ src, alt }) => {
            const s = imageSrc(src);
            if (s.startsWith("attachment://")) {
              return <AttachmentImage src={s} alt={alt} attachments={attachments} />;
            }
            if (/^https?:\/\//i.test(s)) {
              return (
                <a href={s} target="_blank" rel="noopener nofollow noreferrer" className="text-indigo-600 underline break-all">
                  {alt || s}
                </a>
              );
            }
            return <span className="text-xs text-slate-400">[不支持的图片，请使用站内上传]</span>;
          },
          // 代码块与行内代码以纯文本渲染；不使用 rehype-raw，HTML 不会当标签执行。
          // rehype-sanitize 在高亮之前，rehype-highlight 只改 class 并转义文本。
          // eslint-disable-next-line @typescript-eslint/no-unused-vars
          code: ({ className, children, node, ...props }) => (
            <code className={className} {...props}>
              {children}
            </code>
          ),
          pre: ({ children }) => (
            <pre className="max-w-full overflow-x-auto rounded-lg bg-slate-50 p-3 text-sm">{children}</pre>
          ),
          table: ({ children }) => (
            <div className="max-w-full overflow-x-auto">
              <table>{children}</table>
            </div>
          ),
        }}
      >
        {content || ""}
      </ReactMarkdown>
    </div>
  );
}
