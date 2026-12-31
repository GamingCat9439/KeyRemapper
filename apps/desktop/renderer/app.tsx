import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { motion, MotionConfig } from "motion/react";
import {
  House,
  Mouse,
  ArrowLeftRight,
  Layers,
  Accessibility,
  Activity,
  Settings,
  OctagonX,
  ScanLine,
  ArrowRight,
  Plus,
  ChevronRight,
  Trash2,
  Check,
  Keyboard,
  FolderOpen,
  Copy,
  Download,
  Upload,
  ShieldAlert,
  Pause,
  Play,
  X,
  CircleHelp,
  SlidersHorizontal,
  Pencil,
  Monitor,
  RotateCcw,
} from "lucide-react";
import {
  canBlock,
  canRepeat,
  defaultBlock,
  defaults,
  label,
  layers,
  make,
  modes,
  templates,
  config,
  type State,
  type Binding,
  type Command,
  type Config,
  type Profile,
  type Device,
} from "../model";
import { Select, Switch, Board, Modal, Picker, NameDialog } from "./controls";
import { Appearance, applyAccent } from "./appearance";
import { Water } from "./water";
import { Assignment, MouseSide } from "./assignment";
import "./style.css";
const nav = [
  "Overview",
  "Devices",
  "Button Mapping",
  "Game Profiles",
  "Accessibility",
  "Diagnostics",
  "Settings",
];
const icons = [
  House,
  Mouse,
  ArrowLeftRight,
  Layers,
  Accessibility,
  Activity,
  Settings,
];
const descriptions = [
  "Check your controls before you play.",
  "Find the interface that sends each button.",
  "Choose an input, then set what it does.",
  "Choose a profile or link it to a game.",
  "Adjust controls for comfortable one-handed play.",
  "Follow an input from your device to Windows.",
  "Personalize your desktop and local storage.",
];
const steps = [
  "Welcome to KeyRemapper",
  "Choose your mouse",
  "Find a button",
  "Assign an action",
  "Try two controls",
  "Make it comfortable",
  "Save your profile",
];
const isMenu = location.hash === "#menu";
const api = window.kr;
function App() {
  const [state, set] = useState<State>({
    devices: [],
    config: defaults(),
    status: null,
    notice: "",
  });
  const [page, go] = useState(0),
    [step, wizard] = useState(-1),
    [loaded, load] = useState(false),
    [error, alert] = useState(""),
    [toast, say] = useState("");
  const [dev, device] = useState(""),
    [key, select] = useState(""),
    [layer, setLayer] = useState(0),
    [block, setBlock] = useState(false),
    [repeat, setRepeat] = useState(true),
    [mode, activation] = useState<Binding["mode"]>("Hold"),
    [out, output] = useState(["K17"]);
  const [pick, picker] = useState(-2),
    [naming, nameDialog] = useState(""),
    [filter, search] = useState(""),
    [remove, confirm] = useState(false);
  const [listening, listen] = useState(""),
    [capture, record] = useState(false),
    [recent, remember] = useState<string[]>([]);
  const [ready, mark] = useState(false);
  const { devices, status: s, config: c } = state,
    settings = c.settings,
    profiles = c.profiles;
  const p =
    profiles.find((x) => x.id === (s?.profile || c.active)) ||
    profiles.find((x) => x.id === c.active)!;
  const primary = devices.find((d) => d.id === p.primary),
    d = devices.find((x) => x.id === dev);
  const thisLayer = p.bindings.filter(
      (b) => b.layer === layer && b.device === dev,
    ),
    existing = thisLayer.find((b) => b.input === key);
  const describe = (k: string) =>
    k.startsWith("Profile:")
      ? "Switch · " + profiles.find((x) => x.id === k.slice(8))?.name
      : label(k);
  const show = (keys: string[]) => keys.map(describe).join(" + ");
  const suggest = templates[p.name] || templates["First person"];
  const title = (x: Device) =>
    x.name +
    (x.name === x.kind ? "" : " · " + x.kind) +
    "  /  " +
    (devices.indexOf(x) + 1);
  const options: [string, string][] = devices.map((x) => [x.id, title(x)]);
  if (dev && !d) options.push([dev, "Disconnected interface"]);
  const activeLayer = s?.layer ?? 0,
    held = s?.held ?? [];
  async function request(op: Command, value?: unknown) {
    try {
      alert("");
      return await api.call(op, value);
    } catch (e) {
      alert(
        (e as Error).message.replace(
          /^Error invoking remote method 'kr': Error: /,
          "",
        ),
      );
      throw e;
    }
  }
  function run(op: Command, value?: unknown) {
    void request(op, value).catch(() => {});
  }
  async function save(next: Config, message = "Changes saved") {
    const valid = config.safeParse(next);
    if (!valid.success) {
      alert(
        "Check the game path, emergency button and duplicate mappings. Wheel buttons use Press or Toggle with zero minimum time. Remove profile shortcuts before deleting their destination.",
      );
      return false;
    }
    try {
      await request("save", next);
      say(message);
      return true;
    } catch {
      return false;
    }
  }
  const update = (patch: Partial<Profile>, message?: string) =>
    save(
      {
        ...c,
        profiles: profiles.map((x) => (x.id === p.id ? { ...p, ...patch } : x)),
      },
      message,
    );
  const preference = (patch: Partial<Config["settings"]>) =>
    save({ ...c, settings: { ...settings, ...patch } });
  function activate(id: string) {
    save(
      { ...c, active: id, settings: { ...settings, automatic: false } },
      "Manual profile active",
    );
  }
  function choose(k: string, id = dev, l = layer) {
    const b = p.bindings.find(
      (b) => b.input === k && b.device === id && b.layer === l,
    );
    device(id);
    select(k);
    setLayer(l);
    output(b?.output ?? [suggest[0]]);
    setBlock(b?.block ?? defaultBlock(k));
    setRepeat(b?.repeat ?? true);
    activation(b?.mode ?? (k.startsWith("Wheel") ? "Press" : "Hold"));
  }
  function detect(kind = "map") {
    listen(kind);
    mark(false);
    request("devices.startDetection").catch(() => listen(""));
  }
  function cancel() {
    listen("");
    run("devices.stopDetection");
  }
  function navigate(i: number) {
    if (listening) cancel();
    go(i);
    alert("");
    if (i !== 5 && capture) {
      record(false);
      run("diagnostics.stopCapture");
    }
  }
  useEffect(() => {
    let alive = true;
    const unsub = api.watch((v) => {
      if (alive) set(v);
    });
    api.call("get").then((raw) => {
      if (!alive) return;
      let v = raw as State;
      set(v);
      load(true);
      if (!v.config.settings.setup && !isMenu) wizard(0);
    });
    return () => {
      alive = false;
      unsub();
    };
  }, []);
  useEffect(() => {
    if (!loaded) return;
    document.documentElement.dataset.theme = settings.theme;
    document.documentElement.dataset.panels = settings.panels;
    applyAccent(settings.accent, settings.theme);
    document.documentElement.style.setProperty(
      "--scale",
      String(isMenu ? 1 : settings.scale / 100),
    );
    document.documentElement.dataset.reduce = String(settings.reduced);
  }, [
    settings.theme,
    settings.accent,
    settings.panels,
    settings.scale,
    settings.reduced,
    loaded,
  ]);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => say(""), 2200);
    return () => clearTimeout(id);
  }, [toast]);
  useEffect(() => {
    if (!loaded) return;
    remember((r) => [p.id, ...r.filter((x) => x !== p.id)].slice(0, 4));
    const target =
      primary || devices.find((x) => x.kind === "Mouse") || devices[0];
    choose(
      p.bindings.find((x) => x.device === target?.id && x.layer === 0)?.input ||
        target?.inputs.find((x) => x === "M4") ||
        target?.inputs[0] ||
        "",
      target?.id || "",
      0,
    );
  }, [loaded, p.id, p.primary]);
  useEffect(() => {
    if (!dev && devices.length) {
      const target =
        primary || devices.find((x) => x.kind === "Mouse") || devices[0];
      const saved = p.bindings.find(
        (b) => b.layer === 0 && b.device === target.id,
      );
      choose(
        saved?.input ||
          target.inputs.find((k) => k === "M4") ||
          target.inputs[0] ||
          "",
        target.id,
      );
    }
  }, [devices.map((x) => x.id).join(";")]);
  useEffect(() => {
    if (!s) {
      listen("");
      record(false);
      return;
    }
    if (!listening) return;
    if (s.detecting) {
      mark(true);
      return;
    }
    if (!ready) return;
    const kind = listening;
    listen("");
    mark(false);
    if (!s.input) {
      alert(
        "No button detected. Try another interface or check your device software.",
      );
      return;
    }
    if (kind === "stop")
      update(
        { stopDevice: s.device, stopInput: s.input },
        "Emergency button saved",
      );
    else {
      choose(s.input, s.device);
      if (step === 2) wizard(3);
      else if (step < 0) go(2);
    }
    run("devices.stopDetection");
  }, [s?.input, s?.detecting, s?.device, ready, !!s]);
  useEffect(() => {
    const hidden = () => {
      if (document.hidden) {
        record(false);
        listen("");
      }
    };
    document.addEventListener("visibilitychange", hidden);
    return () => document.removeEventListener("visibilitychange", hidden);
  }, []);
  if (!loaded) return null;
  if (isMenu)
    return (
      <div className="radial">
        {p.radial.map((k, i) => (
          <button
            key={i}
            style={{
              left: 190 + 125 * Math.sin((i * Math.PI) / 3),
              top: 190 - 125 * Math.cos((i * Math.PI) / 3),
            }}
            onClick={() => run("menu.select", i)}
          >
            {label(k)}
          </button>
        ))}
        <button onClick={() => run("menu.select", -1)}>Cancel</button>
      </div>
    );
  const detectButton = (
    <button className="detect" disabled={!s} onClick={() => detect()}>
      <ScanLine /> Detect button
    </button>
  );
  const engineSwitch = (
    <Switch
      title={s?.enabled ? "Remapping on" : "Remapping off"}
      disabled={!s}
      value={!!s?.enabled}
      change={(on) => run(on ? "engine.enable" : "engine.disable")}
    />
  );
  const emergency = (
    <button
      className="danger emergency"
      onClick={() => run("engine.disable")}
      disabled={!s}
    >
      <OctagonX />
      Emergency stop
    </button>
  );
  const deviceSelect = (
    <Select
      title="Input device"
      value={dev}
      options={options.length ? options : ["No devices"]}
      change={(id) =>
        choose(devices.find((x) => x.id === id)?.inputs[0] || "", id)
      }
    />
  );
  const layerSelect = (
    <Select
      title="Layer"
      value={layers[layer]}
      options={layers}
      change={(v) => choose(key, dev, layers.indexOf(v))}
    />
  );
  const apply = async () => {
    if (!dev || !key) return;
    const bindings = p.bindings.filter((x) => x !== existing);
    bindings.push({
      device: dev,
      input: key,
      mode,
      layer,
      output: out,
      block: canBlock(key) && block,
      repeat,
    });
    if (
      (await update(
        { bindings, primary: p.primary || dev },
        "Mapping saved",
      )) &&
      step === 3
    )
      wizard(4);
  };
  const edit = (
    <div className="edit">
      {key ? (
        <>
          <Assignment
            input={key}
            output={show(out)}
            down={!!s?.physical.includes(dev + "|" + key)}
            held={out.every((k) => held.includes(k))}
            choose={() => picker(-1)}
            detect={() => detect()}
            connected={!!s}
          />
          <div className="activation">
            <Select
              title="Activation"
              value={mode}
              options={
                key.startsWith("Wheel") ? ["Press", "Toggle"] : [...modes]
              }
              change={(v) => activation(v as Binding["mode"])}
            />
            <small>
              {out[0].startsWith("Layer")
                ? "Hold for a temporary switch. Press to stay on the layer."
                : {
                    Hold: "Keep the output down until you let go.",
                    Press: "Tap once. Choose Hold to keep the key down.",
                    Release: "Tap once when you let go.",
                    Toggle: "Press once to hold. Press again to release.",
                    "Double press": "Tap twice within " + p.doubleMs + " ms.",
                    "Long press": "Hold for " + p.longMs + " ms to send once.",
                  }[mode]}
            </small>
            {existing && (
              <button
                className="danger flat remove"
                title="Remove mapping"
                aria-label="Remove"
                onClick={async () => {
                  if (
                    await update(
                      { bindings: p.bindings.filter((b) => b !== existing) },
                      "Mapping removed",
                    )
                  )
                    choose("", dev);
                }}
              >
                <Trash2 />
              </button>
            )}
            <button disabled={!d} onClick={apply} className="primary save">
              <Check />
              Save mapping
            </button>
          </div>
          <div className="behavior">
            {canBlock(key) ? (
              <Switch
                title="Block original input"
                value={block}
                change={setBlock}
                detail={
                  key.startsWith("K")
                    ? "Same key on all keyboards"
                    : "Same control on all mice"
                }
              />
            ) : (
              <small>
                {key === "M1"
                  ? "Left click stays available so you can use the editor."
                  : "Windows can’t block this control separately. Its original action stays active."}
              </small>
            )}
            {mode === "Hold" && out.length === 1 && canRepeat(out[0]) && (
              <Switch
                title="Repeat while held"
                detail="Use Windows typing speed"
                value={repeat}
                change={setRepeat}
              />
            )}
          </div>
        </>
      ) : (
        <div className="empty">
          <ScanLine />
          <h2>Choose an input</h2>
          <p>Select a row or use Detect button to identify a control.</p>
          {step >= 0 && detectButton}
        </div>
      )}
    </div>
  );
  const inputs = Array.from(
    new Set([
      ...thisLayer.map((b) => b.input),
      ...(d?.inputs || []),
      ...(key ? [key] : []),
    ]),
  );
  function editInput(input: string, device = dev, target = layer) {
    choose(input, device, target);
    document.querySelector(".scroll")?.scrollTo({
      top: 0,
      behavior:
        settings.reduced ||
        matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
    });
  }
  const mapping = (
    <>
      <div className="editor-glass">
        <div className="toolbar">
          {layerSelect}
          {deviceSelect}
        </div>
        {edit}
      </div>
      <div className="table">
        <div className="tr">
          <span>Input</span>
          <span>Output</span>
          <span>Mode</span>
        </div>
        {inputs.map((k) => {
          const b = thisLayer.find((x) => x.input === k);
          const pressed = s?.physical.includes(dev + "|" + k);
          const Icon = k.startsWith("K") ? Keyboard : Mouse;
          return (
            <button
              key={k}
              className={"tr " + (key === k ? "selected" : "")}
              onClick={() => editInput(k)}
              aria-pressed={key === k}
            >
              <span className={pressed ? "accent" : ""}>
                <Icon />
                {label(k)}
              </span>
              <strong>{b ? <kbd>{show(b.output)}</kbd> : "—"}</strong>
              <span>{b?.mode || "Assign"}</span>
              <ChevronRight />
            </button>
          );
        })}
        {!inputs.length && <p>No buttons listed for this interface.</p>}
      </div>
      <div className="line pass-through">
        <small>
          Blocking remaps the same control across devices. Games that read raw
          input may still see the original action.
        </small>
        <button className="flat link" onClick={() => navigate(4)}>
          <SlidersHorizontal />
          Adjust timing
        </button>
      </div>
      {p.bindings.some((x) => x.device !== dev) && (
        <section>
          <h2>Other interfaces</h2>
          {p.bindings
            .filter((x) => x.device !== dev)
            .map((b, i) => (
              <button
                className="line row"
                key={i}
                onClick={() => editInput(b.input, b.device, b.layer)}
              >
                {devices.find((x) => x.id === b.device)?.name || "Disconnected"}{" "}
                · {label(b.input)} <ArrowRight />
                {show(b.output)} · {layers[b.layer]}
              </button>
            ))}
        </section>
      )}
    </>
  );
  const devicesView = (
    <section>
      {!devices.length ? (
        <p>
          {s
            ? "No supported interfaces detected. Reconnect your mouse."
            : "Waiting for the Windows engine."}
        </p>
      ) : (
        devices.map((x) => (
          <div key={x.id} className="device">
            <div className="line">
              <h3>
                {x.kind === "Mouse" ? <Mouse /> : <Keyboard />}
                {title(x)}
              </h3>
              <button
                className={x.id === p.primary ? "flat accent" : ""}
                onClick={() => {
                  choose(x.inputs[0] || "", x.id);
                  update({ primary: x.id });
                }}
              >
                {x.id === p.primary ? (
                  <>
                    <Check /> Primary
                  </>
                ) : (
                  "Use as primary"
                )}
              </button>
            </div>
            <small>
              {x.maker || "Unknown manufacturer"} · {x.bus} ·{" "}
              {x.inputs.length
                ? x.inputs.length + " listed inputs"
                : "Detect to identify"}{" "}
            </small>
            <details>
              <summary>Device details</summary>
              <p>{x.note}</p>
              <small>
                VID {x.vid.toString(16)} · PID {x.pid.toString(16)} · Usage{" "}
                {x.page} / {x.usage}
                <br />
                {x.container}
                <br />
                {x.id}
              </small>
              <div className="actions">
                {x.inputs.map((k) => (
                  <button
                    key={k}
                    onClick={() => {
                      choose(k, x.id);
                      if (step >= 0) wizard(3);
                      else go(2);
                    }}
                  >
                    {label(k)}
                  </button>
                ))}
              </div>
            </details>
          </div>
        ))
      )}
    </section>
  );
  const layerChoice = (
    <Select
      title="Active layer"
      value={layers[activeLayer]}
      options={layers}
      change={(v) => run("layer.set", layers.indexOf(v))}
    />
  );
  function shortcut(k: string, mode: Binding["mode"]) {
    if (!key) {
      navigate(2);
      return;
    }
    output([k]);
    activation(mode);
    navigate(2);
    say("Review the selected button and save the mapping.");
  }
  const access = (
    <>
      <section>
        <h2>One-handed controls</h2>
        <p>
          {key
            ? "Prepare a mapping for " +
              label(key) +
              ". Review it before saving."
            : "Choose an input in Button Mapping first."}
        </p>
        <div className="actions">
          <button onClick={() => shortcut("K17", "Toggle")}>Toggle W</button>
          {["K42", "K29", "K56"].map((k) => (
            <button key={k} onClick={() => shortcut(k, "Toggle")}>
              Sticky {label(k)}
            </button>
          ))}
        </div>
        <div className="line info">
          <div>
            <strong>Emergency button</strong>
            <small>
              {p.stopInput
                ? label(p.stopInput)
                : "Choose a spare physical button."}
            </small>
          </div>
          <div className="actions">
            {p.stopInput && (
              <button onClick={() => update({ stopInput: "", stopDevice: "" })}>
                Clear
              </button>
            )}
            <button disabled={!s} onClick={() => detect("stop")}>
              <ScanLine />
              Set button
            </button>
          </div>
        </div>
      </section>
      <section>
        <h2>Layers</h2>
        {layerChoice}
        <p>
          Choose a layer as the output in Button Mapping. Use Hold for a
          temporary switch or Press to stay. Switching releases all held
          outputs.
        </p>
      </section>
      <section>
        <h2>Timing</h2>
        {(
          [
            ["longMs", "Long press", 150, 3000],
            ["doubleMs", "Double press", 100, 900],
            ["debounce", "Ignore repeated taps", 0, 120],
            ["minimum", "Ignore very short presses", 0, 120],
          ] as const
        ).map(([field, text, min, max]) => (
          <Timing
            key={p.id + field + p[field]}
            title={text}
            value={p[field]}
            min={min}
            max={max}
            save={(v) => update({ [field]: v })}
          />
        ))}
        <small>Keep the minimum at 0 ms for wheel mappings.</small>
      </section>
      <section>
        <h2>Radial menu</h2>
        <p>
          Assign Radial menu to an input. Click a segment to send a tap. Use
          windowed or borderless mode. Exclusive fullscreen may hide this
          window.
        </p>
        <div className="actions">
          {p.radial.map((k, i) => (
            <button key={i} onClick={() => picker(i)}>
              {i + 1} · {label(k)} <Pencil />
            </button>
          ))}
        </div>
      </section>
    </>
  );
  const board = (
    <>
      <div className="line">
        <h3>Generated outputs</h3>
        <button disabled={!s} onClick={() => run("engine.releaseAll")}>
          <RotateCcw /> Release all
        </button>
      </div>
      <p>{show(held) || "No held outputs"}</p>
      <Board selected={held} />
    </>
  );
  const diagnostics = (
    <>
      <section>
        <div className="line">
          <h2>{s ? "Engine connected" : "Engine offline"}</h2>
          <span>
            {p.name} · {layers[activeLayer]}
          </span>
        </div>
        <p>
          Physical inputs ·{" "}
          {s?.physical.map((x) => label(x.split("|").pop()!)).join(", ") ||
            "None held"}
        </p>
        {board}
      </section>
      <section>
        <h2>Input trace</h2>
        <p>
          Capture button events and mapped keys only. Close this page to clear
          the trace. Game acceptance remains unknown.
        </p>
        <div className="actions">
          <button
            disabled={!s}
            className="primary"
            onClick={async () => {
              try {
                await request(
                  capture
                    ? "diagnostics.stopCapture"
                    : "diagnostics.startCapture",
                );
                record(!capture);
              } catch {}
            }}
          >
            {capture ? (
              <>
                <Pause />
                Stop capture
              </>
            ) : (
              <>
                <Play />
                Start capture
              </>
            )}
          </button>
          <button onClick={() => run("report")}>
            <Download />
            Export report
          </button>
          <button onClick={() => run("tester")}>
            <Monitor />
            Open input tester
          </button>
        </div>
        {s?.log
          .slice()
          .reverse()
          .map((r, i) => (
            <div className="line trace" key={i}>
              <code>{r.at} ms</code>
              <span>
                {devices.find((x) => x.id === r.device)?.name || "Windows"}
              </span>
              <span>{label(r.input) || label(r.output)}</span>
              <strong>{r.stage}</strong>
            </div>
          ))}
      </section>
    </>
  );
  const prefs = (
    <section>
      <Appearance settings={settings} save={preference} />
      <Switch
        title="Reduce motion"
        detail="Freeze the water and turn off transitions."
        value={settings.reduced}
        change={(reduced) => preference({ reduced })}
      />
    </section>
  );
  const profilesView = (
    <>
      <section>
        <Switch
          title="Automatic switching"
          detail="Match the foreground game. Manual selection turns this off."
          value={settings.automatic}
          change={(automatic) => preference({ automatic })}
        />
        <div className="line">
          <input
            type="search"
            aria-label="Search profiles"
            placeholder="Search profiles"
            value={filter}
            onChange={(e) => search(e.target.value)}
          />
          <button onClick={() => run("import")}>
            <Upload />
            Import
          </button>
        </div>
        {profiles
          .filter((x) => x.name.toLowerCase().includes(filter.toLowerCase()))
          .map((x) => (
            <button
              key={x.id}
              className={"row line " + (p.id === x.id ? "selected" : "")}
              onClick={() => activate(x.id)}
            >
              <span>
                <strong>{x.name}</strong>
                <small>
                  {x.exe || "No game linked"} · {x.bindings.length} mappings ·
                  SendInput
                </small>
              </span>
              {p.id === x.id ? <Check /> : "Activate"}
            </button>
          ))}
      </section>
      <section>
        <h2>{p.name}</h2>
        <p>{p.exe || "Applies whenever manually selected."}</p>
        <div className="actions">
          <button
            onClick={async () => {
              const path = await request("browse");
              if (typeof path === "string") update({ exe: path });
            }}
          >
            <FolderOpen />
            Link game
          </button>
          {p.exe && <button onClick={() => update({ exe: "" })}>Unlink</button>}
          <button onClick={() => nameDialog("rename")}>
            <Pencil />
            Rename
          </button>
          <button onClick={() => nameDialog("copy")}>
            <Copy />
            Duplicate
          </button>
          <button onClick={() => run("export", p.id)}>
            <Download />
            Export
          </button>
          {p.id !== "desktop" && (
            <button className="danger" onClick={() => confirm(true)}>
              <Trash2 />
              Delete
            </button>
          )}
        </div>
        <p>
          Some games ignore software input. Test the mapping in Diagnostics
          first.
        </p>
        {templates[p.name] && !p.bindings.length && (
          <div>
            <h3>Starter layout</h3>
            <p>
              Mouse 4, Mouse 5 and middle click send{" "}
              {suggest.map(label).join(", ")} respectively. Confirm all three on
              your mouse first.
            </p>
            {(!primary ||
              !["M4", "M5", "M3"].every((k) => primary.inputs.includes(k))) && (
              <button onClick={() => navigate(1)}>
                Choose a five-button mouse
              </button>
            )}
          </div>
        )}
        {primary &&
          templates[p.name] &&
          ["M4", "M5", "M3"].every((k) => primary.inputs.includes(k)) &&
          !p.bindings.length && (
            <button
              onClick={() =>
                update({
                  bindings: suggest.map((k, i) => ({
                    device: primary.id,
                    input: ["M4", "M5", "M3"][i],
                    output: [k],
                    mode: "Hold",
                    layer: 0,
                  })),
                })
              }
            >
              Assign 4 / 5 / middle to {suggest.map(label).join(" / ")}
            </button>
          )}
      </section>
    </>
  );
  const overview = (
    <>
      <section className="hero">
        <MouseSide input="M4" />
        <div>
          <small>Primary device</small>
          <h2>
            {primary?.name ||
              (p.primary ? "Device disconnected" : "Choose your mouse")}
          </h2>
          <p>
            {primary
              ? primary.kind + " · " + primary.bus
              : "Select your gaming mouse, then detect each extra button."}
          </p>
          <div className="actions">
            <button onClick={() => navigate(1)}>
              {primary ? "Change device" : "Choose device"}
              <ChevronRight />
            </button>
            <button className="primary" onClick={() => navigate(2)}>
              Button Mapping
              <ArrowRight />
            </button>
          </div>
        </div>
      </section>
      <section>
        <div className="line">
          <h2>{p.name}</h2>
          <span>
            {p.bindings.length}{" "}
            {p.bindings.length === 1 ? "mapping" : "mappings"}
          </span>
        </div>
        {layerChoice}
        <p>Held outputs · {show(held) || "None"}</p>
      </section>
      <section>
        <h2>Recently used</h2>
        {recent
          .map((id) => profiles.find((x) => x.id === id))
          .map(
            (x) =>
              x && (
                <button
                  key={x.id}
                  className="row line"
                  onClick={() => activate(x.id)}
                >
                  {x.name}
                  {x.id === p.id ? <Check /> : <ChevronRight />}
                </button>
              ),
          )}
      </section>
      <p>
        Some games ignore software-generated input. Test a mapping in
        Diagnostics first.
      </p>
    </>
  );
  const settingsView = (
    <>
      {prefs}
      <section>
        <h2>Windows</h2>
        <Switch
          title="Open at sign-in"
          value={settings.startup}
          change={(startup) => preference({ startup })}
        />
        <Switch
          title="Close to system tray"
          detail="Remapping continues when the window closes. Choose Exit in the tray to stop."
          value={settings.tray}
          change={(tray) => preference({ tray })}
        />
      </section>
      <section>
        <h2>Local configuration</h2>
        <p>
          Backups contain game paths and device identifiers. Restore replaces
          all profiles and pauses remapping.
        </p>
        <div className="actions">
          <button onClick={() => run("backup")}>
            <Download />
            Back up
          </button>
          <button onClick={() => run("restore")}>
            <Upload />
            Restore
          </button>
          <button
            onClick={() => {
              navigate(0);
              wizard(0);
            }}
          >
            <CircleHelp />
            Guided setup
          </button>
          <button onClick={() => navigate(5)}>Diagnostic capture</button>
        </div>
      </section>
      <section>
        <h2>KeyRemapper 1.2.3 · Liquid Obsidian</h2>
        <p>
          Windows x64 · SendInput · Controller output unavailable. No driver
          installed.
        </p>
      </section>
    </>
  );
  const finish = async () => {
    if (listening) cancel();
    if (await preference({ setup: true })) {
      wizard(-1);
      go(0);
    }
  };
  const setup = (
    <div className="setup">
      <div className="line">
        <strong>Setup · {step + 1} of 7</strong>
        <button className="flat" onClick={finish}>
          Skip setup
        </button>
      </div>
      <progress value={step + 1} max={7} />
      <h1>{steps[step]}</h1>
      {
        [
          <section className="hero">
            <MouseSide input="M4" />
            <div>
              <h2>One mouse, more controls</h2>
              <p>
                Turn a spare mouse button into a key. Hold to move, tap to jump,
                or toggle a modifier with one click.
              </p>
              <p>
                Everything stays on this PC. Use Emergency stop at any time.
              </p>
            </div>
          </section>,
          devicesView,
          <section>
            <p>
              Click Detect button and press one spare control within 10 seconds.
              Your mouse may send it as a keyboard key.
            </p>
            {detectButton}
          </section>,
          <>
            <div className="editor-glass">
              <div className="toolbar">{deviceSelect}</div>
              {edit}
            </div>
          </>,
          <section>
            <p>
              Enable remapping above. Hold one mapped button and press a second.
              Only the released output should disappear.
            </p>
            <button onClick={() => wizard(2)}>Add another button</button>
            {board}
          </section>,
          <>
            {prefs}
            {access}
          </>,
          <section>
            <h2>{p.name}</h2>
            <p>
              {p.bindings.length} mappings saved locally. You can rename this
              profile or link a game later.
            </p>
            <button onClick={() => nameDialog("rename")}>Rename profile</button>
          </section>,
        ][step]
      }
      <footer>
        <button disabled={step === 0} onClick={() => wizard(step - 1)}>
          Back
        </button>
        <button
          className="primary"
          onClick={() => (step === 6 ? finish() : wizard(step + 1))}
        >
          {step === 6 ? "Finish setup" : "Next"}
          <ArrowRight />
        </button>
      </footer>
    </div>
  );
  return (
    <MotionConfig reducedMotion={settings.reduced ? "always" : "user"}>
      <Water
        reduced={settings.reduced || settings.background === "Still"}
        contrast={
          settings.theme === "High contrast" || settings.background === "Plain"
        }
      />
      <div className="app">
        <div className="titlebar">
          <div className="brand">
            <img src={settings.theme === "Light" ? "light.svg" : "icon.svg"} />
            KeyRemapper
          </div>
          <span className="connection">
            <i className={"dot " + (s ? "live" : "")} />
            {s ? "Connected" : "Reconnecting"}
          </span>
        </div>
        <aside>
          <nav>
            {nav.map((v, i) => {
              const Icon = icons[i];
              return (
                <button
                  key={v}
                  aria-label={v}
                  title={v}
                  aria-current={page === i && step < 0 ? "page" : undefined}
                  onClick={() => {
                    wizard(-1);
                    navigate(i);
                  }}
                >
                  {page === i && step < 0 && (
                    <motion.i
                      aria-hidden="true"
                      layoutId="indicator"
                      transition={{ duration: 0.18 }}
                    />
                  )}
                  <Icon />
                  <span>{v}</span>
                </button>
              );
            })}
          </nav>
          <div className="bottom">
            <button
              className="flat"
              title="Guided setup"
              aria-label="Guided setup"
              onClick={() => {
                navigate(0);
                wizard(0);
              }}
            >
              <CircleHelp />
              <span>Guided setup</span>
            </button>
          </div>
        </aside>
        <main>
          <header>
            <h1>{step < 0 ? nav[page] : "Guided setup"}</h1>
            <Select
              title="Active profile"
              value={p.id}
              options={profiles.map((x) => [x.id, x.name])}
              change={activate}
            />
            {engineSwitch}
            {step < 0 && [1, 2].includes(page) && detectButton}
          </header>
          <div className="scroll" key={page + ":" + step}>
            {(!s || s.warning || s.failed || state.notice || error) && (
              <div className="warning" role="alert">
                <ShieldAlert />
                {error ||
                  state.notice ||
                  (!s
                    ? "Engine offline. Retrying automatically."
                    : s.failed
                      ? "Output failed. Remapping paused. Windows error " +
                        s.error +
                        ". Check application permissions."
                      : s.warning)}
                {error && (
                  <button onClick={() => alert("")}>
                    <X />
                  </button>
                )}
              </div>
            )}
            {!!held.length && (
              <div className="held">
                Held · {show(held)}
                <button onClick={() => run("engine.releaseAll")}>
                  Release all
                </button>
              </div>
            )}
            {step >= 0 ? (
              setup
            ) : (
              <motion.div
                initial={{ y: 5 }}
                animate={{ y: 0 }}
                transition={{ duration: 0.15 }}
              >
                {page !== 2 && (
                  <div className="line heading">
                    <p>{descriptions[page]}</p>
                    {page === 3 && (
                      <button
                        className="primary"
                        onClick={() => nameDialog("new")}
                      >
                        <Plus />
                        New profile
                      </button>
                    )}
                  </div>
                )}
                {
                  [
                    overview,
                    devicesView,
                    mapping,
                    profilesView,
                    <>
                      {access}
                      {prefs}
                    </>,
                    diagnostics,
                    settingsView,
                  ][page]
                }
              </motion.div>
            )}
          </div>
        </main>
        <div className="safety">
          {emergency}
          <span>
            <Layers /> {layers[activeLayer]}
          </span>
        </div>
        {toast && (
          <div className="toast" role="status">
            {toast}
          </div>
        )}
        {listening && (
          <Modal title="Listening for one button" close={cancel}>
            <p>
              Press the button you want to{" "}
              {listening === "stop" ? "use for emergency stop" : "map"}.
              Detection ends in 10 seconds. Avoid typing while it’s open.
            </p>
            <button onClick={cancel}>Cancel</button>
          </Modal>
        )}
        {pick !== -2 && (
          <Picker
            initial={pick === -1 ? out : [p.radial[pick]]}
            profiles={pick === -1 ? profiles : undefined}
            close={() => picker(-2)}
            save={(keys) => {
              if (pick === -1) {
                output(keys);
                if (!keys[0].startsWith("K") && !/^M\d$/.test(keys[0]))
                  activation("Press");
              } else
                update({
                  radial: p.radial.map((x, i) => (i === pick ? keys[0] : x)),
                });
              picker(-2);
            }}
          />
        )}
        {naming && (
          <NameDialog
            initial={
              naming === "new"
                ? "My game"
                : naming === "copy"
                  ? p.name.slice(0, 34) + " copy"
                  : p.name
            }
            close={() => nameDialog("")}
            save={async (name) => {
              const id = crypto.randomUUID();
              const ok =
                naming === "rename"
                  ? await update({ name })
                  : await save({
                      ...c,
                      active: id,
                      settings: { ...settings, automatic: false },
                      profiles: [
                        ...profiles,
                        naming === "copy"
                          ? { ...p, id, name, exe: "" }
                          : make(name, id),
                      ],
                    });
              if (ok) nameDialog("");
            }}
          />
        )}
        {remove && (
          <Modal title="Delete this profile?" close={() => confirm(false)}>
            <p>{p.name} and its mappings will be removed.</p>
            <button
              className="danger"
              onClick={() => {
                confirm(false);
                save({
                  ...c,
                  active: "desktop",
                  profiles: profiles.filter((x) => x.id !== p.id),
                });
              }}
            >
              Delete profile
            </button>
          </Modal>
        )}
      </div>
    </MotionConfig>
  );
}
function Timing({
  title,
  value,
  min,
  max,
  save,
}: {
  title: string;
  value: number;
  min: number;
  max: number;
  save: (n: number) => unknown;
}) {
  const [n, set] = useState(value);
  return (
    <label className="timing">
      <span>{title}</span>
      <input
        aria-label={title}
        type="range"
        min={min}
        max={max}
        step={5}
        value={n}
        onChange={(e) => set(+e.target.value)}
        onPointerUp={async (e) => {
          if (!(await save(+e.currentTarget.value))) set(value);
        }}
        onKeyUp={async () => {
          if (!(await save(n))) set(value);
        }}
      />
      <strong>{n} ms</strong>
    </label>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
