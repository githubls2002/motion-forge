import type { StudioProject } from "../schema/project";

export const defaultProject: StudioProject = {
  schemaVersion: 1,
  id: "quiet-operations",
  title: "A quieter kind of busy",
  summary: "A support message becomes a clear, counted next step.",
  status: "in-review",
  format: {
    width: 1920,
    height: 1080,
    fps: 30,
    durationFrames: 210,
    safeArea: 0.08,
  },
  look: {
    background: "#111612",
    accent: "#c6ef6f",
    surface: "#1b241f",
    foreground: "#f4f3ed",
    typeface: "Manrope, Noto Sans SC, sans-serif",
  },
  shots: [
    {
      id: "a-question-arrives",
      title: "The question arrives",
      scene: "question",
      range: { start: 0, duration: 42 },
      narration: "A small question can quietly interrupt the whole day.",
      caption: "今天，还有几单没发？",
      purpose: "Introduce a familiar task and give the viewer time to read it.",
      visual:
        "A single message card settles into an otherwise quiet workspace.",
      motion: "One gentle rise, then a deliberate hold.",
      recipe: "message-arrives",
      sfx: "One soft notification. Keep the tail below narration.",
      cues: [
        { frame: 4, kind: "impact", label: "Message lands" },
        { frame: 24, kind: "hold", label: "Reading hold" },
      ],
    },
    {
      id: "the-workspace-opens",
      title: "The workspace opens",
      scene: "workflow",
      range: { start: 42, duration: 60 },
      narration: "Open the order list and let the work come into focus.",
      caption: "答案就在待处理的订单里",
      purpose:
        "Show the relationship between the question and the place that contains the answer.",
      visual:
        "The message expands in place into a familiar, readable order table.",
      motion:
        "A shared panel widens from the original message. No competing effects.",
      recipe: "shared-panel-expand",
      sfx: "A restrained interface tap at the moment the panel finishes opening.",
      cues: [
        { frame: 0, kind: "click", label: "Open orders" },
        { frame: 30, kind: "hold", label: "Let the list resolve" },
      ],
    },
    {
      id: "one-filter-one-answer",
      title: "One filter, one answer",
      scene: "workflow",
      range: { start: 102, duration: 54 },
      narration: "Filter for orders that still need to ship.",
      caption: "筛选 · 待发货",
      purpose: "Make the action visible, then make its result easy to verify.",
      visual:
        "The cursor travels to one status filter. The list settles into five pending orders.",
      motion: "Use one purposeful cursor path and a low-key row reveal.",
      recipe: "cursor-filter-sweep",
      sfx: "One dry tap. Avoid a sound on every row.",
      cues: [
        { frame: 15, kind: "click", label: "Select pending status" },
        { frame: 36, kind: "reveal", label: "Filtered list resolves" },
      ],
    },
    {
      id: "a-number-you-can-act-on",
      title: "A number you can act on",
      scene: "result",
      range: { start: 156, duration: 54 },
      narration: "Five orders are waiting. Now the next action is clear.",
      caption: "5 单待发货",
      purpose: "Land one useful fact and hold it long enough to understand.",
      visual:
        "The count resolves beside the filtered orders, then the composition rests.",
      motion: "Count once, settle, and leave a clean final hold.",
      recipe: "count-and-hold",
      sfx: "A short tonal confirmation. Leave the last half-second quiet.",
      cues: [
        { frame: 15, kind: "reveal", label: "Count reaches five" },
        { frame: 39, kind: "hold", label: "Final reading hold" },
      ],
    },
  ],
  assets: [],
};
