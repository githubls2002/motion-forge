# Motion Forge

**Turn an idea into an editable motion project.** Motion Forge is a local-first workbench for analyzing visual references, planning frame-accurate shots, composing a preview, rendering MP4, and reviewing the finished cut with timestamped evidence.

It brings a practical production loop into one project folder:

```text
brief → reference → storyboard → motion recipes → Remotion preview
     → local render → continuous playback review → revision
```

## What is included

- **Studio** — a Remotion preview, frame scrubber, editable storyboard, shot inspector, cue list, and project checks.
- **Reference lab** — select a video from your device, create a contact sheet in the browser, jump to sampled timestamps, and export the sheet and a JSON time index.
- **Motion library** — eight starter recipes with an example, intent, and suggested duration.
- **Review board** — project checks, a local contact sheet for a finished MP4, a prompt for video-understanding review, and an importable report with timecodes and frame evidence.
- **Renderer** — bundle the same composition shown in the workbench and render an H.264 MP4 with Remotion.
- **CLI** — create a project, check its frame ranges, or render a project from JSON.

The starter composition follows a fictional operations question through four readable beats. It contains no footage, customer records, credentials, brand assets from another project, music, or voice recordings.

## Start locally

Requires Node.js 22.19 or newer, npm, and a supported Remotion browser runtime. FFmpeg is needed for some output and media workflows.

```bash
npm ci
npm run dev
```

Open [http://127.0.0.1:4179](http://127.0.0.1:4179). The server binds to loopback. A local copy of the starter project is created in `projects/starter/project.json` when the workbench starts.

## Create and render a project

```bash
# Create an editable project under the ignored projects/ directory
npm run studio -- create product-launch --title "A better way to work"

# Validate a project file
npm run studio -- check projects/product-launch/project.json

# Render an MP4 into out/
npm run studio -- render projects/product-launch/project.json

# Start the workbench against a specific project
set MOTION_FORGE_PROJECT=projects/product-launch/project.json && npm run dev
```

The workbench can also import and export project JSON. Saved projects and rendered files are ignored by Git so local footage, working copy, and deliverables are not committed accidentally.

## Verify the project

```bash
npm test
npm run build
npm run smoke
```

`npm run smoke` starts the local workbench on loopback and checks page delivery, project loading, validation, and project creation.

## Privacy by default

Motion Forge does not include an AI API, sign-in, cloud storage, telemetry, or analytics. The browser reads a selected reference video locally and creates its contact sheet in memory. The clip is not sent to the Motion Forge server. You choose whether to export the contact sheet or share anything with a separate AI service.

The local project API has no authentication and is intended to stay bound to `127.0.0.1`. Do not expose it on a network or reverse-proxy it.

## Design approach

The project applies four useful ideas from agent-assisted video production:

1. Analyze references with timestamps and visual evidence.
2. Convert good actions into reusable, narrowly scoped motion recipes.
3. Store the story as explicit frame ranges, not informal time estimates.
4. Review the complete video and record exact findings before revision.

Each shot is meant to have one main visible movement. Reading time and the ending hold are part of the planned duration. AI feedback is a review aid. Product accuracy, brand use, rights, privacy, and delivery remain human responsibilities.

## Repository map

```text
src/app/             Workbench screens and local workflow
src/player/          Remotion composition and shared motion styles
src/schema/          Versioned project format and frame checks
src/motion/          Reusable motion recipe catalog
src/lib/             Browser-local contact sheet generation
src/review/          Timestamped evidence report schema
server/              Loopback API, CLI, project storage, and renderer
examples/starter/    Fictional seven-second storyboard and sample project
docs/                Project format, privacy, reference, and review guides
tests/               Unit checks and local server smoke test
```

## Limitations

- The reference contact sheet samples frames. It does not infer edits, movement, or audio from the reference clip.
- Motion recipes document intent and timing. They are not a substitute for checking the actual preview.
- The starter renderer currently includes three scenes: `question`, `workflow`, and `result`. Other scene types use a generic composition.
- The review screen does not call an AI provider. Use the prompt with a model that can watch video, then import a schema-valid report.
- A project can record file provenance, but cannot decide whether a license permits your use.
- Remotion has separate licensing terms. Review the Remotion license that applies to your organization before relying on it commercially.

## License

Motion Forge source code is licensed under the MIT License. Dependencies retain their own licenses. Remotion is governed by its own terms. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
