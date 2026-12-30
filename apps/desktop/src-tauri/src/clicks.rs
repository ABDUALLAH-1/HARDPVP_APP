//! Notices clicks that no hand can make, whatever makes them. It asks Windows for the left button only while the game is
//! in front and the backend wants it, and keeps nothing but the times of the last few clicks. Raw input is a copy that
//! Windows gives to any program: it slows no click down and touches neither the game nor its input. See docs/adr/0025.

use crate::game::Watcher;
use serde::Serialize;
use std::sync::{
    Arc, Mutex,
    atomic::{AtomicBool, Ordering},
};
use tauri::State;

/// Clicks judged together. A magazine is emptied in fewer, so a short pause does not end a run.
const RUN: usize = 25;
const PAUSE_MS: f64 = 1_000.0;
/// One odd run can be luck. This many of them within `FORGET_MS` are not.
const RUNS: usize = 3;
const FORGET_MS: f64 = 180_000.0;
/// Slower than this, a practised hand can keep time almost like a machine.
const STEADY_RATE: f64 = 7.0;
const INSTANT_RATE: f64 = 8.0;
const FAST_RATE: f64 = 16.0;

#[derive(Clone, Copy)]
struct Click {
    at: f64,
    held: f64,
    /// It came from no mouse. Programs do that, but so do touchpads, so it proves nothing alone.
    deviceless: bool,
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Clicking {
    clicks: usize,
    per_second: u32,
    /// Made by a program, and not by a mouse that repeats clicks itself.
    software: bool,
}

#[derive(Default)]
struct Rhythm {
    run: Vec<Click>,
    odd: Vec<(f64, Clicking)>,
}

impl Rhythm {
    fn add(&mut self, click: Click) -> Option<Clicking> {
        if self.run.last().is_some_and(|l| click.at - l.at > PAUSE_MS) {
            self.run.clear();
        }
        self.run.push(click);
        if self.run.len() < RUN {
            return None;
        }
        let run = std::mem::take(&mut self.run);
        self.odd.retain(|(at, _)| click.at - at < FORGET_MS);
        self.odd.push((click.at, judge(&run)?));
        if self.odd.len() < RUNS {
            return None;
        }
        let odd = std::mem::take(&mut self.odd);
        Some(Clicking {
            clicks: RUN * odd.len(),
            per_second: odd.iter().map(|(_, o)| o.per_second).max()?,
            software: odd.iter().all(|(_, o)| o.software),
        })
    }
}

/// What gives a machine away: the same pause every time, a button that is let go the moment it is pressed, or a speed
/// no finger has on a touchpad.
fn judge(run: &[Click]) -> Option<Clicking> {
    let mut gaps: Vec<f64> = run.windows(2).map(|w| w[1].at - w[0].at).collect();
    let rate = gaps.len() as f64 * 1_000.0 / gaps.iter().sum::<f64>().max(1.0);
    gaps.sort_by(f64::total_cmp);
    let middle = gaps[gaps.len() / 2];
    let near = (middle * 0.025).max(2.0);
    let same = gaps.iter().filter(|g| (*g - middle).abs() <= near).count();
    let software = run.iter().all(|c| c.deviceless);
    let instant = run.iter().filter(|c| c.held <= 3.0).count();
    let steady = rate >= STEADY_RATE && same + 1 >= gaps.len();
    let program =
        software && (rate >= FAST_RATE || rate >= INSTANT_RATE && instant * 5 >= run.len() * 4);
    (steady || program).then_some(Clicking {
        clicks: run.len(),
        per_second: rate.round() as u32,
        software,
    })
}

#[derive(Default)]
pub struct Clicks {
    wanted: Arc<AtomicBool>,
    started: AtomicBool,
    found: Arc<Mutex<Vec<Clicking>>>,
}

/// Turns the watch on or off, and gives what it noticed since the last call.
#[tauri::command]
pub fn watch_clicks(
    clicks: State<'_, Clicks>,
    watcher: State<'_, Watcher>,
    on: bool,
) -> crate::Result<Vec<Clicking>> {
    clicks.wanted.store(on, Ordering::Relaxed);
    if on && !clicks.started.swap(true, Ordering::Relaxed) {
        let (wanted, focused) = (clicks.wanted.clone(), watcher.focus());
        let found = clicks.found.clone();
        platform::listen(
            move || wanted.load(Ordering::Relaxed) && focused(),
            move |clicking| {
                let mut found = found.lock().unwrap();
                if found.len() < 10 {
                    found.push(clicking);
                }
            },
        )?;
    }
    Ok(std::mem::take(&mut *clicks.found.lock().unwrap()))
}

#[cfg(windows)]
mod platform {
    use super::{Click, Clicking, Rhythm};
    use std::{thread, time::Instant};
    use windows::{
        Win32::{
            Foundation::{HWND, LPARAM},
            UI::{
                Input::{
                    GetRawInputData, HRAWINPUT, RAWINPUT, RAWINPUTDEVICE, RAWINPUTHEADER,
                    RID_INPUT, RIDEV_INPUTSINK, RIDEV_REMOVE, RIM_TYPEMOUSE,
                    RegisterRawInputDevices,
                },
                WindowsAndMessaging::{
                    CreateWindowExW, DispatchMessageW, GetMessageW, HWND_MESSAGE, MSG,
                    RI_MOUSE_LEFT_BUTTON_DOWN, RI_MOUSE_LEFT_BUTTON_UP, SetTimer, WINDOW_EX_STYLE,
                    WINDOW_STYLE, WM_INPUT, WM_TIMER,
                },
            },
        },
        core::w,
    };

    const LOOK_EVERY_MS: u32 = 500;

    pub fn listen(
        wanted: impl Fn() -> bool + Send + 'static,
        found: impl Fn(Clicking) + Send + 'static,
    ) -> crate::Result<()> {
        thread::Builder::new()
            .name("clicks".into())
            .spawn(move || run(&wanted, &found))
            .map(|_| ())
            .map_err(|e| e.to_string())
    }

    fn run(wanted: &dyn Fn() -> bool, found: &dyn Fn(Clicking)) {
        // SAFETY: a window without a surface, which belongs to this thread and lives as long as it.
        let window = unsafe {
            CreateWindowExW(
                WINDOW_EX_STYLE(0),
                w!("STATIC"),
                None,
                WINDOW_STYLE(0),
                0,
                0,
                0,
                0,
                Some(HWND_MESSAGE),
                None,
                None,
                None,
            )
        };
        let Ok(window) = window else { return };
        let begin = Instant::now();
        let mut on = false;
        let mut rhythm = Rhythm::default();
        let mut down: Option<(f64, bool)> = None;
        let mut message = MSG::default();
        // SAFETY: a timer of our own window, and messages of this thread read into a local.
        unsafe {
            SetTimer(Some(window), 1, LOOK_EVERY_MS, None);
            while GetMessageW(&mut message, None, 0, 0).as_bool() {
                match message.message {
                    WM_TIMER => {
                        let want = wanted();
                        if want != on && register(window, want) {
                            on = want;
                            down = None;
                            rhythm.run.clear();
                        }
                    }
                    WM_INPUT => {
                        let now = begin.elapsed().as_secs_f64() * 1_000.0;
                        if let Some((buttons, deviceless)) = buttons(message.lParam) {
                            if buttons & RI_MOUSE_LEFT_BUTTON_DOWN != 0 {
                                down = Some((now, deviceless));
                            }
                            if buttons & RI_MOUSE_LEFT_BUTTON_UP != 0
                                && let Some((at, deviceless)) = down.take()
                                && let Some(clicking) = rhythm.add(Click {
                                    at,
                                    held: now - at,
                                    deviceless,
                                })
                            {
                                found(clicking);
                            }
                        }
                    }
                    _ => {}
                }
                DispatchMessageW(&message);
            }
        }
    }

    fn register(window: HWND, on: bool) -> bool {
        let mouse = RAWINPUTDEVICE {
            usUsagePage: 1,
            usUsage: 2,
            dwFlags: if on { RIDEV_INPUTSINK } else { RIDEV_REMOVE },
            hwndTarget: if on { window } else { HWND::default() },
        };
        // SAFETY: one device, described by a local.
        unsafe { RegisterRawInputDevices(&[mouse], size_of::<RAWINPUTDEVICE>() as u32) }.is_ok()
    }

    /// The buttons that changed, and whether no mouse stands behind it.
    fn buttons(handle: LPARAM) -> Option<(u32, bool)> {
        let mut input = RAWINPUT::default();
        let mut size = size_of::<RAWINPUT>() as u32;
        // SAFETY: `size` is the size of `input`, and the union is read as what its header says it is.
        unsafe {
            let read = GetRawInputData(
                HRAWINPUT(handle.0 as _),
                RID_INPUT,
                Some((&raw mut input).cast()),
                &mut size,
                size_of::<RAWINPUTHEADER>() as u32,
            );
            if read == u32::MAX || input.header.dwType != RIM_TYPEMOUSE.0 {
                return None;
            }
            let flags = u32::from(input.data.mouse.Anonymous.Anonymous.usButtonFlags);
            Some((flags, input.header.hDevice.is_invalid()))
        }
    }
}

#[cfg(not(windows))]
mod platform {
    pub fn listen(
        _: impl Fn() -> bool + Send + 'static,
        _: impl Fn(super::Clicking) + Send + 'static,
    ) -> crate::Result<()> {
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Numbers from 0 to 1 that are the same in every run.
    struct Dice(u64);
    impl Dice {
        fn roll(&mut self) -> f64 {
            self.0 = self
                .0
                .wrapping_mul(6_364_136_223_846_793_005)
                .wrapping_add(1_442_695_040_888_963_407);
            (self.0 >> 33) as f64 / (1u64 << 31) as f64
        }
        /// Around 0, two out of three times closer than 1.
        fn normal(&mut self) -> f64 {
            (0..12).map(|_| self.roll()).sum::<f64>() - 6.0
        }
    }

    fn found(
        count: usize,
        deviceless: bool,
        mut next: impl FnMut() -> (f64, f64),
    ) -> Vec<Clicking> {
        let (mut rhythm, mut at) = (Rhythm::default(), 0.0);
        (0..count)
            .filter_map(|_| {
                let (gap, held) = next();
                at += gap;
                rhythm.add(Click {
                    at,
                    held,
                    deviceless,
                })
            })
            .collect()
    }

    #[test]
    fn notices_a_steady_machine_of_any_kind() {
        let mut dice = Dice(1);
        let mut jitter = move |gap: f64| (gap + dice.roll() - 0.5, 20.0);
        let mouse = found(75, false, || jitter(100.0));
        assert_eq!(
            mouse,
            [Clicking {
                clicks: 75,
                per_second: 10,
                software: false
            }]
        );
        assert!(found(75, true, || jitter(60.0))[0].software);
        assert_eq!(found(74, true, || jitter(60.0)), []);
    }

    #[test]
    fn notices_programs_that_vary_their_pauses() {
        let mut dice = Dice(2);
        assert_eq!(
            found(75, true, || (70.0 + dice.roll() * 60.0, 0.4)).len(),
            1
        );
        assert_eq!(
            found(75, true, || (20.0 + dice.roll() * 30.0, 12.0)).len(),
            1
        );
    }

    #[test]
    fn leaves_hands_alone() {
        let mut dice = Dice(3);
        // From slow to faster than nearly anybody, on mice that report 1000 and 125 times a second.
        for rate in [3.0, 5.0, 7.0, 9.0, 12.0, 15.0, 20.0] {
            for step in [1.0, 8.0] {
                for spread in [0.08, 0.15] {
                    let gap = 1_000.0 / rate;
                    let hand = || {
                        let gap = gap * (1.0 + spread * dice.normal());
                        ((gap / step).round().max(1.0) * step, 45.0)
                    };
                    assert_eq!(found(40_000, false, hand), [], "{rate} {step} {spread}");
                }
            }
        }
        // Tapping on a touchpad, which has no device and lets go at once.
        let tap = || (190.0 * (1.0 + 0.12 * dice.normal()), 1.0);
        assert_eq!(found(40_000, true, tap), []);
        // Shooting at the same pace as a machine, but never for long.
        let mut i = 0;
        let bursts = || {
            i += 1;
            (if i % 20 == 0 { 2_500.0 } else { 100.0 }, 40.0)
        };
        assert_eq!(found(2_000, false, bursts), []);
    }

    /// Windows itself says that these clicks came from no mouse. They land on whatever is under the mouse.
    #[cfg(windows)]
    #[test]
    fn windows_tells_made_clicks_apart() {
        use std::{sync::mpsc, thread, time::Duration};
        use windows::Win32::UI::Input::KeyboardAndMouse::{
            INPUT, INPUT_0, INPUT_MOUSE, MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_LEFTUP, MOUSEINPUT,
            SendInput,
        };
        let (send, receive) = mpsc::channel();
        platform::listen(|| true, move |clicking| send.send(clicking).unwrap()).unwrap();
        thread::sleep(Duration::from_millis(1_500));
        for _ in 0..90 {
            for flag in [MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_LEFTUP] {
                let mouse = MOUSEINPUT {
                    dwFlags: flag,
                    ..Default::default()
                };
                let input = INPUT {
                    r#type: INPUT_MOUSE,
                    Anonymous: INPUT_0 { mi: mouse },
                };
                // SAFETY: one event, described by a local.
                unsafe { SendInput(&[input], size_of::<INPUT>() as i32) };
            }
            thread::sleep(Duration::from_millis(50));
        }
        let clicking = receive
            .recv_timeout(Duration::from_secs(5))
            .expect("nothing was noticed");
        assert!(clicking.software && clicking.clicks == 75, "{clicking:?}");
    }
}
