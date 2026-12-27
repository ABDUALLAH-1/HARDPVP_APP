# The setup installs without asking

Players were put off by the usual Windows setup with its Next buttons. The setup is now one small window without buttons: it installs for the current Windows account, makes the shortcuts and opens the app. The app updates itself without any window.

Tauri makes the setup with its own NSIS template. We considered:

- **Our own template**: full freedom, but a copy of 700 lines that has to follow every version of Tauri.
- **Another tool, or an installer written by us**: a second thing to build, and one Windows trusts even less.
- **Tauri's hooks** (chosen): `apps/desktop/src-tauri/installer/hooks.nsh` uses the setup's own passive mode and restyles its one page.

Consequences:

- Nobody is asked for a folder. `/D=` on the command line still sets one.
- The hooks lean on names inside Tauri's template and NSIS. `tools/check-setup.ps1` runs the real setup in the Windows check, so an update of Tauri that breaks them is seen there.
- The blue SmartScreen warning has nothing to do with this. Only a paid certificate removes it.
