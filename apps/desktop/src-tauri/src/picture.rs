//! Saves a picture that the app made into the Pictures folder.

use crate::Result;
use std::fs;
use tauri::{
    AppHandle, Manager,
    ipc::{InvokeBody, Request},
};

#[tauri::command]
pub async fn save_picture(app: AppHandle, request: Request<'_>) -> Result<String> {
    let InvokeBody::Raw(png) = request.body() else {
        return Err("there is no picture to save".into());
    };
    let name = request
        .headers()
        .get("x-name")
        .and_then(|name| name.to_str().ok())
        .filter(|name| allowed(name))
        .ok_or("that is not a name for a picture")?;
    if !png.starts_with(b"\x89PNG") {
        return Err("that is not a picture".into());
    }
    let folder = app
        .path()
        .picture_dir()
        .map_err(|e| e.to_string())?
        .join("HARDPVP");
    fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
    let path = folder.join(name);
    fs::write(&path, png).map_err(|e| e.to_string())?;
    Ok(path.display().to_string())
}

/// Only a plain file name, so that nothing outside the folder can be written.
fn allowed(name: &str) -> bool {
    name.len() <= 80
        && name.ends_with(".png")
        && name
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b' ' | b'-' | b'.'))
        && !name.contains("..")
}
