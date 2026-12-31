import { build } from "esbuild";
import { copyFileSync } from "node:fs";
await build({
  entryPoints: ["apps/desktop/main/main.ts", "apps/desktop/main/preload.ts"],
  platform: "node",
  bundle: true,
  external: ["electron"],
  format: "cjs",
  outExtension: { ".js": ".cjs" },
  outdir: "dist",
});
for (const p of ["icon-32.png", "icon-256.png", "icon.svg", "light.svg"])
  copyFileSync("assets/" + p, "dist/" + p);
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
const libraries = [
  "react",
  "react-dom",
  "scheduler",
  "motion",
  "motion-utils",
  "motion-dom",
  "framer-motion",
  "tslib",
  "zod",
  "lucide-react",
];
const notices = libraries.map((name) => {
  const path = "node_modules/" + name + "/";
  return (
    name +
    "\n" +
    readFileSync(
      path + readdirSync(path).find((f) => /^LICENSE/i.test(f)),
      "utf8",
    )
  );
});
notices.push(
  readFileSync("docs/JSON-LICENSE.txt", "utf8"),
  readFileSync("docs/MinGW-notices.txt", "utf8"),
);
writeFileSync("dist/ThirdPartyNotices.txt", notices.join("\n\n"));
