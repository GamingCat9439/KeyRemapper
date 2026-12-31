const { _electron } = require("playwright");
const assert = require("node:assert/strict");
require("esbuild").buildSync({
  entryPoints: ["apps/desktop/model.ts"],
  platform: "node",
  bundle: true,
  outfile: "tests/model.cjs",
});
require("node:fs").mkdirSync("outputs/Screenshots", { recursive: true });
(async () => {
  let app = await _electron.launch({
    executablePath: process.env.KR_ELECTRON || require("electron"),
    args: [
      ...(process.platform === "linux"
        ? [
            "--no-sandbox",
            "--no-zygote",
            "--use-angle=swiftshader",
            "--enable-unsafe-swiftshader",
          ]
        : []),
      "tests/fixture.cjs",
    ],
    timeout: 20000,
  });
  try {
    const p = await app.firstWindow();
    // Playwright emulates focus even for a hidden window. Allow real lifecycle events.
    const session = await p.context().newCDPSession(p);
    await session.send("Emulation.setFocusEmulationEnabled", {
      enabled: false,
    });
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (m) => {
      if (m.type() === "error") console.log(m.text());
    });
    // Software WebGL can take several seconds per frame on a busy build host.
    p.setDefaultTimeout(process.platform === "linux" ? 35000 : 7500);
    const click = async (n) =>
      p.getByRole("button", { name: n, exact: true }).first().click();
    await p.locator("nav").waitFor();
    await p.evaluate(async () => {
      const s = await window.kr.call("get"),
        c = s.config;
      c.settings.setup = true;
      c.active = "preset1";
      let pr = c.profiles[1];
      pr.primary = "dev1";
      pr.bindings = ["M4", "M5", "M3", "WheelUp", "WheelDown"].map(
        (input, i) => ({
          input,
          mode: ["Toggle", "Press", "Hold", "Press", "Press"][i],
          device: "dev1",
          output: [["K17", "K57", "K42", "K18", "K19"][i]],
          layer: 0,
        }),
      );
      await window.kr.call("save", c);
      await window.kr.call("engine.enable");
    });
    await click("Button Mapping");
    await p.waitForTimeout(650);
    const running = () => p.waitForSelector(".water canvas[data-running=true]");
    await running();
    const at = async (name, x, y) =>
      p.waitForFunction(
        ([name, x, y]) => {
          const gl = document.querySelector("canvas").getContext("webgl");
          const shader = gl.getParameter(gl.CURRENT_PROGRAM);
          const v = gl.getUniform(shader, gl.getUniformLocation(shader, name));
          return (
            Math.abs(v[0] - x / innerWidth) < 0.025 &&
            Math.abs(v[1] - y / innerHeight) < 0.025
          );
        },
        [name, x, y],
      );
    await p.mouse.move(955, 300);
    await at("pointer", 955, 300);
    await p.waitForTimeout(360);
    await p.screenshot({
      path: "outputs/Screenshots/Liquid.png",
    });
    await p.mouse.move(380, 440, { steps: 5 });
    await at("pointer", 380, 440);
    await p.mouse.click(1000, 320);
    await at("drop", 1000, 320);
    console.log("PASS pointer tracking and click impulse in WebGL");
    await p.emulateMedia({ reducedMotion: "reduce" });
    await p.waitForSelector(".water canvas[data-running=false]");
    assert.equal(
      await p.locator("canvas").evaluate((el) => getComputedStyle(el).opacity),
      "0",
    );
    await p.emulateMedia({ reducedMotion: "no-preference" });
    await running();
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].hide(),
    );
    await p.waitForFunction(
      () => document.querySelector("canvas").dataset.running === "false",
      undefined,
      { polling: 100 },
    );
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].show(),
    );
    await running();
    console.log("PASS reduced motion and hide/resume");
    for (const [size, n] of [
      [[960, 650], "Narrow"],
      [[1540, 920], "Large"],
    ]) {
      await app.evaluate(
        ({ BrowserWindow }, s) =>
          BrowserWindow.getAllWindows()[0].setContentSize(...s),
        size,
      );
      await p.waitForTimeout(450);
      await p.screenshot({
        path: "outputs/Screenshots/" + n + ".png",
      });
    }
    assert.deepEqual(errors, []);
  } finally {
    await app.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
