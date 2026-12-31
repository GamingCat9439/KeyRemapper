import { readdirSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
const uninstall = [];
function walk(folder) {
  for (const f of readdirSync("outputs/win-unpacked" + folder, {
    withFileTypes: true,
  })) {
    const sub = folder + "/" + f.name;
    if (f.isDirectory()) walk(sub);
    uninstall.push(
      (f.isDirectory() ? "RMDir" : "Delete") +
        ' "$INSTDIR' +
        sub.replaceAll("/", "\\") +
        '"',
    );
  }
}
walk("");
writeFileSync("installer/remove-generated.nsh", uninstall.join("\n"));
execFileSync("makensis", ["installer/setup.nsi"], { stdio: "inherit" });
