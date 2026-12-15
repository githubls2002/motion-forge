import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { setTimeout as wait } from "node:timers/promises";
import { mkdir, copyFile } from "node:fs/promises";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const port = 18_000 + Math.floor(Math.random() * 2_000);
const baseUrl = `http://127.0.0.1:${port}`;
const home = resolve(root, ".cache", "smoke-" + crypto.randomUUID());
await mkdir(home, { recursive: true });
await copyFile(
  resolve(root, "examples/starter/project.json"),
  resolve(home, "project.json"),
);
const child = spawn(
  process.execPath,
  ["--import", "tsx", "server/index.ts", "--dev"],
  {
    cwd: root,
    env: {
      ...process.env,
      MOTION_FORGE_HOME: home,
      MOTION_FORGE_PROJECT: "project.json",
      PORT: String(port),
    },
    stdio: "inherit",
    windowsHide: true,
  },
);

try {
  let ready = false;
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (child.exitCode !== null)
      throw new Error(`Local server exited early with code ${child.exitCode}`);
    try {
      const health = await fetch(`${baseUrl}/api/health`);
      if (health.ok) {
        ready = true;
        break;
      }
    } catch {
      /* Server has not opened the local port yet. */
    }
    await wait(200);
  }
  assert.ok(ready, "the local dev server starts on loopback");

  const page = await fetch(baseUrl);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /Motion Forge/);

  const projectResponse = await fetch(`${baseUrl}/api/project`);
  assert.equal(projectResponse.status, 200);
  const envelope = (await projectResponse.json()) as {
    project: { title: string; shots: unknown[] };
    issues: unknown[];
  };
  assert.equal(envelope.project.shots.length, 4);
  assert.equal(envelope.issues.length, 0);

  const invalidSave = await fetch(`${baseUrl}/api/project`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ schemaVersion: 999 }),
  });
  assert.equal(invalidSave.status, 422);

  const created = await fetch(`${baseUrl}/api/project/new`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      id: `smoke-${process.pid}`,
      title: "Local smoke project",
      summary: "Test local project creation.",
    }),
  });
  assert.equal(created.status, 201);
  assert.equal(
    ((await created.json()) as { project: { status: string } }).project.status,
    "draft",
  );

  const add = (path: string, payload: unknown, method = "POST") =>
    fetch(`${baseUrl}/api/${path}`, {
      method,
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
  const copy = await add("project/import", envelope.project);
  assert.equal(copy.status, 201);
  const imported = (await copy.json()).project;
  assert.notEqual(imported.id, "quiet-operations");
  const update = await add("project", { ...imported, title: "更名" }, "PUT");
  assert.equal(update.status, 200);
  assert.equal(
    (await (await fetch(`${baseUrl}/api/project?id=${imported.id}`)).json())
      .project.title,
    "更名",
  );
  assert.equal(
    (await (await fetch(`${baseUrl}/api/project`)).json()).project.title,
    envelope.project.title,
  );
  assert.equal(
    (
      await add("render", {
        ...imported,
        shots: [imported.shots[0], imported.shots[0]],
      })
    ).status,
    422,
  );
  console.log(
    "✓ Local server, project read/write validation, and project creation passed.",
  );
} finally {
  child.kill();
}
