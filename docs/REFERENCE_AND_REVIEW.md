# Reference analysis and delivery review

## Analyze a reference locally

1. Open **Reference Analysis** and select a video from your device.
2. Choose an approximate sampling interval and generate a contact sheet.
3. Scrub the local clip, click a frame card to compare timestamps, and add observations in your preferred note-taking tool.
4. Export a PNG contact sheet and JSON time index when you want to keep them.
5. Copy the analysis prompt. You choose whether to give the video or exported contact sheet to a video-understanding model.
6. Translate useful movement, pacing, and shot structure into your own storyboard and product visual language.

The reference file is held by a browser object URL and is not sent to the Motion Forge server. A generated contact sheet remains in browser memory until you save it. Do not upload private or confidential videos to an AI provider without the relevant authorization.

The contact sheet is a navigation aid. It cannot establish smooth motion, exact transition timing, or sound. Watch the source continuously before making those observations.

## Review the rendered video

1. Run the timeline checks and fix errors.
2. Render the MP4 locally.
3. Select the rendered video in **Review** to create a local contact sheet.
4. Play the complete video continuously. Use the sheet to locate moments, then confirm each issue in the video itself.
5. Copy the review prompt and attach the complete video to the model you choose.
6. Ask for findings with exact timecodes and frame numbers, one actionable recommendation per finding, and explicit unverified checks.
7. Import the returned JSON report. It is validated against `src/review/report.ts` and displayed with timestamps.
8. Human-check facts, product behavior, asset rights, brand use, and any private data before delivery.

The review screen distinguishes deterministic project checks from audiovisual judgments. It marks continuous viewing and actual audio review as unverified until a person or a video-understanding model has checked them.

## Review report example

```json
{
  "schemaVersion": 1,
  "projectId": "quiet-operations",
  "reviewedAt": "2026-12-15T10:00:00+08:00",
  "verdict": "revise",
  "summary": "The filter arrives before the narration completes.",
  "findings": [
    {
      "id": "timing-01",
      "timecode": "00:03.500",
      "frame": 105,
      "severity": "minor",
      "category": "continuity",
      "observation": "The filtered state appears before the spoken instruction ends.",
      "recommendation": "Move the filter beat six frames later."
    }
  ],
  "checks": [
    {
      "id": "continuous-playback",
      "label": "Watched the full video continuously",
      "status": "pass",
      "evidence": "One playback from 00:00.000 to 00:07.000."
    }
  ]
}
```
