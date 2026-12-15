export type CapturedFrame = { seconds: number; dataUrl: string };

function once(target: EventTarget, eventName: string): Promise<Event> {
  return new Promise((resolve, reject) => {
    const timeout = window.setTimeout(() => {
      cleanup();
      reject(Error("视频解码超时"));
    }, 20000);
    const onEvent = (event: Event) => {
      cleanup();
      resolve(event);
    };
    const onError = () => {
      cleanup();
      reject(
        new Error("Reference video could not be decoded in this browser."),
      );
    };
    const cleanup = () => {
      window.clearTimeout(timeout);
      target.removeEventListener(eventName, onEvent);
      target.removeEventListener("error", onError);
    };
    target.addEventListener(eventName, onEvent, { once: true });
    target.addEventListener("error", onError, { once: true });
  });
}

export async function captureContactSheet(
  file: File,
  options: { intervalSeconds: number; maxFrames: number; columns: number },
): Promise<{ blob: Blob; frames: CapturedFrame[]; duration: number }> {
  const source = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.src = source;

  try {
    await once(video, "loadedmetadata");
    if (!Number.isFinite(video.duration) || video.duration <= 0) {
      throw new Error(
        "The selected file does not contain a readable video track.",
      );
    }
    if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA)
      await once(video, "loadeddata");

    const interval = Math.max(0.5, Math.min(options.intervalSeconds, 30));
    const count = Math.max(
      1,
      Math.min(options.maxFrames, Math.ceil(video.duration / interval)),
    );
    const columns = Math.max(1, Math.min(count, options.columns, 8));
    const padding = 16;
    const labelHeight = 30;
    const targetWidth = Math.max(
      1,
      Math.round(Math.min(480, (520 * video.videoWidth) / video.videoHeight)),
    );
    const targetHeight = Math.max(
      1,
      Math.round(targetWidth * (video.videoHeight / video.videoWidth)),
    );
    const rows = Math.ceil(count / columns);
    const canvas = document.createElement("canvas");
    canvas.width = columns * targetWidth + (columns + 1) * padding;
    canvas.height = rows * (targetHeight + labelHeight) + (rows + 1) * padding;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Could not prepare a contact sheet canvas.");
    const thumbnail = document.createElement("canvas");
    thumbnail.width = targetWidth;
    thumbnail.height = targetHeight;
    const thumbnailContext = thumbnail.getContext("2d");
    if (!thumbnailContext)
      throw new Error("Could not prepare a frame thumbnail canvas.");

    context.fillStyle = "#141611";
    context.fillRect(0, 0, canvas.width, canvas.height);
    const frames: CapturedFrame[] = [];

    for (let index = 0; index < count; index += 1) {
      const maxTime = Math.max(0, video.duration - 0.04);
      const seconds =
        count === 1 ? 0 : Math.min(maxTime, (index / (count - 1)) * maxTime);
      if (Math.abs(video.currentTime - seconds) > 0.01) {
        const seeked = once(video, "seeked");
        video.currentTime = seconds;
        await seeked;
      }
      const column = index % columns;
      const row = Math.floor(index / columns);
      const x = padding + column * (targetWidth + padding);
      const y = padding + row * (targetHeight + labelHeight + padding);
      context.drawImage(video, x, y, targetWidth, targetHeight);
      thumbnailContext.drawImage(video, 0, 0, targetWidth, targetHeight);
      context.fillStyle = "#d3d4cb";
      context.font = "500 14px ui-monospace, monospace";
      context.fillText(
        `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(Math.floor(seconds % 60)).padStart(2, "0")}.${String(Math.floor((seconds % 1) * 1000)).padStart(3, "0")}`,
        x,
        y + targetHeight + 20,
      );
      frames.push({
        seconds,
        dataUrl: thumbnail.toDataURL("image/jpeg", 0.78),
      });
    }

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (value) =>
          value
            ? resolve(value)
            : reject(new Error("Could not export the contact sheet.")),
        "image/png",
      );
    });
    return { blob, frames, duration: video.duration };
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(source);
  }
}
