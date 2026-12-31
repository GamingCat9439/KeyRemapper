const { _electron: electron } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
require("esbuild").buildSync({
  entryPoints: ["apps/desktop/model.ts"],
  platform: "node",
  bundle: true,
  outfile: "tests/model.cjs",
});
fs.mkdirSync("outputs/Screenshots", { recursive: true });
(async () => {
  const app = await electron.launch({
    executablePath: process.env.KR_ELECTRON || require("electron"),
    args: [
      ...(process.platform === "linux"
        ? ["--no-sandbox", "--no-zygote", "--disable-gpu"]
        : []),
      "tests/fixture.cjs",
    ],
    timeout: 15000,
  });
  const p = await app.firstWindow();
  const errors = [];
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  p.setDefaultTimeout(8000);
  const button = (name) => p.getByRole("button", { name, exact: true });
  const click = (name) => button(name).first().click();
  const wait = async (t) => p.getByText(t, { exact: true }).first().waitFor();
  const snap = async (n) => {
    await p.waitForTimeout(300);
    await p.screenshot({ path: "outputs/Screenshots/" + n + ".png" });
  };
  try {
    await wait("Welcome to KeyRemapper");
    const metrics = () =>
      app.evaluate(({ app }) =>
        app
          .getAppMetrics()
          .map((m) => [m.type, m.memory.workingSetSize, m.cpu.percentCPUUsage]),
      );
    await metrics();
    await p.waitForTimeout(2000);
    console.log("Idle", JSON.stringify(await metrics()));
    await snap("Setup");
    console.log("PASS onboarding");
    await click("Next");
    await button("Use as primary").first().click();
    await wait("Primary");
    console.log("PASS device selection");
    await click("Next");
    await click("Detect button");
    await wait("Assign an action");
    await click("Save mapping");
    await wait("Try two controls");
    console.log("PASS detection and create");
    await click("Next");
    await click("Next");
    await click("Finish setup");
    await wait("Primary device");
    await p.waitForTimeout(2200);
    await snap("Overview");
    await metrics();
    await click("Button Mapping");
    await p.locator(".output").click();
    await click("W");
    await click("Use output");
    const blocking = p.getByRole("switch", { name: "Block original input" });
    const repeating = p.getByRole("switch", { name: "Repeat while held" });
    for (const toggle of [blocking, repeating]) {
      assert.equal(await toggle.getAttribute("aria-checked"), "true");
      await toggle.click();
    }
    await click("Save mapping");
    await p.locator("button.tr").filter({ hasText: "Mouse 5" }).click();
    await p.locator("button.tr").filter({ hasText: "Mouse 4" }).click();
    for (const toggle of [blocking, repeating]) {
      assert.equal(await toggle.getAttribute("aria-checked"), "false");
      await toggle.click();
    }
    await click("Save mapping");
    await p.waitForTimeout(2300);
    await p.locator(".scroll").evaluate((el) => (el.scrollTop = 0));
    await snap("Hold");
    await p.locator("button.tr").filter({ hasText: "Left click" }).click();
    assert.equal(await blocking.count(), 0);
    await p.locator("button.tr").filter({ hasText: "Right click" }).click();
    assert.equal(await blocking.getAttribute("aria-checked"), "false");
    await p.locator("button.tr").filter({ hasText: "Mouse 4" }).click();
    assert.equal(await blocking.getAttribute("aria-checked"), "true");
    assert.equal(await repeating.getAttribute("aria-checked"), "true");
    console.log("PASS block and repeat preferences");
    await p.locator(".edit select").selectOption("Toggle");
    assert.equal(await repeating.count(), 0);
    await click("Save mapping");
    await p.locator(".tr.selected").getByText("Toggle").waitFor();
    await p.locator("button.tr").filter({ hasText: "Mouse 5" }).click();
    await p.locator(".output").click();
    await click("Space");
    await click("Use output");
    await p.locator(".edit select").selectOption("Press");
    await click("Save mapping");
    await p.locator("button.tr").filter({ hasText: "Middle click" }).click();
    await p.locator(".output").click();
    await click("LShift");
    await click("Use output");
    await click("Save mapping");
    await p.locator("button.tr").filter({ hasText: "Mouse 4" }).click();
    console.log("Mapping", JSON.stringify(await metrics()));
    await p.waitForTimeout(2200);
    await snap("Mapping");
    console.log("PASS edit and key picker");
    await click("Remove");
    await button("Remove").waitFor({ state: "hidden" });
    assert.equal(
      await p.locator("button.tr").filter({ hasText: "Toggle" }).count(),
      0,
    );
    console.log("PASS deletion");
    await click("Game Profiles");
    await click("New profile");
    await click("Save profile");
    await p.locator(".row").filter({ hasText: "My game" }).waitFor();
    await p.locator(".row").filter({ hasText: "First person" }).click();
    await p.locator("header select").evaluate((el) => {
      if (el.value !== "preset1") throw Error("wrong profile");
    });
    console.log("PASS profile creation and activation");
    await click("Accessibility");
    await p.getByLabel("Active layer").selectOption("Equipment");
    await p.locator(".timing input").first().press("ArrowRight");
    await wait("505 ms");
    console.log("PASS layer and timing");
    await click("Settings");
    await click("Iris");
    await p.waitForFunction(
      () =>
        document.documentElement.style.getPropertyValue("--accent") ===
        "#b8a0ff",
    );
    await p.waitForTimeout(2280);
    const checkIris = async (selectors) => {
      const samples = await p.evaluate((selectors) => {
        const ctx = document.createElement("canvas").getContext("2d");
        return selectors.map((selector) => {
          ctx.clearRect(0, 0, 1, 1);
          ctx.fillStyle = getComputedStyle(
            document.querySelector(selector),
          ).backgroundColor;
          ctx.fillRect(0, 0, 1, 1);
          return [selector, ...ctx.getImageData(0, 0, 1, 1).data];
        });
      }, selectors);
      console.log("Iris samples", JSON.stringify(samples));
      for (const [selector, r, g, b, a] of samples)
        assert.ok(a > 0 && b > g && b > r, selector + " should follow Iris");
    };
    await checkIris([
      ".titlebar",
      ".live",
      "aside",
      "section",
      "header select",
      ".safety",
    ]);
    await snap("Appearance");
    await click("Button Mapping");
    await checkIris([".table", ".input-glass", ".activation"]);
    assert.match(
      await p
        .locator(".save")
        .evaluate((el) => getComputedStyle(el).backgroundImage),
      /184, 160, 255/,
    );
    await snap("Iris");
    await click("Settings");
    await p.getByLabel("Background", { exact: true }).selectOption("Still");
    await p.locator(".water canvas").waitFor({ state: "detached" });
    await p.getByLabel("Background", { exact: true }).selectOption("Plain");
    await p.locator(".water").waitFor({ state: "detached" });
    await p.getByLabel("Panels", { exact: true }).selectOption("Solid");
    await p.waitForFunction(
      () => document.documentElement.dataset.panels === "Solid",
    );
    await p.getByLabel("Theme", { exact: true }).selectOption("Light");
    await p.waitForTimeout(300);
    await checkIris([
      ".titlebar",
      "aside",
      "section",
      "header select",
      ".safety",
    ]);
    await snap("Light-Iris");
    await p.getByLabel("Theme", { exact: true }).selectOption("Dark");
    await p.getByLabel("Custom accent").fill("#ffcc55");
    await click("Use color");
    await p.waitForFunction(
      () =>
        document.documentElement.style.getPropertyValue("--accent") ===
        "#ffcc55",
    );
    await click("Reset colors & effects");
    await p.waitForFunction(
      () =>
        document.documentElement.dataset.panels === "Glass" &&
        document.documentElement.style.getPropertyValue("--accent") ===
          "#9aefbd" &&
        !!document.querySelector(".water canvas"),
    );
    console.log("PASS appearance and reset");
    await p.getByLabel("Theme", { exact: true }).selectOption("Light");
    await p.getByRole("switch", { name: "Reduce motion" }).click();
    await p.waitForFunction(
      () => document.documentElement.dataset.reduce === "true",
    );
    await p.waitForTimeout(2200);
    await snap("Settings");
    assert.equal(await p.locator(".water canvas").count(), 0);
    await p.getByLabel("Theme", { exact: true }).selectOption("High contrast");
    await p.getByLabel("Interface scale").selectOption("125%");
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].setContentSize(960, 650),
    );
    await click("Button Mapping");
    await p.waitForTimeout(2200);
    await snap("High-contrast");
    assert.equal(await p.locator(".water").count(), 0);
    for (const size of [
      [800, 600],
      [1280, 720],
      [1600, 900],
    ]) {
      await app.evaluate(
        ({ BrowserWindow }, s) =>
          BrowserWindow.getAllWindows()[0].setContentSize(...s),
        size,
      );
      await p.waitForTimeout(200);
      assert.ok(
        await button("Emergency stop").evaluate(
          (e) => e.getBoundingClientRect().bottom <= innerHeight,
        ),
        "Emergency stop always visible",
      );
      assert.ok(
        await p.evaluate(
          () =>
            document.querySelector(".scroll").scrollWidth <=
            document.querySelector(".scroll").clientWidth + 1,
        ),
        "width " + size,
      );
    }
    await click("Settings");
    await p.getByLabel("Interface scale").selectOption("150%");
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].setContentSize(800, 600),
    );
    await click("Button Mapping");
    await p.waitForTimeout(300);
    await snap("Largest-text");
    assert.ok(
      await p
        .locator(".scroll")
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      "150% scale width",
    );
    console.log("PASS themes, motion, multiple resolutions and zoom");
    await p.getByRole("switch", { name: "Remapping off" }).click();
    await wait("Remapping on");
    await click("Emergency stop");
    await wait("Remapping off");
    console.log("PASS emergency stop");
    await app.evaluate(() => global.testConnection(false));
    await wait("Reconnecting");
    await app.evaluate(() => global.testConnection(true));
    await wait("Connected");
    console.log("PASS disconnect and reconnect");
    assert.deepEqual(errors, []);
    console.log(
      await app.evaluate(({ app }) =>
        app
          .getAppMetrics()
          .map((m) => [m.type, m.memory.workingSetSize, m.cpu.percentCPUUsage]),
      ),
    );
  } catch (err) {
    console.error((await p.locator("body").innerText()).slice(0, 600));
    await snap("Error");
    throw err;
  } finally {
    await app.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
