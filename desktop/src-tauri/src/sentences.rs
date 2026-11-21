//! Banco de frases (Tatoeba) para "Explorar frases". É o mesmo arquivo SQLite do celular (assets/sentences.db), aberto **somente para
//! leitura** a partir da pasta de recursos do app. A tela manda a consulta e os parâmetros; só SELECT é aceito.

use std::sync::Mutex;

use rusqlite::types::{Value as SqlValue, ValueRef};
use rusqlite::{params_from_iter, Connection, OpenFlags};
use serde_json::{json, Map, Value};
use tauri::{AppHandle, Manager, State};

#[derive(Default)]
pub struct SentencesState(Mutex<Option<Connection>>);

/// Só consultas de leitura, e uma de cada vez (sem ponto e vírgula no meio): o banco já abre em modo somente leitura, isto é um segundo cinto.
pub fn is_read_only_query(sql: &str) -> bool {
    let trimmed = sql.trim().trim_end_matches(';').trim();
    let lower = trimmed.to_ascii_lowercase();
    lower.starts_with("select") && !trimmed.contains(';') && trimmed.len() <= 2000
}

fn to_sql(value: &Value) -> SqlValue {
    match value {
        Value::Null => SqlValue::Null,
        Value::Bool(b) => SqlValue::Integer(*b as i64),
        Value::Number(n) => n.as_i64().map(SqlValue::Integer).unwrap_or_else(|| SqlValue::Real(n.as_f64().unwrap_or(0.0))),
        Value::String(s) => SqlValue::Text(s.clone()),
        other => SqlValue::Text(other.to_string()),
    }
}

fn open(app: &AppHandle) -> Result<Connection, String> {
    let path = app.path().resource_dir().map_err(|e| e.to_string())?.join("sentences.db");
    if !path.is_file() {
        return Err("O banco de frases não está neste instalador.".to_string());
    }
    Connection::open_with_flags(&path, OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_NO_MUTEX).map_err(|e| e.to_string())
}

fn run(conn: &Connection, sql: &str, params: &[Value]) -> Result<Vec<Value>, String> {
    let mut statement = conn.prepare(sql).map_err(|e| e.to_string())?;
    let names: Vec<String> = statement.column_names().iter().map(|n| n.to_string()).collect();
    let mut rows = statement.query(params_from_iter(params.iter().map(to_sql))).map_err(|e| e.to_string())?;
    let mut out = Vec::new();
    while let Some(row) = rows.next().map_err(|e| e.to_string())? {
        let mut object = Map::new();
        for (i, name) in names.iter().enumerate() {
            let value = match row.get_ref(i).map_err(|e| e.to_string())? {
                ValueRef::Null => Value::Null,
                ValueRef::Integer(n) => json!(n),
                ValueRef::Real(f) => json!(f),
                ValueRef::Text(t) => Value::String(String::from_utf8_lossy(t).to_string()),
                ValueRef::Blob(_) => Value::Null,
            };
            object.insert(name.clone(), value);
        }
        out.push(Value::Object(object));
    }
    Ok(out)
}

#[tauri::command]
pub fn sentences_query(app: AppHandle, state: State<'_, SentencesState>, sql: String, params: Vec<Value>) -> Result<Vec<Value>, String> {
    if !is_read_only_query(&sql) {
        return Err("Só consultas de leitura são aceitas.".to_string());
    }
    let mut guard = state.0.lock().map_err(|_| "Banco ocupado.".to_string())?;
    if guard.is_none() {
        *guard = Some(open(&app)?);
    }
    let conn = guard.as_ref().ok_or_else(|| "Banco fechado.".to_string())?;
    run(conn, &sql, &params)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn memory() -> Connection {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch("CREATE TABLE sentences (id INTEGER, jp TEXT, pt TEXT, len INTEGER); INSERT INTO sentences VALUES (1, 'こんにちは', 'olá', 5), (2, 'ありがとう', 'obrigado', 5), (3, 'さようなら', 'tchau', 5);")
            .unwrap();
        conn
    }

    #[test]
    fn so_aceita_select_simples() {
        assert!(is_read_only_query("SELECT id FROM sentences"));
        assert!(is_read_only_query("  select 1;  "));
        for bad in ["DELETE FROM sentences", "UPDATE sentences SET jp = 'x'", "DROP TABLE sentences", "SELECT 1; DROP TABLE sentences", "PRAGMA writable_schema=1", ""] {
            assert!(!is_read_only_query(bad), "{bad}");
        }
    }

    #[test]
    fn devolve_linhas_com_os_nomes_das_colunas_e_usa_parametros() {
        let rows = run(&memory(), "SELECT id, jp, pt FROM sentences WHERE pt LIKE ? ORDER BY id LIMIT ?", &[json!("%o%"), json!(2)]).unwrap();
        assert_eq!(rows.len(), 2);
        assert_eq!(rows[0]["jp"], "こんにちは");
        assert_eq!(rows[0]["id"], 1);
        assert_eq!(rows[1]["pt"], "obrigado");
    }

    #[test]
    fn um_parametro_nao_vira_comando() {
        let rows = run(&memory(), "SELECT id FROM sentences WHERE jp = ?", &[json!("x'; DROP TABLE sentences; --")]).unwrap();
        assert!(rows.is_empty());
        assert_eq!(run(&memory(), "SELECT COUNT(*) AS n FROM sentences", &[]).unwrap()[0]["n"], 3);
    }

    #[test]
    fn o_banco_somente_leitura_recusa_escrita_mesmo_que_o_filtro_falhe() {
        let dir = std::env::temp_dir().join("moji-sentences-test.db");
        let _ = std::fs::remove_file(&dir);
        {
            let writable = Connection::open(&dir).unwrap();
            writable.execute_batch("CREATE TABLE t (a INTEGER); INSERT INTO t VALUES (1);").unwrap();
        }
        let ro = Connection::open_with_flags(&dir, OpenFlags::SQLITE_OPEN_READ_ONLY).unwrap();
        assert!(ro.execute("INSERT INTO t VALUES (2)", []).is_err());
        let _ = std::fs::remove_file(&dir);
    }
}
