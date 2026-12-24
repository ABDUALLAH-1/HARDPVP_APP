//! Watches for the Roblox window, keeps the overlay on top of it, and listens for our two keys.
//! It only looks at window positions and process names, the way any taskbar does.

use crate::Result;
use serde::Serialize;
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, State, WebviewWindow};

#[derive(Clone, Copy, Default, PartialEq, Serialize)]
pub struct GameState {
    running: bool,
    focused: bool,
}

/// What the interface asked for. The watcher thread reads it on every turn.
#[derive(Clone, Default)]
struct Wishes {
    menu: Option<u32>,
    talk: Option<u32>,
    interactive: bool,
}

pub struct Watcher {
    state: Arc<Mutex<GameState>>,
    wishes: Arc<Mutex<Wishes>>,
}

impl Watcher {
    pub fn start(app: AppHandle, overlay: WebviewWindow) -> Result<Self> {
        let watcher = Self {
            state: Arc::default(),
            wishes: Arc::default(),
        };
        platform::watch(app, overlay, watcher.state.clone(), watcher.wishes.clone())?;
        Ok(watcher)
    }
}

#[tauri::command]
pub fn game_state(watcher: State<'_, Watcher>) -> GameState {
    *watcher.state.lock().unwrap()
}

#[tauri::command]
pub fn set_keys(watcher: State<'_, Watcher>, menu: String, talk: String) {
    let mut wishes = watcher.wishes.lock().unwrap();
    wishes.menu = key_code(&menu);
    wishes.talk = key_code(&talk);
}

#[tauri::command]
pub fn set_interactive(watcher: State<'_, Watcher>, interactive: bool) {
    watcher.wishes.lock().unwrap().interactive = interactive;
}

/// Turns a key's name from the settings page into its Windows key code.
fn key_code(name: &str) -> Option<u32> {
    if let Some(number) = name.strip_prefix('F').and_then(|n| n.parse::<u32>().ok()) {
        return (1..=12).contains(&number).then_some(0x6F + number);
    }
    if let &[letter @ (b'A'..=b'Z' | b'0'..=b'9')] = name.as_bytes() {
        return Some(u32::from(letter));
    }
    Some(match name {
        "Tab" => 0x09,
        "Shift" => 0x10,
        "Ctrl" => 0x11,
        "Alt" => 0x12,
        "CapsLock" => 0x14,
        "Space" => 0x20,
        "PageUp" => 0x21,
        "PageDown" => 0x22,
        "End" => 0x23,
        "Home" => 0x24,
        "Insert" => 0x2D,
        "Delete" => 0x2E,
        "`" => 0xC0,
        _ => return None,
    })
}

#[cfg(windows)]
mod platform {
    use super::{GameState, Wishes};
    use crate::Result;
    use std::{
        sync::{Arc, Mutex},
        thread,
        time::{Duration, Instant},
    };
    use tauri::{AppHandle, Emitter, WebviewWindow};
    use windows::{
        Win32::{
            Foundation::{CloseHandle, HWND, LPARAM, POINT, RECT},
            Graphics::Gdi::ClientToScreen,
            System::Threading::{
                OpenProcess, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION,
                QueryFullProcessImageNameW,
            },
            UI::{
                Input::KeyboardAndMouse::{
                    GetAsyncKeyState, INPUT, INPUT_MOUSE, MOD_NOREPEAT, RegisterHotKey, SendInput,
                    UnregisterHotKey,
                },
                WindowsAndMessaging::{
                    EnumWindows, GWL_EXSTYLE, GetClientRect, GetForegroundWindow,
                    GetWindowLongPtrW, GetWindowThreadProcessId, HWND_TOPMOST, IsIconic, IsWindow,
                    IsWindowVisible, MSG, PM_REMOVE, PeekMessageW, SWP_NOACTIVATE,
                    SetForegroundWindow, SetWindowLongPtrW, SetWindowPos, WM_HOTKEY,
                    WS_EX_APPWINDOW, WS_EX_TOOLWINDOW,
                },
            },
        },
        core::{BOOL, PWSTR},
    };

    /// The normal player and the one from the Microsoft Store.
    const GAMES: [&str; 2] = ["robloxplayerbeta.exe", "windows10universal.exe"];
    const TURN: Duration = Duration::from_millis(15);
    const PLACE_EVERY: Duration = Duration::from_millis(90);
    const SEARCH_EVERY: Duration = Duration::from_millis(1_000);
    const HOTKEY: i32 = 1;
    /// Off every screen. The overlay is parked instead of hidden, so its voice and timers keep running.
    const PARKED: i32 = -32_000;

    pub fn watch(
        app: AppHandle,
        overlay: WebviewWindow,
        state: Arc<Mutex<GameState>>,
        wishes: Arc<Mutex<Wishes>>,
    ) -> Result<()> {
        // Window handles are plain numbers that may be used from any thread, but the type is not marked so.
        let handle = overlay.hwnd().map_err(|e| e.to_string())?.0 as isize;
        thread::Builder::new()
            .name("game-watcher".into())
            .spawn(move || Loop::new(app, overlay, HWND(handle as _), state, wishes).run())
            .map(|_| ())
            .map_err(|e| e.to_string())
    }

    struct Loop {
        app: AppHandle,
        window: WebviewWindow,
        overlay: HWND,
        state: Arc<Mutex<GameState>>,
        wishes: Arc<Mutex<Wishes>>,
        game: Option<HWND>,
        /// The menu key we last asked Windows for, and whether we got it.
        wanted: Option<u32>,
        registered: bool,
        menu_down: bool,
        talking: bool,
        interactive: bool,
        area: Option<(i32, i32, i32, i32)>,
    }

    impl Loop {
        fn new(
            app: AppHandle,
            window: WebviewWindow,
            overlay: HWND,
            state: Arc<Mutex<GameState>>,
            wishes: Arc<Mutex<Wishes>>,
        ) -> Self {
            Self {
                app,
                window,
                overlay,
                state,
                wishes,
                game: None,
                wanted: None,
                registered: false,
                menu_down: false,
                talking: false,
                interactive: false,
                area: Some((0, 0, 0, 0)),
            }
        }

        fn run(mut self) {
            self.place(None);
            self.style(false);
            // Shown through Tauri, which would otherwise hide the window again with its next change of style.
            // By now it is off screen and cannot take the focus.
            let _ = self.window.show();
            self.keep_out_of_taskbar();
            let (mut searched, mut placed) = (None::<Instant>, None::<Instant>);
            let due = |last: Option<Instant>, every| last.is_none_or(|at| at.elapsed() >= every);
            loop {
                if due(searched, SEARCH_EVERY) {
                    self.game = find_game();
                    searched = Some(Instant::now());
                }
                let wishes = self.wishes.lock().unwrap().clone();
                if due(placed, PLACE_EVERY) || wishes.interactive != self.interactive {
                    self.follow(&wishes);
                    placed = Some(Instant::now());
                }
                self.listen(&wishes);
                thread::sleep(TURN);
            }
        }

        fn focused(&self) -> bool {
            // SAFETY: takes no arguments and cannot fail.
            let front = unsafe { GetForegroundWindow() };
            !front.is_invalid() && (front == self.overlay || Some(front) == self.game)
        }

        fn follow(&mut self, wishes: &Wishes) {
            // SAFETY: only asks whether the handle is still a window.
            if self
                .game
                .is_some_and(|game| !unsafe { IsWindow(Some(game)) }.as_bool())
            {
                self.game = None;
            }
            let area = self.game.and_then(client_area);
            let focused = area.is_some() && self.focused();
            self.place(area.filter(|_| focused));
            self.report(GameState {
                running: self.game.is_some(),
                focused,
            });

            let interactive = wishes.interactive && focused;
            if interactive != self.interactive {
                self.interactive = interactive;
                self.style(interactive);
                if interactive {
                    // The window has to accept focus before it can be given any.
                    thread::sleep(TURN);
                    bring_forward(self.overlay);
                } else if let Some(game) = self.game {
                    // SAFETY: plain calls on window handles. A failure leaves the focus where it is.
                    unsafe {
                        if GetForegroundWindow() == self.overlay {
                            let _ = SetForegroundWindow(game);
                        }
                    }
                }
            }
        }

        fn report(&self, now: GameState) {
            let mut state = self.state.lock().unwrap();
            if *state != now {
                *state = now;
                let _ = self.app.emit("game", now);
            }
        }

        fn place(&mut self, area: Option<(i32, i32, i32, i32)>) {
            if area == self.area {
                return;
            }
            self.area = area;
            let (x, y, w, h) = area.unwrap_or((PARKED, PARKED, 1280, 720));
            // SAFETY: moves our own window.
            unsafe {
                let _ = SetWindowPos(self.overlay, Some(HWND_TOPMOST), x, y, w, h, SWP_NOACTIVATE);
            }
        }

        /// While not interactive, clicks fall through to the game and the overlay cannot take the focus.
        fn style(&self, interactive: bool) {
            let _ = self.window.set_ignore_cursor_events(!interactive);
            let _ = self.window.set_focusable(interactive);
            self.keep_out_of_taskbar();
        }

        /// Every change made through Tauri rewrites the window's style, so this has to follow each of them.
        fn keep_out_of_taskbar(&self) {
            let handle = self.overlay.0 as isize;
            let _ = self.window.run_on_main_thread(move || {
                let window = HWND(handle as _);
                // SAFETY: changes the style of our own window, from the thread that owns it.
                unsafe {
                    let style = GetWindowLongPtrW(window, GWL_EXSTYLE);
                    let style =
                        (style | WS_EX_TOOLWINDOW.0 as isize) & !(WS_EX_APPWINDOW.0 as isize);
                    SetWindowLongPtrW(window, GWL_EXSTYLE, style);
                }
            });
            let _ = self.window.set_skip_taskbar(true);
        }

        fn listen(&mut self, wishes: &Wishes) {
            let active = self.focused() && self.game.is_some();
            // The key belongs to us only while the game is in front, so it still works everywhere else.
            let wanted = wishes.menu.filter(|_| active);
            if wanted != self.wanted {
                self.wanted = wanted;
                // SAFETY: hotkeys without a window belong to this thread, which also reads their messages.
                unsafe {
                    if std::mem::take(&mut self.registered) {
                        let _ = UnregisterHotKey(None, HOTKEY);
                    }
                    if let Some(key) = wanted {
                        self.registered = RegisterHotKey(None, HOTKEY, MOD_NOREPEAT, key).is_ok();
                    }
                }
            }
            // Another program may already own the key. Watching it works just as well, only the game sees it too.
            let menu_down = !self.registered && wanted.is_some_and(is_down);
            if menu_down && !self.menu_down {
                let _ = self.app.emit("menu-key", ());
            }
            self.menu_down = menu_down;
            let mut message = MSG::default();
            // SAFETY: reads messages of this thread into a local.
            while unsafe { PeekMessageW(&mut message, None, 0, 0, PM_REMOVE) }.as_bool() {
                if message.message == WM_HOTKEY {
                    let _ = self.app.emit("menu-key", ());
                }
            }
            let down = active && wishes.talk.is_some_and(is_down);
            if down != self.talking {
                self.talking = down;
                let _ = self.app.emit("talk-key", down);
            }
        }
    }

    fn is_down(key: u32) -> bool {
        // SAFETY: reads the state of one key.
        unsafe { GetAsyncKeyState(key as i32) < 0 }
    }

    fn bring_forward(window: HWND) {
        // SAFETY: plain calls on our own window and an empty input event.
        unsafe {
            if SetForegroundWindow(window).as_bool() && GetForegroundWindow() == window {
                return;
            }
            // Windows only lets the program that handled the last input come forward. An empty event is enough.
            let nothing = INPUT {
                r#type: INPUT_MOUSE,
                ..Default::default()
            };
            SendInput(&[nothing], size_of::<INPUT>() as i32);
            let _ = SetForegroundWindow(window);
        }
    }

    fn client_area(window: HWND) -> Option<(i32, i32, i32, i32)> {
        let (mut size, mut corner) = (RECT::default(), POINT::default());
        // SAFETY: fills two locals about an existing window.
        unsafe {
            if IsIconic(window).as_bool() {
                return None;
            }
            GetClientRect(window, &mut size).ok()?;
            ClientToScreen(window, &mut corner).ok().ok()?;
        }
        (size.right >= 320 && size.bottom >= 240).then_some((
            corner.x,
            corner.y,
            size.right,
            size.bottom,
        ))
    }

    fn find_game() -> Option<HWND> {
        unsafe extern "system" fn check(window: HWND, found: LPARAM) -> BOOL {
            // SAFETY: `found` points at the local in `find_game`, which outlives the enumeration.
            unsafe {
                if IsWindowVisible(window).as_bool()
                    && client_area_or_minimised(window)
                    && is_game(window)
                {
                    *(found.0 as *mut Option<HWND>) = Some(window);
                    return BOOL(0);
                }
            }
            BOOL(1)
        }
        let mut found: Option<HWND> = None;
        // SAFETY: the callback only runs during this call. Stopping early is reported as an error.
        let _ = unsafe { EnumWindows(Some(check), LPARAM(&raw mut found as isize)) };
        found
    }

    /// Skips tiny helper windows, but keeps the game while it is minimised.
    fn client_area_or_minimised(window: HWND) -> bool {
        // SAFETY: only asks about the window.
        unsafe { IsIconic(window) }.as_bool() || client_area(window).is_some()
    }

    fn is_game(window: HWND) -> bool {
        let mut process = 0;
        let mut buffer = [0u16; 512];
        let mut length = buffer.len() as u32;
        // SAFETY: asks for the program's file name only. The handle is closed right after.
        unsafe {
            GetWindowThreadProcessId(window, Some(&mut process));
            let Ok(handle) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, process) else {
                return false;
            };
            let named = QueryFullProcessImageNameW(
                handle,
                PROCESS_NAME_WIN32,
                PWSTR(buffer.as_mut_ptr()),
                &mut length,
            );
            let _ = CloseHandle(handle);
            if named.is_err() {
                return false;
            }
        }
        let path = String::from_utf16_lossy(&buffer[..length as usize]).to_lowercase();
        let name = path.rsplit('\\').next().unwrap_or_default();
        GAMES.contains(&name) || stands_in_for_game(name)
    }

    /// The build check runs without Roblox, so it names another program to follow.
    fn stands_in_for_game(name: &str) -> bool {
        cfg!(feature = "check")
            && std::env::var("HARDPVP_CHECK_GAME").is_ok_and(|game| game.eq_ignore_ascii_case(name))
    }
}

#[cfg(not(windows))]
mod platform {
    use super::{GameState, Wishes};
    use crate::Result;
    use std::sync::{Arc, Mutex};
    use tauri::{AppHandle, WebviewWindow};

    /// The overlay needs Windows. Elsewhere the app builds for development but never sees a game.
    pub fn watch(
        _: AppHandle,
        _: WebviewWindow,
        _: Arc<Mutex<GameState>>,
        _: Arc<Mutex<Wishes>>,
    ) -> Result<()> {
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::key_code;

    #[test]
    fn knows_the_keys_the_settings_page_offers() {
        assert_eq!(key_code("F1"), Some(0x70));
        assert_eq!(key_code("F12"), Some(0x7B));
        assert_eq!(key_code("V"), Some(0x56));
        assert_eq!(key_code("7"), Some(0x37));
        assert_eq!(key_code("F"), Some(0x46));
        assert_eq!(key_code("CapsLock"), Some(0x14));
        for unknown in ["", "F13", "F0", "é", "Escape"] {
            assert_eq!(key_code(unknown), None, "{unknown}");
        }
    }
}
