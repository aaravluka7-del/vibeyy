/**
 * Client-side video inspection utilities: reads actual duration and captures
 * a crisp vertical JPEG thumbnail frame before uploading to cloud storage.
 */

export interface VideoMetadataResult {
  durationSec: number;
  width: number;
  height: number;
  thumbnailBlob: Blob | null;
}

export function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

export async function inspectVideoAndCaptureThumbnail(
  file: File
): Promise<VideoMetadataResult> {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;
    video.src = objectUrl;

    let settled = false;
    const finish = (result: VideoMetadataResult) => {
      if (settled) return;
      settled = true;
      video.pause();
      video.removeAttribute('src');
      video.load();
      URL.revokeObjectURL(objectUrl);
      resolve(result);
    };

    const timeout = window.setTimeout(() => {
      finish({ durationSec: 30, width: 0, height: 0, thumbnailBlob: null });
    }, 6000);

    video.onloadedmetadata = () => {
      const duration = Number.isFinite(video.duration) && video.duration > 0
        ? Math.max(1, Math.min(600, Math.round(video.duration)))
        : 30;
      const targetTime = Math.min(0.6, Math.max(0.05, (video.duration || 1) * 0.1));
      try {
        video.currentTime = targetTime;
      } catch {
        window.clearTimeout(timeout);
        finish({
          durationSec: duration,
          width: video.videoWidth || 0,
          height: video.videoHeight || 0,
          thumbnailBlob: null,
        });
      }
    };

    video.onseeked = () => {
      window.clearTimeout(timeout);
      const vw = video.videoWidth || 720;
      const vh = video.videoHeight || 1280;
      const duration = Number.isFinite(video.duration) && video.duration > 0
        ? Math.max(1, Math.min(600, Math.round(video.duration)))
        : 30;

      try {
        const maxWidth = 720;
        const scale = vw > maxWidth ? maxWidth / vw : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(vw * scale));
        canvas.height = Math.max(1, Math.round(vh * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish({ durationSec: duration, width: vw, height: vh, thumbnailBlob: null });
          return;
        }
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (blob) => {
            finish({
              durationSec: duration,
              width: vw,
              height: vh,
              thumbnailBlob: blob,
            });
          },
          'image/jpeg',
          0.82
        );
      } catch {
        finish({ durationSec: duration, width: vw, height: vh, thumbnailBlob: null });
      }
    };

    video.onerror = () => {
      window.clearTimeout(timeout);
      finish({ durationSec: 30, width: 0, height: 0, thumbnailBlob: null });
    };
  });
}
