//! Opening links, and catching the browser when it comes back from a sign-in.

use crate::Result;
use serde::Serialize;
use std::{
    io::{BufRead, BufReader, ErrorKind, Write},
    net::{Ipv4Addr, TcpListener, TcpStream},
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
    listener.set_nonblocking(true).map_err(|e| e.to_string())?;
    let port = listener.local_addr().map_err(|e| e.to_string())?.port();
    let counter = waiting.0.clone();
    let turn = counter.fetch_add(1, Ordering::SeqCst) + 1;
    thread::spawn(move || {
        let started = Instant::now();
        while counter.load(Ordering::SeqCst) == turn && started.elapsed() < GIVE_UP {
            match listener.accept() {
                Ok((stream, _)) => {
                    let Some(answer) = receive(stream) else {
                        continue;
                    };
                    let _ = app.emit("browser-answer", answer);
                    if let Some(window) = app.get_webview_window("launcher") {
                        let _ = window.unminimize();
                        let _ = window.set_focus();
                    }
                    return;
                }
                Err(e) if e.kind() == ErrorKind::WouldBlock => {
                    thread::sleep(Duration::from_millis(120))
                }
                Err(_) => break,
            }
        }
    });
    Ok(port)
}

/// Reads one request. Browsers also ask for things like icons, which are not the answer.
fn receive(mut stream: TcpStream) -> Option<Answer> {
    stream.set_nonblocking(false).ok()?;
    stream.set_read_timeout(Some(Duration::from_secs(3))).ok()?;
    let mut line = String::new();
    BufReader::new(stream.try_clone().ok()?)
        .read_line(&mut line)
        .ok()?;
    let answer = parse(&line);
    let (status, text) = match &answer {
        Some(Answer { code: Some(_) }) => ("200 OK", "You are signed in. Go back to HARDPVP."),
        Some(Answer { code: None }) => ("200 OK", "Nothing was changed. You can close this page."),
        None => ("404 Not Found", ""),
    };
    let body = format!(
        "<!doctype html><meta charset=utf-8><title>HARDPVP</title>\
         <body style=\"margin:0;height:100vh;display:grid;place-items:center;background:#000;color:#fff;\
         font:600 24px system-ui\"><p>{text}</p>"
    );
    let _ = write!(
        stream,
        "HTTP/1.1 {status}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
        body.len()
    );
    answer
}

fn parse(request_line: &str) -> Option<Answer> {
    let target = request_line.strip_prefix("GET ")?.split(' ').next()?;
    let query = target.strip_prefix("/done?")?;
    let code = query
        .split('&')
        .find_map(|pair| pair.strip_prefix("code="))
        // Codes are base64url, so there is nothing to decode and nothing else to accept.
        .filter(|code| {
            !code.is_empty()
                && code
                    .bytes()
                    .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
        })
        .map(str::to_owned);
    Some(Answer { code })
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
    fn takes_only_the_sign_in_answer() {
        assert_eq!(
            parse("GET /done?code=aB3-_x HTTP/1.1")
                .unwrap()
                .code
                .as_deref(),
            Some("aB3-_x")
        );
        assert!(
            parse("GET /done?error=cancelled HTTP/1.1")
                .unwrap()
                .code
                .is_none()
        );
        assert!(
            parse("GET /done?code=<script> HTTP/1.1")
                .unwrap()
                .code
                .is_none()
        );
        assert!(parse("GET /favicon.ico HTTP/1.1").is_none());
        assert!(parse("POST /done?code=a HTTP/1.1").is_none());
    }

    #[test]
    fn answers_a_real_request() {
        let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, 0)).unwrap();
        let address = listener.local_addr().unwrap();
        let client = thread::spawn(move || {
            let mut stream = TcpStream::connect(address).unwrap();
            stream
                .write_all(b"GET /done?code=abc HTTP/1.1\r\nHost: x\r\n\r\n")
                .unwrap();
            let mut answer = String::new();
            let _ = std::io::Read::read_to_string(&mut stream, &mut answer);
            answer
        });
        assert_eq!(
            receive(listener.accept().unwrap().0)
                .unwrap()
                .code
                .as_deref(),
            Some("abc")
        );
        assert!(client.join().unwrap().contains("You are signed in"));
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
