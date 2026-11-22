"use client";

import { useEffect, useState } from "react";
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

  const [url, setUrl] = useState<string | undefined>(resolved);
  const [retried, setRetried] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setUrl(resolved);
    setRetried(false);
    setFailed(false);
  }, [resolved, src]);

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
          setFailed(true);
          return;
        }
        setRetried(true);
        void refreshAttachmentUrl(id)
          .then((fresh) => {
            rememberAttachmentUrl(id, fresh);
            setUrl(fresh);
          })
          .catch(() => setFailed(true));
      }}
    />
  );
}
