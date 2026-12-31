import { Keyboard, Pencil, Radio } from "lucide-react";
import { motion } from "motion/react";
import { label } from "../model";

// The drawing is a legend for standard button numbers. Other HID collections
// have no reliable physical position and get a neutral interface symbol.
export function MouseSide({ input }: { input: string }) {
  const wheel = input === "M3" || input.startsWith("Wheel");
  const tint = (active: boolean) =>
    active ? "var(--accent)" : "url(#side-metal)";
  if (input.startsWith("K")) return <Keyboard className="peripheral" />;
  if (input.startsWith("H")) return <Radio className="peripheral" />;
  return (
    <svg className="peripheral" viewBox="0 0 310 140" aria-hidden="true">
      <defs>
        <linearGradient id="shell" x1="0" x2=".28" y1="0" y2="1">
          <stop stopColor="var(--text)" stopOpacity=".33" />
          <stop offset=".42" stopColor="var(--muted)" stopOpacity=".2" />
          <stop offset="1" stopColor="var(--bg)" stopOpacity=".27" />
        </linearGradient>
        <linearGradient id="side-metal" x2=".35" y2="1">
          <stop stopColor="var(--muted)" stopOpacity=".42" />
          <stop offset="1" stopColor="var(--panel)" stopOpacity=".45" />
        </linearGradient>
      </defs>
      <g
        fill="url(#shell)"
        stroke="currentColor"
        strokeWidth="1.55"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <path d="M12 85 Q22 63 77 41 Q145 5 205 10 C253 12 296 55 298 100 Q299 114 275 120 C226 132 180 111 139 117 L47 130 Q25 133 17 117 Q7 98 12 85Z" />
        <path
          d="M12 85 Q15 104 42 100 Q82 93 141 56 Q198 20 240 30 Q276 39 296 86"
          fill="none"
        />
        <path
          d="M25 117 Q44 131 103 104 Q136 91 175 103 Q236 128 293 108"
          opacity=".65"
          fill="none"
        />
        <path
          d="M43 101 Q39 112 46 122 M146 53 Q151 62 151 66 L139 91"
          fill="none"
          opacity=".56"
        />
        <path
          d="M21 81 Q67 44 131 23 Q153 16 180 15 L197 23 Q167 28 126 57 L62 64Z"
          fill={tint(input === "M2")}
        />
        <path
          d="M15 87 Q34 67 83 54 L126 57 Q69 94 38 96 Q20 99 15 87Z"
          fill={tint(input === "M1")}
        />
        <path
          d="M62 64 C63 45 93 32 102 40 Q105 43 102 47 L72 64Z"
          fill={tint(wheel)}
          className={wheel ? "lit" : ""}
        />
        <path
          d="M69 56Q72 44 92 39M74 59Q79 47 96 41"
          fill="none"
          opacity=".64"
        />
        <path
          d="M158 65 Q159 58 165 56 L190 45 Q196 43 196 48 L195 58 Q194 61 189 63 L163 74 Q155 76 158 65Z"
          className={input === "M4" ? "lit" : ""}
          fill={tint(input === "M4")}
        />
        <path
          d="M204 44Q204 40 210 39L231 36Q239 35 238 41L236 49Q235 52 231 53L208 57Q201 58 203 52Z"
          className={input === "M5" ? "lit" : ""}
          fill={tint(input === "M5")}
        />
        <path
          d="M41 128 L92 120 M231 122 Q272 127 290 113"
          strokeWidth="2.4"
          opacity=".7"
        />
      </g>
    </svg>
  );
}

export function Assignment({
  input,
  output,
  down,
  held,
  choose,
  detect,
  connected,
}: {
  input: string;
  output: string;
  down: boolean;
  held: boolean;
  choose: () => void;
  detect: () => void;
  connected: boolean;
}) {
  return (
    <div className="assignment">
      <button
        className={"input-glass" + (down ? " down" : "")}
        title="Detect a different button"
        aria-label={"Detect input, currently " + label(input)}
        disabled={!connected}
        onClick={detect}
      >
        <MouseSide input={input} />
        <strong>{label(input)}</strong>
      </button>
      <svg className="route" viewBox="0 0 72 56" fill="none" aria-hidden="true">
        <path
          d="M5 48V32Q5 15 22 15H65M53 3L65 15L53 27"
          stroke="currentColor"
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <button
        className={"output" + (held ? " down" : "")}
        title={"Choose output · " + output}
        aria-label={"Choose output, currently " + output}
        onClick={choose}
      >
        <div className="cap">
          <motion.strong
            key={output}
            initial={{ y: 5 }}
            animate={{ y: 0 }}
            transition={{ duration: 0.16 }}
            style={{
              fontSize:
                output.length === 1
                  ? "4.2em"
                  : output.length <= 4
                    ? "1.85em"
                    : output.length < 8
                      ? "1.32em"
                      : "1em",
            }}
          >
            {output}
          </motion.strong>
        </div>
        <Pencil aria-hidden="true" />
      </button>
    </div>
  );
}
