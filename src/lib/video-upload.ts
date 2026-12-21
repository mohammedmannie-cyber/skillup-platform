import * as tus from "tus-js-client";
import { supabase, supabaseApiKey, supabaseUrl } from "./supabase";

export const VIDEO_BUCKET = "skillup-videos";
export const MAX_VIDEO_SIZE_BYTES = 50 * 1024 * 1024;

const CONTENT_TYPES: Record<string, string> = {
  mp4: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
};

export function getVideoContentType(file: File): string {
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  const contentType = CONTENT_TYPES[extension];
  if (!contentType) {
    throw new Error("Please choose an MP4, WebM or MOV video. MP4 is recommended for the widest playback support.");
  }
  if (file.type && file.type !== contentType && file.type !== "application/octet-stream") {
    throw new Error("The selected file type does not match its filename. Please export the video as MP4, WebM or MOV.");
  }
  return contentType;
}

export function getVideoDurationSeconds(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const video = document.createElement("video");
    const objectUrl = URL.createObjectURL(file);
    const finish = (duration: number | null) => {
      URL.revokeObjectURL(objectUrl);
      video.removeAttribute("src");
      video.load();
      resolve(duration);
    };
    video.preload = "metadata";
    video.onloadedmetadata = () => {
      const duration = Number.isFinite(video.duration) ? video.duration : null;
      finish(duration);
    };
    video.onerror = () => finish(null);
    video.src = objectUrl;
  });
}

export async function uploadVideoFile(
  file: File,
  userId: string,
  onProgress: (percentage: number) => void,
): Promise<{ storagePath: string; contentType: string }> {
  if (!supabase || !supabaseUrl || !supabaseApiKey) {
    throw new Error("Supabase Storage is not configured.");
  }
  if (file.size <= 0 || file.size > MAX_VIDEO_SIZE_BYTES) {
    throw new Error("Videos must be 50 MB or smaller on the current Supabase Free plan.");
  }

  const contentType = getVideoContentType(file);
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  const session = data.session;
  if (!session || session.user.id !== userId) {
    throw new Error("Your sign-in session expired. Please log in again and retry.");
  }

  const projectRef = new URL(supabaseUrl).hostname.split(".")[0];
  const endpoint = `https://${projectRef}.storage.supabase.co/storage/v1/upload/resumable`;
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "mp4";
  const storagePath = `${userId}/${crypto.randomUUID()}.${extension}`;

  await new Promise<void>((resolve, reject) => {
    const upload = new tus.Upload(file, {
      endpoint,
      retryDelays: [0, 3000, 5000, 10000, 20000],
      headers: {
        authorization: `Bearer ${session.access_token}`,
        apikey: supabaseApiKey,
        "x-upsert": "false",
      },
      uploadDataDuringCreation: true,
      removeFingerprintOnSuccess: true,
      chunkSize: 6 * 1024 * 1024,
      metadata: {
        bucketName: VIDEO_BUCKET,
        objectName: storagePath,
        contentType,
        cacheControl: "3600",
      },
      onError: reject,
      onProgress: (bytesUploaded, bytesTotal) => {
        onProgress(Math.min(99, Math.round((bytesUploaded / bytesTotal) * 100)));
      },
      onSuccess: () => resolve(),
    });

    upload.findPreviousUploads().then((previousUploads) => {
      if (previousUploads.length > 0) {
        upload.resumeFromPreviousUpload(previousUploads[0]);
      }
      upload.start();
    }).catch(reject);
  });

  onProgress(100);
  return { storagePath, contentType };
}
