# KeyRemapper 1.2.3 · Liquid Obsidian test report

31 December 2026 · Linux x64 build host · Windows x64 target

**Release status** — Cross-compiled on Linux for Windows x64. No Windows host, physical mouse, game or real text box receiving Windows SendInput was available. The native tests use a recording output sink and simulated timestamps. They validate event ordering and ownership. Windows hook suppression, actual typing speed and game behavior need the checks below.

## Hold and blocking regression

Previously a Hold emitted a single key-down followed by key-up on release. A text box could receive just one letter. The new tests assert an initial down, repeated downs after the configured delay without a burst on a late tick, and a single final up. They also cover cancellation on stop, disconnect, profile or layer switch, shared output, Ctrl shortcut guard, repeat failure and opt-out. The routing tests cover disabled, inactive layer, emergency, duplicate device and unsupported controls. Older profiles and malformed block and repeat fields are covered. The editor test changes both switches, saves, switches buttons, checks persistence and confirms left click stays unblocked. Toggle hides the repeat control.

## Appearance

Vitest covers defaults for older settings, malformed preference values, and contrast against selected reference surfaces for all presets plus sample custom colors. This is not a full accessibility audit. Electron tests exercise presets, custom input, reset, panel and background choices, and saved color after restart. Playwright supplies a color value directly to the control. Regression checks sample the computed Iris colors of the title bar, status indicator, sidebar, panels, profile selector, mapping editor and footer. The save button uses a gradient, checked separately.

## Automated evidence

| Check | Result | Scope |
|---|---|---|
| CMake Release / GoogleTest 1.16 | 31 passed | Real C++ mapping core with a fake output sink on Linux. Includes hold, toggle, sticky Shift, overlapping W and Space, same-output ownership, layer and profile changes, disconnect, duplicate presses, synthetic event rejection, reverse shortcut release, timing, wheel, emergency stop and output failure retry. Includes JSON profile, version and size validation. |
| Vitest | 19 passed | Storage versions, round-trip, duplicate rules, invalid shortcuts and destinations, extended keys and selected text contrast combinations across themes. |
| TypeScript and renderer bundle | Passed | Type checking, Vite 7 and esbuild. Vite ignored library-level use-client directives in the client bundle. |
| Playwright / Electron 45.8.3 | Passed | Real renderer, sandboxed preload and isolated test main process with fixture devices. Covered onboarding, selection, detection flow, create/edit/delete, keyboard picker, profiles, layer, timing, theme, reduced motion, disconnect/reconnect states and emergency control. |
| Production Electron main process | Passed on Linux | Production app and radial window loaded. Windows engine correctly unavailable. Real renderer-to-main IPC rejected an invalid configuration. Profile save, Hold mode and disabled repeat and blocking preferences survived restart. A corrupt file was preserved and the recovered backup survived another restart. |
| WebGL appearance | Passed | Electron with SwiftShader on Linux. Read the actual shader uniforms following pointer moves and a click. Confirmed the reduced-motion preference stopped rendering and restoring the preference restarted it. Disabled Playwright focus emulation to check actual Electron hide and show. Confirmed that the canvas stopped and resumed. |
| Windows builds | Built for 1.2.3 | MinGW-w64 GCC 14 x64, CMake 3.31 Release with static C++ runtime. Engine and tester are PE32+ x86-64. The engine imports Windows system DLLs. MSVC was unavailable. |
| Packages | Matched | Electron-builder 26.18 produced the Windows app directory. A local NSIS 3.11 x64 script built the per-user installer and ZIP compression produced the portable archive. Both unsigned packages contain the same 76 application files, compared byte for byte against the build directory. The archive inspector reported BadCmd=13 in its NSIS subtype description and extracted all payloads successfully. Installer execution remains unverified. |

Playwright ran on a Linux virtual display with the Electron test runner’s Linux sandbox flags. Shipped windows request context isolation, sandboxed preload and no Node integration. The production package contains no test fixture. Screenshots come from the test window. Its sample device names, mappings and connection state are illustrative.

The inspected default window was 1240 × 810. Additional checks used 960 × 650, 800 × 600, 1280 × 720 and 1600 × 900 with 125% interface zoom. Also checked the animated editor at 960 × 650 and 1540 × 920, and high contrast at 800 × 600 with 150% scaling. The compact navigation was adjusted to keep Emergency stop visible. A regression check measured its bottom edge and horizontal page overflow. Actual Windows DPI, screen-reader support, monitor changes, hand fatigue and usability with the intended player remain untested.

## Performance samples

| Measurement | Observed value | What it covers |
|---|---|---|
| Core throughput | 834,626 simulated transitions/s | 250,000 down/up pairs in a Linux Release GoogleTest run using a recording fake output. |
| Average core time | 1,198 ns per transition | Same run. Excludes hardware delay, OS messages, SendInput and game processing. |
| Electron idle | 1.48% CPU, 491 MiB | Two-second sample using app.getAppMetrics in the Linux UI fixture with --disable-gpu. |
| Electron editing | 14.22% CPU, 590 MiB | Sample during mapping edits and keyboard selection in the same fixture. |

The CPU samples include test overhead and other build and test processes were active on this host. Memory sums working sets and may count shared pages more than once. The GPU-disabled figures cannot estimate Windows GPU cost. The separate animation run used software WebGL. The first software-rendered screenshot run exceeded the 7.5-second limit. A second run timed out waiting for a shader position under concurrent build load. The Linux software-rendering test passed after increasing its timeout to 35 seconds without changing the assertions.

Windows CPU and memory, frame rate on a hardware GPU, HID throughput, end-to-end latency and hidden-tray overhead were not measured.

## Required Windows acceptance run

1. Build-KeyRemapper.bat includes tests/windows.cjs to launch the real child process, negotiate the named pipe, load empty profiles, list interfaces, enable, change layers, disable and verify exit. That test could not run here. Verify reconnect in the packaged application as well.
2. Launch each distribution separately on a standard Windows account. Check installer, shortcuts, settings, close-to-tray, explicit exit, uninstall, optional sign-in and the packaged native paths.
3. Identify the actual mouse, companion interfaces and extra buttons. Verify Hold W and Hold Space together, shared output, sticky Shift, toggle, temporary layers, radial selection and safe physical emergency stop. Test native Win32 observation in the supplied tester. Stop if an output remains held.
4. In a blank text box, hold Mouse 4 mapped to W for two seconds with both switches on. Confirm letters repeat after the typing delay and stop on release. Disable repeat, save and confirm one letter with W still held in Diagnostics. In the native tester start capture and hold the same button with repeat on. Expect one down, additional repeats, one up and zero untagged side actions. Repeat with blocking off to check the original action returns. Raw packet counts may differ from normal messages. Repeat on the intended keyboard interface if applicable.
5. Check device unplug/reconnect, profile and foreground changes, lock/unlock, sleep, renderer restart, pipe loss and output failure. Confirm that no action stays latched through the transition.
6. Check each intended game using allowed accessibility settings. Record what worked in that title separately from the tester. No game, physical mouse, virtual controller or Windows named-pipe exchange was exercised on this host.
