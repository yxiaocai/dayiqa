"use client";

import { useCallback, useId, useRef, useState } from "react";
import { uploadImage } from "@/lib/api";
import { cn } from "@/lib/utils";

const ACCEPT = "image/jpeg,image/png,image/webp,image/gif";

export function ImageUploader({
  onUploaded,
  compact = false,
  disabled = false,
}: {
  onUploaded: (attachmentId: string, file: File, previewUrl?: string) => void;
  compact?: boolean;
  disabled?: boolean;
}) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const handleFiles = useCallback(
    async (files: FileList | File[] | null) => {
      if (!files || disabled) return;
      const list = Array.from(files);
      setError(null);
      setPending(true);
      try {
        for (const file of list) {
          const res = await uploadImage(file);
          onUploaded(res.data.id, file, res.data.url);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "上传失败");
      } finally {
        setPending(false);
      }
    },
    [disabled, onUploaded],
  );

  return (
    <div>
      <label
        htmlFor={inputId}
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          void handleFiles(e.dataTransfer.files);
        }}
        className={cn(
          "flex cursor-pointer items-center justify-center rounded-lg border border-dashed text-sm transition",
          compact ? "h-9 gap-2 px-3" : "h-24 flex-col gap-1 px-4",
          dragOver ? "border-indigo-400 bg-indigo-50" : "border-slate-300 bg-slate-50 hover:bg-slate-100",
          disabled && "cursor-not-allowed opacity-60",
        )}
      >
        <span className="text-slate-600">
          {pending ? "上传中…" : compact ? "插入图片" : "拖拽、粘贴或点击上传图片"}
        </span>
        {!compact && <span className="text-xs text-slate-400">JPG / PNG / WebP / GIF，单张不超过 5 MB</span>}
      </label>
      <input
        id={inputId}
        ref={inputRef}
        type="file"
        accept={ACCEPT}
        multiple
        className="sr-only"
        disabled={disabled}
        onChange={(e) => {
          void handleFiles(e.target.files);
          e.target.value = "";
        }}
      />
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  );
}

/** 从剪贴板或拖拽事件中取出图片文件 */
export function filesFromClipboard(event: { clipboardData?: DataTransfer | null; dataTransfer?: DataTransfer | null }) {
  const dt = event.clipboardData ?? event.dataTransfer;
  if (!dt) return [] as File[];
  const files: File[] = [];
  if (dt.files?.length) {
    files.push(...Array.from(dt.files).filter((f) => f.type.startsWith("image/")));
  }
  if (files.length === 0 && dt.items) {
    for (const item of Array.from(dt.items)) {
      if (item.kind === "file" && item.type.startsWith("image/")) {
        const f = item.getAsFile();
        if (f) files.push(f);
      }
    }
  }
  return files;
}
