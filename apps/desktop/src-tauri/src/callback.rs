//! The page on this computer that a browser comes back to after a sign-in.
//!
//! Browsers differ in what they send here. Most open spare connections and leave them silent, some ask for an
//! icon, some try https first, and all of them show an error when a connection closes before they were done.

use std::{
    io::{ErrorKind, Read, Write},
    net::{Shutdown, TcpListener, TcpStream},
    sync::mpsc,
    thread,
    time::{Duration, Instant},
};

const PATIENCE: Duration = Duration::from_secs(5);
/// Far more than a browser sends, cookies of other programs on this computer included.
const LARGEST: usize = 256 * 1024;

#[derive(Debug, PartialEq)]
pub struct Answer {
    /// None when the player cancelled.
    pub code: Option<String>,
}

/// Waits for the browser for as long as it is wanted. Every connection gets its own thread, so a silent one holds up nothing.
pub fn wait(listener: &TcpListener, wanted: impl Fn() -> bool) -> Option<Answer> {
    listener.set_nonblocking(true).ok()?;
    let (found, answers) = mpsc::channel();
    while wanted() {
        match listener.accept() {
            Ok((stream, _)) => {
                let found = found.clone();
                thread::spawn(move || {
                    if let Some(answer) = receive(stream) {
                        let _ = found.send(answer);
                    }
                });
            }
            Err(e) if e.kind() == ErrorKind::WouldBlock => {
                if let Ok(answer) = answers.recv_timeout(Duration::from_millis(50)) {
                    return Some(answer);
                }
            }
            // One connection that failed says nothing about the next.
            Err(_) => thread::sleep(Duration::from_millis(50)),
        }
    }
    None
}

fn receive(mut stream: TcpStream) -> Option<Answer> {
    stream.set_nonblocking(false).ok()?;
    stream
        .set_read_timeout(Some(Duration::from_millis(500)))
        .ok()?;
    stream.set_write_timeout(Some(PATIENCE)).ok()?;
    let request = read_request(&mut stream)?;
    let answer = parse(request.lines().next()?);
    let (status, title, text) = match &answer {
        Some(Answer { code: Some(_) }) => (
            "200 OK",
            "You are signed in",
            "Go back to HARDPVP. You can close this page.",
        ),
        Some(Answer { code: None }) => (
            "200 OK",
            "Nothing was changed",
            "Go back to HARDPVP to try again. You can close this page.",
        ),
        None => ("404 Not Found", "Nothing here", ""),
    };
    let body = format!(
        "<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content=\"width=device-width\">\
         <title>HARDPVP</title><link rel=icon href=\"data:,\">\
         <body style=\"margin:0;height:100vh;display:grid;place-content:center;text-align:center;background:#000;\
         color:#fff;font:500 18px system-ui\"><h1 style=\"margin:0;font-size:32px\">{title}</h1><p>{text}</p>"
    );
    let _ = write!(
        stream,
        "HTTP/1.1 {status}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\n\
         Cache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nConnection: close\r\n\r\n{body}",
        body.len()
    );
    // Closing while the browser still sends would throw away the page it has not read yet.
    let _ = stream.shutdown(Shutdown::Write);
    thread::spawn(move || {
        let end = Instant::now() + PATIENCE;
        let mut rest = [0; 1024];
        while Instant::now() < end {
            match stream.read(&mut rest) {
                Ok(0) => break,
                Err(e) if !pausing(&e) => break,
                _ => {}
            }
        }
    });
    answer
}

/// Reads up to the empty line that ends a request.
fn read_request(stream: &mut TcpStream) -> Option<String> {
    let end = Instant::now() + PATIENCE;
    let (mut request, mut part) = (Vec::new(), [0; 4096]);
    while Instant::now() < end && request.len() < LARGEST {
        match stream.read(&mut part) {
            Ok(0) => return None,
            Ok(n) => {
                request.extend_from_slice(&part[..n]);
                // The first byte of https. Closing at once makes the browser fall back to http without a wait.
                if request[0] == 0x16 {
                    return None;
                }
                let new = request.len().saturating_sub(n + 3);
                if request[new..].windows(4).any(|w| w == b"\r\n\r\n") {
                    return Some(String::from_utf8_lossy(&request).into_owned());
                }
            }
            Err(e) if pausing(&e) => {}
            Err(_) => return None,
        }
    }
    None
}

fn pausing(e: &std::io::Error) -> bool {
    matches!(
        e.kind(),
        ErrorKind::WouldBlock | ErrorKind::TimedOut | ErrorKind::Interrupted
    )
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

#[cfg(test)]
mod tests {
    use super::*;
    use std::net::{Ipv4Addr, SocketAddr};

    fn waiting() -> (SocketAddr, thread::JoinHandle<Option<Answer>>) {
        let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, 0)).unwrap();
        let address = listener.local_addr().unwrap();
        let end = Instant::now() + Duration::from_secs(10);
        (
            address,
            thread::spawn(move || wait(&listener, || Instant::now() < end)),
        )
    }

    /// Fails when the connection is cut off, which is when a browser shows an error.
    fn ask(address: SocketAddr, request: &[u8]) -> String {
        let mut stream = TcpStream::connect(address).unwrap();
        stream.write_all(request).unwrap();
        let mut page = String::new();
        stream.read_to_string(&mut page).unwrap();
        page
    }

    fn code(answer: Option<Answer>) -> Option<String> {
        answer.unwrap().code
    }

    #[test]
    fn takes_only_the_sign_in_answer() {
        let taken = |line| parse(line).map(|a| a.code);
        assert_eq!(
            taken("GET /done?code=aB3-_x HTTP/1.1"),
            Some(Some("aB3-_x".into()))
        );
        assert_eq!(taken("GET /done?error=cancelled HTTP/1.1"), Some(None));
        assert_eq!(taken("GET /done?code=<script> HTTP/1.1"), Some(None));
        assert_eq!(taken("GET /favicon.ico HTTP/1.1"), None);
        assert_eq!(taken("POST /done?code=a HTTP/1.1"), None);
    }

    #[test]
    fn a_silent_connection_holds_up_nothing() {
        let (address, answer) = waiting();
        let _spare = [
            TcpStream::connect(address).unwrap(),
            TcpStream::connect(address).unwrap(),
        ];
        thread::sleep(Duration::from_millis(200));
        let asked = Instant::now();
        assert!(ask(address, b"GET /done?code=abc HTTP/1.1\r\n\r\n").contains("You are signed in"));
        assert_eq!(code(answer.join().unwrap()).as_deref(), Some("abc"));
        assert!(asked.elapsed() < Duration::from_secs(2));
    }

    #[test]
    fn a_large_request_still_gets_its_page() {
        let (address, answer) = waiting();
        let cookies = "a".repeat(60_000);
        let request = format!("GET /done?code=abc HTTP/1.1\r\nCookie: {cookies}\r\n\r\n");
        assert!(ask(address, request.as_bytes()).contains("You are signed in"));
        assert_eq!(code(answer.join().unwrap()).as_deref(), Some("abc"));
    }

    #[test]
    fn https_and_icons_are_turned_away_and_the_wait_goes_on() {
        let (address, answer) = waiting();
        let mut https = TcpStream::connect(address).unwrap();
        https.write_all(&[0x16, 3, 1, 0, 1]).unwrap();
        let asked = Instant::now();
        let _ = https.read(&mut [0; 8]);
        assert!(asked.elapsed() < Duration::from_secs(1));
        assert!(ask(address, b"GET /favicon.ico HTTP/1.1\r\n\r\n").starts_with("HTTP/1.1 404"));
        assert!(
            ask(address, b"GET /done?error=cancelled HTTP/1.1\r\n\r\n")
                .contains("Nothing was changed")
        );
        assert_eq!(code(answer.join().unwrap()), None);
    }

    #[test]
    fn stops_when_it_is_no_longer_wanted() {
        let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, 0)).unwrap();
        assert_eq!(wait(&listener, || false), None);
    }
}
