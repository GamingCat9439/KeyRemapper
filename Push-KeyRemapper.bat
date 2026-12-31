@echo off
setlocal DisableDelayedExpansion
pushd "%~dp0" || exit /b 1
where git.exe >nul 2>nul || set "PATH=%ProgramFiles%\Git\cmd;%LocalAppData%\Programs\Git\cmd;%PATH%"
where node.exe >nul 2>nul || set "PATH=%ProgramFiles%\nodejs;%PATH%"
where git.exe >nul 2>nul || goto nogit
where node.exe >nul 2>nul || goto nonode
node -e "const src=require('node:fs').readFileSync(process.argv[1],'utf8');eval(src.slice(src.lastIndexOf('::NODE_CODE')+11))" "%~f0"
set "result=%errorlevel%"
goto finish
:nogit
echo Git for Windows is missing. Install it and restart this script.
goto failed
:nonode
echo Install Node.js 24 and restart this script.
:failed
set "result=2"
:finish
echo Exit code %result%
popd
if /i not "%~1"=="--no-pause" pause
exit /b %result%
::NODE_CODE
const fs = require("node:fs");
const { spawnSync } = require("node:child_process");
const readline = require("node:readline/promises");

const ui = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});
function run(args, quiet = false) {
  const r = spawnSync("git", ["--no-pager", ...args], {
    stdio: quiet ? ["inherit", "pipe", "pipe"] : "inherit",
    encoding: "utf8",
  });
  if (r.error) throw r.error;
  return r;
}
function git(...args) {
  if (run(args).status !== 0)
    throw Error(
      "Git " + args[0] + " failed. Check the message above and retry.",
    );
}
function read(...args) {
  const r = run(args, true);
  return r.status === 0 ? r.stdout.trim() : null;
}
async function main() {
  const { name, version } = require("./package.json");
  if (name !== "keyremapper" || !/^\d+\.\d+\.\d+$/.test(version))
    throw Error("Check package.json");
  if (!fs.existsSync(".git")) git("init", "-b", "main");
  const branch = read("symbolic-ref", "--short", "HEAD");
  if (branch !== "main") throw Error("Run this from local main to avoid publishing the wrong branch.");
  for (const file of [
    "MERGE_HEAD",
    "CHERRY_PICK_HEAD",
    "REVERT_HEAD",
    "rebase-apply",
    "rebase-merge",
  ])
    if (fs.existsSync(read("rev-parse", "--git-path", file)))
      throw Error("Finish the current Git operation first.");
  if (
    read("credential-manager", "--version") !== null &&
    !read("config", "--get", "credential.helper")
  )
    git("config", "--local", "credential.helper", "manager");
  if (!read("remote", "get-url", "origin")) {
    const url = (
      await ui.question(
        "GitHub repository URL (https://github.com/owner/repo): ",
      )
    ).trim();
    if (!/^https:\/\/github\.com\/[\w-]+\/[\w.-]+\/?$/i.test(url))
      throw Error("Use a GitHub HTTPS repository URL without credentials.");
    git("remote", "add", "origin", url);
  }
  const remote = read("remote", "get-url", "--push", "origin");
  console.log(
    "Destination:",
    remote.replace(/(https?:\/\/)[^/]*@/i, "$1***@"),
    branch,
  );
  const paths = [
    ".gitignore",
    "Build-KeyRemapper.bat",
    "CMakeLists.txt",
    "Push-KeyRemapper.bat",
    "README.md",
    "apps/desktop/main/link.ts",
    "apps/desktop/main/main.ts",
    "apps/desktop/main/preload.ts",
    "apps/desktop/model.ts",
    "apps/desktop/renderer/app.tsx",
    "apps/desktop/renderer/appearance.tsx",
    "apps/desktop/renderer/palette.ts",
    "apps/desktop/renderer/assignment.tsx",
    "apps/desktop/renderer/controls.tsx",
    "apps/desktop/renderer/index.html",
    "apps/desktop/renderer/style.css",
    "apps/desktop/renderer/water.frag",
    "apps/desktop/renderer/water.jpg",
    "apps/desktop/renderer/water.tsx",
    "assets/icon-128.png",
    "assets/icon-16.png",
    "assets/icon-24.png",
    "assets/icon-256.png",
    "assets/icon-32.png",
    "assets/icon-48.png",
    "assets/icon-512.png",
    "assets/icon-64.png",
    "assets/icon.ico",
    "assets/icon.svg",
    "assets/light-128.png",
    "assets/light-16.png",
    "assets/light-24.png",
    "assets/light-256.png",
    "assets/light-32.png",
    "assets/light-48.png",
    "assets/light-512.png",
    "assets/light-64.png",
    "assets/light.svg",
    "docs/Architecture.md",
    "docs/Compatibility-Report.md",
    "docs/JSON-LICENSE.txt",
    "docs/MinGW-notices.txt",
    "docs/Test-Report.md",
    "electron-builder.yml",
    "installer/setup.nsi",
    "native/engine/core.hpp",
    "native/engine/main.cpp",
    "native/engine/protocol.hpp",
    "native/engine/windows.hpp",
    "native/icon.rc.in",
    "native/input-tester/main.cpp",
    "native/tests/core.cpp",
    "package-lock.json",
    "package.json",
    "scripts/brand.cjs",
    "scripts/bundle.mjs",
    "scripts/cross-pack.mjs",
    "scripts/release.mjs",
    "tests/fixture.cjs",
    "tests/liquid.cjs",
    "tests/logic.test.ts",
    "tests/storage.cjs",
    "tests/ui.cjs",
    "tests/windows.cjs",
    "tsconfig.json",
    "vite.config.mjs",
  ];
  const staged = read("diff", "--cached", "--name-only", "-z");
  if (
    staged === null ||
    staged.split("\0").some((f) => f && !paths.includes(f))
  )
    throw Error(
      "Unrelated staged files detected. Review git diff --cached first.",
    );
  const tracked = new Set(read("ls-files", "-z").split("\0"));
  const changed = paths.filter((f) => fs.existsSync(f) || tracked.has(f));
  // Installing the repair replaces the launcher after a failed first commit.
  const protectedPaths = staged
    .split("\0")
    .filter(
      (f) => f && f !== "Push-KeyRemapper.bat",
    );
  if (
    protectedPaths.length &&
    run(["diff", "--quiet", "--", ...protectedPaths]).status !== 0
  )
    throw Error(
      "Staged files also have newer edits. Review git diff and stage your intended edits first.",
    );
  git("add", "-A", "--", ...changed);
  const diff = run(["diff", "--cached", "--quiet"]).status;
  if (diff === 1) {
    git("diff", "--cached", "--stat");
    if (!read("config", "user.name") || !read("config", "user.email")) {
      console.log(
        "Missing Git identity. These details appear on commits. A GitHub noreply address works.",
      );
      for (const field of ["name", "email"])
        if (!read("config", "user." + field)) {
          const v = (await ui.question("Commit " + field + ": ")).trim();
          if (!v) throw Error("Commit identity required.");
          git("config", "--local", "user." + field, v);
        }
    }
    if (
      (
        await ui.question(
          "Commit these files as KeyRemapper v" + version + " and push to main? [y/N] ",
        )
      )
        .trim()
        .toLowerCase() !== "y"
    )
      throw Error("Cancelled. Changes remain staged for review.");
    git("commit", "-m", "KeyRemapper v" + version);
  } else if (diff !== 0) throw Error("Cannot inspect staged changes.");
  const dest = "refs/heads/main";
  const status = run(["ls-remote", "--exit-code", "--heads", "origin", dest]).status;
  if (status === 0) {
    git("fetch", "--no-tags", "origin", dest);
    const base = read("rev-parse", "--verify", "FETCH_HEAD");
    if (!base) throw Error("Cannot verify the fetched main commit.");
    const common = run(["merge-base", "HEAD", base], true);
    if (common.status === 1) {
      // ZIP exports have no .git history. Keep both roots and remote-only files.
      if (read("rev-parse", "--is-shallow-repository") !== "false")
        throw Error("Fetch full history before merging a shallow checkout.");
      if (read("status","--porcelain","--untracked-files=no") !== "")
        throw Error("Save outstanding tracked edits before merging.");
      const remoteFiles = read("ls-tree", "-r", "--name-only", "-z", base);
      if (remoteFiles === null) throw Error("Cannot check remote paths.");
      const overlap = remoteFiles.split("\0").filter(f => paths.includes(f) && fs.existsSync(f));
      if (overlap.length) {
        console.log("The ZIP has independent history. Shared project paths:", overlap.join(", "));
        if (!/^y(es)?$/i.test((await ui.question(
          "Keep local versions on those paths and preserve other main files and both histories? [y/N] "
        )).trim())) throw Error("Cancelled before merging. Local commit saved.");
      }
      const result = run(["merge", "--allow-unrelated-histories", "--no-ff",
        "--no-commit", "--no-overwrite-ignore", base]);
      if (result.status !== 0 && !read("rev-parse","--verify","MERGE_HEAD"))
        throw Error("Merge could not start. No push attempted.");
      try {
        const conflicts = read("diff","--name-only","--diff-filter=U","-z");
        if (conflicts === null || (result.status !== 0 && !conflicts) ||
            conflicts.split("\0").some(f => f && !overlap.includes(f)))
          throw Error("Unexpected merge conflict. No push attempted.");
        if (overlap.length)
          git("restore", "--source=HEAD", "--staged", "--worktree", "--", ...overlap);
        git("commit", "-m", "Merge existing main with KeyRemapper v" + version);
      } catch (e) {
        if (read("rev-parse","--verify","MERGE_HEAD")) git("merge","--abort");
        throw e;
      }
    } else if (common.status === 0) {
      if (run(["merge","--no-edit","--no-overwrite-ignore",base]).status !== 0) {
        if (read("rev-parse","--verify","MERGE_HEAD")) git("merge","--abort");
        throw Error("Conflicting edits on main. No push attempted.");
      }
    } else throw Error("Cannot determine shared history.");
  } else if (status !== 2)
    throw Error("Cannot access origin. Check GitHub sign-in and permissions.");
  git("push", "-u", "origin", "HEAD:" + dest);
  const tip = read("ls-remote", "--heads", "origin", dest);
  if (tip?.split("\t")[0] !== read("rev-parse", "HEAD"))
    throw Error(
      "Push returned success but the remote commit could not be verified.",
    );
  console.log(
    "Verified on origin/" +
      "main" +
      " at " +
      read("rev-parse", "--short", "HEAD"),
  );
}
main()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => ui.close());
