//! Shows what the Player does on their Discord profile, through the Discord that runs on this computer.
//! Discord listens on a local pipe. No account, key or internet request of ours is involved.

use crate::Result;
use serde::Deserialize;
use serde_json::{Value, json};
use std::{
    io::{Error, ErrorKind, Read, Write},
    sync::mpsc::{Receiver, RecvTimeoutError, Sender, channel},
    thread,
    time::{Duration, Instant},
};

/// Discord takes about five changes in twenty seconds and drops the rest.
const BETWEEN: Duration = Duration::from_secs(4);
/// Tells it again now and then, in case Discord was started or restarted in the meantime.
const AGAIN: Duration = Duration::from_secs(20);

#[derive(Clone, Deserialize)]
struct Button {
    label: String,
    url: String,
}

/// Mirrors `Activity` in platform.ts.
#[derive(Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Activity {
    details: String,
    state: String,
    start: i64,
    image: String,
    image_text: String,
    buttons: Vec<Button>,
}

struct Wish {
    app: String,
    activity: Option<Activity>,
}

/// The thread that talks to Discord. It always works on the newest wish only.
pub struct Profile(Sender<Wish>);

impl Profile {
    pub fn start() -> Self {
        let (sender, wishes) = channel();
        thread::spawn(move || keep(&wishes));
        Self(sender)
    }
}

#[tauri::command]
pub fn set_activity(
    profile: tauri::State<Profile>,
    app: String,
    activity: Option<Activity>,
) -> Result<()> {
    if app.is_empty() || !app.bytes().all(|b| b.is_ascii_digit()) {
        return Err("that is not a Discord application".into());
    }
    profile
        .0
        .send(Wish { app, activity })
        .map_err(|e| e.to_string())
}

fn keep(wishes: &Receiver<Wish>) {
    let mut line: Option<(String, Pipe)> = None;
    let Ok(mut wish) = wishes.recv() else { return };
    loop {
        let told = Instant::now();
        if line.as_ref().is_some_and(|(app, _)| *app != wish.app) {
            line = None;
        }
        if line.is_none() && wish.activity.is_some() {
            line = connect(&wish.app).ok().map(|pipe| (wish.app.clone(), pipe));
        }
        if let Some((_, pipe)) = &mut line
            && tell(pipe, wish.activity.as_ref()).is_err()
        {
            line = None;
        }
        if wish.activity.is_none() {
            // Hanging up takes the activity away too.
            line = None;
            match wishes.recv() {
                Ok(next) => wish = next,
                Err(_) => return,
            }
        } else {
            match wishes.recv_timeout(AGAIN) {
                Ok(next) => wish = next,
                Err(RecvTimeoutError::Timeout) => {}
                Err(RecvTimeoutError::Disconnected) => return,
            }
        }
        thread::sleep(BETWEEN.saturating_sub(told.elapsed()));
        while let Ok(next) = wishes.try_recv() {
            wish = next;
        }
    }
}

#[cfg(windows)]
type Pipe = std::fs::File;
#[cfg(windows)]
fn open(n: u8) -> std::io::Result<Pipe> {
    std::fs::OpenOptions::new()
        .read(true)
        .write(true)
        .open(format!(r"\\.\pipe\discord-ipc-{n}"))
}
/// Other systems only build this for development.
#[cfg(not(windows))]
type Pipe = std::os::unix::net::UnixStream;
#[cfg(not(windows))]
fn open(n: u8) -> std::io::Result<Pipe> {
    let folder = std::env::var("XDG_RUNTIME_DIR").unwrap_or_else(|_| "/tmp".into());
    Pipe::connect(format!("{folder}/discord-ipc-{n}"))
}

const HELLO: u32 = 0;
const FRAME: u32 = 1;
const CLOSE: u32 = 2;
const PING: u32 = 3;
const PONG: u32 = 4;

fn connect(app: &str) -> std::io::Result<Pipe> {
    let mut last = Error::from(ErrorKind::NotFound);
    // Each Discord that runs (stable, beta, a second one) takes the next number.
    for n in 0..10 {
        let greeted = open(n).and_then(|mut pipe| {
            write(&mut pipe, HELLO, &json!({ "v": 1, "client_id": app }))?;
            read(&mut pipe)?;
            Ok(pipe)
        });
        match greeted {
            Ok(pipe) => return Ok(pipe),
            Err(e) => last = e,
        }
    }
    Err(last)
}

fn tell(pipe: &mut Pipe, activity: Option<&Activity>) -> std::io::Result<()> {
    let activity = activity.map(|a| {
        let buttons: Vec<Value> = a
            .buttons
            .iter()
            .map(|b| json!({ "label": b.label, "url": b.url }))
            .collect();
        json!({
            "details": a.details,
            "state": a.state,
            "timestamps": { "start": a.start },
            "assets": { "large_image": a.image, "large_text": a.image_text },
            "buttons": buttons,
        })
    });
    let message = json!({
        "cmd": "SET_ACTIVITY",
        "nonce": "activity",
        "args": { "pid": std::process::id(), "activity": activity },
    });
    write(pipe, FRAME, &message)?;
    read(pipe)
}

fn write(pipe: &mut Pipe, kind: u32, message: &Value) -> std::io::Result<()> {
    let body = message.to_string();
    let mut bytes = Vec::with_capacity(8 + body.len());
    bytes.extend(kind.to_le_bytes());
    bytes.extend((body.len() as u32).to_le_bytes());
    bytes.extend(body.as_bytes());
    pipe.write_all(&bytes)
}

/// Waits for the answer. What it says does not matter, only that Discord is still there.
fn read(pipe: &mut Pipe) -> std::io::Result<()> {
    loop {
        let mut head = [0; 8];
        pipe.read_exact(&mut head)?;
        let kind = u32::from_le_bytes([head[0], head[1], head[2], head[3]]);
        let size = u32::from_le_bytes([head[4], head[5], head[6], head[7]]);
        if size > 1 << 20 {
            return Err(ErrorKind::InvalidData.into());
        }
        let mut body = vec![0; size as usize];
        pipe.read_exact(&mut body)?;
        match kind {
            CLOSE => return Err(ErrorKind::ConnectionAborted.into()),
            PING => write(
                pipe,
                PONG,
                &serde_json::from_slice(&body).unwrap_or(Value::Null),
            )?,
            _ => return Ok(()),
        }
    }
}
