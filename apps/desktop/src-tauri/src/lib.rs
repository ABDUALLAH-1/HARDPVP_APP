//! The Windows side of HARDPVP: two windows, one that follows Roblox around the screen.
//! It never touches the game itself. See docs/adr/0002.

mod browser;
mod callback;
mod clicks;
mod device;
mod discord;
mod game;
mod picture;
mod programs;
mod session;
mod update;

use tauri::{AppHandle, Manager};

pub(crate) type Result<T> = std::result::Result<T, String>;

#[tauri::command]
fn app_version(app: AppHandle) -> String {
    app.package_info().version.to_string()
}

#[tauri::command]
fn from_store() -> bool {
    cfg!(feature = "store")
}

#[tauri::command]
fn quit(app: AppHandle) {
    app.exit(0);
}

pub fn run() {
    tauri::Builder::default()
        // A second start just brings the first one forward.
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(window) = app.get_webview_window("launcher") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .manage(browser::Waiting::default())
        .manage(discord::Profile::start())
        .manage(clicks::Clicks::default())
        .invoke_handler(tauri::generate_handler![
            app_version,
            from_store,
            quit,
            session::session_load,
            session::session_save,
            browser::open_url,
            browser::browser_wait,
            browser::why_offline,
            clicks::watch_clicks,
            device::device_code,
            discord::set_activity,
            game::game_state,
            game::set_keys,
            game::set_reach,
            picture::save_picture,
            programs::find_programs,
            update::update_find,
            update::update_install,
        ])
        .setup(|app| {
            let overlay = app
                .get_webview_window("overlay")
                .ok_or("the overlay window is missing")?;
            app.manage(game::Watcher::start(app.handle().clone(), overlay)?);
            Ok(())
        })
        .on_window_event(|window, event| {
            // Without the launcher there is no way to reach the app, so closing it closes everything.
            if window.label() == "launcher" && matches!(event, tauri::WindowEvent::Destroyed) {
                window.app_handle().exit(0);
            }
        })
        .run(tauri::generate_context!())
        .expect("HARDPVP could not start");
}
