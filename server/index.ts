import express from "express";
import { existsSync } from "node:fs";
import { mkdir, readFile, readdir, rename, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, relative, resolve, sep } from "node:path";
import { inspectProject, type StudioProject } from "../src/schema/project";
import { defaultProject } from "../src/data/default-project";
import { renderProject } from "./render";

const root = resolve(import.meta.dirname, "..");
const home = resolve(process.env.MOTION_FORGE_HOME || root);
const library = resolve(home, "projects");
const media = resolve(home, "public");
const fileFor = (id: string) => resolve(library, id, "project.json");
const starter =
  process.env.MOTION_FORGE_PROJECT ||
  (home === root ? "projects/quiet-operations/project.json" : "project.json");
const initial = resolve(home, starter);
const local = relative(home, initial);
if (
  local.startsWith("..") ||
  isAbsolute(local) ||
  !local.endsWith("project.json")
)
  throw Error("Invalid MOTION_FORGE_PROJECT");
await mkdir(library, { recursive: true });
const json = (v: unknown) => JSON.stringify(v, null, 2) + "\n";
if (!existsSync(initial)) {
  if (process.env.MOTION_FORGE_PROJECT || home !== root)
    throw Error(`找不到项目 ${initial}`);
  await mkdir(dirname(initial), { recursive: true });
  await writeFile(initial, json(defaultProject), { flag: "wx" });
}
async function load(path: string) {
  const checked = inspectProject(
    JSON.parse((await readFile(path, "utf8")).replace(/^\uFEFF/, "")),
  );
  if (!checked.project || checked.issues.some((i) => i.severity === "error"))
    throw Error(`无效项目 ${relative(home, path)}`);
  return checked.project;
}
const first = await load(initial);
const getFile = (id: string) => (id === first.id ? initial : fileFor(id));
const port = Number(process.env.PORT || 4179);
const app = express();
app.disable("x-powered-by");
app.use((req, res, next) => {
  const hosts = [`127.0.0.1:${port}`, `localhost:${port}`];
  if (
    !hosts.includes(req.headers.host || "") ||
    (req.headers.origin &&
      !hosts.some((h) => req.headers.origin === `http://${h}`))
  )
    return res.sendStatus(403);
  if (["PUT", "POST"].includes(req.method) && !req.is("application/json"))
    return res.sendStatus(415);
  res
    .set("X-Content-Type-Options", "nosniff")
    .set("Referrer-Policy", "no-referrer");
  res.set(
    "Content-Security-Policy",
    "default-src 'self'; img-src 'self' data: blob:; media-src 'self' data: blob:; font-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self' ws:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
  );
  next();
});
app.use(express.json({ limit: "4mb" }));
app.get("/api/health", (_, res) =>
  res.json({ ok: true, service: "motion-forge", version: "1.0.0" }),
);
app.get("/api/projects", async (_, res) => {
  const projects = [{ id: first.id, title: (await load(initial)).title }];
  for (const entry of await readdir(library, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name === first.id || !validId(entry.name))
      continue;
    try {
      const p = await load(fileFor(entry.name));
      if (p.id === entry.name) projects.push({ id: p.id, title: p.title });
    } catch {
      /* leave incomplete imports off the list */
    }
  }
  res.json(projects);
});
function validId(id: string) {
  return /^[a-z0-9][a-z0-9-]{0,63}$/.test(id);
}
app.get("/api/project", async (req, res) => {
  const id = String(req.query.id ?? first.id);
  if (!validId(id) || !existsSync(getFile(id)))
    return res.status(404).json({ error: "项目不存在" });
  const project = await load(getFile(id));
  if (project.id !== id)
    return res.status(409).json({ error: "目录与项目 ID 不匹配" });
  res.json(inspectProject(project));
});
function valid(
  data: unknown,
  res: express.Response,
): StudioProject | undefined {
  const inspected = inspectProject(data);
  if (
    !inspected.project ||
    inspected.issues.some((i) => i.severity === "error")
  ) {
    res
      .status(422)
      .json({ error: "请检查项目数据与时间线", issues: inspected.issues });
    return;
  }
  return inspected.project;
}
app.post(["/api/project/new", "/api/project/import"], async (req, res) => {
  const importing = req.path.endsWith("import");
  const project = valid(
    importing
      ? req.body
      : {
          ...defaultProject,
          id: req.body?.id,
          title: req.body?.title,
          summary: req.body?.summary,
          status: "draft",
        },
    res,
  );
  if (!project) return;
  if (importing && existsSync(getFile(project.id)))
    project.id =
      project.id.slice(0, 46) + "-import-" + crypto.randomUUID().slice(0, 8);
  const file = getFile(project.id);
  if (existsSync(file)) return res.status(409).json({ error: "项目已存在" });
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, json(project), { flag: "wx" });
  res.status(201).json({ project });
});
app.put("/api/project", async (req, res) => {
  const project = valid(req.body, res);
  if (!project) return;
  const file = getFile(project.id);
  if (!existsSync(file)) return res.status(404).json({ error: "请先导入项目" });
  const tmp = `${file}.${crypto.randomUUID()}.tmp`;
  await writeFile(tmp, json(project), { flag: "wx" });
  await rename(tmp, file);
  res.json({ saved: true, issues: inspectProject(project).issues });
});

type Job = {
  status: "queued" | "rendering" | "complete" | "failed";
  progress: number;
  output?: string;
  error?: string;
};
const jobs = new Map<string, Job>();
app.post("/api/render", (req, res) => {
  const project = valid(req.body, res);
  if (!project) return;
  if (
    [...jobs.values()].some(
      (j) => j.status === "queued" || j.status === "rendering",
    )
  )
    return res.status(409).json({ error: "已有视频在渲染中" });
  const id = crypto.randomUUID();
  const job: Job = { status: "queued", progress: 0 };
  const name = `out/${project.id}-${id.slice(0, 8)}.mp4`;
  if (jobs.size > 80) jobs.delete([...jobs.keys()][0]);
  jobs.set(id, job);
  void renderProject(
    project,
    (p) => {
      job.status = "rendering";
      job.progress = p;
    },
    resolve(home, name),
    media,
  )
    .then(() => {
      job.status = "complete";
      job.progress = 1;
      job.output = name;
    })
    .catch((e: unknown) => {
      job.status = "failed";
      job.error = String(e).slice(0, 400);
    });
  res.status(202).json({ id, ...job });
});
app.get("/api/render/:id", (req, res) =>
  jobs.has(req.params.id)
    ? res.json(jobs.get(req.params.id))
    : res.sendStatus(404),
);
app.use("/out", express.static(resolve(home, "out"), { index: false }));
app.use(express.static(media, { index: false }));
if (process.argv.includes("--dev")) {
  const { createServer } = await import("vite");
  const vite = await createServer({
    root,
    server: { middlewareMode: true, hmr: false },
    appType: "spa",
  });
  app.use(vite.middlewares);
} else app.use(express.static(resolve(root, "dist")));
app.use(((
  err: Error,
  _req: express.Request,
  res: express.Response,
  _next: express.NextFunction,
) => {
  res
    .status(err instanceof SyntaxError ? 400 : 500)
    .json({ error: err.message });
}) as express.ErrorRequestHandler);
const server = app.listen(port, "127.0.0.1", () =>
  console.log(
    `Motion Forge · http://127.0.0.1:${port} · ${local.split(sep).join("/")}`,
  ),
);
for (const sig of ["SIGINT", "SIGTERM"] as const)
  process.on(sig, () => server.close(() => process.exit(0)));
