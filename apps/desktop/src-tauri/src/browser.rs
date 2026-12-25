//! Opening links, and catching the browser when it comes back from a sign-in.

use crate::{Result, callback};
use serde::Serialize;
use std::{
    net::{Ipv4Addr, TcpListener},
    sync::{
        Arc,
        atomic::{AtomicU32, Ordering},
    },
    thread,
    time::{Duration, Instant},
};
use tauri::{AppHandle, Emitter, Manager, State};

const GIVE_UP: Duration = Duration::from_secs(10 * 60);

/// Counts sign-ins, so starting a new one ends the wait of the one before.
#[derive(Default)]
pub struct Waiting(Arc<AtomicU32>);

#[derive(Clone, Serialize)]
struct Answer {
    code: Option<String>,
}

#[tauri::command]
pub fn browser_wait(app: AppHandle, waiting: State<'_, Waiting>) -> Result<u16> {
    let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, 0)).map_err(|e| e.to_string())?;
    let port = listener.local_addr().map_err(|e| e.to_string())?.port();
    let counter = waiting.0.clone();
    let turn = counter.fetch_add(1, Ordering::SeqCst) + 1;
    thread::spawn(move || {
        let started = Instant::now();
        let wanted = || counter.load(Ordering::SeqCst) == turn && started.elapsed() < GIVE_UP;
        let Some(answer) = callback::wait(&listener, wanted) else {
            return;
        };
        let _ = app.emit("browser-answer", Answer { code: answer.code });
        if let Some(window) = app.get_webview_window("launcher") {
            let _ = window.unminimize();
            let _ = window.set_focus();
        }
    });
    Ok(port)
}

/// Says what stands between this computer and the backend, because the window only learns that a request failed.
#[tauri::command(async)]
pub fn why_offline(url: String) -> &'static str {
    let agent: ureq::Agent = ureq::Agent::config_builder()
        .timeout_global(Some(Duration::from_secs(8)))
        .user_agent("hardpvp-app")
        .build()
        .into();
    match agent.get(&url).call() {
        Ok(_) | Err(ureq::Error::StatusCode(_)) => "answers",
        Err(e) => reason(&e),
    }
}

fn reason(error: &ureq::Error) -> &'static str {
    use ureq::Error;
    match error {
        Error::HostNotFound => "address",
        Error::Timeout(_) => "slow",
        Error::Tls(_) | Error::Rustls(_) => "secure",
        // A name nobody knows and a refused certificate arrive as failed input or output.
        Error::Io(e) => match e.kind() {
            std::io::ErrorKind::TimedOut => "slow",
            std::io::ErrorKind::InvalidData => "secure",
            // Winsock numbers its failed lookups; other systems only describe them.
            _ if matches!(e.raw_os_error(), Some(11001..=11004))
                || e.to_string().contains("lookup") =>
            {
                "address"
            }
            _ => "blocked",
        },
        _ => "blocked",
    }
}

#[tauri::command]
pub fn open_url(url: String) -> Result<()> {
    // The address can come from the server's settings, so only links are opened, never programs or files.
    if !["https://", "roblox://"]
        .iter()
        .any(|start| url.starts_with(start))
    {
        return Err("That link cannot be opened.".into());
    }
    open(&url)
}

#[cfg(windows)]
fn open(url: &str) -> Result<()> {
    use windows::{
        Win32::UI::{Shell::ShellExecuteW, WindowsAndMessaging::SW_SHOWNORMAL},
        core::{HSTRING, w},
    };
    // SAFETY: all strings are valid and live until the call returns.
    let result = unsafe {
        ShellExecuteW(
            None,
            w!("open"),
            &HSTRING::from(url),
            None,
            None,
            SW_SHOWNORMAL,
        )
    };
    // Values above 32 mean success.
    if result.0 as usize > 32 {
        Ok(())
    } else {
        Err("Windows could not open the link.".into())
    }
}

#[cfg(not(windows))]
fn open(url: &str) -> Result<()> {
    std::process::Command::new("xdg-open")
        .arg(url)
        .spawn()
        .map(|_| ())
        .map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn says_why_nothing_answers() {
        let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, 0)).unwrap();
        let closed = format!("http://{}", listener.local_addr().unwrap());
        drop(listener);
        assert_eq!(why_offline(closed), "blocked");
        assert_eq!(why_offline("http://nowhere.invalid".into()), "address");

        let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, 0)).unwrap();
        let port = listener.local_addr().unwrap().port();
        thread::spawn(move || callback::wait(&listener, || true));
        // Any answer counts, also one that says there is no such page.
        assert_eq!(
            why_offline(format!("http://127.0.0.1:{port}/health")),
            "answers"
        );

        let io = |e| reason(&ureq::Error::Io(e));
        assert_eq!(io(std::io::Error::from_raw_os_error(11001)), "address");
        assert_eq!(io(std::io::ErrorKind::InvalidData.into()), "secure");
    }

    #[test]
    fn opens_links_and_nothing_else() {
        for bad in [
            "C:\\Windows\\System32\\calc.exe",
            "file:///c:/x",
            "http://x",
            "ms-settings:",
        ] {
            assert!(open_url(bad.into()).is_err());
        }
    }
}
