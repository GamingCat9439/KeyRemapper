import { useLayoutEffect, useState } from "react";
import { Check, Pipette, RotateCcw } from "lucide-react";
import { colors, palette } from "./palette";
import { Select } from "./controls";
import type { Config } from "../model";
type Settings = Config["settings"];
export function applyAccent(hex: string, theme: Settings["theme"]) {
  const style = document.documentElement.style;
  if (theme === "High contrast") {
    style.removeProperty("--accent");
    style.removeProperty("--tint");
    return;
  }
  const { tone, filter } = palette(hex, theme === "Light");
  style.setProperty("--accent", tone);
  style.setProperty("--tint", filter);
}
export function Appearance({
  settings,
  save,
}: {
  settings: Settings;
  save: (patch: Partial<Settings>) => Promise<boolean>;
}) {
  const { accent, theme, panels, background } = settings;
  const [draft, setDraft] = useState<string>();
  const current = draft ?? accent;
  useLayoutEffect(() => {
    if (!draft) return;
    applyAccent(draft, theme);
    return () => applyAccent(accent, theme);
  }, [draft, theme, accent]);
  useLayoutEffect(() => setDraft(undefined), [theme]);
  const name = Object.entries(colors).find(([, hex]) => hex === current)?.[0];
  async function commit(value: string) {
    if (await save({ accent: value })) setDraft(undefined);
  }
  return (
    <>
      <div className="line appearance-title">
        <h2>Appearance</h2>
        <button
          className="flat link"
          onClick={() => {
            setDraft(undefined);
            save({
              accent: "#9aefbd",
              background: "Liquid",
              panels: "Glass",
            });
          }}
        >
          <RotateCcw />
          Reset colors &amp; effects
        </button>
      </div>
      <div className="line">
        <Select
          title="Theme"
          value={settings.theme}
          options={["Dark", "Light", "High contrast"]}
          change={(v) => save({ theme: v as typeof settings.theme })}
        />
        <Select
          title="Interface scale"
          value={settings.scale + "%"}
          options={["90%", "100%", "110%", "125%", "150%"]}
          change={(v) => save({ scale: parseInt(v) as typeof settings.scale })}
        />
      </div>
      {theme === "High contrast" ? (
        <p>
          High contrast uses fixed colors and solid panels. Your custom colors
          return when you switch back.
        </p>
      ) : (
        <>
          <div className="palette">
            <div className="line">
              <span>Accent color</span>
              <small>
                {name ?? "Custom"} · {current.toUpperCase()}
              </small>
            </div>
            <div className="swatches" role="group" aria-label="Accent colors">
              {Object.entries(colors).map(([label, hex]) => (
                <button
                  type="button"
                  key={hex}
                  aria-label={label}
                  title={label}
                  aria-pressed={hex === current}
                  onClick={() => commit(hex)}
                >
                  <span style={{ background: hex }}>
                    {hex === current && <Check />}
                  </span>
                </button>
              ))}
              <label className="custom">
                <Pipette />
                Custom
                <input
                  type="color"
                  aria-label="Custom accent"
                  value={current}
                  onChange={(e) => setDraft(e.target.value)}
                />
              </label>
            </div>
            {draft && (
              <div className="line">
                <small>
                  Previewing color. The shade adapts for readability.
                </small>
                <div className="actions">
                  <button onClick={() => setDraft(undefined)}>Cancel</button>
                  <button className="primary" onClick={() => commit(draft)}>
                    Use color
                  </button>
                </div>
              </div>
            )}
          </div>
          <div className="line">
            <Select
              title="Background"
              options={["Liquid", "Still", "Plain"]}
              value={background}
              change={(v) => save({ background: v as Settings["background"] })}
            />
            <Select
              title="Panels"
              options={["Glass", "Frosted", "Solid"]}
              value={panels}
              change={(v) => save({ panels: v as Settings["panels"] })}
            />
          </div>
        </>
      )}
    </>
  );
}
