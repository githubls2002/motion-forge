import { Composition } from "remotion";
import { defaultProject } from "../data/default-project";
import type { StudioProject } from "../schema/project";
import { ForgeComposition } from "./Composition";

export function ForgeRoot() {
  const project = defaultProject;
  return (
    <Composition
      id="MotionForge"
      component={ForgeComposition}
      durationInFrames={project.format.durationFrames}
      fps={project.format.fps}
      width={project.format.width}
      height={project.format.height}
      defaultProps={{ project: project as StudioProject }}
      calculateMetadata={({ props }) => {
        const { width, height, fps, durationFrames } = props.project.format;
        return { width, height, fps, durationInFrames: durationFrames };
      }}
    />
  );
}
