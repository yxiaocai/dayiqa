"use client";

import { useState } from "react";
import type { Attachment } from "@/lib/types";
import { lookupAttachmentUrl, parseAttachmentId, rememberAttachmentUrl } from "@/lib/attachment-urls";
import { refreshAttachmentUrl } from "@/lib/api";
import { cn } from "@/lib/utils";

export function AttachmentImage({
  src,
  alt,
  attachments = [],
  className,
}: {
  src?: string | Blob;
  alt?: string;
  attachments?: Attachment[];
  className?: string;
}) {
  const srcText = typeof src === "string" ? src : undefined;
  const id = parseAttachmentId(srcText);
  const resolved = id
    ? (lookupAttachmentUrl(id) ?? attachments.find((a) => a.id === id)?.url)
    : srcText;

  // 来源（src / 解析出的地址）变化时重置内部状态：在渲染中按 key 调整 state，不用 effect 同步 setState
  const key = `${srcText ?? ""}|${resolved ?? ""}`;
  const [state, setState] = useState({ key, url: resolved, retried: false, failed: false });
  if (state.key !== key) setState({ key, url: resolved, retried: false, failed: false });
  const { url, retried, failed } = state.key === key ? state : { url: resolved, retried: false, failed: false };
  const patch = (next: Partial<{ url: string | undefined; retried: boolean; failed: boolean }>) =>
    setState((prev) => (prev.key === key ? { ...prev, ...next } : prev));

  if (!url) {
    return <span className="text-xs text-slate-400">[图片不可用]</span>;
  }

  if (failed) {
    return <span className="text-xs text-slate-400">[图片加载失败]</span>;
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt={alt ?? ""}
      className={cn("my-3 max-h-96 rounded-lg border border-slate-200", className)}
      onError={() => {
        if (!id || retried) {
          patch({ failed: true });
          return;
        }
        patch({ retried: true });
        void refreshAttachmentUrl(id)
          .then((fresh) => {
            rememberAttachmentUrl(id, fresh);
            patch({ url: fresh });
          })
          .catch(() => patch({ failed: true }));
      }}
    />
  );
}
