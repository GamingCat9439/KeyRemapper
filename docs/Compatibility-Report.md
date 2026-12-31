# KeyRemapper compatibility report

Windows x64 1.2.3 · 31 December 2026

The release contains real Windows input code. No physical Windows device or game was available for acceptance testing. The original software was excluded when the project was restarted, so no previous game failure has a verified cause.

Version 1.2.3 adds native input blocking and keyboard repeat. The optional WebGL effect falls back to a static image when unavailable. The image is bundled locally. Only movement inside the editor changes the water. Use Settings to switch on Reduce motion or choose High contrast.

## Finding a failure

| Stage | What to check | Interpretation and next step |
|---|---|---|
| Physical connection | Look in Devices for the mouse and companion interfaces. | Check the connection and reconnect. If the device path changes, select it again and rebind. |
| Button interpretation | Use Detect button, then tap one spare control. | Mouse buttons 1–5 and wheel directions use Raw Input flags. Additional keys can arrive from a companion keyboard or a descriptor-defined HID button. The app cannot interpret arbitrary vendor data. Use the manufacturer’s documented accessibility settings if nothing arrives. |
| Mapping | In Diagnostics start capture, press the button, and inspect the physical and resolved entries. | Confirm exact device, profile, layer, timing and engine state. Unmapped keyboard activity is intentionally omitted. Try Hold first. |
| Output | Inspect sent down, sent up or SendInput failed, then check held outputs. | A successful call means Windows accepted the submission. A short tap can occur between a game’s input samples. Try Hold and check the native tester. |
| Windows permissions | A failure may show a numeric error or zero. | Windows may block input to an application at a higher integrity level. An error code alone cannot establish that cause. Keep normal user permissions. |
| Game behavior | Compare tagged Windows messages in the tester with the game’s response. | Games can read raw devices, controller state or a different input path. Game acceptance is always unknown to KeyRemapper. Prefer in-game rebinding, built-in accessibility features or supported adaptive hardware if synthetic events are ignored. |

## Boundaries

- **Block original input** uses Windows low-level hooks for middle click and side buttons by default. Right click, wheel directions, common typing and editing keys, Enter and F1–F12 are opt-in. The primary click, modifiers and raw HID controls have no blocking switch. Remapping must be on. Hooks cannot identify a device, so blocking also remaps the matching input on other mice or keyboards while the assigned interface is connected. Keep it off to use device-specific Raw Input.
- An emergency control or multiple bindings for the same control on one layer take priority over blocking. In those cases, or when hook installation fails, check the warning in the editor. During detection the original input can pass through. Some games may still see the physical event. Interfaces that report the same mechanical switch separately can produce extra actions. Bind just one interface.
- **Repeat while held** adds key-downs to eligible single-key Hold mappings after the Windows typing delay. Use a blank text box to test a letter. With repeat turned off the key remains down until release. Press sends one tap. Neither repeated text nor a successful SendInput result proves a game recognized the hold.
- The keyboard picker shows common US physical key positions, modifiers, navigation and keypad keys. Other layouts or Num Lock can affect interpretation. Pause, E1 sequences, vendor macros and analog HID value fields are unsupported. Wheels produce one action per direction packet. Relative movement is one 12-unit step.
- Device identity uses the Raw Input path. USB reconnects on another port, firmware changes and Bluetooth re-pairing can change it. VID, PID, usage and container ID are diagnostic metadata when available. They do not prove a device is trusted.
- A windowed radial menu can be obscured by exclusive fullscreen or mouse capture. It sends a one-shot action only. Keyboard/mouse output is independent of controllers. The reviewed ViGEmBus repository is archived. No maintained, signed virtual-controller distribution was verified for inclusion. No drivers, XInput emulation, anti-cheat overrides, process injection or game-specific modifications are included.
- The native tester counts foreground Win32 messages and Raw Input packets separately. A device can produce normal Raw Input without the generated output appearing as a new raw packet. The tester never certifies a particular game.
- Emergency stop releases generated ownership. Windows may block releases too. Return to the regular desktop and use Release all if needed. No user-mode app can guarantee recovery from arbitrary forced termination.

## References

[Mouse hook](https://learn.microsoft.com/en-us/windows/win32/winmsg/lowlevelmouseproc) · [Keyboard hook](https://learn.microsoft.com/en-us/windows/win32/winmsg/lowlevelkeyboardproc) · [System keyboard preferences](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-systemparametersinfow) · [Microsoft Raw Input registration](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-registerrawinputdevices) · [Raw mouse flags](https://learn.microsoft.com/en-us/windows/win32/api/winuser/ns-winuser-rawmouse) · [RAWINPUTDEVICE flags](https://learn.microsoft.com/en-us/windows/win32/api/winuser/ns-winuser-rawinputdevice) · [HID button usages](https://learn.microsoft.com/en-us/windows-hardware/drivers/ddi/hidpi/nf-hidpi-hidp_getusages) · [Keyboard flags](https://learn.microsoft.com/en-us/windows/win32/api/winuser/ns-winuser-keybdinput) · [SendInput and integrity restrictions](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-sendinput) · [Named pipe security](https://learn.microsoft.com/en-us/windows/win32/ipc/named-pipe-security-and-access-rights) · [ViGEmBus archive](https://github.com/nefarius/ViGEmBus) · [Electron security](https://www.electronjs.org/docs/latest/tutorial/security)
