//! Filesystem operations for Evergreen.
//!
//! All file access lives here so the UI never touches the filesystem directly.
//! Only Markdown documents may be read or written, writes are atomic, and
//! saves detect external modifications instead of silently clobbering them.

use serde::Serialize;
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

const MAX_DOCUMENT_BYTES: u64 = 25 * 1024 * 1024;
const MAX_IMAGE_BYTES: u64 = 12 * 1024 * 1024;
const MARKDOWN_EXTENSIONS: [&str; 5] = ["md", "markdown", "mdown", "mkd", "mdtext"];

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DocumentPayload {
    pub path: String,
    pub name: String,
    pub content: String,
    pub modified_ms: u64,
    pub size: u64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SaveResult {
    pub path: String,
    pub name: String,
    pub modified_ms: u64,
    pub size: u64,
    /// True when the file changed on disk and nothing was written.
    pub conflict: bool,
}

pub fn is_markdown_path(path: &Path) -> bool {
    path.extension()
        .and_then(|ext| ext.to_str())
        .map(|ext| {
            let lower = ext.to_ascii_lowercase();
            MARKDOWN_EXTENSIONS.contains(&lower.as_str())
        })
        .unwrap_or(false)
}

fn ensure_markdown(path: &Path) -> Result<(), String> {
    if is_markdown_path(path) {
        Ok(())
    } else {
        Err("Evergreen only opens Markdown documents (.md or .markdown).".to_string())
    }
}

fn display_name(path: &Path) -> String {
    path.file_name()
        .map(|name| name.to_string_lossy().to_string())
        .unwrap_or_else(|| "Untitled.md".to_string())
}

fn modified_ms(meta: &fs::Metadata) -> u64 {
    meta.modified()
        .ok()
        .and_then(|time| time.duration_since(UNIX_EPOCH).ok())
        .map(|duration| duration.as_millis() as u64)
        .unwrap_or(0)
}

#[tauri::command]
pub fn read_document(path: String) -> Result<DocumentPayload, String> {
    let file_path = PathBuf::from(&path);
    ensure_markdown(&file_path)?;

    let name = display_name(&file_path);
    let meta = fs::metadata(&file_path)
        .map_err(|err| format!("Could not open {name}: {err}"))?;

    if meta.is_dir() {
        return Err(format!("{name} is a folder, not a Markdown document."));
    }
    if meta.len() > MAX_DOCUMENT_BYTES {
        return Err(format!(
            "{name} is larger than 25 MB, which is too large to edit comfortably."
        ));
    }

    let bytes = fs::read(&file_path).map_err(|err| format!("Could not read {name}: {err}"))?;
    let content = String::from_utf8(bytes)
        .map_err(|_| format!("{name} is not valid UTF-8 text, so it can't be opened."))?;

    Ok(DocumentPayload {
        path: file_path.to_string_lossy().to_string(),
        name,
        content,
        modified_ms: modified_ms(&meta),
        size: meta.len(),
    })
}

#[tauri::command]
pub fn save_document(
    path: String,
    content: String,
    expected_modified_ms: Option<u64>,
    force: Option<bool>,
) -> Result<SaveResult, String> {
    let file_path = PathBuf::from(&path);
    ensure_markdown(&file_path)?;

    let name = display_name(&file_path);
    let force = force.unwrap_or(false);
    let existing = fs::metadata(&file_path).ok();

    if !force {
        if let (Some(expected), Some(meta)) = (expected_modified_ms, existing.as_ref()) {
            let current = modified_ms(meta);
            if expected != 0 && current != 0 && current != expected {
                return Ok(SaveResult {
                    path: file_path.to_string_lossy().to_string(),
                    name,
                    modified_ms: current,
                    size: meta.len(),
                    conflict: true,
                });
            }
        }
    }

    let parent = file_path
        .parent()
        .ok_or_else(|| "That location can't be written to.".to_string())?;

    if !parent.exists() {
        return Err("The folder for this document no longer exists.".to_string());
    }

    // Write to a sibling temp file first so a failed save never truncates the
    // original document.
    let stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_nanos())
        .unwrap_or(0);
    let temp_path = parent.join(format!(".evergreen-{}-{stamp}.tmp", std::process::id()));

    let write_result = (|| -> Result<(), String> {
        let mut temp_file = fs::File::create(&temp_path)
            .map_err(|err| format!("Could not save {name}: {err}"))?;
        temp_file
            .write_all(content.as_bytes())
            .map_err(|err| format!("Could not write {name}: {err}"))?;
        temp_file
            .sync_all()
            .map_err(|err| format!("Could not finish writing {name}: {err}"))?;
        drop(temp_file);

        fs::rename(&temp_path, &file_path)
            .map_err(|err| format!("Could not replace {name}: {err}"))?;
        Ok(())
    })();

    if write_result.is_err() {
        let _ = fs::remove_file(&temp_path);
    }
    write_result?;

    let meta = fs::metadata(&file_path).map_err(|err| format!("Could not verify {name}: {err}"))?;

    Ok(SaveResult {
        path: file_path.to_string_lossy().to_string(),
        name,
        modified_ms: modified_ms(&meta),
        size: meta.len(),
        conflict: false,
    })
}

/// Last-modified timestamp of a document, or `None` when the file is gone.
#[tauri::command]
pub fn stat_document(path: String) -> Result<Option<u64>, String> {
    Ok(fs::metadata(PathBuf::from(path))
        .ok()
        .map(|meta| modified_ms(&meta)))
}

/// Reads a local image referenced by a Markdown document and returns it as a
/// data URL so previews work without granting the webview filesystem access.
#[tauri::command]
pub fn read_image_data_url(path: String) -> Result<String, String> {
    let file_path = PathBuf::from(&path);
    let extension = file_path
        .extension()
        .and_then(|ext| ext.to_str())
        .map(|ext| ext.to_ascii_lowercase())
        .unwrap_or_default();

    let mime = match extension.as_str() {
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "avif" => "image/avif",
        "bmp" => "image/bmp",
        "svg" => "image/svg+xml",
        _ => return Err("Unsupported image format.".to_string()),
    };

    let meta = fs::metadata(&file_path).map_err(|_| "Image not found.".to_string())?;
    if meta.len() > MAX_IMAGE_BYTES {
        return Err("Image is too large to preview.".to_string());
    }

    let bytes = fs::read(&file_path).map_err(|_| "Image could not be read.".to_string())?;
    Ok(format!("data:{mime};base64,{}", base64_encode(&bytes)))
}

fn base64_encode(input: &[u8]) -> String {
    const ALPHABET: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut output = String::with_capacity((input.len() + 2) / 3 * 4);

    for chunk in input.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = *chunk.get(1).unwrap_or(&0) as u32;
        let b2 = *chunk.get(2).unwrap_or(&0) as u32;
        let triple = (b0 << 16) | (b1 << 8) | b2;

        output.push(ALPHABET[((triple >> 18) & 0x3f) as usize] as char);
        output.push(ALPHABET[((triple >> 12) & 0x3f) as usize] as char);
        if chunk.len() > 1 {
            output.push(ALPHABET[((triple >> 6) & 0x3f) as usize] as char);
        } else {
            output.push('=');
        }
        if chunk.len() > 2 {
            output.push(ALPHABET[(triple & 0x3f) as usize] as char);
        } else {
            output.push('=');
        }
    }

    output
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn recognises_markdown_extensions() {
        assert!(is_markdown_path(Path::new("/tmp/notes.md")));
        assert!(is_markdown_path(Path::new("/tmp/notes.MARKDOWN")));
        assert!(!is_markdown_path(Path::new("/tmp/notes.txt")));
        assert!(!is_markdown_path(Path::new("/tmp/notes")));
    }

    #[test]
    fn encodes_base64_with_padding() {
        assert_eq!(base64_encode(b"a"), "YQ==");
        assert_eq!(base64_encode(b"ab"), "YWI=");
        assert_eq!(base64_encode(b"abc"), "YWJj");
        assert_eq!(base64_encode(b"evergreen"), "ZXZlcmdyZWVu");
    }

    fn temp_dir(label: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "evergreen-test-{label}-{}-{}",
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
    fn reads_and_saves_a_document() {
        let dir = temp_dir("read-save");
        let file = dir.join("notes.md");
        fs::write(&file, "# Hello\n\nworld\n").expect("seed file");

        let document = read_document(file.to_string_lossy().to_string()).expect("read");
        assert_eq!(document.name, "notes.md");
        assert_eq!(document.content, "# Hello\n\nworld\n");
        assert_eq!(document.size, 15);
        assert!(document.modified_ms > 0);

        let saved = save_document(
            file.to_string_lossy().to_string(),
            "# Hello\n\nworld, again\n".to_string(),
            Some(document.modified_ms),
            None,
        )
        .expect("save");

        assert!(!saved.conflict);
        assert_eq!(
            fs::read_to_string(&file).expect("re-read"),
            "# Hello\n\nworld, again\n"
        );

        fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn detects_external_modifications() {
        let dir = temp_dir("conflict");
        let file = dir.join("diary.markdown");
        fs::write(&file, "original\n").expect("seed");

        let document = read_document(file.to_string_lossy().to_string()).expect("read");
        let stale_mtime = document.modified_ms.saturating_sub(5_000);

        let result = save_document(
            file.to_string_lossy().to_string(),
            "mine\n".to_string(),
            Some(stale_mtime),
            None,
        )
        .expect("save attempt");

        assert!(result.conflict, "a stale mtime must be reported as conflict");
        assert_eq!(fs::read_to_string(&file).expect("re-read"), "original\n");

        // Forcing the save replaces the file.
        let forced = save_document(
            file.to_string_lossy().to_string(),
            "mine\n".to_string(),
            Some(stale_mtime),
            Some(true),
        )
        .expect("forced save");
        assert!(!forced.conflict);
        assert_eq!(fs::read_to_string(&file).expect("re-read"), "mine\n");

        fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn refuses_non_markdown_documents() {
        let dir = temp_dir("rejects");
        let file = dir.join("notes.txt");
        fs::write(&file, "hello").expect("seed");

        assert!(read_document(file.to_string_lossy().to_string()).is_err());
        assert!(save_document(
            file.to_string_lossy().to_string(),
            "nope".to_string(),
            None,
            None
        )
        .is_err());

        fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn reports_missing_files_and_stats() {
        let dir = temp_dir("missing");
        let file = dir.join("gone.md");

        assert!(stat_document(file.to_string_lossy().to_string())
            .expect("stat")
            .is_none());
        assert!(read_document(file.to_string_lossy().to_string()).is_err());

        fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn returns_image_data_urls() {
        let dir = temp_dir("image");
        let file = dir.join("pixel.png");
        // 1x1 transparent PNG.
        const PIXEL: &[u8] = &[
            0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48,
            0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00,
            0x00, 0x1f, 0x15, 0xc4, 0x89, 0x00, 0x00, 0x00, 0x0a, 0x49, 0x44, 0x41, 0x54, 0x78,
            0x9c, 0x63, 0x00, 0x01, 0x00, 0x00, 0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00,
            0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
        ];
        fs::write(&file, PIXEL).expect("seed image");

        let data_url = read_image_data_url(file.to_string_lossy().to_string()).expect("image");
        assert!(data_url.starts_with("data:image/png;base64,"));

        fs::write(dir.join("notes.md"), "text").ok();
        assert!(read_image_data_url(dir.join("notes.md").to_string_lossy().to_string()).is_err());

        fs::remove_dir_all(&dir).ok();
    }
}
