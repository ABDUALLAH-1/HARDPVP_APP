//! Keeps the sign-in between starts, encrypted for the Windows user who made it.

use crate::Result;
use std::{fs, io::ErrorKind, path::PathBuf};
use tauri::{AppHandle, Manager};

fn path(app: &AppHandle) -> Result<PathBuf> {
    let folder = app.path().app_local_data_dir().map_err(|e| e.to_string())?;
    fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
    Ok(folder.join("session.bin"))
}

#[tauri::command]
pub fn session_load(app: AppHandle) -> Result<Option<String>> {
    // The build check cannot sign in with Discord. This is not part of released builds.
    #[cfg(feature = "check")]
    if let Ok(token) = std::env::var("HARDPVP_CHECK_SESSION") {
        return Ok(Some(token));
    }
    match fs::read(path(&app)?) {
        // Unreadable means it came from another user or computer, so the player signs in again.
        Ok(bytes) => Ok(vault::open(&bytes).and_then(|plain| String::from_utf8(plain).ok())),
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

#[tauri::command]
pub fn session_save(app: AppHandle, token: Option<String>) -> Result<()> {
    let path = path(&app)?;
    match token {
        Some(token) => {
            let bytes = vault::close(token.as_bytes()).ok_or("the sign-in could not be stored")?;
            fs::write(path, bytes).map_err(|e| e.to_string())
        }
        None => match fs::remove_file(path) {
            Err(e) if e.kind() != ErrorKind::NotFound => Err(e.to_string()),
            _ => Ok(()),
        },
    }
}

#[cfg(windows)]
mod vault {
    use windows::Win32::{
        Foundation::{HLOCAL, LocalFree},
        Security::Cryptography::{
            CRYPT_INTEGER_BLOB, CRYPTPROTECT_UI_FORBIDDEN, CryptProtectData, CryptUnprotectData,
        },
    };

    fn blob(bytes: &[u8]) -> CRYPT_INTEGER_BLOB {
        CRYPT_INTEGER_BLOB {
            cbData: bytes.len() as u32,
            pbData: bytes.as_ptr().cast_mut(),
        }
    }

    /// Copies what Windows returned and frees its buffer.
    fn take(out: CRYPT_INTEGER_BLOB) -> Vec<u8> {
        // SAFETY: on success Windows set `out` to a buffer of cbData bytes that we now own.
        unsafe {
            let bytes = std::slice::from_raw_parts(out.pbData, out.cbData as usize).to_vec();
            let _ = LocalFree(Some(HLOCAL(out.pbData.cast())));
            bytes
        }
    }

    pub fn close(plain: &[u8]) -> Option<Vec<u8>> {
        let mut out = CRYPT_INTEGER_BLOB::default();
        // SAFETY: the input outlives the call and is not modified.
        unsafe {
            CryptProtectData(
                &blob(plain),
                None,
                None,
                None,
                None,
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut out,
            )
        }
        .ok()?;
        Some(take(out))
    }

    pub fn open(sealed: &[u8]) -> Option<Vec<u8>> {
        let mut out = CRYPT_INTEGER_BLOB::default();
        // SAFETY: the input outlives the call and is not modified.
        unsafe {
            CryptUnprotectData(
                &blob(sealed),
                None,
                None,
                None,
                None,
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut out,
            )
        }
        .ok()?;
        Some(take(out))
    }
}

/// Other systems only build this for development.
#[cfg(not(windows))]
mod vault {
    pub fn close(plain: &[u8]) -> Option<Vec<u8>> {
        Some(plain.to_vec())
    }
    pub fn open(sealed: &[u8]) -> Option<Vec<u8>> {
        Some(sealed.to_vec())
    }
}
