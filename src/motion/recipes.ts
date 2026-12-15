export type MotionRecipe = {
  id: string;
  name: string;
  category: "Interface" | "Type" | "Camera" | "Rhythm";
  duration: string;
  description: string;
  usage: string;
  icon: string;
};

export const motionRecipes: MotionRecipe[] = [
  {
    id: "message-arrives",
    name: "Message arrives",
    category: "Interface",
    duration: "12–18f",
    description: "Let a single card rise into a quiet, readable hold.",
    usage: "Use once to establish a new question or event.",
    icon: "message",
  },
  {
    id: "shared-panel-expand",
    name: "Shared panel",
    category: "Interface",
    duration: "24–36f",
    description: "Grow a larger workspace from the source card.",
    usage: "Keep the origin visible while the destination unfolds.",
    icon: "panel",
  },
  {
    id: "cursor-filter-sweep",
    name: "Cursor sweep",
    category: "Interface",
    duration: "30–48f",
    description: "Move with intent to one control and finish decisively.",
    usage: "One interaction should answer one question.",
    icon: "cursor",
  },
  {
    id: "row-cascade",
    name: "Row cascade",
    category: "Interface",
    duration: "12–22f",
    description: "Reveal a short list with a measured stagger.",
    usage: "Use data sparingly. Stop when the pattern is legible.",
    icon: "rows",
  },
  {
    id: "count-and-hold",
    name: "Count and hold",
    category: "Type",
    duration: "18–30f",
    description: "Count once, settle, and keep the final value still.",
    usage: "Reserve a quiet hold after the motion finishes.",
    icon: "count",
  },
  {
    id: "line-trace",
    name: "Line trace",
    category: "Type",
    duration: "16–26f",
    description: "Draw one fine rule before a short title is revealed.",
    usage: "Treat the line as a cue, not a decorative border.",
    icon: "line",
  },
  {
    id: "slow-push",
    name: "Slow push",
    category: "Camera",
    duration: "42–72f",
    description:
      "Bring the useful detail forward with a restrained scale move.",
    usage: "Keep UI text sharp and avoid moving background noise.",
    icon: "camera",
  },
  {
    id: "quiet-impact",
    name: "Quiet impact",
    category: "Rhythm",
    duration: "4–8f",
    description: "Pair one important visual arrival with a short sound.",
    usage: "Do not add a hit to every cut or list item.",
    icon: "pulse",
  },
];
