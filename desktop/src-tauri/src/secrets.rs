//! Chaves de API no Gerenciador de Credenciais do Windows (crate keyring). Só nomes do app são aceitos, e o valor nunca é gravado em arquivo
//! nem entra no backup.

use keyring::Entry;

const SERVICE: &str = "com.edi.mojidojo";

fn checked(name: &str) -> Result<&str, String> {
    let ok = name.starts_with("moji_ai_key_") && name.len() <= 40 && name.chars().all(|c| c.is_ascii_alphanumeric() || c == '_');
    if ok {
        Ok(name)
    } else {
        Err("Nome de segredo inválido.".to_string())
    }
}

#[tauri::command]
pub fn secret_get(name: String) -> Result<Option<String>, String> {
    let entry = Entry::new(SERVICE, checked(&name)?).map_err(|e| e.to_string())?;
    match entry.get_password() {
        Ok(value) => Ok(Some(value)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

#[tauri::command]
pub fn secret_set(name: String, value: String) -> Result<(), String> {
    Entry::new(SERVICE, checked(&name)?).map_err(|e| e.to_string())?.set_password(&value).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn secret_remove(name: String) -> Result<(), String> {
    match Entry::new(SERVICE, checked(&name)?).map_err(|e| e.to_string())?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}

#[cfg(test)]
mod tests {
    use super::checked;

    #[test]
    fn so_aceita_os_nomes_das_chaves_do_app() {
        assert!(checked("moji_ai_key_gemini").is_ok());
        assert!(checked("moji_ai_key_custom").is_ok());
        for bad in ["", "outra_coisa", "moji_ai_key_../x", "moji_ai_key_a b", "moji_ai_key_ççç"] {
            assert!(checked(bad).is_err(), "{bad}");
        }
    }
}
