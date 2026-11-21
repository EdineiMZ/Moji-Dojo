mod voicevox;

use tauri::Manager;

/// Traz a janela principal para a frente (usado quando a pessoa abre o app uma segunda vez).
fn focus_main_window(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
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
    }

    builder
        .manage(voicevox::VoicevoxState::default())
        .invoke_handler(tauri::generate_handler![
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
        .run(tauri::generate_context!())
        .expect("erro ao iniciar o Moji Dojo");
}
