# KeyRemapper for Windows x64

This is a fresh accessibility app for one-handed play. The app includes an Electron editor, a separate C++ input engine and a native Windows event tester. It starts with remapping disabled. No driver, internet service, account or administrator permission is required for normal operation.

## Liquid Obsidian · 1.2.3

Exit the old copy through the tray before replacing it. This update keeps the existing profile format, settings location and saved activation modes. On the mapping screen, choose a row, click the large key to choose an output, then click **Save mapping**. Clicking the device illustration starts button detection. The picture shows standard button positions for illustration. Other HID interfaces can have different layouts.

**Hold and repeat.** Select a button in **Button Mapping**, choose a single letter as its output and set **Activation → Hold**. Turn on **Repeat while held** and click **Save mapping**. In a blank text box, hold the button past the keyboard delay. Letters should continue until release. Switch repeat off for games that only need the held state. Existing Press mappings still tap once. Single-key Hold mappings for supported typing and editing keys default to repeat.

**Block original input.** Mapped Mouse 4, Mouse 5 and middle click now block by default, including existing mappings. Turn the switch off and save to keep the original action. Right click, wheel directions and supported keyboard inputs can be blocked explicitly. Left click stays available. A blocked control is remapped on every mouse or keyboard with that same control while the assigned device is connected. Keep blocking off for device-specific behavior. Some raw device paths can still see the original action. Proprietary HID controls cannot be blocked here.

In **Settings → Appearance**, select one of eight color swatches or choose **Custom**, preview a shade, and click **Use color**. Cancel discards the preview. The selected color adapts to dark and light surfaces for legibility. High contrast keeps its own fixed colors. Choose **Liquid** for reactive water, **Still** for a frozen image or **Plain** for a flat background. Choose **Glass**, **Frosted** or **Solid** panels. **Reset colors & effects** restores mint, liquid water and glass without changing scale, theme, reduced motion or mappings. These settings apply across profiles and are included in full backups.

The dark theme has a mint water effect that follows the pointer inside the window. It pauses when the editor is hidden or loses focus. **Settings → Reduce motion** freezes the background. **High contrast** removes the texture entirely. Increase **Interface scale** for larger targets. **Emergency stop** stays in the bottom bar.

## First use

1. Install the per-user release or extract the entire portable ZIP into its own folder. Open KeyRemapper.exe. The unsigned build has been cross-compiled. Windows installation, real device behavior and games still need a Windows test.
2. Select your mouse in Devices. In Accessibility, choose **Set button** for Emergency stop. Pick a spare control you can easily reach. Keep the primary click free while setting up.
3. In Button Mapping, click **Detect button**, then tap a different spare control within 10 seconds. This may select the mouse’s keyboard or consumer interface. This is expected. No need to guess a button number.
4. Click the large output key and choose **W**. Select **Hold** and **Save mapping**. Repeat with a second button and **Space**. Use Hold on both for the simultaneous test.
5. Turn on remapping. In Diagnostics, hold both buttons and release only Space. W should stay highlighted until its own button is released. Check **Emergency stop** while W is down. It should turn remapping off and clear all highlights.
6. Use **Open input tester** in Diagnostics. Start capture inside the tester, keep it focused and try the same controls. Check the tagged Windows messages. The Raw Input counts are a separate observation. If a button already produces a key through its own software, both that key and the additional output can reach Windows.
7. For movement without continuous pressure, change W to Toggle. The same mode latches Shift, Ctrl or Alt. Tap again to release. Use **Release all** to clear held outputs without turning off the engine.

Choose an empty starter in Game Profiles, set the primary mouse for that profile, then return to the profile to apply its suggested buttons. Starters require verified listings for mouse 4, mouse 5 and middle click. Otherwise use Detect button to assign your own. Link a game executable, then turn on Automatic switching. Manual selection turns it off. General desktop is the initial default. The current manual profile is the fallback.

A layer output with Hold temporarily changes layers. Press selects a layer until the next switch. Map a return button on the destination layer. Assign Radial menu to an input and set its six clockwise entries in Accessibility. The floating window can be hidden by exclusive fullscreen. Press and Release produce short taps. Hold is preferable when a game samples keys once per frame.

## Safety and storage

Close normally hides to the tray. Choose Exit in the tray to stop. Disable that setting to quit on close. Startup is opt-in. The portable ZIP needs no installation but shares Windows account storage with the installed copy. Exit one copy before opening another.

Profiles and settings are in %LOCALAPPDATA%\KeyRemapper\profiles.json. The previous good save is previous.json. Corrupt originals are kept with a damaged suffix. Settings can back up or restore all profiles. Restore pauses input and keeps the local startup preference. Imported single profiles get a fresh ID and no game association. Cross-profile actions require their destination IDs to exist. Do not share backups publicly since they contain device paths and executable names.

Capture is opt-in, limited to 24 recent trace entries in memory and cleared on stop. Leave Diagnostics or minimize the window to end it. Export before stopping. Reports exclude paths, device serials and typed text. Mapped key positions may still be sensitive. Avoid entering passwords during button detection or diagnostic testing.

Review [compatibility](docs/Compatibility-Report.md), [test evidence](docs/Test-Report.md) and [implementation notes](docs/Architecture.md). The [original Figma reference](https://www.figma.com/design/qWiT2zVQlbB0vTw1UVZtCD/KeyRemapper?node-id=1-8) covers the beta 1 design. The 1.2.3 screen captures are under outputs/Screenshots in the source archive.

## Building

Use Windows 10/11 x64 with Visual Studio 2022 Desktop development with C++, Windows SDK, CMake 3.24+, Node 24 x64 and npm. Run Build-KeyRemapper.bat from an interactive Windows desktop. CMake verifies pinned archive hashes for GoogleTest and nlohmann/json. npm ci uses package-lock.json. Network access is needed for first-time build dependencies. The build runs CTest, Vitest, TypeScript, Vite, Playwright Electron tests and a Windows-only engine pipe smoke test before electron-builder creates the NSIS installer and ZIP. Build logs are the evidence for that machine. The included test report describes the Linux cross-build only.

For development after building, run npm run build followed by npx electron . from this folder. The engine is located in build/bin for development and resources/native in packages. npm run ui exercises a test-only device fixture. Run node tests/liquid.cjs with WebGL available to verify the water effect and window lifecycle. tests/windows.cjs starts a real Windows engine with empty bindings. tests/storage.cjs verifies the real Electron storage path under isolated Linux test data.

Run Push-KeyRemapper.bat in the source folder with Node.js 24 and Git for Windows installed. It remembers origin, requests missing commit details locally and shows the files before committing. Type y to confirm. The only push destination is origin/main. For an independent ZIP history it asks before keeping local copies of shared paths in a merge commit. Remote-only files and earlier commits remain intact. Conflicting edits in related histories stop the push. It verifies the remote commit and leaves the result visible. Update the path list in Push-KeyRemapper.bat when adding new project files.

No redistribution license is chosen for the original application code. Bundled dependencies retain their own licenses.
