import { describe, it, expect } from "vitest";
import {
  canBlock,
  canRepeat,
  defaultBlock,
  config,
  defaults,
  migrate,
  profile,
  keyNames,
  keyRows,
  mouse,
} from "../apps/desktop/model";
describe("Storage", () => {
  it("round-trips the six starter profiles", () => {
    const c = defaults();
    expect(c.profiles).toHaveLength(6);
    expect(migrate(JSON.parse(JSON.stringify(c)))).toEqual(c);
  });
  it("migrates version one profiles", () => {
    const c = defaults();
    expect(
      migrate({
        ...c,
        version: 1,
        settings: { theme: "Light" },
        profiles: [{ id: "desktop", name: "Existing" }],
      }).profiles[0].name,
    ).toBe("Existing");
  });
  it("rejects unknown schemas and commands", () => {
    expect(() => migrate({ ...defaults(), version: 8 })).toThrow();
    expect(() => config.parse({ ...defaults(), command: "run" })).toThrow();
  });
  it("rejects duplicate ids and missing active profiles", () => {
    const c = defaults();
    expect(() =>
      config.parse({ ...c, profiles: [...c.profiles, c.profiles[0]] }),
    ).toThrow();
    expect(() => config.parse({ ...c, active: "missing" })).toThrow();
  });
});
describe("Mappings", () => {
  const p = defaults().profiles[0];
  const b = {
    device: "test",
    input: "M4",
    mode: "Hold",
    output: ["K17"],
    layer: 0,
  };
  it("supports older profiles and validates blocking", () => {
    expect(profile.parse({ ...p, bindings: [b] }).bindings[0]).toEqual(b);
    expect(["M1", "M2", "M3", "M4", "M5"].map(defaultBlock)).toEqual([
      false,
      false,
      true,
      true,
      true,
    ]);
    for (const input of ["M1", "H1.2.3.4", "K29"]) {
      expect(canBlock(input)).toBe(false);
      expect(() =>
        profile.parse({ ...p, bindings: [{ ...b, input, block: true }] }),
      ).toThrow();
    }
    expect(() =>
      profile.parse({ ...p, bindings: [{ ...b, repeat: "yes" }] }),
    ).toThrow();
    expect(["M2", "WheelLeft", "K17", "K59"].every(canBlock)).toBe(true);
    expect(["K17", "K57", "K328"].every(canRepeat)).toBe(true);
    expect(["M4", "K42", "K28", "Layer0"].some(canRepeat)).toBe(false);
  });
  it("rejects conflicts including emergency button", () => {
    expect(() => profile.parse({ ...p, bindings: [b, b] })).toThrow();
    expect(() =>
      profile.parse({
        ...p,
        bindings: [b],
        stopInput: "M4",
        stopDevice: "test",
      }),
    ).toThrow();
  });
  it("allows independent layers and HID buttons", () => {
    expect(
      profile.parse({
        ...p,
        bindings: [b, { ...b, layer: 1 }, { ...b, input: "H9.12.2.1" }],
      }).bindings,
    ).toHaveLength(3);
  });
  it("blocks malformed shortcuts and non-keys", () => {
    for (const output of [["K0"], ["K17", "Stop"], [], ["K17", "K17"]])
      expect(() =>
        profile.parse({ ...p, bindings: [{ ...b, output }] }),
      ).toThrow();
  });
  it("keeps scan codes unique and extended", () => {
    expect(Object.keys(keyNames)).toHaveLength(keyRows.flat().length);
    expect(keyNames.K285).toBe("RCtrl");
    expect(keyNames.K29).toBe("LCtrl");
    expect(keyNames.K284).toBe("NumEnter");
    expect(keyNames.K28).toBe("Enter");
  });
  it("validates every supported output", () => {
    for (const k of [...mouse, ...Object.keys(keyNames)])
      expect(
        profile.parse({ ...p, bindings: [{ ...b, output: [k] }] }),
      ).toBeTruthy();
  });
});
describe("Contrast", () => {
  const luminance = (s: string) =>
    s
      .match(/../g)!
      .map((x) => parseInt(x, 16) / 255)
      .reduce(
        (a, x, i) =>
          a +
          [0.2126, 0.7152, 0.0722][i] *
            (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4),
        0,
      );
  for (const [bg, ...fg] of [
    ["303f3c", "b9cbc6", "f2f7f5", "9aefbd", "ff9396"],
    ["e0eae5", "385448", "10281e", "09653f", "9f2733"],
    ["9aefbd", "071d12"],
    ["09653f", "ffffff"],
    ["153a7f", "ffffff", "ffed65"],
  ])
    it("text on #" + bg, () => {
      for (const f of fg) {
        let a = luminance(bg),
          b = luminance(f);
        expect(
          (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05),
        ).toBeGreaterThanOrEqual(4.5);
      }
    });
});
import {
  colors,
  palette,
  luminance as lightness,
} from "../apps/desktop/renderer/palette";
describe("Appearance", () => {
  it("loads settings from 1.2 without changing profiles", () => {
    const c = defaults();
    const { accent, panels, background, ...before } = c.settings;
    expect(migrate({ ...c, settings: before })).toEqual(c);
  });
  it("rejects unsafe colors and invalid options", () => {
    const c = defaults();
    for (const v of [
      { accent: "url(x)" },
      { accent: "#ff00ff00" },
      { panels: "Broken" },
      { background: "https://example.com" },
    ])
      expect(
        config.safeParse({ ...c, settings: { ...c.settings, ...v } }).success,
      ).toBe(false);
  });
  for (const light of [true, false])
    it(
      "keeps accent contrast in " + (light ? "light" : "dark") + " mode",
      () => {
        const bg = lightness(light ? "#dce9e4" : "#394545");
        for (const hex of [
          ...Object.values(colors),
          "#000000",
          "#ffffff",
          "#ff0000",
          "#0000ff",
          "#555555",
        ]) {
          const fg = lightness(palette(hex, light).tone);
          expect(
            (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05),
          ).toBeGreaterThanOrEqual(4.5);
        }
      },
    );
});
