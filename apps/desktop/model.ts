import { z } from "zod";
export const modes = [
  "Hold",
  "Press",
  "Release",
  "Toggle",
  "Double press",
  "Long press",
] as const;
export const layers = ["Movement", "Equipment", "Menus"];
export const keyRows = [
  "Esc F1 F2 F3 F4 F5 F6 F7 F8 F9 F10 F11 F12",
  "~ 1 2 3 4 5 6 7 8 9 0 - = Backspace",
  "Tab Q W E R T Y U I O P [ ] Backslash",
  "Caps A S D F G H J K L ; Quote Enter",
  "LShift Z X C V B N M , . / RShift",
  "LCtrl LAlt Space RAlt RCtrl Left Up Down Right",
  "Insert Home PgUp Delete End PgDn",
  "NumLock Num/ Num* Num- Num7 Num8 Num9 Num+ Num4 Num5 Num6 Num1 Num2 Num3 Num0 Num. NumEnter",
].map((x) => x.split(" "));
const scans = [
  [1, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 87, 88],
  [41, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14],
  [15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 43],
  [58, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 28],
  [42, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54],
  [29, 56, 57, 312, 285, 331, 328, 336, 333],
  [338, 327, 329, 339, 335, 337],
  [69, 309, 55, 74, 71, 72, 73, 78, 75, 76, 77, 79, 80, 81, 82, 83, 284],
];
export const keyNames: Record<string, string> = Object.fromEntries(
  keyRows.flat().map((k, i) => ["K" + scans.flat()[i], k]),
);
export const mouse = [
  "M1",
  "M2",
  "M3",
  "M4",
  "M5",
  "WheelUp",
  "WheelDown",
  "WheelLeft",
  "WheelRight",
  "MoveLeft",
  "MoveRight",
  "MoveUp",
  "MoveDown",
];
export const label = (k: string): string =>
  keyNames[k] ??
  (
    {
      M1: "Left click",
      M2: "Right click",
      M3: "Middle click",
      M4: "Mouse 4",
      M5: "Mouse 5",
      Radial: "Radial menu",
      Stop: "Emergency stop",
    } as Record<string, string>
  )[k] ??
  (k.startsWith("Layer")
    ? "Layer · " + layers[+k.slice(-1)]
    : k.startsWith("H")
      ? "HID " + k.slice(1).split(".").slice(0, 2).join(" / ")
      : k.replace(/(Wheel|Move)/, "$1 "));
const text = z
  .string()
  .max(512)
  .refine((s) => !/[\u0000-\u001f]/.test(s));
const id = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
const input = z
  .string()
  .max(40)
  .refine(
    (s) =>
      /^H\d+\.\d+\.\d+\.\d+$/.test(s) ||
      (/^K[1-9]\d{0,2}$/.test(s) &&
        Number(s.slice(1)) % 256 < 128 &&
        Number(s.slice(1)) !== 256 &&
        Number(s.slice(1)) < 384) ||
      mouse.slice(0, 9).includes(s),
  );
const output = z
  .string()
  .refine((k) => Object.hasOwn(keyNames, k) || mouse.includes(k));
const action = z.union([
  output,
  z.enum(["Layer0", "Layer1", "Layer2", "Radial", "Stop"]),
  z.string().regex(/^Profile:[\w-]{1,64}$/),
]);
export function canRepeat(key: string) {
  if (!/^K[1-9]\d{0,2}$/.test(key)) return false;
  const n = Number(key.slice(1));
  return (
    (n >= 2 && n <= 14) ||
    (n >= 16 && n <= 27) ||
    (n >= 30 && n <= 41) ||
    (n >= 43 && n <= 53) ||
    (n >= 71 && n <= 83) ||
    [57, 328, 331, 333, 336, 339].includes(n)
  );
}
export const defaultBlock = (key: string) => /^M[345]$/.test(key);
export function canBlock(key: string) {
  return (
    defaultBlock(key) ||
    key === "M2" ||
    key.startsWith("Wheel") ||
    canRepeat(key) ||
    /^K(28|284|59|6[0-8]|87|88)$/.test(key)
  );
}
export const binding = z.strictObject({
  block: z.boolean().optional(),
  repeat: z.boolean().optional(),
  input,
  device: text.refine(Boolean),
  mode: z.enum(modes),
  layer: z.int().min(0).max(2),
  output: z
    .array(action)
    .min(1)
    .max(4)
    .refine(
      (a) =>
        a.length === 1 ||
        (a.every((k) => Object.hasOwn(keyNames, k)) &&
          new Set(a).size === a.length),
    ),
});
export type Binding = z.infer<typeof binding>;
export const profile = z
  .strictObject({
    id,
    name: z
      .string()
      .trim()
      .min(1)
      .max(40)
      .regex(/^[^\x00-\x1f]+$/),
    exe: text.refine((x) => !x || /\.exe$/i.test(x)),
    primary: text,
    stopDevice: text,
    stopInput: z.union([input, z.literal("")]),
    bindings: z.array(binding).max(128),
    radial: z.array(output).length(6),
    longMs: z.int().min(150).max(3000),
    doubleMs: z.int().min(100).max(900),
    minimum: z.int().min(0).max(120),
    debounce: z.int().min(0).max(120),
  })
  .refine((p) => {
    const seen = new Set<string>();
    if (!!p.stopDevice !== !!p.stopInput) return false;
    return p.bindings.every((b) => {
      let key = JSON.stringify([b.device, b.input, b.layer]);
      if (
        seen.has(key) ||
        (b.block && !canBlock(b.input)) ||
        (b.device === p.stopDevice && b.input === p.stopInput) ||
        (b.input.startsWith("Wheel") &&
          (p.minimum > 0 || !["Press", "Toggle"].includes(b.mode)))
      )
        return false;
      seen.add(key);
      return true;
    });
  }, "Conflicting mapping, emergency button or wheel timing");
export type Profile = z.infer<typeof profile>;
export const settings = z.strictObject({
  accent: z
    .string()
    .regex(/^#[0-9a-f]{6}$/i)
    .toLowerCase()
    .default("#9aefbd"),
  panels: z.enum(["Glass", "Frosted", "Solid"]).default("Glass"),
  background: z.enum(["Liquid", "Still", "Plain"]).default("Liquid"),
  theme: z.enum(["Dark", "Light", "High contrast"]),
  scale: z.union([
    z.literal(90),
    z.literal(100),
    z.literal(110),
    z.literal(125),
    z.literal(150),
  ]),
  reduced: z.boolean(),
  tray: z.boolean(),
  startup: z.boolean(),
  setup: z.boolean(),
  automatic: z.boolean(),
});
export const config = z
  .strictObject({
    version: z.literal(2),
    settings,
    active: id,
    profiles: z.array(profile).min(1).max(40),
  })
  .refine((c) => {
    const ids = new Set(c.profiles.map((p) => p.id));
    const paths = c.profiles.map((p) => p.exe.toLowerCase()).filter(Boolean);
    return (
      ids.size === c.profiles.length &&
      ids.has(c.active) &&
      ids.has("desktop") &&
      new Set(paths).size === paths.length &&
      c.profiles.every((p) =>
        p.bindings.every(
          (b) =>
            !b.output[0].startsWith("Profile:") ||
            ids.has(b.output[0].slice(8)),
        ),
      ) &&
      JSON.stringify(c).length < 230000
    );
  });
export type Config = z.infer<typeof config>;
export const templates: Record<string, string[]> = {
  "General desktop": ["K15", "K28", "K1"],
  "First person": ["K17", "K57", "K42"],
  "Third person": ["K17", "K18", "K57"],
  Racing: ["K328", "K336", "K57"],
  Simulation: ["K18", "K23", "K50"],
  Strategy: ["K29", "K42", "K57"],
};
export function make(name: string, id: string): Profile {
  return {
    id,
    name,
    exe: "",
    primary: "",
    bindings: [],
    stopDevice: "",
    stopInput: "",
    longMs: 500,
    doubleMs: 280,
    minimum: 0,
    debounce: 15,
    radial: ["K17", "K18", "K57", "K1", "K19", "K42"],
  };
}
export function defaults(): Config {
  return {
    version: 2,
    active: "desktop",
    profiles: Object.keys(templates).map((name, i) =>
      make(name, i ? "preset" + i : "desktop"),
    ),
    settings: {
      accent: "#9aefbd",
      panels: "Glass",
      background: "Liquid",
      theme: "Dark",
      scale: 100,
      reduced: false,
      tray: true,
      startup: false,
      setup: false,
      automatic: false,
    },
  };
}
export function migrate(raw: unknown) {
  const c = raw as Config;
  if ((raw as { version: number }).version === 1 && Array.isArray(c.profiles))
    return config.parse({
      ...c,
      version: 2,
      settings: { ...defaults().settings, ...c.settings },
      profiles: c.profiles.map((p) => ({ ...make(p.name, p.id), ...p })),
    });
  return config.parse(raw);
}
export type Device = {
  id: string;
  name: string;
  maker: string;
  bus: string;
  kind: string;
  page: number;
  usage: number;
  vid: number;
  pid: number;
  container: string;
  note: string;
  inputs: string[];
};
export type Status = {
  profile: string;
  enabled: boolean;
  warning: string;
  failed: boolean;
  error: number;
  held: string[];
  physical: string[];
  layer: number;
  input: string;
  device: string;
  detecting: boolean;
  menu: boolean;
  log: {
    at: number;
    input: string;
    output: string;
    stage: string;
    device: string;
  }[];
};
export type State = {
  config: Config;
  devices: Device[];
  status: Status | null;
  notice: string;
};
export const commands = [
  "get",
  "save",
  "browse",
  "backup",
  "restore",
  "import",
  "export",
  "report",
  "tester",
  "engine.enable",
  "engine.disable",
  "engine.releaseAll",
  "devices.startDetection",
  "devices.stopDetection",
  "diagnostics.startCapture",
  "diagnostics.stopCapture",
  "layer.set",
  "menu.select",
] as const;
export type Command = (typeof commands)[number];
export type Bridge = {
  call: (op: Command, value?: unknown) => Promise<unknown>;
  watch: (fn: (s: State) => void) => () => void;
};
declare global {
  interface Window {
    kr: Bridge;
  }
}
