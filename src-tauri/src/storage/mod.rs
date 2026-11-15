//! Layered file storage system (`launcher-data/` & `game-data/`).

pub mod accounts;
pub mod atomic;
pub mod backup;
pub mod config;
pub mod instances;
pub mod logger;
pub mod paths;
pub mod permissions;
pub mod resources;

#[cfg(test)]
pub(crate) fn test_tmp_dir(name: &str) -> std::path::PathBuf {
    let base = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("target")
        .join("test-tmp");
    let _ = std::fs::create_dir_all(&base);
    base.join(format!("{name}-{}", std::process::id()))
}
