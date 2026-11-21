mod secrets;
mod sentences;
mod voicevox;
#[cfg(windows)]
mod winrt;

use std::sync::atomic::{AtomicBool, Ordering};

use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager, WindowEvent};

const TRAY_ID: &str = "main";

/// Ao fechar a janela, esconde na bandeja em vez de sair (opção da pessoa, desligada por padrão).
#[derive(Default)]
struct CloseToTray(AtomicBool);

/// Traz a janela principal para a frente (abrir o app uma segunda vez, clique na bandeja).
fn focus_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

/// O ícone da bandeja, com "Abrir" e "Sair". Criado só quando a pessoa pede (ou quando o app abre escondido pelo Windows).
fn ensure_tray(app: &AppHandle) -> tauri::Result<()> {
    if app.tray_by_id(TRAY_ID).is_some() {
        return Ok(());
    }
    let open = MenuItem::with_id(app, "open", "Abrir o Moji Dojo", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Sair", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&open, &quit])?;
    let mut builder = TrayIconBuilder::with_id(TRAY_ID).tooltip("Moji Dojo").menu(&menu).show_menu_on_left_click(false);
    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }
    builder
        .on_menu_event(|app, event| match event.id.as_ref() {
            "open" => focus_main_window(app),
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                focus_main_window(tray.app_handle());
            }
        })
        .build(app)?;
    Ok(())
}

/// A tela de Ajustes liga e desliga "ficar na bandeja ao fechar". Ligar cria o ícone; desligar tira.
#[tauri::command]
fn set_close_to_tray(app: AppHandle, state: tauri::State<'_, CloseToTray>, enabled: bool) -> Result<(), String> {
    state.0.store(enabled, Ordering::SeqCst);
    if enabled {
        ensure_tray(&app).map_err(|e| e.to_string())?;
    } else if app.tray_by_id(TRAY_ID).is_some() && !std::env::args().any(|a| a == "--minimized") {
        let _ = app.remove_tray_by_id(TRAY_ID);
    }
    Ok(())
}

pub fn run() {
    let mut builder = tauri::Builder::default();

    // Uma instância só: duas abertas ao mesmo tempo poderiam corromper o progresso. Precisa ser o primeiro plugin.
    #[cfg(desktop)]
    {
        builder = builder.plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            focus_main_window(app);
        }));
        // Lembra posição e tamanho da janela entre aberturas.
        builder = builder.plugin(tauri_plugin_window_state::Builder::default().build());
        // Atualização automática pelo GitHub Releases (instalador assinado; a pessoa confirma antes de baixar).
        builder = builder.plugin(tauri_plugin_updater::Builder::new().build());
        // Iniciar com o Windows (opt-in): abre já escondido na bandeja.
        builder = builder.plugin(tauri_plugin_autostart::init(tauri_plugin_autostart::MacosLauncher::LaunchAgent, Some(vec!["--minimized"])));
    }

    builder
        .manage(voicevox::VoicevoxState::default())
        .manage(CloseToTray::default())
        .manage(sentences::SentencesState::default())
        .invoke_handler(tauri::generate_handler![
            set_close_to_tray,
            #[cfg(windows)]
            winrt::ocr_recognize,
            #[cfg(windows)]
            winrt::ocr_languages_available,
            #[cfg(windows)]
            winrt::speech_listen,
            sentences::sentences_query,
            secrets::secret_get,
            secrets::secret_set,
            secrets::secret_remove,
            voicevox::vv_is_installed,
            voicevox::vv_models_path,
            voicevox::vv_installed_models,
            voicevox::vv_partial_bytes,
            voicevox::vv_cancel_download,
            voicevox::vv_download_model,
            voicevox::vv_commit_model,
            voicevox::vv_remove_model,
            voicevox::vv_prepare,
            voicevox::vv_synthesize,
            voicevox::vv_clear_cache,
        ])
        .plugin(tauri_plugin_store::Builder::new().build())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_notification::init())
        .setup(|app| {
            // Aberto pelo Windows na entrada (--minimized): fica escondido na bandeja.
            if std::env::args().any(|a| a == "--minimized") {
                ensure_tray(app.handle())?;
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.hide();
                }
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                if window.label() == "main" && window.state::<CloseToTray>().0.load(Ordering::SeqCst) {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("erro ao iniciar o Moji Dojo");
}
