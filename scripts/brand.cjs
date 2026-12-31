const fs = require("node:fs");
exports.default = async ({ appOutDir }) => {
  const r = await import("resedit");
  fs.rmSync(appOutDir + "/resources/default_app.asar", { force: true });
  const file = appOutDir + "/KeyRemapper.exe";
  const exe = r.NtExecutable.from(fs.readFileSync(file), { ignoreCert: true });
  const res = r.NtExecutableResource.from(exe);
  const ico = r.Data.IconFile.from(fs.readFileSync("assets/icon.ico"));
  for (const g of r.Resource.IconGroupEntry.fromEntries(res.entries))
    r.Resource.IconGroupEntry.replaceIconsForResource(
      res.entries,
      g.id,
      g.lang,
      ico.icons.map((i) => i.data),
    );
  for (const vi of r.Resource.VersionInfo.fromEntries(res.entries)) {
    vi.setFileVersion(1, 2, 2, 0, 1033);
    vi.setProductVersion(1, 2, 2, 0, 1033);
    vi.setStringValues(
      { lang: 1033, codepage: 1200 },
      {
        CompanyName: "KeyRemapper",
        FileDescription: "KeyRemapper",
        ProductName: "KeyRemapper",
        OriginalFilename: "KeyRemapper.exe",
        InternalName: "KeyRemapper",
      },
    );
    vi.outputToResourceEntries(res.entries);
  }
  res.outputResource(exe);
  fs.writeFileSync(file, Buffer.from(exe.generate()));
};
