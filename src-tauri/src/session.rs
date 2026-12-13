//! Session persistence for Evergreen.
//!
//! Stores a small JSON snapshot (the last document, any unsaved editor
//! contents and the caret) in the app data directory so the next launch can
//! restore the session. The snapshot lives alongside Evergreen's own data and
//! is never written to, or merged into, the user's document.

use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Manager};

const SESSION_FILE_NAME: &str = "session.json";
/// Generous ceiling: documents may be up to 25 MB and JSON escaping can nearly
/// double the byte count.
const MAX_SESSION_BYTES: u64 = 64 * 1024 * 1024;

fn session_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|err| format!("Could not locate the app data folder: {err}"))?;
    fs::create_dir_all(&dir)
        .map_err(|err| format!("Could not create the app data folder: {err}"))?;
    Ok(dir.join(SESSION_FILE_NAME))
}

fn read_session_at(path: &Path) -> Result<Option<String>, String> {
    let meta = match fs::metadata(path) {
        Ok(meta) => meta,
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => return Ok(None),
        Err(err) => return Err(format!("Could not read the saved session: {err}")),
    };

    if meta.len() > MAX_SESSION_BYTES {
        return Err("The saved session is too large to restore.".to_string());
    }

    let bytes =
        fs::read(path).map_err(|err| format!("Could not read the saved session: {err}"))?;
    let content = String::from_utf8(bytes)
        .map_err(|_| "The saved session is not valid UTF-8.".to_string())?;
    Ok(Some(content))
}

fn write_session_at(path: &Path, content: &str) -> Result<(), String> {
    let parent = path
        .parent()
        .ok_or_else(|| "The app data folder is unavailable.".to_string())?;
    fs::create_dir_all(parent)
        .map_err(|err| format!("Could not create the app data folder: {err}"))?;

    // Write to a sibling temp file first so a failed or interrupted write can
    // never leave a truncated session behind.
    let stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_nanos())
        .unwrap_or(0);
    let temp_path = parent.join(format!(
        ".evergreen-session-{}-{stamp}.tmp",
        std::process::id()
    ));

    let result = (|| -> Result<(), String> {
        let mut file = fs::File::create(&temp_path)
            .map_err(|err| format!("Could not write the session: {err}"))?;
        file.write_all(content.as_bytes())
            .map_err(|err| format!("Could not write the session: {err}"))?;
        file.sync_all()
            .map_err(|err| format!("Could not finish writing the session: {err}"))?;
        drop(file);

        if fs::rename(&temp_path, path).is_err() {
            // Some platforms refuse to rename over an existing file.
            let _ = fs::remove_file(path);
            fs::rename(&temp_path, path)
                .map_err(|err| format!("Could not save the session: {err}"))?;
        }
        Ok(())
    })();

    if result.is_err() {
        let _ = fs::remove_file(&temp_path);
    }
    result
}

#[tauri::command]
pub fn read_session(app: AppHandle) -> Result<Option<String>, String> {
    let path = session_path(&app)?;
    read_session_at(&path)
}

#[tauri::command]
pub fn write_session(app: AppHandle, content: String) -> Result<(), String> {
    if content.len() as u64 > MAX_SESSION_BYTES {
        return Err("The session is too large to save.".to_string());
    }
    let path = session_path(&app)?;
    write_session_at(&path, &content)
}

#[tauri::command]
pub fn clear_session(app: AppHandle) -> Result<(), String> {
    let path = session_path(&app)?;
    match fs::remove_file(&path) {
        Ok(()) => Ok(()),
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(err) => Err(format!("Could not clear the session: {err}")),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_dir(label: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "evergreen-session-{label}-{}-{}",
            std::process::id(),
            SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .map(|d| d.as_nanos())
                .unwrap_or(0)
        ));
        fs::create_dir_all(&dir).expect("create temp dir");
        dir
    }

    #[test]
    fn writes_then_reads_the_session() {
        let dir = temp_dir("round-trip");
        let file = dir.join("session.json");

        assert!(read_session_at(&file).expect("read empty").is_none());

        write_session_at(&file, "{\"version\":1}").expect("write");
        assert_eq!(
            read_session_at(&file).expect("read").as_deref(),
            Some("{\"version\":1}")
        );

        // Overwrites cleanly without leaving temp files behind.
        write_session_at(&file, "{\"version\":2}").expect("rewrite");
        assert_eq!(
            read_session_at(&file).expect("read").as_deref(),
            Some("{\"version\":2}")
        );

        fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn clearing_removes_the_session() {
        let dir = temp_dir("clear");
        let file = dir.join("session.json");
        write_session_at(&file, "{}").expect("write");

        match fs::remove_file(&file) {
            Ok(()) => {}
            Err(err) if err.kind() == std::io::ErrorKind::NotFound => {}
            Err(err) => panic!("could not clear session: {err}"),
        }

        assert!(read_session_at(&file).expect("read").is_none());
        fs::remove_dir_all(&dir).ok();
    }
}
