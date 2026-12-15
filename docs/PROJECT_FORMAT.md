# Project file format

Motion Forge projects are JSON documents with `schemaVersion: 1`. The starter file at `examples/starter/project.json` is the canonical working example. It is loaded by both the local workbench and the Remotion composition.

## Top-level fields

- `id` is a stable lowercase project identifier.
- `title`, `summary`, and `status` describe the work, without affecting its frame timing.
- `format` defines width, height, frames per second, total duration in frames, and a safe-area ratio.
- `look` defines the shared colors and typeface used by the composition.
- `shots` is the ordered story board. Each shot has a unique ID, scene type, frame range, purpose, visible action, motion description, recipe, caption, narration, sound intention, and frame-relative cues.
- `assets` lists local source files and their license / attribution details.
- `audio.music` and `audio.narration` are optional local paths relative to the Remotion `public/` directory, with normalized gains from 0 to 1.

## Frame math

All shot ranges and cue positions are expressed in integer frames. A shot's global end is `range.start + range.duration`. Its cues are local to that shot, so a cue frame must be less than `range.duration`. The app displays readable timecodes using the project's own `fps`.

For independent, sequential shots, the previous end should equal the next start. The checker reports gaps as warnings and overlaps, duplicate IDs, cues outside their shot, and shots outside the total duration as errors. Intentional crossfades should be represented explicitly in the composition and in review evidence rather than hidden inside overlapping ranges.

## Asset paths and provenance

Asset and audio `path` values are relative to `public/`. Absolute paths, `..` segments, and protocol-prefixed URLs fail validation. Each external asset should include a license and attribution note. The project checker confirms path structure and metadata, but cannot determine whether a license covers a particular use.

## Editing and saving

The workbench validates changes before local save. `projects/` is intentionally ignored by Git so working titles, imported footage references, and unreleased project data stay out of the repository unless you explicitly export and share a project JSON file.
