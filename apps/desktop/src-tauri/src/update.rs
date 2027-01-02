//! Updates come from the project's GitHub releases. The installer has to match the checksum GitHub lists.
//! The copy from the Microsoft Store never looks: the Store updates it.

use crate::Result;
use semver::Version;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{io::Read, time::Duration};
use tauri::AppHandle;

const LATEST: &str = "https://api.github.com/repos/ABDUALLAH-1/HARDPVP_APP/releases/latest";
const LARGEST: u64 = 200 * 1024 * 1024;

#[derive(Deserialize)]
struct Release {
    assets: Vec<Asset>,
}
#[derive(Deserialize)]
struct Asset {
    name: String,
    browser_download_url: String,
    digest: Option<String>,
}
#[derive(Serialize)]
pub struct Update {
    version: String,
}
struct Installer {
    version: Version,
    url: String,
    sha256: String,
}

fn agent(timeout: Duration) -> ureq::Agent {
    ureq::Agent::config_builder()
        .timeout_global(Some(timeout))
        .user_agent("hardpvp-app")
        .https_only(true)
        .build()
        .into()
}

fn newer(release: Release, current: &Version) -> Option<Installer> {
    // The installer's name carries the app's version. The tag counts releases in a line of its own (ADR 0011).
    let asset = release
        .assets
        .into_iter()
        .find(|a| a.name.ends_with("-setup.exe"))?;
    let version = Version::parse(asset.name.split('_').nth(1)?).ok()?;
    if version <= *current {
        return None;
    }
    let sha256 = asset.digest?.strip_prefix("sha256:")?.to_ascii_lowercase();
    Some(Installer {
        version,
        url: asset.browser_download_url,
        sha256,
    })
}

fn look(current: &Version) -> Result<Option<Installer>> {
    let mut answer = match agent(Duration::from_secs(15)).get(LATEST).call() {
        Ok(answer) => answer,
        // No release has been published yet.
        Err(ureq::Error::StatusCode(404)) => return Ok(None),
        Err(e) => return Err(e.to_string()),
    };
    let release: Release = answer.body_mut().read_json().map_err(|e| e.to_string())?;
    Ok(newer(release, current))
}

#[tauri::command(async)]
pub fn update_find(app: AppHandle) -> Result<Option<Update>> {
    // The Store updates its own apps and forbids anything else to.
    if cfg!(feature = "store") {
        return Ok(None);
    }
    Ok(look(&app.package_info().version)?.map(|i| Update {
        version: i.version.to_string(),
    }))
}

#[tauri::command(async)]
pub fn update_install(app: AppHandle) -> Result<()> {
    if cfg!(feature = "store") {
        return Err("The Microsoft Store updates this app.".into());
    }
    let installer = look(&app.package_info().version)?.ok_or("There is no newer version.")?;
    let mut answer = agent(Duration::from_secs(600))
        .get(&installer.url)
        .call()
        .map_err(|_| "The update could not be downloaded. Try again.")?;
    let mut bytes = Vec::new();
    answer
        .body_mut()
        .as_reader()
        .take(LARGEST)
        .read_to_end(&mut bytes)
        .map_err(|_| "The update could not be downloaded. Try again.")?;
    if checksum(&bytes) != installer.sha256 {
        return Err("The download was damaged. Try again.".into());
    }
    let path = std::env::temp_dir().join(format!("HARDPVP-{}-setup.exe", installer.version));
    std::fs::write(&path, &bytes).map_err(|e| e.to_string())?;
    // Shows nothing, replaces this version, starts the new one and leaves the shortcuts alone.
    std::process::Command::new(&path)
        .args(["/S", "/R", "/UPDATE"])
        .spawn()
        .map_err(|e| e.to_string())?;
    app.exit(0);
    Ok(())
}

fn checksum(bytes: &[u8]) -> String {
    Sha256::digest(bytes)
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn release(version: &str, digest: Option<&str>) -> Release {
        Release {
            assets: vec![Asset {
                name: format!("HARDPVP_{version}_x64-setup.exe"),
                browser_download_url: "https://x".into(),
                digest: digest.map(Into::into),
            }],
        }
    }

    #[test]
    fn offers_only_newer_versions_with_a_checksum() {
        let current = Version::new(0, 2, 0);
        assert!(
            newer(release("0.2.1", Some("sha256:AB")), &current).is_some_and(|i| i.sha256 == "ab")
        );
        assert!(newer(release("0.2.0", Some("sha256:AB")), &current).is_none());
        assert!(newer(release("0.1.9", Some("sha256:AB")), &current).is_none());
        assert!(newer(release("0.3.0", None), &current).is_none());
        assert!(newer(release("nightly", Some("sha256:AB")), &current).is_none());
    }

    #[test]
    fn checksums_match_the_standard() {
        assert_eq!(
            checksum(b"abc"),
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );
    }
}
