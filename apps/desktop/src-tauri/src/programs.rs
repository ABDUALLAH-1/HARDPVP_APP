//! Looks for the programs on the backend's list. It reads the names of running programs and of program files, and the
//! maker's details inside those files. It never touches Roblox, and never opens any other kind of file. The privacy
//! policy says what is looked at: change both together. See docs/adr/0021.

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{
    collections::HashSet,
    fs,
    io::Read,
    path::{Path, PathBuf},
    time::Duration,
};
use tauri::{AppHandle, Manager};

/// Tools that run scripts inside Roblox keep these two folders side by side, whatever the tool is called.
const INJECTOR: &str = "Script injector";
const INJECTOR_FOLDERS: [&str; 2] = ["autoexec", "workspace"];
const DEPTH: usize = 4;
/// Folders right inside a drive that are gone through on their own, or belong to Windows.
const NOT_IN_DRIVES: [&str; 9] = [
    "windows",
    "windows.old",
    "users",
    "program files",
    "program files (x86)",
    "$recycle.bin",
    "system volume information",
    "recovery",
    "$windows.~bt",
];
/// The same inside the folder of the Windows account.
const NOT_IN_HOME: [&str; 3] = ["appdata", "downloads", "desktop"];
/// Enough for any normal computer, so a strange one never keeps the disk busy.
const MOST_ENTRIES: usize = 150_000;
const LARGEST_FILE: u64 = 300 * 1024 * 1024;

#[derive(Clone, Deserialize)]
pub struct Program {
    name: String,
    words: Vec<String>,
    exact: bool,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Found {
    program: String,
    file: String,
    running: bool,
    /// Windows remembers that it was opened once. It may be gone since.
    before: bool,
    hash: Option<String>,
}

#[tauri::command]
pub async fn find_programs(
    app: AppHandle,
    programs: Vec<Program>,
    folders: bool,
) -> crate::Result<Vec<Found>> {
    let paths = app.path();
    let mut roots = Vec::new();
    if folders {
        let known = [
            ("Downloads", paths.download_dir()),
            ("Desktop", paths.desktop_dir()),
            ("AppData\\Local", paths.local_data_dir()),
            ("AppData\\Roaming", paths.data_dir()),
        ];
        roots.extend(
            known
                .into_iter()
                .filter_map(|(name, path)| Some((name, path.ok()?))),
        );
        for (name, variable) in [
            ("Program Files", "ProgramFiles"),
            ("Program Files (x86)", "ProgramFiles(x86)"),
        ] {
            roots.extend(std::env::var_os(variable).map(|path| (name, PathBuf::from(path))));
        }
    }
    let home = paths.home_dir().ok().filter(|_| folders);
    tauri::async_runtime::spawn_blocking(move || {
        let list = List::new(&programs);
        let _quiet = folders.then(Background::begin);
        let mut found = if folders { Vec::new() } else { running(&list) };
        for (name, path) in roots {
            look_through(&list, name, &path, &[], &mut found);
        }
        if let Some(home) = home {
            look_through(&list, "User folder", &home, &NOT_IN_HOME, &mut found);
            for drive in drives() {
                let root = PathBuf::from(format!("{drive}\\"));
                look_through(&list, &drive, &root, &NOT_IN_DRIVES, &mut found);
            }
            opened_before(&list, &mut found);
        }
        found
    })
    .await
    .map_err(|e| e.to_string())
}

/// Small letters and digits only. The backend compares names the same way, in packages/shared/src/programs.ts.
fn plain(text: &str) -> String {
    text.chars()
        .filter(char::is_ascii_alphanumeric)
        .map(|c| c.to_ascii_lowercase())
        .collect()
}

struct List {
    /// Name of the program, one word of it, and whether the whole name has to be the same.
    words: Vec<(String, String, bool)>,
    hashes: Vec<(String, String)>,
}

impl List {
    fn new(programs: &[Program]) -> Self {
        let (mut words, mut hashes) = (Vec::new(), Vec::new());
        for program in programs {
            for word in program.words.iter().map(|word| plain(word)) {
                if word.len() == 64 && word.bytes().all(|b| b.is_ascii_hexdigit()) {
                    hashes.push((program.name.clone(), word));
                } else if word.len() >= 4 {
                    words.push((program.name.clone(), word, program.exact));
                }
            }
        }
        Self { words, hashes }
    }

    fn named(&self, name: &str) -> Option<&str> {
        let name = plain(name);
        self.words
            .iter()
            .find(|(_, word, exact)| {
                if *exact {
                    name == *word
                } else {
                    name.contains(word)
                }
            })
            .map(|(program, ..)| program.as_str())
    }

    /// The program a file is, by its name, by what its maker wrote inside it, or by its content.
    fn identify(&self, path: &Path) -> Option<(String, Option<String>)> {
        let stem = path.file_stem()?.to_string_lossy();
        if in_the_cloud(path) {
            return self.named(&stem).map(|program| (program.to_owned(), None));
        }
        let named = self.named(&stem).map(str::to_owned).or_else(|| {
            details(path)
                .iter()
                .find_map(|text| self.named(text).map(str::to_owned))
        });
        if let Some(program) = named {
            return Some((program, hash(path)));
        }
        if self.hashes.is_empty() {
            return None;
        }
        let hash = hash(path)?;
        let (program, _) = self.hashes.iter().find(|(_, known)| *known == hash)?;
        Some((program.clone(), Some(hash)))
    }
}

fn hash(path: &Path) -> Option<String> {
    let mut file = fs::File::open(path).ok()?;
    if file.metadata().ok()?.len() > LARGEST_FILE {
        return None;
    }
    let mut sha = Sha256::new();
    let mut part = vec![0; 1 << 16];
    loop {
        match file.read(&mut part).ok()? {
            0 => break,
            n => sha.update(&part[..n]),
        }
    }
    Some(sha.finalize().iter().map(|b| format!("{b:02x}")).collect())
}

fn look_through(list: &List, name: &str, root: &Path, leave_out: &[&str], found: &mut Vec<Found>) {
    let mut left = MOST_ENTRIES;
    let mut open = vec![(root.to_path_buf(), 0)];
    while let Some((folder, depth)) = open.pop() {
        let Ok(entries) = fs::read_dir(&folder) else {
            continue;
        };
        let mut inside = HashSet::new();
        for entry in entries.flatten() {
            if left == 0 {
                return;
            }
            left -= 1;
            // A link reports its own kind, so nothing is followed out of the folder.
            let Ok(kind) = entry.file_type() else {
                continue;
            };
            let path = entry.path();
            if kind.is_dir() {
                let name = entry.file_name().to_string_lossy().to_ascii_lowercase();
                let left_out = depth == 0 && leave_out.contains(&name.as_str());
                inside.insert(name);
                if depth < DEPTH && !left_out {
                    open.push((path, depth + 1));
                }
            } else if kind.is_file()
                && path
                    .extension()
                    .is_some_and(|end| end.eq_ignore_ascii_case("exe"))
                && let Some((program, hash)) = list.identify(&path)
            {
                found.push(Found {
                    program,
                    file: place(name, root, &path),
                    running: false,
                    before: false,
                    hash,
                });
            }
        }
        if INJECTOR_FOLDERS
            .iter()
            .all(|folder| inside.contains(*folder))
        {
            found.push(Found {
                program: INJECTOR.into(),
                file: place(name, root, &folder),
                running: false,
                before: false,
                hash: None,
            });
        }
        // Leaves the disk to the game.
        std::thread::sleep(Duration::from_millis(1));
    }
}

/// Starts at the folder we looked in, so the name of the Windows account stays out of it.
fn place(name: &str, root: &Path, path: &Path) -> String {
    let rest = path.strip_prefix(root).unwrap_or(Path::new(""));
    let parts = rest.iter().map(|part| part.to_string_lossy());
    let whole = std::iter::once(name.into())
        .chain(parts)
        .collect::<Vec<_>>()
        .join("\\");
    // The end says more than the beginning.
    let skip = whole.chars().count().saturating_sub(200);
    whole.chars().skip(skip).collect()
}

fn running(list: &List) -> Vec<Found> {
    let mut seen = HashSet::new();
    let mut found = Vec::new();
    for (name, path) in processes() {
        if !seen.insert((name.clone(), path.clone())) {
            continue;
        }
        let known = path.as_deref().and_then(|path| list.identify(path));
        // Windows does not say where a program with more rights than ours is.
        let known = known.or_else(|| {
            let stem = Path::new(&name).file_stem()?.to_string_lossy().into_owned();
            Some((list.named(&stem)?.to_owned(), None))
        });
        if let Some((program, hash)) = known {
            found.push(Found {
                program,
                file: name.chars().take(200).collect(),
                running: true,
                before: false,
                hash,
            });
        }
        let home = path.as_deref().and_then(Path::parent);
        if home.is_some_and(|home| INJECTOR_FOLDERS.iter().all(|f| home.join(f).is_dir())) {
            found.push(Found {
                program: INJECTOR.into(),
                file: name.chars().take(200).collect(),
                running: true,
                before: false,
                hash: None,
            });
        }
    }
    found
}

/// While it lives, this thread uses the disk and the processor only when nobody else wants them.
struct Background;
impl Background {
    fn begin() -> Self {
        set_background(true);
        Self
    }
}
impl Drop for Background {
    fn drop(&mut self) {
        set_background(false);
    }
}
#[cfg(windows)]
fn set_background(on: bool) {
    use windows::Win32::System::Threading::{
        GetCurrentThread, SetThreadPriority, THREAD_MODE_BACKGROUND_BEGIN,
        THREAD_MODE_BACKGROUND_END,
    };
    let mode = if on {
        THREAD_MODE_BACKGROUND_BEGIN
    } else {
        THREAD_MODE_BACKGROUND_END
    };
    // SAFETY: changes this thread only.
    let _ = unsafe { SetThreadPriority(GetCurrentThread(), mode) };
}
#[cfg(not(windows))]
fn set_background(_: bool) {}

/// Programs that Windows remembers from when they were opened. Only their file names, never where they were.
fn opened_before(list: &List, found: &mut Vec<Found>) {
    for (path, details) in remembered() {
        let file = path.rsplit('\\').next().unwrap_or_default();
        let stem = file.rsplit_once('.').map_or(file, |(stem, _)| stem);
        let Some(program) = list.named(stem).or_else(|| list.named(&details)) else {
            continue;
        };
        if !found.iter().any(|f| f.program == program) {
            found.push(Found {
                program: program.to_owned(),
                file: file.chars().take(200).collect(),
                running: false,
                before: true,
                hash: None,
            });
        }
    }
}

/// Opening a file that only OneDrive has would download it.
#[cfg(windows)]
fn in_the_cloud(path: &Path) -> bool {
    use std::os::windows::fs::MetadataExt;
    const OFFLINE: u32 = 0x1000;
    const RECALL_ON_OPEN: u32 = 0x4_0000;
    const RECALL_ON_DATA_ACCESS: u32 = 0x40_0000;
    fs::symlink_metadata(path).is_ok_and(|file| {
        file.file_attributes() & (OFFLINE | RECALL_ON_OPEN | RECALL_ON_DATA_ACCESS) != 0
    })
}
#[cfg(not(windows))]
fn in_the_cloud(_: &Path) -> bool {
    false
}

/// The disks and sticks of this computer, such as "D:". Never a network drive.
#[cfg(windows)]
fn drives() -> Vec<String> {
    use windows::{
        Win32::Storage::FileSystem::{GetDriveTypeW, GetLogicalDrives},
        core::HSTRING,
    };
    const REMOVABLE: u32 = 2;
    const FIXED: u32 = 3;
    // SAFETY: plain questions, one with a text that outlives it.
    let all = unsafe { GetLogicalDrives() };
    (b'A'..=b'Z')
        .enumerate()
        .filter(|(i, _)| all & (1 << i) != 0)
        .map(|(_, letter)| format!("{}:", char::from(letter)))
        .filter(|drive| {
            let kind = unsafe { GetDriveTypeW(&HSTRING::from(format!("{drive}\\"))) };
            [REMOVABLE, FIXED].contains(&kind)
        })
        .collect()
}
#[cfg(not(windows))]
fn drives() -> Vec<String> {
    Vec::new()
}

/// Paths of programs this Windows account opened, with the name Windows shows for them.
#[cfg(windows)]
fn remembered() -> Vec<(String, String)> {
    use windows::{
        Win32::{
            Foundation::{ERROR_MORE_DATA, ERROR_SUCCESS},
            System::Registry::{
                HKEY, HKEY_CURRENT_USER, KEY_READ, REG_SZ, RegCloseKey, RegEnumValueW,
                RegOpenKeyExW,
            },
        },
        core::{PCWSTR, PWSTR, w},
    };
    const LISTS: [PCWSTR; 2] = [
        w!("Software\\Classes\\Local Settings\\Software\\Microsoft\\Windows\\Shell\\MuiCache"),
        w!(
            "Software\\Microsoft\\Windows NT\\CurrentVersion\\AppCompatFlags\\Compatibility Assistant\\Store"
        ),
    ];
    let mut all = Vec::new();
    for list in LISTS {
        let mut key = HKEY::default();
        // SAFETY: opens a key for reading. It is closed below.
        if unsafe { RegOpenKeyExW(HKEY_CURRENT_USER, list, None, KEY_READ, &mut key) }.is_err() {
            continue;
        }
        for index in 0.. {
            let (mut name, mut data) = (vec![0u16; 16_384], vec![0u16; 1_024]);
            let mut name_length = name.len() as u32;
            let mut data_bytes = (data.len() * 2) as u32;
            let mut kind = 0u32;
            // SAFETY: every length is that of the buffer it goes with, and all of them outlive the call.
            let result = unsafe {
                RegEnumValueW(
                    key,
                    index,
                    Some(PWSTR(name.as_mut_ptr())),
                    &mut name_length,
                    None,
                    Some(&mut kind),
                    Some(data.as_mut_ptr().cast()),
                    Some(&mut data_bytes),
                )
            };
            if result == ERROR_MORE_DATA {
                continue;
            }
            if result != ERROR_SUCCESS {
                break;
            }
            let name = String::from_utf16_lossy(&name[..name_length as usize]);
            let details = if kind == REG_SZ.0 {
                let length = (data_bytes as usize / 2).min(data.len());
                String::from_utf16_lossy(&data[..length])
                    .trim_end_matches('\0')
                    .to_owned()
            } else {
                String::new()
            };
            // The first list adds what it knows to the path. The name of the maker says nothing about the program.
            if name.ends_with(".ApplicationCompany") {
                continue;
            }
            let path = name.strip_suffix(".FriendlyAppName").unwrap_or(&name);
            if path
                .get(path.len().saturating_sub(4)..)
                .is_some_and(|end| end.eq_ignore_ascii_case(".exe"))
            {
                all.push((path.to_owned(), details));
            }
        }
        // SAFETY: opened above and not used again.
        let _ = unsafe { RegCloseKey(key) };
    }
    all
}
#[cfg(not(windows))]
fn remembered() -> Vec<(String, String)> {
    Vec::new()
}

/// The file name of everything that runs, and where it is.
#[cfg(windows)]
fn processes() -> Vec<(String, Option<PathBuf>)> {
    use windows::{
        Win32::{
            Foundation::CloseHandle,
            System::{
                Diagnostics::ToolHelp::{
                    CreateToolhelp32Snapshot, PROCESSENTRY32W, Process32FirstW, Process32NextW,
                    TH32CS_SNAPPROCESS,
                },
                Threading::{
                    OpenProcess, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION,
                    QueryFullProcessImageNameW,
                },
            },
        },
        core::PWSTR,
    };
    let path_of = |id: u32| {
        let mut text = [0u16; 1024];
        let mut length = text.len() as u32;
        // SAFETY: `length` is the size of `text`, and the handle is closed right after its only use.
        unsafe {
            let process = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, id).ok()?;
            let result = QueryFullProcessImageNameW(
                process,
                PROCESS_NAME_WIN32,
                PWSTR(text.as_mut_ptr()),
                &mut length,
            );
            let _ = CloseHandle(process);
            result.ok()?;
        }
        Some(PathBuf::from(String::from_utf16_lossy(
            &text[..length as usize],
        )))
    };
    let mut all = Vec::new();
    // SAFETY: `entry` carries its own size as Windows asks, and the snapshot is closed at the end.
    unsafe {
        let Ok(snapshot) = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) else {
            return all;
        };
        let mut entry = PROCESSENTRY32W {
            dwSize: size_of::<PROCESSENTRY32W>() as u32,
            ..Default::default()
        };
        let mut more = Process32FirstW(snapshot, &mut entry).is_ok();
        while more {
            let name = &entry.szExeFile;
            let end = name.iter().position(|c| *c == 0).unwrap_or(name.len());
            all.push((
                String::from_utf16_lossy(&name[..end]),
                path_of(entry.th32ProcessID),
            ));
            more = Process32NextW(snapshot, &mut entry).is_ok();
        }
        let _ = CloseHandle(snapshot);
    }
    all
}
#[cfg(not(windows))]
fn processes() -> Vec<(String, Option<PathBuf>)> {
    Vec::new()
}

/// What the maker wrote inside a program. It stays when somebody renames the file.
#[cfg(windows)]
fn details(path: &Path) -> Vec<String> {
    use std::{ffi::c_void, os::windows::ffi::OsStrExt, ptr::null_mut, slice};
    use windows::{
        Win32::Storage::FileSystem::{
            GetFileVersionInfoSizeW, GetFileVersionInfoW, VerQueryValueW,
        },
        core::{HSTRING, PCWSTR},
    };
    let file: Vec<u16> = path.as_os_str().encode_wide().chain([0]).collect();
    let file = PCWSTR(file.as_ptr());
    // SAFETY: `file` ends with a zero. Windows fills `data` up to the size it asked for, and every pointer it gives
    // points into `data`, which outlives them. Lengths are in characters, or in bytes for the list of languages.
    unsafe {
        let size = GetFileVersionInfoSizeW(file, None);
        if size == 0 {
            return Vec::new();
        }
        let mut data = vec![0u8; size as usize];
        if GetFileVersionInfoW(file, None, size, data.as_mut_ptr().cast()).is_err() {
            return Vec::new();
        }
        let value = |key: &str| {
            let (mut start, mut length) = (null_mut::<c_void>(), 0u32);
            VerQueryValueW(
                data.as_ptr().cast(),
                &HSTRING::from(key),
                &mut start,
                &mut length,
            )
            .as_bool()
            .then_some((start, length as usize))
            .filter(|(start, length)| !start.is_null() && *length > 0)
        };
        let Some((languages, bytes)) = value("\\VarFileInfo\\Translation") else {
            return Vec::new();
        };
        let languages = slice::from_raw_parts(languages.cast::<[u16; 2]>(), bytes / 4);
        let mut texts = Vec::new();
        for [language, page] in languages {
            for key in [
                "ProductName",
                "OriginalFilename",
                "InternalName",
                "FileDescription",
            ] {
                let key = format!("\\StringFileInfo\\{language:04x}{page:04x}\\{key}");
                if let Some((start, length)) = value(&key) {
                    let text =
                        String::from_utf16_lossy(slice::from_raw_parts(start.cast(), length));
                    let text = text.trim_end_matches('\0');
                    let end = text.len().saturating_sub(4);
                    let is_exe = text
                        .get(end..)
                        .is_some_and(|e| e.eq_ignore_ascii_case(".exe"));
                    texts.push(if is_exe { &text[..end] } else { text }.to_owned());
                }
            }
        }
        texts
    }
}
#[cfg(not(windows))]
fn details(_: &Path) -> Vec<String> {
    Vec::new()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn list(words: &[&str], exact: bool) -> List {
        List::new(&[Program {
            name: "Tool".into(),
            words: words.iter().map(|w| (*w).to_string()).collect(),
            exact,
        }])
    }

    #[test]
    fn names_are_compared_without_signs() {
        assert_eq!(
            list(&["autoclick"], false).named("OP Auto-Clicker 3.0"),
            Some("Tool")
        );
        assert_eq!(list(&["xeno"], true).named("Xeno"), Some("Tool"));
        assert_eq!(list(&["xeno"], true).named("Xenoblade"), None);
        // An empty or tiny word would be part of every name.
        assert_eq!(list(&["", "a", "--"], false).named("explorer"), None);
    }

    #[test]
    fn finds_programs_and_folders_of_injectors_and_nothing_else() {
        let root = std::env::temp_dir().join(format!("hardpvp-programs-{}", std::process::id()));
        for folder in ["a/AutoExec", "a/Workspace", "b/workspace", "c", "Left Out"] {
            fs::create_dir_all(root.join(folder)).unwrap();
        }
        fs::write(root.join("c/Auto Clicker.exe"), "one").unwrap();
        fs::write(root.join("c/renamed.exe"), "two").unwrap();
        fs::write(root.join("Left Out/Auto Clicker.exe"), "one").unwrap();
        fs::write(root.join("c/auto clicker.txt"), "notes").unwrap();
        let two = hash(&root.join("c/renamed.exe")).unwrap();
        let mut found = Vec::new();
        look_through(
            &list(&["autoclick", &two], false),
            "Downloads",
            &root,
            &["left out"],
            &mut found,
        );
        fs::remove_dir_all(&root).unwrap();
        let mut files: Vec<_> = found
            .iter()
            .map(|f| (f.program.as_str(), f.file.as_str()))
            .collect();
        files.sort_unstable();
        assert_eq!(
            files,
            [
                (INJECTOR, "Downloads\\a"),
                ("Tool", "Downloads\\c\\Auto Clicker.exe"),
                ("Tool", "Downloads\\c\\renamed.exe"),
            ]
        );
    }

    #[cfg(windows)]
    #[test]
    fn windows_names_its_drives_and_what_was_opened() {
        assert!(drives().contains(&"C:".to_owned()));
        for (path, _) in remembered() {
            assert!(path.to_lowercase().ends_with(".exe"), "{path}");
        }
    }

    #[cfg(windows)]
    #[test]
    fn windows_names_what_runs_and_who_made_it() {
        let own = std::env::current_exe().unwrap();
        assert!(
            processes()
                .iter()
                .any(|(_, path)| path.as_ref() == Some(&own))
        );
        let system = std::env::var("SystemRoot").unwrap();
        let notepad = details(&Path::new(&system).join("System32\\notepad.exe"));
        assert!(
            notepad.iter().any(|text| plain(text).contains("notepad")),
            "{notepad:?}"
        );
    }
}
