//! A code that is the same every time on this computer and says nothing about it. Staff learn from it when a
//! banned player may be back on another account. The Windows ID it is made from never leaves the computer.

use sha2::{Digest, Sha256};

#[tauri::command]
pub fn device_code() -> Option<String> {
    windows_id().map(|id| scramble(&id))
}

/// Our own prefix makes the code useless for recognising the computer anywhere else.
fn scramble(id: &str) -> String {
    let id = id.trim().to_ascii_lowercase();
    let hash = Sha256::digest(format!("hardpvp-device:{id}"));
    hash.iter().map(|byte| format!("{byte:02x}")).collect()
}

/// Windows makes this ID when it is installed.
#[cfg(windows)]
fn windows_id() -> Option<String> {
    use windows::{
        Win32::System::Registry::{
            HKEY_LOCAL_MACHINE, RRF_RT_REG_SZ, RRF_SUBKEY_WOW6464KEY, RegGetValueW,
        },
        core::w,
    };
    let mut text = [0u16; 64];
    let mut size = size_of_val(&text) as u32;
    // SAFETY: `size` is the length of `text` in bytes, and both outlive the call.
    let result = unsafe {
        RegGetValueW(
            HKEY_LOCAL_MACHINE,
            w!("SOFTWARE\\Microsoft\\Cryptography"),
            w!("MachineGuid"),
            RRF_RT_REG_SZ | RRF_SUBKEY_WOW6464KEY,
            None,
            Some(text.as_mut_ptr().cast()),
            Some(&mut size),
        )
    };
    if result.is_err() {
        return None;
    }
    let end = text.iter().position(|c| *c == 0).unwrap_or(text.len());
    Some(String::from_utf16_lossy(&text[..end])).filter(|id| !id.trim().is_empty())
}
#[cfg(not(windows))]
fn windows_id() -> Option<String> {
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_code_is_steady_and_hides_the_id() {
        let id = "1F2E3D4C-0000-4000-8000-ABCDEFABCDEF";
        let code = scramble(id);
        assert_eq!(code.len(), 64);
        assert_eq!(code, scramble(&format!(" {} ", id.to_lowercase())));
        assert_ne!(code, scramble("1f2e3d4c-0000-4000-8000-abcdefabcdee"));
        assert!(!code.contains("1f2e3d4c"));
    }

    #[cfg(windows)]
    #[test]
    fn windows_has_an_id() {
        assert!(windows_id().is_some());
    }
}
