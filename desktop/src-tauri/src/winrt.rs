//! Leitura de texto de fotos (OCR) e reconhecimento de fala em japonês pelas APIs do próprio Windows (Windows.Media.Ocr e
//! Windows.Media.SpeechRecognition). Funcionam offline quando o pacote de idioma japonês está instalado; sem ele, os comandos
//! devolvem um código de erro que a tela traduz num guia de instalação.

use serde::Serialize;
use windows::core::HSTRING;
use windows::Foundation::TimeSpan;
use windows::Globalization::Language;
use windows::Graphics::Imaging::{BitmapDecoder, BitmapPixelFormat, SoftwareBitmap};
use windows::Media::Ocr::OcrEngine;
use windows::Media::SpeechRecognition::{SpeechRecognitionResultStatus, SpeechRecognitionScenario, SpeechRecognitionTopicConstraint, SpeechRecognizer};
use windows::Storage::Streams::{DataWriter, InMemoryRandomAccessStream};
use windows::Win32::System::WinRT::{RoInitialize, RO_INIT_MULTITHREADED};

#[derive(Debug, Serialize)]
pub struct WinError {
    code: String,
    message: String,
}

impl WinError {
    fn new(code: &str, message: impl Into<String>) -> Self {
        Self { code: code.to_string(), message: message.into() }
    }
}

impl From<windows::core::Error> for WinError {
    fn from(e: windows::core::Error) -> Self {
        // 0x80045509: a política de privacidade de fala não foi aceita ou o idioma não tem reconhecimento instalado.
        WinError::new("WINDOWS_ERROR", format!("{} (0x{:08X})", e.message(), e.code().0 as u32))
    }
}

#[derive(Debug, Serialize)]
pub struct OcrOutput {
    text: String,
    lines: Vec<String>,
}

/// Cada thread do pool precisa entrar no mundo WinRT antes de usar as APIs.
fn init_winrt() {
    unsafe {
        let _ = RoInitialize(RO_INIT_MULTITHREADED);
    }
}

/// Idiomas com OCR instalado (códigos como "pt-BR", "ja").
fn ocr_languages() -> Vec<String> {
    OcrEngine::AvailableRecognizerLanguages()
        .map(|list| list.into_iter().filter_map(|l| l.LanguageTag().ok()).map(|t| t.to_string()).collect())
        .unwrap_or_default()
}

fn ocr_blocking(bytes: &[u8], lang: &str) -> Result<OcrOutput, WinError> {
    init_winrt();
    let language = Language::CreateLanguage(&HSTRING::from(lang))?;
    if !OcrEngine::IsLanguageSupported(&language)? {
        return Err(WinError::new("LANGUAGE_MISSING", format!("O Windows não tem o reconhecimento de texto para {lang}. Idiomas com OCR: {}.", ocr_languages().join(", "))));
    }
    let engine = OcrEngine::TryCreateFromLanguage(&language)?;

    let stream = InMemoryRandomAccessStream::new()?;
    let writer = DataWriter::CreateDataWriter(&stream)?;
    writer.WriteBytes(bytes)?;
    writer.StoreAsync()?.join()?;
    writer.FlushAsync()?.join()?;
    writer.DetachStream()?;
    stream.Seek(0)?;

    let decoder = BitmapDecoder::CreateAsync(&stream)?.join().map_err(|_| WinError::new("BAD_IMAGE", "Não consegui abrir essa imagem."))?;
    let max = OcrEngine::MaxImageDimension()? as i32;
    if decoder.PixelWidth()? as i32 > max || decoder.PixelHeight()? as i32 > max {
        return Err(WinError::new("IMAGE_TOO_BIG", format!("A imagem é grande demais para o leitor (no máximo {max} pixels de lado).")));
    }
    let bitmap = decoder.GetSoftwareBitmapAsync()?.join()?;
    let bitmap = SoftwareBitmap::Convert(&bitmap, BitmapPixelFormat::Bgra8)?;
    let result = engine.RecognizeAsync(&bitmap)?.join()?;

    let text = result.Text()?.to_string();
    let mut lines = Vec::new();
    for line in result.Lines()? {
        lines.push(line.Text()?.to_string());
    }
    Ok(OcrOutput { text, lines })
}

/// Lê o texto de uma imagem. O corpo do pedido são os bytes da imagem (PNG/JPEG) e o cabeçalho `lang` escolhe o idioma (padrão: japonês).
#[tauri::command]
pub async fn ocr_recognize(request: tauri::ipc::Request<'_>) -> Result<OcrOutput, WinError> {
    let bytes = match request.body() {
        tauri::ipc::InvokeBody::Raw(raw) => raw.clone(),
        _ => return Err(WinError::new("BAD_REQUEST", "A imagem precisa ir como bytes.")),
    };
    let lang = request.headers().get("lang").and_then(|v| v.to_str().ok()).filter(|v| !v.is_empty() && v.len() <= 12).unwrap_or("ja").to_string();
    tauri::async_runtime::spawn_blocking(move || ocr_blocking(&bytes, &lang)).await.map_err(|e| WinError::new("INTERNAL", e.to_string()))?
}

/// Quais idiomas o Windows consegue ler por OCR neste computador.
#[tauri::command]
pub async fn ocr_languages_available() -> Vec<String> {
    tauri::async_runtime::spawn_blocking(|| {
        init_winrt();
        ocr_languages()
    })
    .await
    .unwrap_or_default()
}

fn listen_blocking(lang: &str) -> Result<String, WinError> {
    init_winrt();
    let language = Language::CreateLanguage(&HSTRING::from(lang))?;
    let recognizer = SpeechRecognizer::Create(&language).map_err(|e| {
        WinError::new("LANGUAGE_MISSING", format!("O Windows não tem reconhecimento de fala para {lang} ({} 0x{:08X}).", e.message(), e.code().0 as u32))
    })?;
    // Sem fala por 8 segundos, desiste ("no-speech").
    recognizer.Timeouts()?.SetInitialSilenceTimeout(TimeSpan { Duration: 8 * 10_000_000 })?;
    let constraint = SpeechRecognitionTopicConstraint::Create(SpeechRecognitionScenario::Dictation, &HSTRING::from("dictation"))?;
    recognizer.Constraints()?.Append(&constraint)?;
    let compiled = recognizer.CompileConstraintsAsync()?.join()?;
    if compiled.Status()? != SpeechRecognitionResultStatus::Success {
        return Err(WinError::new("SERVICE_NOT_ALLOWED", "O reconhecimento de fala não está liberado. Ative “Reconhecimento de voz online” em Configurações → Privacidade e segurança → Fala."));
    }
    let result = recognizer.RecognizeAsync()?.join()?;
    match result.Status()? {
        SpeechRecognitionResultStatus::Success => Ok(result.Text()?.to_string()),
        SpeechRecognitionResultStatus::TimeoutExceeded => Err(WinError::new("NO_SPEECH", "Não ouvi nada.")),
        SpeechRecognitionResultStatus::MicrophoneUnavailable => Err(WinError::new("NO_MICROPHONE", "O microfone não está disponível.")),
        other => Err(WinError::new("FAILED", format!("O reconhecimento falhou ({other:?})."))),
    }
}

/// Escuta o microfone até a pessoa parar de falar e devolve o texto. `lang` padrão: japonês.
#[tauri::command]
pub async fn speech_listen(lang: Option<String>) -> Result<String, WinError> {
    let lang = lang.unwrap_or_else(|| "ja-JP".to_string());
    tauri::async_runtime::spawn_blocking(move || listen_blocking(&lang)).await.map_err(|e| WinError::new("INTERNAL", e.to_string()))?
}
