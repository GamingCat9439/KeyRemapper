const { app, BrowserWindow, ipcMain, Menu } = require("electron");
const { join } = require("node:path");
const { defaults } = require("./model.cjs");
const devices = [
  {
    id: "dev1",
    name: "Adaptive mouse",
    maker: "Fixture",
    vid: 123,
    pid: 1,
    page: 1,
    usage: 2,
    kind: "Mouse",
    inputs: ["M1", "M2", "M3", "M4", "M5", "WheelUp", "WheelDown"],
    note: "Test interface",
    container: "1",
    bus: "USB",
  },
  {
    id: "dev2",
    name: "Side controls",
    maker: "Fixture",
    vid: 123,
    pid: 1,
    page: 1,
    usage: 6,
    kind: "Keyboard",
    inputs: [],
    note: "Test interface",
    container: "1",
    bus: "USB",
  },
];
let status = {
  enabled: false,
  profile: "desktop",
  held: [],
  physical: [],
  layer: 0,
  log: [],
  detecting: false,
  input: "",
  device: "",
};
let state = { config: defaults(), devices, status, notice: "" },
  w;
const send = () => w.webContents.send("state", state);
global.testConnection = (online) => {
  state.status = online ? status : null;
  send();
};
app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  ipcMain.handle("kr", (_, op, v) => {
    if (op === "get") return state;
    if (op === "save") {
      state.config = v;
      status.profile = v.active;
    }
    if (op === "engine.enable") status.enabled = true;
    if (op === "engine.disable") {
      status.enabled = false;
      status.held = [];
    }
    if (op === "devices.startDetection") {
      status.detecting = true;
      setTimeout(() => {
        Object.assign(status, {
          device: "dev1",
          input: "M4",
          detecting: false,
        });
        send();
      }, 480);
    }
    if (op === "devices.stopDetection")
      Object.assign(status, { device: "", input: "", detecting: false });
    if (op === "layer.set") status.layer = v;
    send();
  });
  w = new BrowserWindow({
    width: 1240,
    height: 810,
    useContentSize: true,
    titleBarStyle: "hidden",
    titleBarOverlay: { color: "#111b1a", symbolColor: "#effff8", height: 50 },
    webPreferences: {
      preload: join(__dirname, "../dist/preload.cjs"),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  w.loadFile(join(__dirname, "../dist/index.html"));
});
