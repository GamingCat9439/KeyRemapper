# KeyRemapper

**KeyRemapper** is a native Windows desktop application that lets you remap keyboard keys system-wide or for specific applications.

You can create mappings such as:

* `1 → W`
* `Caps Lock → Ctrl`
* `F1 → Ctrl + Shift + S`

Mappings can either apply **globally** or only when a specific `.exe` application is running in the foreground.

KeyRemapper continues working even when its window is hidden or another application is active.

---

## Installation

1. Download the latest **KeyRemapper `.exe` installer**.
2. Run the installer.
3. Follow the installation instructions.
4. Launch **KeyRemapper** from the Start Menu or Desktop shortcut.

After installation, no additional software is required.

You **do not need**:

* Node.js
* Python
* Visual Studio
* A web browser
* A development server

Everything required to run KeyRemapper is included with the application.

---

## System Requirements

KeyRemapper requires:

* **Windows 10 or Windows 11**
* A **64-bit Windows installation**
* A standard Windows user account

An internet connection is not required for normal use after installation.

---

## Using KeyRemapper

### Creating a Key Remap

Open KeyRemapper and create a new profile.

Choose the key you want to remap and select the output key or key combination.

For example:

```text
1 → W
```

When enabled, pressing `1` will produce `W`.

You can also use combinations such as:

```text
F1 → Ctrl + Shift + S
```

---

## Global and Application-Specific Profiles

Profiles can be configured in two ways.

### Global

A global profile applies regardless of which application currently has focus.

Example:

```text
Caps Lock → Ctrl
```

This will work across Windows and your applications.

### Application-Specific

An application profile only activates when a specific `.exe` is in the foreground.

For example:

```text
Game.exe
1 → W
```

The mapping will only be active while `Game.exe` is the active application.

This allows different keyboard layouts for different games and programs.

---

## System-Wide Remapping

KeyRemapper uses a Windows keyboard hook, allowing remapping to continue working outside of the KeyRemapper window.

This means your mappings can remain active while:

* Playing games
* Using other desktop applications
* Browsing the web
* The KeyRemapper window is hidden

---

## System Tray

Closing the KeyRemapper window does not necessarily stop the application.

Depending on your settings, closing the window can minimize KeyRemapper to the **Windows system tray** while keyboard remapping continues running in the background.

Use the tray icon to reopen the application or exit KeyRemapper completely.

---

## Profiles

KeyRemapper supports multiple profiles, allowing you to keep different key configurations for different purposes.

For example:

```text
Gaming
1 → W
Caps Lock → Ctrl

Minecraft
Q → E
F1 → Ctrl + Shift + S

General
Caps Lock → Ctrl
```

You can enable, disable, edit, and organize your profiles from the application.

---

## Troubleshooting

### KeyRemapper is not remapping my keys

Check that:

1. The profile is enabled.
2. The individual key mapping is enabled.
3. The correct application `.exe` is selected for application-specific profiles.
4. KeyRemapper is still running in the system tray.

### An application-specific profile is not activating

Make sure the profile targets the correct `.exe` file.

For example:

```text
minecraft.exe
```

must match the actual executable used by the application.

### Remapping stops after restarting Windows

Check the **launch on startup** option in KeyRemapper's settings.

When enabled, KeyRemapper can start automatically with Windows.

---

## Uninstalling

KeyRemapper can be removed normally through Windows.

Open:

**Settings → Apps → Installed apps**

Find **KeyRemapper** and select **Uninstall**.

The installer also creates a standard Windows uninstaller.

---

## License

Copyright © GamingCat9439.
