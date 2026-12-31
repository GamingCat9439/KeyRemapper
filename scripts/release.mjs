import { createHash } from "node:crypto";
import { createReadStream, copyFileSync, writeFileSync } from "node:fs";
for (const file of ["Compatibility-Report.md", "Test-Report.md"])
  copyFileSync("docs/" + file, "outputs/" + file);
let lines = [];
for (const file of [
  "KeyRemapper-Setup-x64.exe",
  "KeyRemapper-Portable-x64.zip",
]) {
  const h = createHash("sha256");
  for await (const chunk of createReadStream("outputs/" + file))
    h.update(chunk);
  lines.push(h.digest("hex") + "  " + file);
}
writeFileSync("outputs/SHA256SUMS.txt", lines.join("\n") + "\n");
