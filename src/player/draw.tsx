import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { FilmFrame } from "./Composition";
import type { StudioProject } from "../schema/project";

const root = createRoot(document.getElementById("root")!);
export type DrawingSurface = Window & {
  draw: (frame: number, setup?: StudioProject) => Promise<void>;
};
let project: StudioProject;
(window as unknown as DrawingSurface).draw = async (frame, setup) => {
  if (setup) project = setup;
  flushSync(() => root.render(<FilmFrame project={project} frame={frame} />));
  await Promise.all([
    document.fonts.ready,
    ...Array.from(document.images, (img) =>
      img.complete && img.naturalWidth ? null : img.decode(),
    ),
  ]);
};
