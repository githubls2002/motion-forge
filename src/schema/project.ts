import { z } from "zod";

const FrameRangeSchema = z.object({
  start: z.number().int().nonnegative(),
  duration: z.number().int().positive(),
});

const SafePublicPathSchema = z
  .string()
  .trim()
  .min(1)
  .max(260)
  .refine((path) => {
    if (path.startsWith("/") || /[\\%:#?\x00-\x1f]/.test(path)) return false;
    return !path
      .split(/[\\/]/)
      .some((segment) => segment === ".." || segment === ".");
  }, "Path must remain relative to public/.");

export const MotionCueSchema = z.object({
  frame: z.number().int().nonnegative(),
  kind: z.enum(["impact", "click", "reveal", "hold", "cut"]),
  label: z.string().trim().min(1).max(90),
});

export const ShotSchema = z.object({
  id: z
    .string()
    .trim()
    .regex(/^[a-z0-9][a-z0-9-]*$/),
  title: z.string().trim().min(1).max(70),
  scene: z.enum(["question", "workflow", "result", "bridge", "custom"]),
  range: FrameRangeSchema,
  narration: z.string().max(260),
  caption: z.string().max(90),
  purpose: z.string().trim().min(1).max(240),
  visual: z.string().trim().min(1).max(320),
  motion: z.string().trim().min(1).max(180),
  recipe: z.string().trim().min(1).max(80),
  screen: z
    .object({
      image: SafePublicPathSchema,
      next: SafePublicPathSchema.optional(),
      layout: z.enum(["side", "focus", "full", "brand"]),
      label: z.string().max(75),
      focusX: z.number().min(0).max(1).default(0.5),
      focusY: z.number().min(0).max(1).default(0.5),
      zoom: z.number().min(1).max(3.5).default(1.4),
      reverse: z.boolean().optional(),
    })
    .optional(),
  sfx: z.string().max(100),
  cues: z.array(MotionCueSchema).max(12),
});

export const AssetSchema = z.object({
  id: z.string().trim().min(1).max(80),
  kind: z.enum(["video", "image", "audio", "font", "other"]),
  path: SafePublicPathSchema,
  license: z.string().trim().max(160),
  attribution: z.string().trim().max(220),
});

export const StudioProjectSchema = z.object({
  schemaVersion: z.literal(1),
  id: z
    .string()
    .trim()
    .max(64)
    .regex(/^[a-z0-9][a-z0-9-]*$/)
    .refine((id) => !/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(id)),
  title: z.string().trim().min(1).max(100),
  summary: z.string().trim().min(1).max(240),
  status: z.enum(["draft", "in-review", "ready"]),
  format: z.object({
    width: z.number().int().min(320).max(7680).multipleOf(2),
    height: z.number().int().min(320).max(4320).multipleOf(2),
    fps: z.number().int().min(12).max(120),
    durationFrames: z.number().int().positive().max(108000),
    safeArea: z.number().min(0.04).max(0.25),
  }),
  look: z.object({
    background: z.string().regex(/^#[\da-f]{6}$/i),
    accent: z.string().regex(/^#[\da-f]{6}$/i),
    surface: z.string().regex(/^#[\da-f]{6}$/i),
    foreground: z.string().regex(/^#[\da-f]{6}$/i),
    typeface: z.string().trim().min(1).max(90),
  }),
  audio: z
    .object({
      music: z
        .object({ path: SafePublicPathSchema, gain: z.number().min(0).max(1) })
        .optional(),
      narration: z
        .object({ path: SafePublicPathSchema, gain: z.number().min(0).max(1) })
        .optional(),
      fx: z
        .object({ path: SafePublicPathSchema, gain: z.number().min(0).max(1) })
        .optional(),
    })
    .optional(),
  overlay: z
    .object({ brand: z.string().max(36), note: z.string().max(55) })
    .optional(),
  shots: z.array(ShotSchema).min(1).max(80),
  assets: z.array(AssetSchema).max(200),
});

export type StudioProject = z.infer<typeof StudioProjectSchema>;
export type StudioShot = z.infer<typeof ShotSchema>;

export type ProjectIssue = {
  severity: "error" | "warning";
  code: string;
  path: string;
  message: string;
};

export function inspectProject(value: unknown): {
  project?: StudioProject;
  issues: ProjectIssue[];
} {
  const parsed = StudioProjectSchema.safeParse(value);
  if (!parsed.success) {
    return {
      issues: parsed.error.issues.map((issue) => ({
        severity: "error",
        code:
          issue.path.at(-1) === "path" ? "UNSAFE_ASSET_PATH" : "SCHEMA_INVALID",
        path: issue.path.join(".") || "project",
        message: issue.message,
      })),
    };
  }

  const project = parsed.data;
  const issues: ProjectIssue[] = [];
  const ids = new Set<string>();
  const sorted = [...project.shots].sort(
    (a, b) => a.range.start - b.range.start,
  );
  let previousEnd = 0;

  for (const [index, shot] of sorted.entries()) {
    if (ids.has(shot.id)) {
      issues.push({
        severity: "error",
        code: "DUPLICATE_SHOT_ID",
        path: `shots.${index}.id`,
        message: `重复的镜头 ID：${shot.id}`,
      });
    }
    ids.add(shot.id);

    const end = shot.range.start + shot.range.duration;
    if (end > project.format.durationFrames) {
      issues.push({
        severity: "error",
        code: "SHOT_OUT_OF_BOUNDS",
        path: `shots.${shot.id}.range`,
        message: `镜头结束于第 ${end} 帧，超过项目时长 ${project.format.durationFrames} 帧。`,
      });
    }
    if (index > 0 && shot.range.start < previousEnd) {
      issues.push({
        severity: "error",
        code: "SHOT_OVERLAP",
        path: `shots.${shot.id}.range.start`,
        message: `镜头“${shot.title}”与前一镜头重叠。请明确转场时长或调整时间。`,
      });
    } else if (shot.range.start > previousEnd) {
      issues.push({
        severity: "warning",
        code: "TIMELINE_GAP",
        path: `shots.${shot.id}.range.start`,
        message: `第 ${previousEnd} 至 ${shot.range.start} 帧没有画面。`,
      });
    }
    previousEnd = Math.max(previousEnd, end);

    for (const cue of shot.cues) {
      if (cue.frame >= shot.range.duration) {
        issues.push({
          severity: "error",
          code: "CUE_OUT_OF_SHOT",
          path: `shots.${shot.id}.cues`,
          message: `动效标记“${cue.label}”落在镜头时长之外。`,
        });
      }
    }
    if (!shot.caption.trim()) {
      issues.push({
        severity: "warning",
        code: "EMPTY_CAPTION",
        path: `shots.${shot.id}.caption`,
        message: `镜头“${shot.title}”没有字幕，请确认这是有意留白。`,
      });
    }
  }

  if (previousEnd < project.format.durationFrames) {
    issues.push({
      severity: "warning",
      code: "ENDING_HOLD",
      path: "shots",
      message: `结尾保留了 ${project.format.durationFrames - previousEnd} 帧空白。若作为品牌停留或淡出，请将意图写入镜头说明。`,
    });
  }

  for (const asset of project.assets) {
    if (!asset.license.trim()) {
      issues.push({
        severity: "warning",
        code: "ASSET_LICENSE_MISSING",
        path: `assets.${asset.id}.license`,
        message: `素材“${asset.id}”尚未记录授权信息。`,
      });
    }
  }

  return { project, issues };
}

export function secondsFromFrames(frames: number, fps: number): number {
  return frames / fps;
}

export function formatTimecode(frame: number, fps: number): string {
  const safeFrame = Math.max(0, Math.floor(frame));
  const totalMs = Math.floor((safeFrame / fps) * 1000);
  const minutes = Math.floor(totalMs / 60_000);
  const seconds = Math.floor((totalMs % 60_000) / 1000);
  const milliseconds = totalMs % 1000;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}.${String(milliseconds).padStart(3, "0")}`;
}
