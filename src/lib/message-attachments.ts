import { MESSAGE_ATTACHMENT_BUCKET } from "./messaging";
import { supabase } from "./supabase";

// supabase-js does not report upload progress, so upload through XHR with the user's session.
// Authorization is enforced by Storage RLS policies, not by this client code.
export async function uploadMessageAttachment(
  path: string,
  file: File,
  onProgress: (percent: number) => void,
): Promise<void> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) throw new Error("Please sign in again to upload files.");

  const url = `${import.meta.env["VITE_SUPABASE_URL"]}/storage/v1/object/${MESSAGE_ATTACHMENT_BUCKET}/${path}`;

  await new Promise<void>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", url);
    request.setRequestHeader("Authorization", "Bearer " + session.access_token);
    request.setRequestHeader("apikey", import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"]);
    request.setRequestHeader("Content-Type", file.type);
    request.setRequestHeader("x-upsert", "false");
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    };
    request.onload = () => {
      if (request.status >= 200 && request.status < 300) {
        resolve();
      } else if (request.status === 400 || request.status === 401 || request.status === 403) {
        reject(new Error("You no longer have access to upload files in this conversation."));
      } else {
        reject(new Error(`Upload failed (status ${request.status}).`));
      }
    };
    request.onerror = () => reject(new Error("Upload failed. Check your connection and retry."));
    request.send(file);
  });
}

export async function createAttachmentUrl(
  path: string,
  options: { download?: string; expiresIn?: number } = {},
): Promise<string> {
  const { data, error } = await supabase.storage
    .from(MESSAGE_ATTACHMENT_BUCKET)
    .createSignedUrl(path, options.expiresIn ?? 60, {
      download: options.download ?? false,
    });
  if (error || !data) throw new Error("This attachment is no longer available.");
  return data.signedUrl;
}
