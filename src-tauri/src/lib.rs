//! Evergreen — a minimalist, festive Markdown editor for macOS.

mod files;
mod session;

use std::path::Path;
use std::sync::Mutex;
use tauri::{Emitter, Manager, RunEvent};

/// Files requested by macOS (double-click, "Open With", drag onto the Dock
/// icon) before the frontend is ready to consume them.
#[derive(Default)]
struct OpenQueue(Mutex<Vec<String>>);

const OPEN_FILES_EVENT: &str = "evergreen:open-files";
const QUIT_REQUESTED_EVENT: &str = "evergreen:quit-requested";

fn queue_open_files(app: &tauri::AppHandle, paths: Vec<String>) {
    if paths.is_empty() {
        return;
    }

    if let Some(state) = app.try_state::<OpenQueue>() {
        if let Ok(mut queue) = state.0.lock() {
            for path in &paths {
                if !queue.iter().any(|queued| queued == path) {
                    queue.push(path.clone());
                }
            }
        }
    }

    let _ = app.emit(OPEN_FILES_EVENT, paths);
}

#[tauri::command]
fn take_pending_open_files(state: tauri::State<'_, OpenQueue>) -> Vec<String> {
    match state.0.lock() {
        Ok(mut queue) => std::mem::take(&mut *queue),
        Err(_) => Vec::new(),
    }
}

/// Called by the frontend once unsaved work has been handled.
#[tauri::command]
fn quit_app(app: tauri::AppHandle) {
    app.exit(0);
}

pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .manage(OpenQueue::default())
        .invoke_handler(tauri::generate_handler![
            files::read_document,
            files::save_document,
            files::stat_document,
            files::read_image_data_url,
            session::read_session,
            session::write_session,
            session::clear_session,
            take_pending_open_files,
            quit_app,
        ])
        .setup(|app| {
            // Handles paths passed on the command line (useful in development
            // and when a launch adds documents through argv).
            let launch_paths: Vec<String> = std::env::args()
                .skip(1)
                .filter(|arg| !arg.starts_with('-'))
                .filter(|arg| files::is_markdown_path(Path::new(arg)))
                .collect();

            if !launch_paths.is_empty() {
                queue_open_files(app.handle(), launch_paths);
            }

            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("failed to start Evergreen");

    app.run(|handle, event| match event {
        RunEvent::Opened { urls } => {
            let paths: Vec<String> = urls
                .iter()
                .filter_map(|url| url.to_file_path().ok())
                .filter(|path| files::is_markdown_path(path))
                .map(|path| path.to_string_lossy().to_string())
                .collect();

            queue_open_files(handle, paths);
        }
        RunEvent::ExitRequested { api, code, .. } => {
            // ⌘Q (or a dock quit) is user initiated: give the frontend a chance
            // to save. The window's red button is handled in the frontend and
            // ends with `app.exit(0)`, which carries a code and is not blocked.
            if code.is_none() && handle.get_webview_window("main").is_some() {
                api.prevent_exit();
                let _ = handle.emit(QUIT_REQUESTED_EVENT, ());
            }
        }
        _ => {}
    });
}
