//! `AccountStore` (`launcher-data/accounts.json`) and `KeychainAdapter`.
//!
//! `accounts.json` stores only non-sensitive metadata (UUID, username, skin URL,
//! provider, entitlements). Access and refresh tokens are stored in the OS
//! keychain (Windows Credential Manager / macOS Keychain / Linux Secret Service)
//! with an owner-only fallback vault when a headless environment has no keyring.

use super::atomic::{read_json_opt, write_json_atomic};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::{Path, PathBuf};

pub const ACCOUNTS_SCHEMA_VERSION: u32 = 1;
const KEYCHAIN_SERVICE: &str = "Open-source-Minecraft-launcher";

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct AccountEntitlementsMeta {
    pub java: bool,
    pub bedrock: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct AccountMetadata {
    pub id: String,
    pub provider: String,
    pub uuid: String,
    pub name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub skin_url: Option<String>,
    #[serde(default)]
    pub entitlements: AccountEntitlementsMeta,
    #[serde(default)]
    pub expires_at: u64,
    #[serde(default)]
    pub created_at: u64,
    #[serde(default)]
    pub last_used_at: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct AccountTokens {
    pub access_token: String,
    pub refresh_token: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub client_token: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AccountsRegistry {
    #[serde(default = "default_schema_version")]
    pub schema_version: u32,
    #[serde(default)]
    pub accounts: Vec<AccountMetadata>,
}

fn default_schema_version() -> u32 {
    ACCOUNTS_SCHEMA_VERSION
}

impl Default for AccountsRegistry {
    fn default() -> Self {
        Self {
            schema_version: ACCOUNTS_SCHEMA_VERSION,
            accounts: Vec::new(),
        }
    }
}

pub trait KeychainAdapter {
    fn set_secret(&self, key: &str, value: &str) -> Result<(), String>;
    fn get_secret(&self, key: &str) -> Option<String>;
    fn delete_secret(&self, key: &str) -> Result<(), String>;
}

/// OS-native keychain with an owner-only local vault fallback for headless Linux
/// or oversized tokens.
pub struct OsKeychain {
    fallback_dir: PathBuf,
}

impl OsKeychain {
    pub fn new(data_dir: &Path) -> Self {
        Self {
            fallback_dir: data_dir.join(".keystore"),
        }
    }

    fn fallback_file(&self) -> PathBuf {
        self.fallback_dir.join("vault.json")
    }

    fn write_fallback(&self, key: &str, value: &str) -> Result<(), String> {
        let mut map = read_json_opt::<HashMap<String, String>>(&self.fallback_file())?
            .unwrap_or_default();
        map.insert(key.to_string(), value.to_string());
        write_json_atomic(&self.fallback_file(), &map)?;
        super::permissions::restrict_owner_only(&self.fallback_file());
        Ok(())
    }

    fn read_fallback(&self, key: &str) -> Option<String> {
        let map = read_json_opt::<HashMap<String, String>>(&self.fallback_file()).ok()??;
        map.get(key).cloned()
    }

    fn delete_fallback(&self, key: &str) -> Result<(), String> {
        let file = self.fallback_file();
        if !file.exists() {
            return Ok(());
        }
        let mut map = read_json_opt::<HashMap<String, String>>(&file)?.unwrap_or_default();
        map.remove(key);
        write_json_atomic(&file, &map)?;
        super::permissions::restrict_owner_only(&file);
        Ok(())
    }
}

impl KeychainAdapter for OsKeychain {
    fn set_secret(&self, key: &str, value: &str) -> Result<(), String> {
        if !cfg!(test) && os_keychain_set(key, value).is_ok() {
            let _ = self.delete_fallback(key);
            return Ok(());
        }
        self.write_fallback(key, value)
    }

    fn get_secret(&self, key: &str) -> Option<String> {
        if cfg!(test) { return self.read_fallback(key); }
        os_keychain_get(key).or_else(|| self.read_fallback(key))
    }

    fn delete_secret(&self, key: &str) -> Result<(), String> {
        if !cfg!(test) { let _ = os_keychain_delete(key); }
        self.delete_fallback(key)
    }
}

#[cfg(target_os = "windows")]
mod win_cred {
    use std::ffi::c_void;
    use std::ptr::{null, null_mut};

    const CRED_TYPE_GENERIC: u32 = 1;
    const CRED_PERSIST_LOCAL_MACHINE: u32 = 2;
    const MAX_BLOB_BYTES: usize = 2400;

    #[repr(C)]
    struct FileTime {
        low: u32,
        high: u32,
    }

    #[repr(C)]
    struct CredentialW {
        flags: u32,
        cred_type: u32,
        target_name: *const u16,
        comment: *const u16,
        last_written: FileTime,
        credential_blob_size: u32,
        credential_blob: *mut u8,
        persist: u32,
        attribute_count: u32,
        attributes: *mut c_void,
        target_alias: *const u16,
        user_name: *const u16,
    }

    #[link(name = "advapi32")]
    unsafe extern "system" {
        fn CredWriteW(credential: *const CredentialW, flags: u32) -> i32;
        fn CredReadW(
            target_name: *const u16,
            cred_type: u32,
            flags: u32,
            credential: *mut *mut CredentialW,
        ) -> i32;
        fn CredDeleteW(target_name: *const u16, cred_type: u32, flags: u32) -> i32;
        fn CredFree(buffer: *mut c_void);
    }

    fn to_wide(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(std::iter::once(0)).collect()
    }

    pub fn set(target: &str, secret: &str) -> Result<(), String> {
        let bytes = secret.as_bytes();
        if bytes.len() > MAX_BLOB_BYTES {
            return Err("secret exceeds Credential Manager blob limit".to_string());
        }
        let target_w = to_wide(target);
        let user_w = to_wide(super::KEYCHAIN_SERVICE);
        let cred = CredentialW {
            flags: 0,
            cred_type: CRED_TYPE_GENERIC,
            target_name: target_w.as_ptr(),
            comment: null(),
            last_written: FileTime { low: 0, high: 0 },
            credential_blob_size: bytes.len() as u32,
            credential_blob: bytes.as_ptr() as *mut u8,
            persist: CRED_PERSIST_LOCAL_MACHINE,
            attribute_count: 0,
            attributes: null_mut(),
            target_alias: null(),
            user_name: user_w.as_ptr(),
        };
        let ok = unsafe { CredWriteW(&cred, 0) };
        if ok == 0 {
            Err("CredWriteW failed".to_string())
        } else {
            Ok(())
        }
    }

    pub fn get(target: &str) -> Option<String> {
        let target_w = to_wide(target);
        let mut ptr: *mut CredentialW = null_mut();
        let ok = unsafe { CredReadW(target_w.as_ptr(), CRED_TYPE_GENERIC, 0, &mut ptr) };
        if ok == 0 || ptr.is_null() {
            return None;
        }
        let result = unsafe {
            let cred = &*ptr;
            if cred.credential_blob.is_null() || cred.credential_blob_size == 0 {
                None
            } else {
                let slice = std::slice::from_raw_parts(
                    cred.credential_blob,
                    cred.credential_blob_size as usize,
                );
                String::from_utf8(slice.to_vec()).ok()
            }
        };
        unsafe { CredFree(ptr as *mut c_void) };
        result
    }

    pub fn delete(target: &str) -> Result<(), String> {
        let target_w = to_wide(target);
        let _ = unsafe { CredDeleteW(target_w.as_ptr(), CRED_TYPE_GENERIC, 0) };
        Ok(())
    }
}

fn target_name(key: &str) -> String {
    format!("{KEYCHAIN_SERVICE}:{key}")
}

fn os_keychain_set(key: &str, value: &str) -> Result<(), String> {
    let target = target_name(key);
    #[cfg(target_os = "windows")]
    {
        return win_cred::set(&target, value);
    }
    #[cfg(target_os = "macos")]
    {
        let status = std::process::Command::new("security")
            .args([
                "add-generic-password",
                "-U",
                "-s",
                KEYCHAIN_SERVICE,
                "-a",
                &target,
                "-w",
                value,
            ])
            .status()
            .map_err(|e| format!("security cli failed: {e}"))?;
        if status.success() {
            return Ok(());
        }
        return Err("security add-generic-password failed".to_string());
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        use std::io::Write;
        let mut child = std::process::Command::new("secret-tool")
            .args([
                "store",
                "--label",
                KEYCHAIN_SERVICE,
                "service",
                KEYCHAIN_SERVICE,
                "account",
                &target,
            ])
            .stdin(std::process::Stdio::piped())
            .spawn()
            .map_err(|e| format!("secret-tool failed: {e}"))?;
        if let Some(mut stdin) = child.stdin.take() {
            let _ = stdin.write_all(value.as_bytes());
        }
        let status = child.wait().map_err(|e| format!("secret-tool wait failed: {e}"))?;
        if status.success() {
            return Ok(());
        }
        return Err("secret-tool store failed".to_string());
    }
}

fn os_keychain_get(key: &str) -> Option<String> {
    let target = target_name(key);
    #[cfg(target_os = "windows")]
    {
        return win_cred::get(&target);
    }
    #[cfg(target_os = "macos")]
    {
        let out = std::process::Command::new("security")
            .args([
                "find-generic-password",
                "-s",
                KEYCHAIN_SERVICE,
                "-a",
                &target,
                "-w",
            ])
            .output()
            .ok()?;
        if !out.status.success() {
            return None;
        }
        return Some(String::from_utf8_lossy(&out.stdout).trim_end_matches('\n').to_string());
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        let out = std::process::Command::new("secret-tool")
            .args(["lookup", "service", KEYCHAIN_SERVICE, "account", &target])
            .output()
            .ok()?;
        if !out.status.success() {
            return None;
        }
        return Some(String::from_utf8_lossy(&out.stdout).to_string());
    }
}

fn os_keychain_delete(key: &str) -> Result<(), String> {
    let target = target_name(key);
    #[cfg(target_os = "windows")]
    {
        return win_cred::delete(&target);
    }
    #[cfg(target_os = "macos")]
    {
        let _ = std::process::Command::new("security")
            .args([
                "delete-generic-password",
                "-s",
                KEYCHAIN_SERVICE,
                "-a",
                &target,
            ])
            .status();
        return Ok(());
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        let _ = std::process::Command::new("secret-tool")
            .args(["clear", "service", KEYCHAIN_SERVICE, "account", &target])
            .status();
        return Ok(());
    }
}

/// Manages `accounts.json` metadata + keychain-backed tokens.
pub struct AccountStore<K: KeychainAdapter> {
    accounts_file: PathBuf,
    keychain: K,
}

impl AccountStore<OsKeychain> {
    pub fn open(data_dir: &Path) -> Self {
        Self {
            accounts_file: data_dir.join("accounts.json"),
            keychain: OsKeychain::new(data_dir),
        }
    }
}

impl<K: KeychainAdapter> AccountStore<K> {
    pub fn with_keychain(accounts_file: PathBuf, keychain: K) -> Self {
        Self {
            accounts_file,
            keychain,
        }
    }

    pub fn load_registry(&self) -> AccountsRegistry {
        read_json_opt::<AccountsRegistry>(&self.accounts_file)
            .ok()
            .flatten()
            .unwrap_or_default()
    }

    pub fn save_account(&self, meta: AccountMetadata, tokens: &AccountTokens) -> Result<(), String> {
        let token_json = serde_json::to_string(tokens)
            .map_err(|e| format!("序列化令牌失败: {e}"))?;
        self.keychain.set_secret(&meta.id, &token_json)?;
        self.save_metadata(meta)
    }

    // Full provider records already occupy their own keychain slot.
    pub fn save_metadata(&self, meta: AccountMetadata) -> Result<(), String> {

        let mut reg = self.load_registry();
        if let Some(existing) = reg.accounts.iter_mut().find(|a| a.id == meta.id) {
            *existing = meta;
        } else {
            reg.accounts.push(meta);
        }
        reg.schema_version = ACCOUNTS_SCHEMA_VERSION;
        write_json_atomic(&self.accounts_file, &reg)
    }

    pub fn get_account(&self, id: &str) -> Option<(AccountMetadata, AccountTokens)> {
        let reg = self.load_registry();
        let meta = reg.accounts.into_iter().find(|a| a.id == id)?;
        let token_json = self.keychain.get_secret(id)?;
        let tokens: AccountTokens = serde_json::from_str(&token_json).ok()?;
        Some((meta, tokens))
    }

    pub fn remove_account(&self, id: &str) -> Result<(), String> {
        let _ = self.keychain.delete_secret(id);
        let mut reg = self.load_registry();
        let before = reg.accounts.len();
        reg.accounts.retain(|a| a.id != id);
        if reg.accounts.len() != before && self.accounts_file.exists() {
            write_json_atomic(&self.accounts_file, &reg)?;
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Mutex;

    struct MemoryKeychain(Mutex<HashMap<String, String>>);

    impl KeychainAdapter for MemoryKeychain {
        fn set_secret(&self, key: &str, value: &str) -> Result<(), String> {
            self.0.lock().unwrap().insert(key.to_string(), value.to_string());
            Ok(())
        }
        fn get_secret(&self, key: &str) -> Option<String> {
            self.0.lock().unwrap().get(key).cloned()
        }
        fn delete_secret(&self, key: &str) -> Result<(), String> {
            self.0.lock().unwrap().remove(key);
            Ok(())
        }
    }

    #[test]
    fn accounts_json_never_contains_tokens() {
        let dir = crate::storage::test_tmp_dir("acct");
        let file = dir.join("accounts.json");
        let store = AccountStore::with_keychain(file.clone(), MemoryKeychain(Mutex::new(HashMap::new())));

        let meta = AccountMetadata {
            id: "ms:1234".to_string(),
            provider: "microsoft".to_string(),
            uuid: "1234".to_string(),
            name: "Steve".to_string(),
            skin_url: None,
            entitlements: AccountEntitlementsMeta { java: true, bedrock: false },
            expires_at: 9999999999,
            created_at: 100,
            last_used_at: 100,
        };
        let tokens = AccountTokens {
            access_token: "SECRET_ACCESS_TOKEN".to_string(),
            refresh_token: "SECRET_REFRESH_TOKEN".to_string(),
            client_token: None,
        };

        store.save_account(meta.clone(), &tokens).unwrap();
        let raw = std::fs::read_to_string(&file).unwrap();
        assert!(!raw.contains("SECRET_ACCESS_TOKEN"));
        assert!(!raw.contains("SECRET_REFRESH_TOKEN"));
        assert!(raw.contains("Steve"));

        let (loaded_meta, loaded_tokens) = store.get_account("ms:1234").unwrap();
        assert_eq!(loaded_meta, meta);
        assert_eq!(loaded_tokens, tokens);

        store.remove_account("ms:1234").unwrap();
        assert!(store.get_account("ms:1234").is_none());

        let _ = std::fs::remove_dir_all(&dir);
    }
}
