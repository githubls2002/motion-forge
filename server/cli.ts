import { analyze } from "./analyze";
import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import { constants } from "node:fs";
import { dirname, resolve } from "node:path";
import { defaultProject } from "../src/data/default-project";
import { inspectProject } from "../src/schema/project";
import { mediaFiles, renderProject } from "./render";

const root = resolve(import.meta.dirname, "..");
const home = resolve(process.env.MOTION_FORGE_HOME || root);
const mediaRoot = resolve(home, "public");
const [command = "help", ...args] = process.argv.slice(2);

function printHelp() {
  console.log(
    `\nMotion Forge · Local motion design studio\n\nCommands\n  npm run studio -- create <project-id> [--title "Project title"]\n  npm run studio -- check [project.json]\n  npm run studio -- render [project.json] [--output out/final.mp4]\n  npm run studio -- analyze clip.mp4\n  npm run studio -- review clip.mp4 [project.json]\n  npm run studio -- help\n\nStart the workbench\n  npm run dev\n  npm test\n  npm run build\n`,
  );
}

function option(name: string): string | undefined {
  const index = args.indexOf(name);
  return index < 0 ? undefined : args[index + 1];
}

function projectArgument(): string {
  const positional = args.find(
    (value, index) => index === 0 && !value.startsWith("--"),
  );
  return resolve(
    home,
    positional ??
      (home === root ? "examples/starter/project.json" : "project.json"),
  );
}

async function loadProject(path: string) {
  const raw = JSON.parse(await readFile(path, "utf8")) as unknown;
  const inspected = inspectProject(raw);
  for (const issue of inspected.issues) {
    const line = `${issue.severity.toUpperCase()} ${issue.path}: ${issue.message}`;
    console.log(line);
  }
  if (
    !inspected.project ||
    inspected.issues.some((issue) => issue.severity === "error")
  ) {
    throw new Error("Project checks failed.");
  }
  return inspected.project;
}

try {
  if (command === "help" || command === "--help" || command === "-h") {
    printHelp();
  } else if (command === "analyze" || command === "review") {
    if (!args[0]) throw Error("请提供本地视频路径");
    await analyze(
      resolve(home, args[0]),
      resolve(home, "out"),
      command === "review"
        ? await loadProject(
            args[1]
              ? resolve(home, args[1])
              : resolve(
                  home,
                  home === root
                    ? "examples/starter/project.json"
                    : "project.json",
                ),
          )
        : undefined,
    );
  } else if (command === "check") {
    const path = projectArgument();
    const project = await loadProject(path);
    for (const path of mediaFiles(project))
      await access(resolve(mediaRoot, path), constants.R_OK);
    console.log(
      `\n✓ ${project.title} · ${project.shots.length} shots · ${project.format.durationFrames} frames · ${project.format.fps} fps`,
    );
  } else if (command === "create") {
    const slug = args[0];
    if (!slug || !/^[a-z0-9][a-z0-9-]{0,45}$/.test(slug))
      throw new Error(
        "Provide a project ID using lowercase letters, digits, and hyphens.",
      );
    const directory = resolve(home, "projects", slug);
    const output = resolve(directory, "project.json");
    try {
      await access(output);
      throw new Error(`Project already exists: projects/${slug}/project.json`);
    } catch (error) {
      if (
        !(error instanceof Error) ||
        !("code" in error) ||
        error.code !== "ENOENT"
      )
        throw error;
    }
    const title =
      option("--title") ??
      slug
        .split("-")
        .map((part) => `${part[0]?.toUpperCase()}${part.slice(1)}`)
        .join(" ");
    await mkdir(directory, { recursive: true });
    await writeFile(
      output,
      `${JSON.stringify({ ...defaultProject, id: slug, title, status: "draft" }, null, 2)}\n`,
      { encoding: "utf8", flag: "wx" },
    );
    console.log(`Created projects/${slug}/project.json`);
  } else if (command === "render") {
    const projectPath = projectArgument();
    const project = await loadProject(projectPath);
    const outputPath = option("--output");
    if (
      outputPath &&
      (!resolve(home, outputPath).startsWith(
        `${home}${process.platform === "win32" ? "\\" : "/"}`,
      ) ||
        !outputPath.endsWith(".mp4"))
    ) {
      throw new Error("Render output must be an MP4 inside the project home.");
    }
    const output = outputPath
      ? resolve(home, outputPath)
      : resolve(home, "out", `${project.id}-${Date.now()}.mp4`);
    let last = -1;
    await mkdir(dirname(output), { recursive: true });
    const result = await renderProject(
      project,
      (progress) => {
        const n = Math.floor(progress * 100);
        if (n >= last + 5 || (n === 100 && last !== 100)) {
          console.log(`Rendering ${n}%`);
          last = n;
        }
      },
      output,
      mediaRoot,
    );
    console.log(`\n\nRendered ${result}`);
  } else {
    printHelp();
    process.exitCode = 1;
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
