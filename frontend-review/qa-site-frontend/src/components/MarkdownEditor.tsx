"use client";

import dynamic from "next/dynamic";
import "@uiw/react-md-editor/markdown-editor.css";
import { useCallback, useMemo } from "react";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import type { Pluggable } from "unified";
import { uploadImage } from "@/lib/api";
import { ATTACHMENT_SCHEME, rememberAttachmentUrl } from "@/lib/attachment-urls";
import { ImageUploader, filesFromClipboard } from "@/components/ImageUploader";
import { AttachmentImage } from "@/components/AttachmentImage";
import { cn } from "@/lib/utils";
import { katexOptions } from "@/lib/katex-options";
import rehypeKatexPlainError from "@/lib/rehype-katex-plain-error";

const MDEditor = dynamic(() => import("@uiw/react-md-editor"), { ssr: false });

export function MarkdownEditor({
  value,
  onChange,
  placeholder,
  height = 360,
  disabled = false,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  height?: number;
  disabled?: boolean;
}) {
  const insertImage = useCallback(
    (attachmentId: string, file: File, previewUrl?: string) => {
      if (previewUrl) rememberAttachmentUrl(attachmentId, previewUrl);
      const alt = file.name.replace(/\.[^.]+$/, "");
      const snippet = `![${alt}](${ATTACHMENT_SCHEME}${attachmentId})`;
      const next = value ? `${value.trimEnd()}\n\n${snippet}\n` : `${snippet}\n`;
      onChange(next);
    },
    [onChange, value],
  );

  const handleFiles = useCallback(
    async (files: File[]) => {
      for (const file of files) {
        const res = await uploadImage(file);
        insertImage(res.data.id, file, res.data.url);
      }
    },
    [insertImage],
  );

  const previewOptions = useMemo(
    () => ({
      remarkPlugins: [remarkGfm, remarkMath],
      rehypePlugins: [[rehypeKatex, katexOptions], rehypeKatexPlainError] as Pluggable[],
      components: {
        img: (props: { src?: string | Blob; alt?: string }) => (
          <AttachmentImage src={props.src} alt={props.alt} className="my-2 max-h-64" />
        ),
      },
    }),
    [],
  );

  return (
    <div
      className={cn("min-w-0 max-w-full space-y-2 overflow-x-auto")}
      data-color-mode="light"
      onPaste={(e) => {
        const files = filesFromClipboard(e);
        if (files.length) {
          e.preventDefault();
          void handleFiles(files);
        }
      }}
      onDrop={(e) => {
        const files = filesFromClipboard(e);
        if (files.length) {
          e.preventDefault();
          void handleFiles(files);
        }
      }}
      onDragOver={(e) => {
        if (e.dataTransfer?.types?.includes("Files")) e.preventDefault();
      }}
    >
      <MDEditor
        value={value}
        onChange={(v) => onChange(v ?? "")}
        height={height}
        visibleDragbar
        textareaProps={{ placeholder: placeholder ?? "支持 Markdown、LaTeX 公式，可粘贴或拖拽上传图片", disabled }}
        preview="live"
        previewOptions={previewOptions}
      />
      <ImageUploader onUploaded={insertImage} compact disabled={disabled} />
    </div>
  );
}
