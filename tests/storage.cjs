// Run only against an isolated Electron test directory on Linux.
const { _electron } = require("playwright");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const assert = require("node:assert/strict");
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "kr-storage-"));
const dir = path.join(temp, "KeyRemapper");
const file = path.join(dir, "profiles.json");
async function launch() {
  const app = await _electron.launch({
    executablePath: process.env.KR_ELECTRON || require("electron"),
    args: [
      "--no-sandbox",
      "--no-zygote",
      "--disable-gpu",
      "--user-data-dir=" + path.join(temp, "chrome"),
      ".",
    ],
    env: { ...process.env, LOCALAPPDATA: temp },
    timeout: 15000,
  });
  await app.firstWindow();
  await app.evaluate(async ({ app }) => {
    await app.whenReady();
  });
  const page = app.windows().find((p) => !p.url().includes("#menu"));
  await page.waitForSelector("nav");
  return { app, page };
}
(async () => {
  assert.equal(process.platform, "linux");
  const { app, page } = await launch();
  try {
    await page.getByText("Skip setup").click();
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await page.getByRole("button", { name: "Sky", exact: true }).click();
    await page.waitForFunction(
      () =>
        document.documentElement.style.getPropertyValue("--accent") ===
        "#74b6ff",
    );
    await page
      .getByRole("navigation")
      .getByRole("button", { name: "Game Profiles" })
      .click();
    await page.getByText("New profile").click();
    await page.getByText("Save profile").click();
    await page.locator(".row").filter({ hasText: "My game" }).waitFor();
    await page.evaluate(async () => {
      const { config } = await window.kr.call("get");
      config.profiles[0].bindings = [
        {
          input: "M4",
          device: "test-mouse",
          layer: 0,
          output: ["K17"],
          mode: "Hold",
          block: false,
          repeat: false,
        },
      ];
      await window.kr.call("save", config);
    });
    const disk = JSON.parse(fs.readFileSync(file));
    assert.equal(disk.profiles.length, 7);
    assert.equal(disk.settings.setup, true);
    const result = await page.evaluate(async () => {
      const s = await window.kr.call("get");
      s.config.active = "missing";
      try {
        await window.kr.call("save", s.config);
        return false;
      } catch {
        return true;
      }
    });
    assert.ok(result);
    assert.deepEqual(JSON.parse(fs.readFileSync(file)), disk);
    console.log("PASS production IPC, validation and atomic profile save");
  } finally {
    await app.close();
  }
  const second = await launch();
  try {
    assert.equal(
      await second.page.evaluate(
        async () => (await window.kr.call("get")).config.profiles.length,
      ),
      7,
    );
    await second.page.waitForFunction(
      () =>
        document.documentElement.style.getPropertyValue("--accent") ===
        "#74b6ff",
    );
    const saved = await second.page.evaluate(
      async () => (await window.kr.call("get")).config.profiles[0].bindings[0],
    );
    assert.equal(saved.block, false);
    assert.equal(saved.repeat, false);
    assert.equal(saved.mode, "Hold");
    console.log(
      "PASS profile, block and repeat preferences and accent survive restart",
    );
  } finally {
    await second.app.close();
  }
  fs.writeFileSync(file, "broken", "utf8");
  const third = await launch();
  try {
    await third.page
      .getByText("Recovered the previous configuration.")
      .waitFor({ timeout: 4000 });
    assert.ok(fs.readdirSync(dir).some((f) => f.includes(".damaged-")));
    console.log("PASS corrupt configuration recovery");
    assert.deepEqual(
      JSON.parse(fs.readFileSync(file)),
      JSON.parse(fs.readFileSync(path.join(dir, "previous.json"))),
    );
  } finally {
    await third.app.close();
  }
  const fourth = await launch();
  try {
    assert.deepEqual(
      await fourth.page.evaluate(
        async () => (await window.kr.call("get")).config,
      ),
      JSON.parse(fs.readFileSync(file)),
    );
    assert.equal(
      await fourth.page.evaluate(
        async () => (await window.kr.call("get")).config.settings.setup,
      ),
      true,
    );
    console.log("PASS recovery survives the following restart");
  } finally {
    await fourth.app.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
