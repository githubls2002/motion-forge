import { chromium } from "playwright-core";
import { chromePath } from "../server/render";
import { spawn } from "node:child_process";
import { setTimeout as wait } from "node:timers/promises";
import { resolve } from "node:path";
import { mkdir, writeFile, copyFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { defaultProject } from "../src/data/default-project";
import { analyze } from "../server/analyze";

const home = resolve(".cache", "ui-" + Date.now());
await mkdir(resolve(home, "public"), { recursive: true });
const project = structuredClone(defaultProject);
project.format.width = 1280;
project.format.height = 720;
project.format.fps = 24;
project.shots[3].range.duration = 60;
project.format.durationFrames = 216;
await writeFile(resolve(home, "project.json"), JSON.stringify(project));
const port = 24000 + Math.floor(Math.random() * 5000);
const server = spawn(process.execPath, ["--import", "tsx", "server/index.ts"], {
  env: {
    ...process.env,
    MOTION_FORGE_PROJECT: "project.json",
    MOTION_FORGE_HOME: home,
    PORT: String(port),
  },
  windowsHide: true,
  stdio: "inherit",
});
const url = `http://127.0.0.1:${port}`;
try {
  for (let i = 0; i < 60; i++) {
    if (
      await fetch(url + "/api/health")
        .then((r) => r.ok)
        .catch(() => false)
    )
      break;
    await wait(250);
  }
  const browser = await chromium.launch({
    executablePath: chromePath() ?? undefined,
    headless: true,
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 1500, height: 980 },
    });
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    await page.goto(url);
    await page.locator(".mf-message").waitFor({ timeout: 15000 });
    await page.waitForFunction(
      () => {
        const card = document
          .querySelector(".mf-message")
          ?.getBoundingClientRect();
        const viewport = document
          .querySelector(".player-canvas-wrap")
          ?.getBoundingClientRect();
        return (
          card &&
          viewport &&
          Math.abs(
            card.x + card.width / 2 - (viewport.x + viewport.width / 2),
          ) < 3
        );
      },
      undefined,
      { timeout: 4000 },
    );
    await page.screenshot({ path: resolve(home, "desktop.png") });
    console.log("Preview", home);
    await page.locator(".play-button").click();
    await page.waitForFunction(
      () =>
        Number(
          document.querySelector<HTMLInputElement>(".scrub-range")?.value,
        ) > 30,
    );
    await page.locator(".play-button").click();
    await page.locator(".shot-clip").nth(3).click();
    await page.locator(".inspector-column textarea").first().fill("观察结果");
    await page.getByTitle("保存到本机").click();
    await page.getByText("本地已保存", { exact: true }).waitFor();
    await page.locator(".nav-item").nth(2).click();
    assert.equal(await page.locator(".motion-card").count(), 8);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: resolve(home, "phone.png") });
    console.log(
      "Mobile width",
      await page.evaluate(() => document.body.scrollWidth),
    );
    await page.setViewportSize({ width: 1500, height: 980 });
    await page.locator(".nav-item").first().click();
    const pending = page.waitForResponse(
      (r) => r.url() === url + "/api/render" && r.request().method() === "POST",
    );
    await page.locator(".topbar .button-primary").click();
    const reply = await pending;
    assert.equal(reply.status(), 202);
    const { id } = await reply.json();
    let file = "";
    for (let i = 0; i < 360; i++) {
      const res = await fetch(url + "/api/render/" + id, {
        headers: { connection: "close" },
      }).catch(() => null);
      if (!res) {
        if (server.exitCode !== null)
          throw Error("Local server stopped " + server.exitCode);
        await wait(500);
        continue;
      }
      const status = await res.json();
      if (i % 10 === 0)
        console.log(status.status, Math.round(status.progress * 100));
      if (status.status === "failed") throw Error(status.error);
      if (status.status === "complete") {
        file = status.output;
        break;
      }
      await wait(1000);
    }
    assert.ok(file);
    assert.equal(
      (await fetch(url + "/" + file, { method: "HEAD" })).status,
      200,
    );
    const film = resolve(home, file);
    const review = await analyze(film, home, project);
    const { readFile } = await import("node:fs/promises");
    const info = JSON.parse(
      await readFile(resolve(review, "analysis.json"), "utf8"),
    );
    assert.deepEqual(
      [info.frames, info.width, info.height, info.fps],
      [216, 1280, 720, 24],
    );
    await page.locator(".nav-item").nth(1).click();
    await page.locator('input[accept="video/*"]').setInputFiles(film);
    await page.getByRole("button", { name: "生成镜头索引" }).click();
    await page.locator(".frame-index-item").last().waitFor({ timeout: 20000 });
    assert.ok((await page.locator(".frame-index-item").count()) > 1);
    await page.locator(".nav-item").nth(3).click();
    await page
      .locator(".report-import-button input")
      .setInputFiles(resolve(review, "review.json"));
    await page.locator(".loaded-report").waitFor({ timeout: 6000 });
    await page.locator('input[accept="video/*"]').setInputFiles(film);
    await page.locator(".review-contact-sheet").waitFor({ timeout: 20000 });
    assert.deepEqual(errors, []);
    await mkdir("out", { recursive: true });
    await copyFile(film, resolve("out", "sample-" + id.slice(0, 6) + ".mp4"));
    console.log(
      "✓ Browser controls, save, MP4, contact sheet and review passed.",
      film,
    );
  } finally {
    await browser.close();
  }
} finally {
  server.kill();
}
