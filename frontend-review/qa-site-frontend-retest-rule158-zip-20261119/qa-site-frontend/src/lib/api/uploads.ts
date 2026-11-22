import type { Attachment, AttachmentUrl, UploadPresign } from "@/lib/types";
import { USE_MOCK, apiFetch, requireUser, withAuthRetry } from "@/lib/api/client";
import { mockUploads } from "@/mocks/handlers";
import { rememberAttachmentUrl } from "@/lib/attachment-urls";

export async function presignUpload(file: File, courseId?: string) {
  const payload = {
    filename: file.name,
    contentType: file.type,
    size: file.size,
    courseId,
    originalName: file.name,
    mimeType: file.type,
    sizeBytes: file.size,
  };
  if (USE_MOCK) {
    return withAuthRetry(() => mockUploads.presign(requireUser(), payload));
  }
  return apiFetch<UploadPresign>("/uploads/presign", {
    method: "POST",
    body: JSON.stringify({
      filename: file.name,
      contentType: file.type,
      size: file.size,
      courseId,
    }),
  });
}

export async function completeUpload(attachmentId: string) {
  if (USE_MOCK) return withAuthRetry(() => mockUploads.complete(requireUser(), attachmentId));
  return apiFetch<Attachment>(`/uploads/${attachmentId}/complete`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export async function getAttachmentUrl(id: string) {
  if (USE_MOCK) return withAuthRetry(() => mockUploads.refreshUrl(requireUser(), id));
  return apiFetch<AttachmentUrl>(`/attachments/${id}/url`);
}

export async function uploadImage(file: File, courseId?: string) {
  const apply = await presignUpload(file, courseId);
  if (USE_MOCK) {
    mockUploads.put(apply.data.attachmentId, file);
  } else {
    await fetch(apply.data.uploadUrl, {
      method: apply.data.method ?? "PUT",
      headers: apply.data.headers,
      body: file,
    });
  }
  const done = await completeUpload(apply.data.attachmentId);
  rememberAttachmentUrl(done.data.id, done.data.url, done.data.urlExpiresAt);
  return { success: true as const, data: done.data };
}

export async function refreshAttachmentUrl(id: string): Promise<string> {
  const res = await getAttachmentUrl(id);
  rememberAttachmentUrl(id, res.data.url, res.data.expiresAt);
  return res.data.url;
}
