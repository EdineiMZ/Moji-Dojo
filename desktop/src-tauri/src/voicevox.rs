//! Voz de anime (VOICEVOX CORE) no Windows. Espelha o módulo nativo do Android (modules/voicevox): o motor é a DLL oficial
//! `voicevox_core.dll` (API C 0.17), carregada em tempo de execução junto com o ONNX Runtime e o dicionário do Open JTalk,
//! que vão dentro do instalador. As vozes (.vvm) NÃO vão no instalador: a pessoa baixa as que quiser, aceitando os termos de
//! cada personagem na tela, e o download confere o SHA-256 oficial. A síntese devolve os bytes de um WAV (com cache em disco).

use std::collections::HashMap;
use std::ffi::{c_char, c_void, CStr, CString};
use std::fs;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::UNIX_EPOCH;

use futures_util::StreamExt;
use libloading::Library;
use serde::Serialize;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use tauri::{AppHandle, Emitter, Manager, State};
use tokio::io::AsyncWriteExt;

const DICT_DIR: &str = "dict/open_jtalk_dic_utf_8-1.11";
const CORE_DLL: &str = "voicevox_core.dll";
const ONNX_DLL: &str = "voicevox_onnxruntime.dll";
/// Pico alvo do WAV (PCM de 16 bits) e ganho máximo: o motor entrega cada personagem num volume diferente.
const TARGET_PEAK: f64 = 26000.0;
const MAX_GAIN: f64 = 8.0;
const CACHE_LIMIT_BYTES: u64 = 120 * 1024 * 1024;

// ---------- API C do VOICEVOX CORE 0.17 ----------

#[repr(C)]
#[derive(Clone, Copy)]
struct LoadOnnxruntimeOptions {
    filename: *const c_char,
}
#[repr(C)]
#[derive(Clone, Copy)]
struct InitializeOptions {
    acceleration_mode: i32,
    cpu_num_threads: u16,
}
#[repr(C)]
#[derive(Clone, Copy)]
struct LoadVoiceModelOptions {
    on_existing: i32,
}
#[repr(C)]
#[derive(Clone, Copy)]
struct SynthesisOptions {
    enable_interrogative_upspeak: bool,
}

type Code = i32;

/// Motor carregado: biblioteca, ONNX Runtime, Open JTalk e o sintetizador (ponteiros do C; só usados com o Mutex travado).
struct Core {
    lib: Library,
    jtalk: *mut c_void,
    synth: *mut c_void,
}
unsafe impl Send for Core {}

impl Drop for Core {
    fn drop(&mut self) {
        unsafe {
            if let Ok(f) = self.lib.get::<unsafe extern "C" fn(*mut c_void)>(b"voicevox_synthesizer_delete\0") {
                f(self.synth);
            }
            if let Ok(f) = self.lib.get::<unsafe extern "C" fn(*mut c_void)>(b"voicevox_open_jtalk_rc_delete\0") {
                f(self.jtalk);
            }
        }
    }
}

#[derive(Default)]
struct Inner {
    core: Option<Core>,
    /// nome do arquivo (.vvm) → id do modelo no motor
    loaded: HashMap<String, [u8; 16]>,
    speakers: Value,
}

#[derive(Default)]
pub struct VoicevoxState {
    inner: Mutex<Inner>,
    cancel: Arc<AtomicBool>,
}

#[derive(Debug, Serialize)]
pub struct VvError {
    code: String,
    message: String,
}

impl VvError {
    fn new(code: &str, message: impl Into<String>) -> Self {
        Self { code: code.to_string(), message: message.into() }
    }
}

type VvResult<T> = Result<T, VvError>;

// ---------- pastas ----------

fn engine_dir(app: &AppHandle) -> VvResult<PathBuf> {
    let base = app.path().resource_dir().map_err(|e| VvError::new("NO_DIR", e.to_string()))?;
    Ok(base.join("voicevox"))
}

fn models_dir(app: &AppHandle) -> VvResult<PathBuf> {
    let dir = app.path().app_local_data_dir().map_err(|e| VvError::new("NO_DIR", e.to_string()))?.join("voicevox-models");
    fs::create_dir_all(&dir).map_err(|e| VvError::new("NO_DIR", e.to_string()))?;
    Ok(dir)
}

fn cache_dir(app: &AppHandle) -> VvResult<PathBuf> {
    let dir = app.path().app_cache_dir().map_err(|e| VvError::new("NO_DIR", e.to_string()))?.join("voicevox");
    fs::create_dir_all(&dir).map_err(|e| VvError::new("NO_DIR", e.to_string()))?;
    Ok(dir)
}

fn engine_installed(app: &AppHandle) -> bool {
    match engine_dir(app) {
        Ok(dir) => dir.join(CORE_DLL).is_file() && dir.join(ONNX_DLL).is_file() && dir.join(DICT_DIR).join("sys.dic").is_file(),
        Err(_) => false,
    }
}

/// Só nomes simples de arquivo de voz ("0.vvm"): nada de caminho.
pub fn checked_name(name: &str) -> VvResult<&str> {
    let ok = !name.is_empty()
        && name.len() <= 64
        && name.ends_with(".vvm")
        && name.chars().all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '_' || c == '-')
        && !name.contains("..");
    if ok {
        Ok(name)
    } else {
        Err(VvError::new("BAD_NAME", "Nome de voz inválido."))
    }
}

fn installed_models_in(dir: &Path) -> Vec<String> {
    let mut names: Vec<String> = fs::read_dir(dir)
        .map(|it| it.filter_map(|e| e.ok()).map(|e| e.file_name().to_string_lossy().to_string()).filter(|n| n.ends_with(".vvm")).collect())
        .unwrap_or_default();
    names.sort_by_key(|n| n.trim_end_matches(".vvm").parse::<u32>().unwrap_or(u32::MAX));
    names
}

// ---------- motor ----------

fn cstr(text: &str) -> VvResult<CString> {
    CString::new(text).map_err(|_| VvError::new("BAD_TEXT", "O texto tem um caractere inválido."))
}

fn message_of(core: &Core, code: Code) -> String {
    unsafe {
        match core.lib.get::<unsafe extern "C" fn(Code) -> *const c_char>(b"voicevox_error_result_to_message\0") {
            Ok(f) => {
                let ptr = f(code);
                if ptr.is_null() {
                    format!("código {code}")
                } else {
                    CStr::from_ptr(ptr).to_string_lossy().to_string()
                }
            }
            Err(_) => format!("código {code}"),
        }
    }
}

fn build_core(app: &AppHandle) -> VvResult<Core> {
    let dir = engine_dir(app)?;
    unsafe {
        let lib = Library::new(dir.join(CORE_DLL)).map_err(|e| VvError::new("PREPARE_FAILED", format!("Não abri o motor do VOICEVOX: {e}")))?;
        let make_onnx_opts: libloading::Symbol<unsafe extern "C" fn() -> LoadOnnxruntimeOptions> =
            lib.get(b"voicevox_make_default_load_onnxruntime_options\0").map_err(|e| VvError::new("PREPARE_FAILED", e.to_string()))?;
        let load_onnx: libloading::Symbol<unsafe extern "C" fn(LoadOnnxruntimeOptions, *mut *const c_void) -> Code> =
            lib.get(b"voicevox_onnxruntime_load_once\0").map_err(|e| VvError::new("PREPARE_FAILED", e.to_string()))?;
        let onnx_path = cstr(&dir.join(ONNX_DLL).to_string_lossy())?;
        let mut opts = make_onnx_opts();
        opts.filename = onnx_path.as_ptr();
        let mut onnx: *const c_void = std::ptr::null();
        let code = load_onnx(opts, &mut onnx);
        if code != 0 {
            let tmp = Core { lib, jtalk: std::ptr::null_mut(), synth: std::ptr::null_mut() };
            let msg = message_of(&tmp, code);
            std::mem::forget(tmp);
            return Err(VvError::new("PREPARE_FAILED", format!("Não consegui iniciar o ONNX Runtime: {msg}")));
        }

        let jtalk_new: libloading::Symbol<unsafe extern "C" fn(*const c_char, *mut *mut c_void) -> Code> =
            lib.get(b"voicevox_open_jtalk_rc_new\0").map_err(|e| VvError::new("PREPARE_FAILED", e.to_string()))?;
        let dict = cstr(&dir.join(DICT_DIR).to_string_lossy())?;
        let mut jtalk: *mut c_void = std::ptr::null_mut();
        let code = jtalk_new(dict.as_ptr(), &mut jtalk);
        if code != 0 {
            let tmp = Core { lib, jtalk: std::ptr::null_mut(), synth: std::ptr::null_mut() };
            let msg = message_of(&tmp, code);
            std::mem::forget(tmp);
            return Err(VvError::new("PREPARE_FAILED", format!("Não consegui abrir o dicionário do Open JTalk: {msg}")));
        }

        let make_init: libloading::Symbol<unsafe extern "C" fn() -> InitializeOptions> =
            lib.get(b"voicevox_make_default_initialize_options\0").map_err(|e| VvError::new("PREPARE_FAILED", e.to_string()))?;
        let synth_new: libloading::Symbol<unsafe extern "C" fn(*const c_void, *const c_void, InitializeOptions, *mut *mut c_void) -> Code> =
            lib.get(b"voicevox_synthesizer_new\0").map_err(|e| VvError::new("PREPARE_FAILED", e.to_string()))?;
        let mut init = make_init();
        init.acceleration_mode = 1; // CPU: funciona em qualquer PC
        let mut synth: *mut c_void = std::ptr::null_mut();
        let code = synth_new(onnx, jtalk, init, &mut synth);
        if code != 0 {
            let tmp = Core { lib, jtalk, synth: std::ptr::null_mut() };
            let msg = message_of(&tmp, code);
            return Err(VvError::new("PREPARE_FAILED", format!("Não consegui criar o sintetizador: {msg}")));
        }
        Ok(Core { lib, jtalk, synth })
    }
}

fn load_model(core: &Core, path: &Path) -> VvResult<[u8; 16]> {
    unsafe {
        let open: libloading::Symbol<unsafe extern "C" fn(*const c_char, *mut *mut c_void) -> Code> =
            core.lib.get(b"voicevox_voice_model_file_open\0").map_err(|e| VvError::new("LOAD_FAILED", e.to_string()))?;
        let model_id: libloading::Symbol<unsafe extern "C" fn(*const c_void, *mut [u8; 16])> =
            core.lib.get(b"voicevox_voice_model_file_id\0").map_err(|e| VvError::new("LOAD_FAILED", e.to_string()))?;
        let delete: libloading::Symbol<unsafe extern "C" fn(*mut c_void)> =
            core.lib.get(b"voicevox_voice_model_file_delete\0").map_err(|e| VvError::new("LOAD_FAILED", e.to_string()))?;
        let make_opts: libloading::Symbol<unsafe extern "C" fn() -> LoadVoiceModelOptions> =
            core.lib.get(b"voicevox_make_default_load_voice_model_options\0").map_err(|e| VvError::new("LOAD_FAILED", e.to_string()))?;
        let load: libloading::Symbol<unsafe extern "C" fn(*const c_void, *const c_void, LoadVoiceModelOptions) -> Code> =
            core.lib.get(b"voicevox_synthesizer_load_voice_model\0").map_err(|e| VvError::new("LOAD_FAILED", e.to_string()))?;

        let p = cstr(&path.to_string_lossy())?;
        let mut model: *mut c_void = std::ptr::null_mut();
        let code = open(p.as_ptr(), &mut model);
        if code != 0 {
            return Err(VvError::new("LOAD_FAILED", format!("A voz não abriu: {}", message_of(core, code))));
        }
        let mut id = [0u8; 16];
        model_id(model, &mut id);
        let code = load(core.synth, model, make_opts());
        delete(model);
        if code != 0 {
            return Err(VvError::new("LOAD_FAILED", format!("A voz não carregou: {}", message_of(core, code))));
        }
        Ok(id)
    }
}

fn unload_model(core: &Core, id: &[u8; 16]) {
    unsafe {
        if let Ok(f) = core.lib.get::<unsafe extern "C" fn(*const c_void, *const u8) -> Code>(b"voicevox_synthesizer_unload_voice_model\0") {
            f(core.synth, id.as_ptr());
        }
    }
}

/// Personagens e estilos de fala das vozes carregadas: [{ name, styles: [{ id, name }] }].
fn read_speakers(core: &Core) -> VvResult<Value> {
    unsafe {
        let metas: libloading::Symbol<unsafe extern "C" fn(*const c_void) -> *mut c_char> =
            core.lib.get(b"voicevox_synthesizer_create_metas_json\0").map_err(|e| VvError::new("PREPARE_FAILED", e.to_string()))?;
        let free: libloading::Symbol<unsafe extern "C" fn(*mut c_char)> =
            core.lib.get(b"voicevox_string_free\0").map_err(|e| VvError::new("PREPARE_FAILED", e.to_string()))?;
        let ptr = metas(core.synth);
        if ptr.is_null() {
            return Ok(json!([]));
        }
        let text = CStr::from_ptr(ptr).to_string_lossy().to_string();
        free(ptr);
        let parsed: Value = serde_json::from_str(&text).map_err(|e| VvError::new("PREPARE_FAILED", e.to_string()))?;
        Ok(speakers_from_metas(&parsed))
    }
}

pub fn speakers_from_metas(metas: &Value) -> Value {
    let list = metas.as_array().cloned().unwrap_or_default();
    let speakers: Vec<Value> = list
        .iter()
        .filter_map(|meta| {
            let name = meta.get("name")?.as_str()?;
            let styles: Vec<Value> = meta
                .get("styles")?
                .as_array()?
                .iter()
                .filter(|s| s.get("type").and_then(|t| t.as_str()).map_or(true, |t| t == "talk" || t == "streaming_talk"))
                .filter_map(|s| Some(json!({ "id": s.get("id")?.as_u64()?, "name": s.get("name")?.as_str()? })))
                .collect();
            if styles.is_empty() {
                None
            } else {
                Some(json!({ "name": name, "styles": styles }))
            }
        })
        .collect();
    Value::Array(speakers)
}

/// Deixa no motor exatamente as vozes que estão na pasta: carrega as novas e descarrega as que foram apagadas.
fn sync_models(inner: &mut Inner, dir: &Path) -> VvResult<()> {
    let on_disk = installed_models_in(dir);
    let Some(core) = inner.core.as_ref() else { return Ok(()) };
    let gone: Vec<String> = inner.loaded.keys().filter(|n| !on_disk.contains(n)).cloned().collect();
    for name in gone {
        if let Some(id) = inner.loaded.remove(&name) {
            unload_model(core, &id);
        }
    }
    for name in on_disk {
        if inner.loaded.contains_key(&name) {
            continue;
        }
        let id = load_model(core, &dir.join(&name))?;
        inner.loaded.insert(name, id);
    }
    inner.speakers = read_speakers(core)?;
    Ok(())
}

fn prepare_locked(app: &AppHandle, inner: &mut Inner) -> VvResult<Value> {
    if !engine_installed(app) {
        return Err(VvError::new("NOT_INSTALLED", "O motor do VOICEVOX não está neste instalador."));
    }
    let dir = models_dir(app)?;
    if inner.core.is_none() && installed_models_in(&dir).is_empty() {
        return Err(VvError::new("NO_MODELS", "Nenhuma voz foi baixada ainda."));
    }
    if inner.core.is_none() {
        inner.core = Some(build_core(app)?);
    }
    sync_models(inner, &dir)?;
    Ok(inner.speakers.clone())
}

// ---------- áudio ----------

/// Deixa o pico do WAV (PCM de 16 bits) em TARGET_PEAK. Mesma regra do módulo Android.
pub fn normalize_peak(wav: &[u8]) -> Vec<u8> {
    let mut pos = 12usize;
    while pos + 8 <= wav.len() {
        let id = &wav[pos..pos + 4];
        let size = i32::from_le_bytes([wav[pos + 4], wav[pos + 5], wav[pos + 6], wav[pos + 7]]);
        if id != b"data" {
            if size < 0 {
                return wav.to_vec();
            }
            pos += 8 + size as usize + (size as usize & 1);
            continue;
        }
        let start = pos + 8;
        let end = if size <= 0 { wav.len() } else { wav.len().min(start + size as usize) };
        let sample = |at: usize| i16::from_le_bytes([wav[at], wav[at + 1]]) as i32;
        let mut peak = 0i32;
        let mut i = start;
        while i + 1 < end {
            peak = peak.max(sample(i).abs());
            i += 2;
        }
        if peak < 200 {
            return wav.to_vec();
        }
        let gain = (TARGET_PEAK / peak as f64).min(MAX_GAIN);
        if (gain - 1.0).abs() < 0.05 {
            return wav.to_vec();
        }
        let mut out = wav.to_vec();
        let mut i = start;
        while i + 1 < end {
            let v = ((sample(i) as f64 * gain).round() as i32).clamp(-32768, 32767) as i16;
            out[i..i + 2].copy_from_slice(&v.to_le_bytes());
            i += 2;
        }
        return out;
    }
    wav.to_vec()
}

fn cache_key(style: u32, speed: f64, pitch: f64, intonation: f64, text: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(format!("v3|{style}|{speed}|{pitch}|{intonation}|{text}").as_bytes());
    hasher.finalize().iter().take(20).map(|b| format!("{b:02x}")).collect()
}

fn trim_cache(dir: &Path) {
    let mut files: Vec<(PathBuf, u64, u64)> = fs::read_dir(dir)
        .map(|it| {
            it.filter_map(|e| e.ok())
                .filter_map(|e| {
                    let meta = e.metadata().ok()?;
                    meta.is_file().then(|| (e.path(), meta.len(), meta.modified().ok().and_then(|m| m.duration_since(UNIX_EPOCH).ok()).map_or(0, |d| d.as_secs())))
                })
                .collect()
        })
        .unwrap_or_default();
    files.sort_by_key(|f| f.2);
    let mut total: u64 = files.iter().map(|f| f.1).sum();
    for (path, len, _) in files {
        if total <= CACHE_LIMIT_BYTES {
            break;
        }
        total = total.saturating_sub(len);
        let _ = fs::remove_file(path);
    }
}

fn synthesize_locked(core: &Core, text: &str, style: u32, speed: f64, pitch: f64, intonation: f64) -> VvResult<Vec<u8>> {
    unsafe {
        let create_query: libloading::Symbol<unsafe extern "C" fn(*const c_void, *const c_char, u32, *mut *mut c_char) -> Code> =
            core.lib.get(b"voicevox_synthesizer_create_audio_query\0").map_err(|e| VvError::new("SYNTH_FAILED", e.to_string()))?;
        let synthesis: libloading::Symbol<unsafe extern "C" fn(*const c_void, *const c_char, u32, SynthesisOptions, *mut usize, *mut *mut u8) -> Code> =
            core.lib.get(b"voicevox_synthesizer_synthesis\0").map_err(|e| VvError::new("SYNTH_FAILED", e.to_string()))?;
        let make_opts: libloading::Symbol<unsafe extern "C" fn() -> SynthesisOptions> =
            core.lib.get(b"voicevox_make_default_synthesis_options\0").map_err(|e| VvError::new("SYNTH_FAILED", e.to_string()))?;
        let free_json: libloading::Symbol<unsafe extern "C" fn(*mut c_char)> =
            core.lib.get(b"voicevox_string_free\0").map_err(|e| VvError::new("SYNTH_FAILED", e.to_string()))?;
        let free_wav: libloading::Symbol<unsafe extern "C" fn(*mut u8)> =
            core.lib.get(b"voicevox_wav_free\0").map_err(|e| VvError::new("SYNTH_FAILED", e.to_string()))?;

        let c_text = cstr(text)?;
        let mut query_ptr: *mut c_char = std::ptr::null_mut();
        let code = create_query(core.synth, c_text.as_ptr(), style, &mut query_ptr);
        if code != 0 {
            return Err(VvError::new("SYNTH_FAILED", format!("Falha ao preparar a fala: {}", message_of(core, code))));
        }
        let query_text = CStr::from_ptr(query_ptr).to_string_lossy().to_string();
        free_json(query_ptr);

        let mut query: Value = serde_json::from_str(&query_text).map_err(|e| VvError::new("SYNTH_FAILED", e.to_string()))?;
        query["speedScale"] = json!(speed);
        query["pitchScale"] = json!(pitch);
        query["intonationScale"] = json!(intonation);
        let c_query = cstr(&query.to_string())?;

        let mut len: usize = 0;
        let mut wav_ptr: *mut u8 = std::ptr::null_mut();
        let code = synthesis(core.synth, c_query.as_ptr(), style, make_opts(), &mut len, &mut wav_ptr);
        if code != 0 || wav_ptr.is_null() {
            return Err(VvError::new("SYNTH_FAILED", format!("Falha ao sintetizar: {}", message_of(core, code))));
        }
        let wav = std::slice::from_raw_parts(wav_ptr, len).to_vec();
        free_wav(wav_ptr);
        Ok(normalize_peak(&wav))
    }
}

// ---------- comandos ----------

#[tauri::command]
pub fn vv_is_installed(app: AppHandle) -> bool {
    engine_installed(&app)
}

#[tauri::command]
pub fn vv_models_path(app: AppHandle) -> VvResult<String> {
    Ok(models_dir(&app)?.to_string_lossy().to_string())
}

#[tauri::command]
pub fn vv_installed_models(app: AppHandle) -> VvResult<Vec<String>> {
    Ok(installed_models_in(&models_dir(&app)?))
}

#[tauri::command]
pub fn vv_partial_bytes(app: AppHandle) -> VvResult<HashMap<String, u64>> {
    let dir = models_dir(&app)?;
    let mut out = HashMap::new();
    if let Ok(entries) = fs::read_dir(dir) {
        for entry in entries.filter_map(|e| e.ok()) {
            let name = entry.file_name().to_string_lossy().to_string();
            if let Some(base) = name.strip_suffix(".part") {
                if checked_name(base).is_ok() {
                    out.insert(base.to_string(), entry.metadata().map(|m| m.len()).unwrap_or(0));
                }
            }
        }
    }
    Ok(out)
}

#[tauri::command]
pub fn vv_cancel_download(state: State<'_, VoicevoxState>) {
    state.cancel.store(true, Ordering::SeqCst);
}

fn sha256_of(path: &Path) -> std::io::Result<String> {
    let mut file = fs::File::open(path)?;
    let mut hasher = Sha256::new();
    let mut buf = vec![0u8; 1 << 16];
    loop {
        let n = file.read(&mut buf)?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
    }
    Ok(hasher.finalize().iter().map(|b| format!("{b:02x}")).collect())
}

#[tauri::command]
pub async fn vv_download_model(app: AppHandle, state: State<'_, VoicevoxState>, name: String, url: String, expected_bytes: u64, sha256: String) -> VvResult<()> {
    checked_name(&name)?;
    if !url.starts_with("https://") {
        return Err(VvError::new("BAD_URL", "Endereço de download inválido."));
    }
    let part = models_dir(&app)?.join(format!("{name}.part"));
    state.cancel.store(false, Ordering::SeqCst);
    let mut have = fs::metadata(&part).map(|m| m.len()).unwrap_or(0);
    if have > expected_bytes {
        let _ = fs::remove_file(&part);
        have = 0;
    }
    if have < expected_bytes {
        let client = reqwest::Client::builder()
            .user_agent("MojiDojo")
            .connect_timeout(std::time::Duration::from_secs(20))
            .redirect(reqwest::redirect::Policy::custom(|attempt| {
                if attempt.url().scheme() == "https" && attempt.previous().len() < 6 {
                    attempt.follow()
                } else {
                    attempt.error("O download tentou sair do HTTPS.")
                }
            }))
            .build()
            .map_err(|e| VvError::new("NETWORK", e.to_string()))?;
        let mut request = client.get(&url);
        if have > 0 {
            request = request.header("Range", format!("bytes={have}-"));
        }
        let response = request.send().await.map_err(|e| VvError::new("NETWORK", format!("Sem conexão com o servidor. Dá para continuar de onde parou. ({e})")))?;
        let status = response.status().as_u16();
        let append = match status {
            200 => {
                // O servidor ignorou o pedido de continuar: o arquivo vem inteiro, então recomeça do zero.
                if have > 0 {
                    have = 0;
                    let _ = fs::remove_file(&part);
                }
                false
            }
            206 => true,
            416 => {
                let _ = fs::remove_file(&part);
                return Err(VvError::new("RANGE", "O arquivo parcial não servia mais e foi descartado. Tente de novo."));
            }
            other => return Err(VvError::new(&format!("HTTP_{other}"), format!("O servidor respondeu {other} ao pedido da voz."))),
        };
        let mut file = tokio::fs::OpenOptions::new()
            .create(true)
            .write(true)
            .append(append)
            .truncate(!append)
            .open(&part)
            .await
            .map_err(|e| VvError::new("MOVE_FAILED", e.to_string()))?;
        let mut stream = response.bytes_stream();
        let mut total = have;
        let mut last_emit = std::time::Instant::now() - std::time::Duration::from_secs(1);
        while let Some(chunk) = stream.next().await {
            if state.cancel.load(Ordering::SeqCst) {
                let _ = file.flush().await;
                return Err(VvError::new("CANCELLED", "Download cancelado."));
            }
            let chunk = chunk.map_err(|e| VvError::new("NETWORK", format!("A conexão caiu no meio do download. Dá para continuar de onde parou. ({e})")))?;
            file.write_all(&chunk).await.map_err(|e| VvError::new("MOVE_FAILED", e.to_string()))?;
            total += chunk.len() as u64;
            if last_emit.elapsed().as_millis() > 200 {
                let _ = app.emit("vv-download-progress", json!({ "file": name, "bytes": total }));
                last_emit = std::time::Instant::now();
            }
        }
        file.flush().await.map_err(|e| VvError::new("MOVE_FAILED", e.to_string()))?;
        let _ = app.emit("vv-download-progress", json!({ "file": name, "bytes": total }));
    }
    let got = fs::metadata(&part).map(|m| m.len()).unwrap_or(0);
    if got != expected_bytes {
        return Err(VvError::new("INCOMPLETE", format!("O download parou antes do fim ({got} de {expected_bytes} bytes). Dá para continuar de onde parou.")));
    }
    let digest = tauri::async_runtime::spawn_blocking({
        let part = part.clone();
        move || sha256_of(&part)
    })
    .await
    .map_err(|e| VvError::new("BAD_HASH", e.to_string()))?
    .map_err(|e| VvError::new("BAD_HASH", e.to_string()))?;
    if !digest.eq_ignore_ascii_case(&sha256) {
        let _ = fs::remove_file(&part);
        return Err(VvError::new("BAD_HASH", "O arquivo baixado não confere com o SHA-256 oficial e foi descartado. Tente baixar de novo."));
    }
    Ok(())
}

#[tauri::command]
pub fn vv_commit_model(app: AppHandle, state: State<'_, VoicevoxState>, name: String, expected_bytes: u64) -> VvResult<Vec<String>> {
    checked_name(&name)?;
    let dir = models_dir(&app)?;
    let part = dir.join(format!("{name}.part"));
    let got = fs::metadata(&part).map(|m| m.len()).unwrap_or(0);
    if got != expected_bytes {
        let _ = fs::remove_file(&part);
        return Err(VvError::new("BAD_SIZE", format!("O download veio incompleto ({got} de {expected_bytes} bytes). Tente de novo.")));
    }
    let target = dir.join(&name);
    let mut inner = state.inner.lock().map_err(|_| VvError::new("LOCK", "Motor ocupado."))?;
    // Uma voz com o mesmo nome (baixada de novo) sai do motor antes de o arquivo ser trocado.
    if let (Some(id), Some(core)) = (inner.loaded.remove(&name), inner.core.as_ref()) {
        unload_model(core, &id);
    }
    let _ = fs::remove_file(&target);
    fs::rename(&part, &target).map_err(|_| VvError::new("MOVE_FAILED", "Não consegui guardar a voz baixada."))?;
    if inner.core.is_some() {
        if let Err(e) = sync_models(&mut inner, &dir) {
            let _ = fs::remove_file(&target);
            inner.loaded.remove(&name);
            return Err(VvError::new("LOAD_FAILED", format!("A voz baixada não abriu ({}). Tente baixar de novo.", e.message)));
        }
    }
    Ok(installed_models_in(&dir))
}

#[tauri::command]
pub fn vv_remove_model(app: AppHandle, state: State<'_, VoicevoxState>, name: String) -> VvResult<Vec<String>> {
    checked_name(&name)?;
    let dir = models_dir(&app)?;
    let mut inner = state.inner.lock().map_err(|_| VvError::new("LOCK", "Motor ocupado."))?;
    let _ = fs::remove_file(dir.join(&name));
    let _ = fs::remove_file(dir.join(format!("{name}.part")));
    if inner.core.is_some() {
        sync_models(&mut inner, &dir).map_err(|e| VvError::new("UNLOAD_FAILED", format!("Não consegui descarregar a voz: {}", e.message)))?;
    }
    Ok(installed_models_in(&dir))
}

#[tauri::command]
pub async fn vv_prepare(app: AppHandle) -> VvResult<Value> {
    let app2 = app.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let state = app2.state::<VoicevoxState>();
        let mut inner = state.inner.lock().map_err(|_| VvError::new("LOCK", "Motor ocupado."))?;
        prepare_locked(&app2, &mut inner)
    })
    .await
    .map_err(|e| VvError::new("PREPARE_FAILED", e.to_string()))?
}

#[tauri::command]
pub async fn vv_synthesize(app: AppHandle, text: String, style_id: u32, speed: f64, pitch: f64, intonation: f64) -> VvResult<tauri::ipc::Response> {
    let clean = text.trim().to_string();
    if clean.is_empty() {
        return Err(VvError::new("EMPTY_TEXT", "Texto vazio."));
    }
    let speed = speed.clamp(0.5, 1.6);
    let pitch = pitch.clamp(-0.15, 0.15);
    let intonation = intonation.clamp(0.5, 1.5);
    let cache = cache_dir(&app)?;
    let file = cache.join(format!("{}.wav", cache_key(style_id, speed, pitch, intonation, &clean)));
    if let Ok(bytes) = fs::read(&file) {
        if bytes.len() > 44 {
            return Ok(tauri::ipc::Response::new(bytes));
        }
    }
    let app2 = app.clone();
    let bytes = tauri::async_runtime::spawn_blocking(move || -> VvResult<Vec<u8>> {
        let state = app2.state::<VoicevoxState>();
        let mut inner = state.inner.lock().map_err(|_| VvError::new("LOCK", "Motor ocupado."))?;
        prepare_locked(&app2, &mut inner)?;
        let core = inner.core.as_ref().ok_or_else(|| VvError::new("NOT_READY", "O VOICEVOX não está pronto."))?;
        synthesize_locked(core, &clean, style_id, speed, pitch, intonation)
    })
    .await
    .map_err(|e| VvError::new("SYNTH_FAILED", e.to_string()))??;
    let tmp = file.with_extension("wav.tmp");
    if fs::write(&tmp, &bytes).is_ok() {
        let _ = fs::rename(&tmp, &file);
    }
    trim_cache(&cache);
    Ok(tauri::ipc::Response::new(bytes))
}

#[tauri::command]
pub fn vv_clear_cache(app: AppHandle) -> VvResult<()> {
    if let Ok(entries) = fs::read_dir(cache_dir(&app)?) {
        for entry in entries.filter_map(|e| e.ok()) {
            let _ = fs::remove_file(entry.path());
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    /// WAV mínimo de 16 bits mono com as amostras dadas.
    fn wav_with(samples: &[i16]) -> Vec<u8> {
        let data: Vec<u8> = samples.iter().flat_map(|s| s.to_le_bytes()).collect();
        let mut out = Vec::new();
        out.extend_from_slice(b"RIFF");
        out.extend_from_slice(&((36 + data.len()) as u32).to_le_bytes());
        out.extend_from_slice(b"WAVEfmt ");
        out.extend_from_slice(&16u32.to_le_bytes());
        out.extend_from_slice(&1u16.to_le_bytes());
        out.extend_from_slice(&1u16.to_le_bytes());
        out.extend_from_slice(&24000u32.to_le_bytes());
        out.extend_from_slice(&48000u32.to_le_bytes());
        out.extend_from_slice(&2u16.to_le_bytes());
        out.extend_from_slice(&16u16.to_le_bytes());
        out.extend_from_slice(b"data");
        out.extend_from_slice(&(data.len() as u32).to_le_bytes());
        out.extend_from_slice(&data);
        out
    }

    fn samples_of(wav: &[u8]) -> Vec<i16> {
        wav[44..].chunks(2).map(|c| i16::from_le_bytes([c[0], c[1]])).collect()
    }

    #[test]
    fn nivela_o_pico_de_um_audio_baixo() {
        let out = samples_of(&normalize_peak(&wav_with(&[1000, -4000, 500])));
        assert_eq!(out.iter().map(|s| s.abs()).max(), Some(26000));
    }

    #[test]
    fn nao_passa_do_ganho_maximo() {
        let out = samples_of(&normalize_peak(&wav_with(&[300, -400])));
        assert_eq!(out.iter().map(|s| s.abs()).max(), Some(3200));
    }

    #[test]
    fn silencio_e_audio_ja_no_nivel_ficam_iguais() {
        let quiet = wav_with(&[10, -20, 5]);
        assert_eq!(normalize_peak(&quiet), quiet);
        let loud = wav_with(&[26000, -25000]);
        assert_eq!(normalize_peak(&loud), loud);
    }

    #[test]
    fn arquivo_que_nao_e_wav_volta_sem_mudar() {
        assert_eq!(normalize_peak(&[1, 2, 3]), vec![1, 2, 3]);
    }

    #[test]
    fn so_aceita_nomes_simples_de_voz() {
        assert!(checked_name("0.vvm").is_ok());
        assert!(checked_name("24.vvm").is_ok());
        for bad in ["", "a/b.vvm", "..\\x.vvm", "x.exe", "../0.vvm", "a b.vvm"] {
            assert!(checked_name(bad).is_err(), "{bad}");
        }
    }

    #[test]
    fn a_chave_do_cache_muda_com_cada_parametro() {
        let base = cache_key(3, 1.0, 0.0, 1.0, "あ");
        assert_eq!(base, cache_key(3, 1.0, 0.0, 1.0, "あ"));
        assert_ne!(base, cache_key(4, 1.0, 0.0, 1.0, "あ"));
        assert_ne!(base, cache_key(3, 1.2, 0.0, 1.0, "あ"));
        assert_ne!(base, cache_key(3, 1.0, 0.1, 1.0, "あ"));
        assert_ne!(base, cache_key(3, 1.0, 0.0, 1.1, "あ"));
        assert_ne!(base, cache_key(3, 1.0, 0.0, 1.0, "い"));
    }

    #[test]
    fn so_os_estilos_de_fala_entram_na_lista_de_personagens() {
        let metas = json!([
            { "name": "ずんだもん", "styles": [{ "id": 3, "name": "ノーマル", "type": "talk" }, { "id": 4, "name": "あまあま", "type": "streaming_talk" }, { "id": 6000, "name": "ハミング", "type": "sing" }] },
            { "name": "só canta", "styles": [{ "id": 9, "name": "x", "type": "sing" }] },
            { "name": "sem tipo", "styles": [{ "id": 1, "name": "y" }] }
        ]);
        let out = speakers_from_metas(&metas);
        let list = out.as_array().unwrap();
        assert_eq!(list.len(), 2);
        assert_eq!(list[0]["name"], "ずんだもん");
        assert_eq!(list[0]["styles"].as_array().unwrap().len(), 2);
        assert_eq!(list[1]["styles"][0]["id"], 1);
    }
}
