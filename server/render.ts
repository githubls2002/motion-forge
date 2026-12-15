import { spawn } from "node:child_process";
import { once } from "node:events";
import { build } from "esbuild";
import { chromium } from "playwright-core";
import type { DrawingSurface } from "../src/player/draw";
import { mkdir, access } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { inspectProject } from "../src/schema/project";
import type { StudioProject } from "../src/schema/project";

export function mediaFiles(project: StudioProject) {
  return new Set([
    ...project.assets.map((a) => a.path),
    ...Object.values(project.audio ?? {}).flatMap((a) => (a ? [a.path] : [])),
    ...project.shots.flatMap((s) =>
      s.screen
        ? [s.screen.image, ...(s.screen.next ? [s.screen.next] : [])]
        : [],
    ),
  ]);
}

export function chromePath() {
  return (
    [
      process.env.MOTION_FORGE_CHROME,
      "C:/Program Files/Google/Chrome/Application/chrome.exe",
      "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
      "/usr/bin/google-chrome",
      "/usr/bin/chromium",
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    ].find((path) => path && existsSync(path)) || null
  );
}

export async function renderProject(
  project: StudioProject,
  onProgress: (value: number) => void = () => undefined,
  outputDestination?: string,
  publicDir = resolve(import.meta.dirname, "../public"),
): Promise<string> {
  const inspected = inspectProject(project);
  if (
    !inspected.project ||
    inspected.issues.some((i) => i.severity === "error")
  )
    throw new Error("时间线或文件路径无效");
  project = inspected.project;
  for (const path of mediaFiles(project))
    await access(resolve(publicDir, path));
  const output =
    outputDestination ||
    resolve(import.meta.dirname, "../out", `${project.id}-${Date.now()}.mp4`);
  await mkdir(dirname(output), { recursive: true });
  const { width, height, durationFrames, fps } = project.format;
  const result = await build({
    entryPoints: [resolve(import.meta.dirname, "../src/player/draw.tsx")],
    bundle: true,
    write: false,
    outfile: "film.js",
    platform: "browser",
    target: "chrome118",
    jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"' },
  });
  const script = result.outputFiles.find((f) => f.path.endsWith(".js"))!.text;
  const css = result.outputFiles.find((f) => f.path.endsWith(".css"))!.text;
  const files = mediaFiles(project);
  const executablePath = chromePath();
  if (!executablePath)
    throw Error("找不到 Chrome，请用 MOTION_FORGE_CHROME 指定浏览器。");
  const browser = await chromium.launch({ headless: true, executablePath });
  const tracks = Object.values(project.audio || {}).flatMap((a) =>
    a ? [a] : [],
  );
  const args = [
    "-v",
    "error",
    "-nostdin",
    "-n",
    "-f",
    "image2pipe",
    "-framerate",
    String(fps),
    "-i",
    "pipe:0",
  ];
  if (tracks.length) {
    for (const t of tracks) args.push("-i", resolve(publicDir, t.path));
    const gains = tracks
      .map((a, i) => `[${i + 1}:a]volume=${a.gain}[v${i}]`)
      .join(";");
    args.push(
      "-filter_complex",
      `${gains};${tracks.map((_, i) => `[v${i}]`).join("")}amix=inputs=${tracks.length}:duration=longest:normalize=0,apad,atrim=duration=${durationFrames / fps}[mix]`,
      "-map",
      "0:v",
      "-map",
      "[mix]",
      "-c:a",
      "aac",
      "-b:a",
      "256k",
      "-ar",
      "48000",
    );
  }
  args.push(
    "-c:v",
    "libx264",
    "-threads",
    "4",
    "-crf",
    "16",
    "-preset",
    "fast",
    "-pix_fmt",
    "yuv420p",
    "-movflags",
    "+faststart",
    output,
  );
  const encoder = spawn("ffmpeg", args, {
    stdio: ["pipe", "ignore", "pipe"],
    windowsHide: true,
  });
  let problem = "";
  encoder.stderr.on("data", (c) => {
    problem = (problem + String(c)).slice(-1500);
  });
  encoder.on("error", (e) => {
    problem = e.message;
  });
  encoder.stdin.on("error", (e) => {
    problem = problem || e.message;
  });
  const completion = new Promise<number | null>((done) =>
    encoder.once("close", done),
  );
  try {
    const count = Math.max(
      1,
      Math.min(
        6,
        Math.trunc(Number(process.env.MOTION_FORGE_WORKERS) || 3),
        durationFrames,
      ),
    );
    const pages = await Promise.all(
      Array.from({ length: count }, async () => {
        const page = await browser.newPage({
          viewport: { width, height },
          deviceScaleFactor: 1,
        });
        await page.route("**/*", (route) => {
          const url = new URL(route.request().url());
          if (url.origin !== "http://forge.local") return route.abort();
          const path = decodeURIComponent(url.pathname.slice(1));
          if (!path)
            return route.fulfill({
              contentType: "text/html",
              body: '<!doctype html><html lang="zh-CN"><meta charset="UTF-8"><body style="margin:0;overflow:hidden"><div id="root"></div></body></html>',
            });
          if (!files.has(path)) return route.abort();
          return route.fulfill({ path: resolve(publicDir, path) });
        });
        await page.goto("http://forge.local/");
        await page.addStyleTag({ content: css });
        await page.addScriptTag({ content: script });
        return page;
      }),
    );
    for (let base = 0; base < durationFrames; base += count) {
      const batch = await Promise.all(
        pages.slice(0, durationFrames - base).map(async (page, i) => {
          await page.evaluate(
            async ({ frame, setup }) => {
              await (window as unknown as DrawingSurface).draw(frame, setup);
            },
            { frame: base + i, setup: base === 0 ? project : undefined },
          );
          return page.screenshot({ type: "jpeg", quality: 97, timeout: 30000 });
        }),
      );
      for (const bytes of batch) {
        if (problem || encoder.stdin.destroyed)
          throw Error(problem || "FFmpeg exited");
        if (!encoder.stdin.write(bytes))
          await Promise.race([once(encoder.stdin, "drain"), completion]);
      }
      onProgress(((base + batch.length) / durationFrames) * 0.99);
    }
    encoder.stdin.end();
    if ((await completion) !== 0) throw Error(problem || "FFmpeg failed");
    onProgress(1);
    return output;
  } finally {
    if (encoder.exitCode === null) encoder.kill();
    await browser.close();
  }
}
