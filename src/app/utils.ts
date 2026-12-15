import type { StudioProject } from "../schema/project";

export function projectDurationSeconds(project: StudioProject): number {
  return project.format.durationFrames / project.format.fps;
}

export function getTimeLabel(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(safe / 60)).padStart(2, "0")}:${String(safe % 60).padStart(2, "0")}`;
}

export function slugify(value: string): string {
  const slug = value
    .normalize("NFKD")
    .replace(/[^\x00-\x7F]+/g, "-")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase()
    .slice(0, 38);
  return `${slug || "motion-project"}-${crypto.randomUUID().slice(0, 6)}`;
}

export function downloadText(
  name: string,
  text: string,
  mimeType: string,
): void {
  const blob = new Blob([text], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function copyText(value: string): Promise<void> {
  await navigator.clipboard.writeText(value);
}
