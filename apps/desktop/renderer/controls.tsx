import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Check,
  ChevronDown,
  X,
  Mouse,
  Keyboard,
  ArrowRight,
  OctagonX,
} from "lucide-react";
import {
  keyNames,
  keyRows,
  label,
  layers,
  mouse,
  type Profile,
} from "../model";
export function Select({
  title,
  value,
  options,
  change,
}: {
  title: string;
  value: string;
  options: (string | [string, string])[];
  change: (v: string) => void;
}) {
  return (
    <label className="select">
      {title && <span>{title}</span>}
      <div>
        <select
          aria-label={title || "Choose"}
          value={value}
          onChange={(e) => change(e.target.value)}
        >
          {options.map((o) => {
            const [key, name] = typeof o === "string" ? [o, o] : o;
            return (
              <option value={key} key={key}>
                {name}
              </option>
            );
          })}
        </select>
        <ChevronDown size={16} />
      </div>
    </label>
  );
}
export function Switch({
  title,
  value,
  change,
  detail,
  disabled = false,
}: {
  title: string;
  value: boolean;
  change: (b: boolean) => void;
  detail?: string;
  disabled?: boolean;
}) {
  return (
    <button
      role="switch"
      aria-label={title}
      aria-checked={value}
      disabled={disabled}
      className="switch"
      onClick={() => change(!value)}
    >
      <span>
        {title}
        {detail && <small>{detail}</small>}
      </span>
      <i />
    </button>
  );
}
export function Modal({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      aria-label={title}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="line">
        <h2>{title}</h2>
        <button
          className="danger flat"
          onClick={() => {
            close();
            void window.kr.call("engine.disable").catch(() => {});
          }}
        >
          <OctagonX />
          Emergency stop
        </button>
        <button aria-label="Close" className="flat" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function Board({
  selected,
  choose,
}: {
  selected: string[];
  choose?: (key: string) => void;
}) {
  const names = Object.keys(keyNames);
  return (
    <div className="board">
      {keyRows.map((row, i) => (
        <div key={i}>
          {row.map((name) => {
            const code = names.find((k) => keyNames[k] === name)!;
            return choose ? (
              <button
                key={code}
                className={selected.includes(code) ? "chosen" : ""}
                onClick={() => choose(code)}
              >
                {name}
              </button>
            ) : (
              <kbd
                key={code}
                className={selected.includes(code) ? "chosen" : ""}
              >
                {name}
              </kbd>
            );
          })}
        </div>
      ))}
    </div>
  );
}
export function Picker({
  initial,
  close,
  save,
  profiles,
}: {
  initial: string[];
  close: () => void;
  save: (v: string[]) => void;
  profiles?: Profile[];
}) {
  const [keys, set] = useState(initial),
    [chord, toggle] = useState(initial.length > 1);
  const choose = (k: string) =>
    set(
      chord && k.startsWith("K") && keys.every((x) => x.startsWith("K"))
        ? keys.includes(k)
          ? keys.filter((x) => x !== k)
          : [...keys, k].slice(0, 4)
        : [k],
    );
  const group = (list: string[]) => (
    <div className="actions">
      {list.map((k) => (
        <button
          key={k}
          className={keys.includes(k) ? "chosen" : ""}
          onClick={() => choose(k)}
        >
          {k.startsWith("Profile:")
            ? "Switch to " + profiles?.find((p) => p.id === k.slice(8))?.name
            : label(k)}
        </button>
      ))}
    </div>
  );
  return (
    <Modal title="Choose output" close={close}>
      <div className="line">
        <h3>
          <Keyboard /> Keyboard
        </h3>
        {profiles && (
          <Switch
            title="Shortcut"
            value={chord}
            change={(v) => {
              toggle(v);
              set([]);
            }}
          />
        )}
      </div>
      {chord && <p>Click up to four keys in order. Click again to remove.</p>}
      <Board selected={keys} choose={choose} />
      <h3>
        <Mouse /> Mouse
      </h3>
      {group(mouse)}
      {profiles && (
        <>
          <h3>Layers and actions</h3>
          {group([
            ...layers.map((_, i) => "Layer" + i),
            "Radial",
            "Stop",
            ...profiles.map((p) => "Profile:" + p.id),
          ])}
        </>
      )}
      <footer>
        <strong>{keys.map(label).join(" + ")}</strong>
        <button
          className="primary"
          disabled={!keys.length}
          onClick={() => save(keys)}
        >
          <Check /> Use output
        </button>
      </footer>
    </Modal>
  );
}
export function NameDialog({
  initial,
  save,
  close,
}: {
  initial: string;
  save: (name: string) => void;
  close: () => void;
}) {
  const [name, set] = useState(initial);
  return (
    <Modal title="Profile name" close={close}>
      <input
        aria-label="Name"
        value={name}
        onChange={(e) => set(e.target.value)}
        maxLength={40}
      />
      <div className="actions">
        {"ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789".split("").map((k) => (
          <button key={k} onClick={() => set((x) => (x + k).slice(0, 40))}>
            {k}
          </button>
        ))}
        <button onClick={() => set((x) => x + " ")}>Space</button>
        <button onClick={() => set((x) => x.slice(0, -1))}>Backspace</button>
        <button onClick={() => set("")}>Clear</button>
      </div>
      <footer>
        <button
          className="primary"
          disabled={!name.trim() || name.length > 40}
          onClick={() => save(name.trim())}
        >
          Save profile <ArrowRight />
        </button>
      </footer>
    </Modal>
  );
}
