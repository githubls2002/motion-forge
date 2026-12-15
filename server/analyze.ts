import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { formatTimecode, type StudioProject } from "../src/schema/project";
const run = promisify(execFile);
const options = { maxBuffer: 32 * 1024 * 1024, windowsHide: true };
export function extractCuts(log: string, duration: number, gap = 0.35) {
  const times = [0];
  for (const m of log.matchAll(/pts_time:\s*([\d.]+)/g)) {
    const time = Number(m[1]);
    if (time - times.at(-1)! >= gap && time < duration - gap) times.push(time);
  }
  return times.map((start, i) => ({ start, end: times[i + 1] ?? duration }));
}
export async function analyze(
  source: string,
  folder: string,
  project?: StudioProject,
) {
  const video = resolve(source);
  const data = JSON.parse(
    (
      await run(
        "ffprobe",
        ["-v", "error", "-show_streams", "-show_format", "-of", "json", video],
        options,
      )
    ).stdout,
  );
  const vs = data.streams.find(
    (s: { codec_type: string }) => s.codec_type === "video",
  );
  const audio = data.streams.some(
    (s: { codec_type: string }) => s.codec_type === "audio",
  );
  if (!vs) throw Error("未找到视频轨");
  const [num, den] = vs.avg_frame_rate.split("/").map(Number);
  const fps = num / den;
  const duration = Number(vs.duration || data.format.duration);
  if (!Number.isFinite(duration) || !(fps > 0))
    throw Error("无法确定视频时长或帧率");
  const dir = resolve(
    folder,
    `${project ? "review" : "analysis"}-${Date.now()}`,
  );
  await mkdir(dir, { recursive: true });
  const filters =
    "scale=480:-2,blackdetect=d=0.25:pix_th=0.065,freezedetect=n=-50dB:d=1.5,select='gt(scene,0.24)',showinfo";
  const { stderr } = await run(
    "ffmpeg",
    [
      "-hide_banner",
      "-nostats",
      "-i",
      video,
      "-vf",
      filters,
      ...(audio ? ["-af", "silencedetect=n=-45dB:d=1.5,volumedetect"] : []),
      "-f",
      "null",
      "-",
    ],
    options,
  );
  const cuts = extractCuts(stderr, duration);
  const events = stderr
    .split(/\r?\n/)
    .filter((s) =>
      /black_start|freeze_(start|end)|silence_(start|end)|mean_volume|max_volume/.test(
        s,
      ),
    )
    .map((s) => s.replace(/^\[.*?\]\s*/, ""));
  const info = {
    width: vs.width,
    height: vs.height,
    fps,
    duration,
    audio,
    frames: Number(vs.nb_frames) || Math.round(duration * fps),
    cuts,
    events,
  };
  const thumb = resolve(dir, "index.jpg");
  const n = Math.min(24, Math.max(1, Math.ceil(duration * 2)));
  const sample = Math.min(fps, n / duration);
  await run(
    "ffmpeg",
    [
      "-hide_banner",
      "-loglevel",
      "error",
      "-i",
      video,
      "-vf",
      `fps=${sample}:round=up,scale=400:226:force_original_aspect_ratio=decrease,pad=400:226:(ow-iw)/2:(oh-ih)/2,tile=4x${Math.ceil(n / 4)}:padding=4:margin=4`,
      "-frames:v",
      "1",
      "-q:v",
      "2",
      thumb,
    ],
    options,
  );
  await writeFile(
    resolve(dir, "analysis.json"),
    JSON.stringify({ ...info, sampleFps: sample }, null, 2),
  );
  if (project) {
    const f = project.format;
    const match =
      f.width === vs.width &&
      f.height === vs.height &&
      Math.abs(fps - f.fps) < 0.001 &&
      f.durationFrames === info.frames;
    const needsAudio = !!Object.values(project.audio || {}).length;
    const checks = [
      {
        id: "format",
        label: "分辨率、帧率与帧数",
        status: match ? "pass" : "issue",
        evidence: `${vs.width}×${vs.height}，${fps} fps，${info.frames} 帧`,
      },
      {
        id: "audio",
        label: "预期音轨",
        status: needsAudio && !audio ? "issue" : "pass",
        evidence: audio ? "包含音轨" : "未检测到音轨",
      },
      {
        id: "visual",
        label: "语义、节奏和音画同步",
        status: "unverified",
        evidence: "需对照成片观看确认",
      },
    ];
    const findings = events
      .filter((e) => /black_start|freeze_start|silence_start/.test(e))
      .slice(0, 90)
      .map((e, i) => {
        const frame = Math.max(
          0,
          Math.min(
            f.durationFrames - 1,
            Math.round(
              Number(e.match(/(?:start[:=]\s*)([\d.]+)/)?.[1] || 0) * f.fps,
            ),
          ),
        );
        return {
          id: `signal-${i}`,
          frame,
          timecode: formatTimecode(frame, f.fps),
          category: e.includes("silence") ? "audio" : "motion",
          severity: "note",
          observation: e,
          recommendation: "回放检测点，确认停顿符合分镜意图。",
        };
      });
    const report = {
      schemaVersion: 1,
      projectId: project.id,
      reviewedAt: new Date().toISOString(),
      verdict: checks.some((c) => c.status === "issue")
        ? "blocked"
        : findings.length
          ? "revise"
          : "pass",
      summary: "本地技术审片。画面内容、音画同步与真实授权仍需观看核实。",
      findings,
      checks,
    };
    await writeFile(
      resolve(dir, "review.json"),
      JSON.stringify(report, null, 2),
    );
  }
  console.log(
    `${dir} · ${cuts.length} 段候选镜头 · ${info.frames} 帧 · ${events.length} 条检测记录`,
  );
  return dir;
}
