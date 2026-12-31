# Runtime design

The Electron main process owns disk configuration, startup, tray and windows. It checks sender, main frame, command allowlist, argument bounds and a strict Zod configuration schema. The sandboxed preload exposes only a typed call and a state subscription. The renderer cannot choose executable commands or arbitrary read and write paths. Windows and dialog IPC stay in main. CSP restricts scripts to the local bundle. Inline styling supports motion and radial button coordinates.

The water renderer uses window-local pointer coordinates, a single full-screen WebGL triangle, a fragment shader and a static image fallback. It samples no native input stream. Rendering is capped at 1050 × 720, with a shorter draw interval during interaction. Blur, visibility loss, reduced motion and high contrast stop the frame loop. The app uses Electron’s native window controls overlay. The radial window keeps its independent frameless layout.

The child runs a hidden top-level Win32 window on its input thread. WM_INPUT uses GetRawInputData, skips movement-only packets, and tags generated events to avoid feeding them back. Devices are registered for background notifications. Enumeration and descriptor inspection run on a worker. Device removal, suspend, lock, profile changes, layer changes and normal shutdown clear held output ownership. Keyboard positions use Set 1 make codes with 256 added to represent an E0 prefix. M1 through M5 are the five Raw Input mouse flags. HID names encode usage page, usage, link collection and report ID. Analog vendor data is never guessed.

Rules match exactly one device path, input and layer. Duplicate mappings are rejected. The emergency input takes precedence. Output ownership is reference counted, with reverse-order chord release. Short-press filtering delays the initial action. Debounce only rejects a new down. Long press is a single tap after the threshold. Only pending timers request WM_TIMER. Output failures disable the engine and preserve unresolved releases for retry. A parent-process wait and pipe loss request shutdown. An arbitrary crash, blocked key-up, forced termination or hardware fault can still leave incorrect OS state.

## Local wire protocol

The engine creates a random named pipe, rejects remote clients, restricts the ACL to the current account and checks the caller PID against the parent. A dedicated thread reads four-byte little-endian lengths, with a 1 MiB maximum, and UTF-8 JSON. Message version 1 starts with hello. Unknown versions and commands fail closed. Requests carry v, id, op and object data. Replies carry v, id and either data or error. Changed status is emitted as v, event and data. A 160 ms health request samples state, so very brief pressed states may be visible only in the trace. There is no network listener. Parsing and serialization are off the physical input path. Calls time out and reconnect by restarting the engine with outputs disabled.

Supported operations include hello, engine.getStatus, engine.enable, engine.disable, engine.releaseAll, profiles.sync, devices.list, devices.startDetection, devices.stopDetection, diagnostics.startCapture, diagnostics.stopCapture, layer.set and menu.select. Device capabilities are returned with the list. The frontend edits profiles and mappings through one validated configuration transaction. The engine accepts a complete profile snapshot and owns live activation, layer and held state. The IPC names are internal to this app.

Storage version 2 uses atomic sibling writes. The version 1 migration fills missing known defaults, then validates the complete result. Unknown schemas are rejected. This fresh project has no importer for any unrelated predecessor.

## Build variants

The delivered binaries used CMake Release with a MinGW-w64 POSIX x64 toolchain on Linux. For a similar cross-build pass CMAKE_SYSTEM_NAME=Windows, the x64 C++ and resource compilers and BUILD_TESTING=OFF to a dedicated CMake build directory. Copy its two executables to build/bin. Configure a separate native CMake directory with BUILD_TESTING=ON and run CTest there.

For packaging run npm ci, npm run build and electron-builder --win dir --x64 with the Electron Windows distribution, win.signAndEditExecutable=false and afterPack=./scripts/brand.cjs. The hook installs the custom icon and version resource. With NSIS 3.11 on PATH, run node scripts/cross-pack.mjs, archive the contents of outputs/win-unpacked at the ZIP root, then run node scripts/release.mjs. The standard Windows batch path uses electron-builder’s native Windows packaging instead. File hashes vary with toolchain, timestamps and compression.

The project intentionally contains no real hardware simulation in the shipping path. The Playwright fixture, generated test model and native fake output are excluded from packages.
