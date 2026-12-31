import {
  app,
  BrowserWindow,
  Tray,
  Menu,
  dialog,
  ipcMain,
  screen,
  session,
} from "electron";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import fs from "node:fs";
import { z } from "zod";
import {
  commands,
  config,
  defaults,
  migrate,
  profile,
  type Config,
  type State,
  type Device,
} from "../model";
import { Link } from "./link";
const dir = join(
  process.env.LOCALAPPDATA || app.getPath("appData"),
  "KeyRemapper",
);
const file = join(dir, "profiles.json"),
  backup = join(dir, "previous.json");
const bin = app.isPackaged
  ? join(process.resourcesPath, "native")
  : join(app.getAppPath(), "build", "bin");
const state: State = {
  config: defaults(),
  devices: [],
  status: null,
  notice: "",
};
let main: BrowserWindow,
  radial: BrowserWindow,
  tray: Tray,
  quitting = false,
  writing = false,
  signature = "";
function read(path: string) {
  if (fs.statSync(path).size > 1048576) throw Error("File too large");
  return JSON.parse(fs.readFileSync(path, "utf8"));
}
function atomic(path: string, obj: unknown) {
  const temp = path + "." + randomUUID() + ".tmp";
  try {
    fs.writeFileSync(temp, JSON.stringify(obj), { flag: "wx", flush: true });
    fs.renameSync(temp, path);
  } finally {
    if (fs.existsSync(temp)) fs.unlinkSync(temp);
  }
}
function open() {
  if (main.isMinimized()) main.restore();
  main.show();
  main.focus();
  publish();
}
function safe(p: Promise<unknown>) {
  p.catch((e) => {
    state.notice = e.message;
    publish();
  });
}
function sync(c: Config) {
  return link.call("profiles.sync", {
    profiles: c.profiles,
    active: c.active,
    automatic: c.settings.automatic,
  });
}
async function save(value: unknown) {
  if (writing) throw Error("Save already in progress");
  const parsed = config.safeParse(value);
  if (!parsed.success)
    throw Error(
      "Check the name, game path, emergency button and duplicate mappings. Wheel inputs need zero minimum time and Press or Toggle.",
    );
  const c = parsed.data,
    old = state.config;
  writing = true;
  try {
    const change =
      c.active !== old.active ||
      c.settings.automatic !== old.settings.automatic ||
      JSON.stringify(c.profiles) !== JSON.stringify(old.profiles);
    if (change && state.status) await sync(c);
    try {
      if (fs.existsSync(file)) atomic(backup, old);
      atomic(file, c);
    } catch (e) {
      if (change && state.status) await sync(old);
      throw e;
    }
    state.config = c;
    if (
      c.settings.theme !== old.settings.theme &&
      process.platform !== "darwin"
    )
      main.setTitleBarOverlay(windowControls());
    state.notice = "";
    if (
      c.settings.startup !== old.settings.startup &&
      process.platform === "win32"
    )
      app.setLoginItemSettings({
        name: "KeyRemapper",
        openAtLogin: c.settings.startup,
      });
    publish();
  } finally {
    writing = false;
  }
}
function select(id: string) {
  safe(
    save({
      ...state.config,
      active: id,
      settings: { ...state.config.settings, automatic: false },
    }),
  );
}
const link = new Link(
  join(bin, "KeyRemapperEngine.exe"),
  (status) => {
    state.status = status;
    if (!status) {
      state.devices = [];
    }
    publish();
  },
  async () => {
    await sync(state.config);
    await refreshDevices();
  },
);
async function refreshDevices() {
  const devices: Device[] = await link.call("devices.list");
  if (
    !Array.isArray(devices) ||
    devices.some((d) => typeof d.id !== "string" || !Array.isArray(d.inputs))
  )
    throw Error("Invalid device list");
  if (JSON.stringify(devices) !== JSON.stringify(state.devices)) {
    state.devices = devices;
    publish();
  }
}
function publish() {
  if (!main || main.isDestroyed() || quitting) return;
  if (main.isVisible() && !main.isMinimized())
    main.webContents.send("state", state);
  const s = state.status,
    c = state.config,
    active = s?.profile || c.active;
  if (s?.menu) {
    if (!radial.isVisible()) {
      const pt = screen.getCursorScreenPoint(),
        a = screen.getDisplayNearestPoint(pt).workArea;
      radial.setPosition(
        Math.max(a.x, Math.min(pt.x - 190, a.x + a.width - 380)),
        Math.max(a.y, Math.min(pt.y - 190, a.y + a.height - 380)),
      );
      radial.showInactive();
    }
    radial.webContents.send("state", state);
  } else radial.hide();
  const next = JSON.stringify([
    !!s,
    s?.enabled,
    active,
    c.profiles.map((p) => [p.id, p.name]),
  ]);
  if (signature === next) return;
  signature = next;
  tray.setToolTip(
    "KeyRemapper · " + (s?.enabled ? "Enabled" : s ? "Paused" : "Offline"),
  );
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: "Open KeyRemapper", click: open },
      {
        label: s?.enabled ? "Disable remapping" : "Enable remapping",
        enabled: !!s,
        click: () =>
          safe(link.call(s?.enabled ? "engine.disable" : "engine.enable")),
      },
      {
        label:
          "Profile · " + (c.profiles.find((p) => p.id === active)?.name || ""),
        submenu: c.profiles.map((p) => ({
          label: p.name,
          type: "radio" as const,
          checked: p.id === active,
          click: () => select(p.id),
        })),
      },
      {
        label: "Release all generated inputs",
        click: () => safe(link.call("engine.releaseAll")),
      },
      {
        label: "Emergency stop",
        click: () => safe(link.call("engine.disable")),
      },
      { label: "Exit", click: () => app.quit() },
    ]),
  );
}
function stopPrivate() {
  if (state.status) {
    safe(link.call("devices.stopDetection"));
    safe(link.call("diagnostics.stopCapture"));
  }
}
async function run(op: (typeof commands)[number], value: unknown) {
  const c = state.config;
  if (op === "get") return state;
  if (op === "save") return save(value);
  if (op === "tester") {
    if (process.platform !== "win32")
      throw Error("The input tester requires Windows.");
    const p = spawn(join(bin, "KeyRemapperTester.exe"), [], {
      windowsHide: false,
      stdio: "ignore",
    });
    p.once("error", () => {
      state.notice = "Tester could not start";
      publish();
    });
    return;
  }
  if (op === "browse" || op === "restore" || op === "import") {
    const pick = await dialog.showOpenDialog(main, {
      properties: ["openFile"],
      filters: [
        {
          name: op === "browse" ? "Game" : "KeyRemapper",
          extensions: [op === "browse" ? "exe" : "json"],
        },
      ],
    });
    if (pick.canceled) return;
    const path = pick.filePaths[0];
    if (op === "browse") return path;
    const doc = read(path);
    if (op === "restore") {
      const incoming = migrate(doc);
      incoming.settings.startup = c.settings.startup;
      await link.call("engine.disable").catch(() => {});
      return save(incoming);
    }
    if (doc.version !== 2) throw Error("Unsupported profile version");
    const p = profile.parse(doc.profile);
    p.id = randomUUID();
    p.exe = "";
    await link.call("engine.disable").catch(() => {});
    return save({ ...c, profiles: [...c.profiles, p], active: p.id });
  }
  if (op === "backup" || op === "export" || op === "report") {
    const profile = c.profiles.find((p) => p.id === value);
    if (op === "export" && !profile) throw Error("Select a profile");
    const pick = await dialog.showSaveDialog(main, {
      defaultPath: "KeyRemapper-" + op + ".json",
      filters: [{ name: "JSON", extensions: ["json"] }],
    });
    if (!pick.canceled) {
      if (!pick.filePath.toLowerCase().endsWith(".json"))
        throw Error("Choose a JSON file");
      const s = state.status;
      atomic(
        pick.filePath,
        op === "backup"
          ? c
          : op === "export"
            ? { version: 2, profile }
            : {
                version: 1,
                gameAcceptance: "Unknown",
                profile: s?.profile,
                held: s?.held,
                layer: s?.layer,
                error: s?.error,
                warning: s?.warning,
                devices: state.devices.map(
                  ({ kind, vid, pid, page, usage }) => ({
                    kind,
                    vid,
                    pid,
                    page,
                    usage,
                  }),
                ),
                events: s?.log.map(({ device, ...r }) => ({
                  ...r,
                  deviceIndex: state.devices.findIndex((d) => d.id === device),
                })),
              },
      );
    }
    return;
  }
  if (
    (op === "diagnostics.startCapture" || op === "devices.startDetection") &&
    !main.isFocused()
  )
    throw Error("Open the app first");

  const data =
    op === "layer.set" || op === "menu.select"
      ? {
          index: z
            .int()
            .min(op === "layer.set" ? 0 : -1)
            .max(op === "layer.set" ? 2 : 5)
            .parse(value),
        }
      : {};
  await link.call(op, data);
}
function windowControls() {
  const theme = state.config.settings.theme;
  return {
    color:
      theme === "Light"
        ? "#f3f3f3"
        : theme === "High contrast"
          ? "#000000"
          : "#151515",
    symbolColor: theme === "Light" ? "#202020" : "#fafafa",
    height: 50,
  };
}
function windowFor(menu = false) {
  const w = new BrowserWindow({
    width: menu ? 380 : 1240,
    height: menu ? 380 : 810,
    minWidth: menu ? 380 : 800,
    minHeight: menu ? 380 : 570,
    show: false,
    frame: !menu,
    ...(!menu && process.platform !== "darwin"
      ? { titleBarStyle: "hidden" as const, titleBarOverlay: windowControls() }
      : {}),
    focusable: !menu,
    skipTaskbar: menu,
    alwaysOnTop: menu,
    resizable: !menu,
    backgroundColor: "#101114",
    icon: join(__dirname, "icon-256.png"),
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, "preload.cjs"),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      devTools: !app.isPackaged,
    },
  });
  w.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  w.webContents.on("will-navigate", (e) => e.preventDefault());
  w.loadFile(join(__dirname, "index.html"), { hash: menu ? "menu" : "" });
  return w;
}
if (process.platform === "win32" && !app.requestSingleInstanceLock())
  app.quit();
else {
  app.on("second-instance", () => main && open());
  app.whenReady().then(() => {
    fs.mkdirSync(dir, { recursive: true });
    if (fs.existsSync(file))
      try {
        state.config = migrate(read(file));
      } catch {
        try {
          state.config = migrate(read(backup));
          state.notice = "Recovered the previous configuration.";
        } catch {
          state.notice = "Unreadable configuration. Started with defaults.";
        }
        // Keep the damaged original until the replacement is safely committed.
        try {
          fs.copyFileSync(
            file,
            file + ".damaged-" + Date.now(),
            fs.constants.COPYFILE_EXCL,
          );
          atomic(file, state.config);
        } catch {
          state.notice +=
            " Could not repair the file on disk. Save a backup in Settings.";
        }
      }
    session.defaultSession.setPermissionRequestHandler((_w, _p, cb) =>
      cb(false),
    );
    session.defaultSession.setPermissionCheckHandler(() => false);
    Menu.setApplicationMenu(null);
    ipcMain.handle("kr", async (e, key, value) => {
      const op = z.enum(commands).parse(key);
      if (
        e.senderFrame !== e.sender.mainFrame ||
        (e.sender !== main.webContents &&
          !(
            e.sender === radial.webContents &&
            ["get", "menu.select"].includes(op)
          ))
      )
        throw Error("Unknown window");
      try {
        return await run(op, value);
      } catch (err) {
        throw Error(
          err instanceof z.ZodError
            ? "Invalid file or setting"
            : (err as Error).message,
        );
      }
    });
    main = windowFor();
    radial = windowFor(true);
    tray = new Tray(join(__dirname, "icon-32.png"));
    tray.on("click", open);
    main.once("ready-to-show", open);
    main.on("close", (e) => {
      if (quitting) return;
      e.preventDefault();
      if (state.config.settings.tray) main.hide();
      else app.quit();
    });
    main.on("restore", publish);
    main.on("hide", stopPrivate);
    main.on("minimize", stopPrivate);
    main.on("blur", () => {
      if (state.status?.detecting) safe(link.call("devices.stopDetection"));
    });
    main.webContents.on("render-process-gone", () => {
      safe(link.call("engine.disable"));
      main.reload();
    });
    radial.on("close", (e) => {
      if (!quitting) {
        e.preventDefault();
        safe(link.call("menu.select", { index: -1 }));
      }
    });
    if (process.platform === "win32") link.start();
    else if (!state.notice) state.notice = "The input engine requires Windows.";
    publish();
    let busy = false,
      next = 0;
    setInterval(async () => {
      if (!state.status || busy || quitting) return;
      busy = true;
      try {
        await link.call("engine.getStatus");
        if (Date.now() > next && main.isVisible() && !main.isMinimized()) {
          next = Date.now() + 3500;
          await refreshDevices();
        }
      } catch {
      } finally {
        busy = false;
      }
    }, 160);
  });
  app.on("before-quit", () => {
    quitting = true;
    link.close();
  });
}
