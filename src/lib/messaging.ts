export function canMessageApplication(status: string): boolean {
  return status === "accepted";
}

export function countUnreadMessages(
  messages: Array<{ sender_id: string; read_at: string | null }>,
  userId: string,
): number {
  return messages.filter((message) => message.sender_id !== userId && message.read_at === null)
    .length;
}

export const UNREAD_MESSAGES_CHANGED_EVENT = "creatorbid:unread-messages-changed";
export const MESSAGE_ATTACHMENT_BUCKET = "message-attachments";

const MB = 1024 * 1024;

export type AttachmentKind = "image" | "document" | "video";
export type AttachmentTypeConfig = {
  mimeType: string;
  extensions: string[];
  kind: AttachmentKind;
  maxBytes: number;
};

// Keep in sync with public.message_attachment_types (the database enforces these limits).
export const ATTACHMENT_TYPES: AttachmentTypeConfig[] = [
  { mimeType: "image/jpeg", extensions: ["jpg", "jpeg"], kind: "image", maxBytes: 10 * MB },
  { mimeType: "image/png", extensions: ["png"], kind: "image", maxBytes: 10 * MB },
  { mimeType: "image/webp", extensions: ["webp"], kind: "image", maxBytes: 10 * MB },
  { mimeType: "application/pdf", extensions: ["pdf"], kind: "document", maxBytes: 25 * MB },
  {
    mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    extensions: ["docx"],
    kind: "document",
    maxBytes: 25 * MB,
  },
  { mimeType: "video/mp4", extensions: ["mp4"], kind: "video", maxBytes: 50 * MB },
  { mimeType: "video/quicktime", extensions: ["mov"], kind: "video", maxBytes: 50 * MB },
];

export const ATTACHMENT_ACCEPT = ATTACHMENT_TYPES.map((type) => type.mimeType)
  .concat(ATTACHMENT_TYPES.flatMap((type) => type.extensions.map((extension) => `.${extension}`)))
  .join(",");

export function getFileExtension(fileName: string): string {
  const index = fileName.lastIndexOf(".");
  return index === -1 ? "" : fileName.slice(index + 1).toLowerCase();
}

export function formatFileSize(bytes: number): string {
  if (bytes >= MB) return `${(bytes / MB).toFixed(1).replace(/\.0$/, "")} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

export function getAttachmentType(file: { name: string; type: string }) {
  const extension = getFileExtension(file.name);
  return ATTACHMENT_TYPES.find(
    (type) => type.mimeType === file.type && type.extensions.includes(extension),
  );
}

export function validateAttachment(file: { name: string; type: string; size: number }): string {
  const type = getAttachmentType(file);
  if (!type) return "Unsupported file type. Use JPG, PNG, WebP, PDF, DOCX, MP4 or MOV files.";
  if (file.size <= 0) return "This file is empty.";
  if (file.name.length > 255) return "The file name is too long.";
  if (file.size > type.maxBytes) {
    return `This ${type.kind} is too large. The limit is ${formatFileSize(type.maxBytes)}.`;
  }
  return "";
}

export function isPreviewableImage(mimeType: string | null): boolean {
  return mimeType === "image/jpeg" || mimeType === "image/png" || mimeType === "image/webp";
}

export function buildAttachmentPath(
  conversationId: string,
  fileName: string,
  uniqueId: string,
): string {
  return `${conversationId}/${uniqueId}.${getFileExtension(fileName)}`;
}

export function getReadReceipt(
  message: { sender_id: string; read_at: string | null },
  userId: string,
): "Sent" | "Seen" | null {
  if (message.sender_id !== userId) return null;
  return message.read_at ? "Seen" : "Sent";
}
