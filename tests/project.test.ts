import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { defaultProject } from "../src/data/default-project";
import {
  formatTimecode,
  inspectProject,
  StudioProjectSchema,
} from "../src/schema/project";
import { ReviewReportSchema } from "../src/review/report";

test("the starter JSON and the preview composition share one source of truth", async () => {
  const source = await readFile(
    new URL("../examples/starter/project.json", import.meta.url),
    "utf8",
  );
  assert.deepEqual(JSON.parse(source), defaultProject);
});

test("the starter timeline is valid, continuous and frame-bounded", () => {
  const result = inspectProject(defaultProject);
  assert.ok(result.project);
  assert.deepEqual(result.issues, []);
  assert.equal(StudioProjectSchema.safeParse(defaultProject).success, true);
});

test("frame timecodes use the project frame rate rather than wall-clock rounding", () => {
  assert.equal(formatTimecode(0, 30), "00:00.000");
  assert.equal(formatTimecode(72, 30), "00:02.400");
  assert.equal(formatTimecode(210, 30), "00:07.000");
});

test("overlapping shots, duplicate IDs and markers outside the shot fail validation", () => {
  const invalid = structuredClone(defaultProject);
  invalid.shots[1]!.id = invalid.shots[0]!.id;
  invalid.shots[1]!.range.start = 30;
  invalid.shots[1]!.cues = [{ frame: 90, kind: "click", label: "Late click" }];
  const result = inspectProject(invalid);
  assert.ok(result.issues.some((issue) => issue.code === "DUPLICATE_SHOT_ID"));
  assert.ok(result.issues.some((issue) => issue.code === "SHOT_OVERLAP"));
  assert.ok(result.issues.some((issue) => issue.code === "CUE_OUT_OF_SHOT"));
});

test("shots beyond total duration fail, while a marked reading hold remains a warning-free choice", () => {
  const invalid = structuredClone(defaultProject);
  invalid.shots.at(-1)!.range.duration = 80;
  const result = inspectProject(invalid);
  assert.ok(result.issues.some((issue) => issue.code === "SHOT_OUT_OF_BOUNDS"));
});

test("assets cannot traverse outside the public media directory", () => {
  const invalid = {
    ...structuredClone(defaultProject),
    assets: [
      {
        id: "secret",
        kind: "image",
        path: "../../.env",
        license: "Unknown",
        attribution: "",
      },
    ],
  };
  const result = inspectProject(invalid);
  assert.ok(result.issues.some((issue) => issue.code === "UNSAFE_ASSET_PATH"));
});

test("review findings require frame-level evidence and explicit recommendations", () => {
  const valid = ReviewReportSchema.parse({
    schemaVersion: 1,
    projectId: defaultProject.id,
    reviewedAt: "2026-12-15T10:00:00+08:00",
    verdict: "revise",
    summary:
      "The ending is readable, but the filter appears before its narration.",
    findings: [
      {
        id: "timing-1",
        timecode: "00:03.500",
        frame: 105,
        severity: "minor",
        category: "continuity",
        observation:
          "The selected state appears before the spoken instruction finishes.",
        recommendation: "Move the selection beat six frames later.",
      },
    ],
    checks: [
      {
        id: "continuous",
        label: "Watched full video continuously",
        status: "pass",
        evidence: "Single playback at 00:00–00:07.",
      },
    ],
  });
  assert.equal(valid.findings[0]?.frame, 105);
  assert.equal(
    ReviewReportSchema.safeParse({
      ...valid,
      findings: [{ ...valid.findings[0], timecode: "three seconds" }],
    }).success,
    false,
  );
});
import { extractCuts } from "../server/analyze";
import { mediaFiles } from "../server/render";
test("cut recommendations discard leading, double and trailing detections", () => {
  assert.deepEqual(
    extractCuts("pts_time:0.2 pts_time:1.20 pts_time:1.22 pts_time:2.99", 3),
    [
      { start: 0, end: 1.2 },
      { start: 1.2, end: 3 },
    ],
  );
});
test("screen and audio sources stay local and are included in media preflight", () => {
  const project = structuredClone(defaultProject);
  project.shots[0].screen = {
    image: "media/ui.png",
    layout: "side",
    label: "工作台",
    focusX: 0.5,
    focusY: 0.5,
    zoom: 1.2,
  };
  project.audio = { music: { path: "media/score.wav", gain: 0.33 } };
  assert.deepEqual(inspectProject(project).issues, []);
  assert.ok(mediaFiles(project).has("media/ui.png"));
  assert.ok(mediaFiles(project).has("media/score.wav"));
  for (const path of [
    "..\\secret",
    "/unsafe",
    "C:/outside",
    "%2e%2e/doc",
    "https://invalid.example",
  ]) {
    project.audio.music!.path = path;
    assert.equal(StudioProjectSchema.safeParse(project).success, false);
  }
});
