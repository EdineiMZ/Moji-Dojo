# App de Windows: arquitetura, desenvolvimento e publicação

O Moji Dojo para Windows é o **mesmo app do celular**, sem fork: o código de `app/` e `src/` é um só. O Expo exporta o app para a web (react-native-web) e o **Tauri 2** empacota esse resultado numa janela do WebView2, com um pouco de Rust para o que o navegador não faz (arquivos, voz de anime, bandeja, chaves).

## Por que Tauri

| | Tauri 2 (escolhido) | Electron | React Native for Windows |
| --- | --- | --- | --- |
| Reuso do app | o export web roda como está | idem | reescreve módulos nativos e o desenho |
| Instalador | ~32 MB com motor de voz e banco de frases | ~120 MB só do Chromium | MSIX, runtime próprio |
| Código nativo | algumas dezenas de linhas de Rust | só JS | C++/C# |

## Estrutura

```
app/, src/                  o app (iguais ao celular)
src/platform/               a camada de plataforma: uma interface e uma implementação por plataforma
  *.ts                        celular (módulos do Expo)
  *.web.ts(x)                 Windows/navegador (Tauri); o Metro escolhe pela extensão
desktop/src-tauri/          o projeto Tauri (Rust, tauri.conf.json, capabilities, ícones)
  src/voicevox.rs             motor da voz de anime (DLL do VOICEVOX CORE)
  src/sentences.rs            banco de frases, somente leitura
  src/secrets.rs              chaves de API no Gerenciador de Credenciais
  src/lib.rs                  janela, bandeja, plugins
desktop/dist/               export web embutido no instalador (gerado)
scripts/desktop/prepare.mjs licenças do instalador, banco de frases e motor do VOICEVOX
scripts/voicevox/setup-windows.mjs  DLLs, ONNX Runtime e dicionário
```

### A camada de plataforma

O resto do app só chama a interface de `src/platform/`: armazenamento, vibração, links, arquivos, diálogos, voz de anime, microfone, atualizador, segredos, HTTP e o banco de frases. `isDesktop()` (a janela do Tauri injeta `__TAURI_INTERNALS__`) é a única checagem de desktop; um teste (`noDirectPlatformApis.test.ts`) impede chamar `Linking.openURL`, `Share.share`, `Alert.alert`, `expo-sharing`, `expo-haptics`, `expo-secure-store` e o `kv-store` fora de `src/platform`.

### Armazenamento e backup

O app lê o progresso de forma síncrona na primeira renderização. No Windows, `index.web.js` carrega o arquivo `moji-dojo.json` (plugin store do Tauri, em `%APPDATA%\com.edi.mojidojo`) para a memória **antes** de montar as telas; cada gravação vai para a memória na hora e para o disco 300 ms depois. Como o plugin grava sem trocar de nome, o adaptador mantém uma cópia `.bak` (renovada a cada 10 minutos), snapshots em `backups/` ao mudar de versão (5 últimos, antes de qualquer migração) e por dia (7 últimos), e abre com a cópia se o arquivo principal estiver estragado.

O código de backup (`MDJ1:` e o antigo `NDJ1:`) é o mesmo nos dois lados. No Windows há também **Salvar/Abrir arquivo `.mojidojo`** pelas janelas do sistema (o conteúdo é o próprio código). Há testes de ida e volta celular ⇄ PC.

### Interface

- Janela larga (900 px ou mais): barra lateral (Início, Trilha, Ouvir, Frases, Teclado, Mochi, Ajustes, Atalhos) e conteúdo numa coluna de leitura de 880 px. Janela estreita (mínimo 480 × 640): volta às abas do celular. Posição e tamanho são lembrados.
- Mouse: hover e cursor de mãozinha nos botões. Teclado: `Ctrl+1…5`, `Ctrl+,`, `F1` (ajuda), `Esc`/`Alt+←` voltam; nos exercícios `1…4`, `Espaço`, `Enter`, e no desenho `Enter`, `Ctrl+Z`, `Ctrl+Backspace`.
- Os textos de instrução trocam "toque" por "clique" no computador (`src/lib/desktopCopy.ts`) e o app fala em "dispositivo".

### Voz de anime (VOICEVOX)

O motor roda em Rust (`voicevox.rs`), carregando `voicevox_core.dll` 0.17.1, o ONNX Runtime do VOICEVOX e o dicionário do Open JTalk, que vão **dentro** do instalador (`resources/voicevox`, gerado por `npm run voicevox:windows`). As **vozes `.vvm` não vão no instalador**: a pessoa baixa as que quiser em Ajustes → Voz japonesa, aceitando os termos de cada personagem; o download retoma de onde parou e confere o SHA-256 oficial.

### Banco de frases

O mesmo `assets/sentences.db` do celular vai para o instalador e é aberto **somente para leitura** pelo Rust (`sentences_query`: só `SELECT`, com parâmetros ligados).

### IA

Sem proxy e sem chave no app: a pessoa cadastra a própria chave em Ajustes → IA. No Windows ela fica no **Gerenciador de Credenciais** (crate `keyring`), nunca em arquivo nem no backup, e as chamadas saem pelo plugin HTTP do Tauri (sem CORS).

### Lembretes

O Windows não agenda notificação de app fechado: os lembretes são temporizadores do app, que dispara a notificação nativa. Em Ajustes → Lembretes há duas opções, **desligadas por padrão**: iniciar com o Windows (abre escondido na bandeja) e ficar na bandeja ao fechar a janela.

### Segurança

- Permissões (capabilities) só do que o app usa: janela, estado da janela, store, diálogos de abrir/salvar, fs restrito a `$APPDATA`, abrir links `https` e `ms-settings:`, notificações, autostart, atualizador e HTTP. **Sem plugin de shell.**
- CSP restritiva: `default-src 'self'`; scripts só do próprio app (com nonce); estilos inline permitidos porque o react-native-web depende deles (`dangerousDisableAssetCspModification` só em `style-src`).
- As chamadas de rede saem pelo plugin HTTP do Tauri e não pelo WebView; a lista de hosts fica nas permissões. Nenhuma chave nem segredo no código ou no instalador.

## Desenvolvimento

Requisitos no Windows: Node 22, Rust (`rustup`, toolchain `stable-msvc`), **Build Tools do Visual Studio com "Desenvolvimento para desktop com C++"** e o WebView2 (já vem no Windows 11 e nos Windows 10 atualizados).

```bash
npm install
npm run desktop:prepare        # licenças do instalador, banco de frases e motor do VOICEVOX
npm run desktop:dev            # exporta a web e abre o app em modo de desenvolvimento
npm run build:web              # só o export web (desktop/dist)
```

Teste rápido do app compilado: `npm run build:web`, depois `cd desktop && npx tauri build --debug --no-bundle`; copie `desktop/src-tauri/resources/voicevox` e `sentences.db` para `desktop/src-tauri/target/debug` e abra `moji-dojo.exe`. Para dirigir por automação, abra com `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9222` e use o protocolo de depuração.

Testes: `npx jest` (app e adaptadores, incluindo o armazenamento com disco falso e o backup de ida e volta) e `cd desktop/src-tauri && cargo test --lib` (voz, banco de frases, segredos).

## Instalador

`npm run desktop:build` gera `desktop/src-tauri/target/release/bundle/nsis/Moji Dojo_<versão>_x64-setup.exe` e o `.sig` do atualizador.

- **NSIS por usuário** (`installMode: currentUser`): instala em `%LOCALAPPDATA%\Moji Dojo` **sem pedir administrador**, em português, com atalho no Menu Iniciar, atalho opcional na área de trabalho (caixa na última página) e desinstalador. O desinstalador pergunta se deve **apagar os dados do app** (desmarcado por padrão: o progresso fica).
- **MSI não é gerado.** O MSI do Tauri (WiX) é por máquina e pede administrador; o NSIS por usuário cobre o mesmo caso sem isso.
- **WebView2: `embedBootstrapper`** (~1,8 MB). No Windows 11 e nos Windows 10 atualizados o WebView2 já existe e nada é baixado. Se faltar, o instalador instala o runtime a partir do bootstrapper embutido, então não depende de baixar o próprio bootstrapper. O `offlineInstaller` (+~127 MB) não vale o peso.
- A página de licença traz a licença do app em português e os avisos de terceiros (KanjiVG CC BY-SA 3.0, JMdict/EDRDG CC BY-SA 4.0, Kanjium, Tatoeba CC BY 2.0 FR, M PLUS, VOICEVOX e ONNX Runtime). Os mesmos créditos estão em Ajustes → Créditos e licenças.
- Metadados: nome "Moji Dojo", editor "EdineiMZ", identificador `com.edi.mojidojo`, versão espelhada do `app.json` (`npm run version:sync` mantém `tauri.conf.json` e `Cargo.toml` iguais).

**Sem assinatura de código.** O Windows mostra o aviso do SmartScreen ("O Windows protegeu o seu computador"). Veja a seção Windows do README para prosseguir. Não há assinatura porque as opções para pessoa física no Brasil têm custo ou restrição (o Azure Artifact Signing é, na documentação, só para pessoas nos EUA e Canadá; resta um certificado OV de uma autoridade, pago).

## Publicar uma versão

1. `npm run version:bump -- minor` (ou `patch`), escrever a entrada do `CHANGELOG.md` e fazer commit.
2. Conferir `npx tsc --noEmit`, `npm run lint`, `npx jest`, `npx expo-doctor` e `cargo test --lib`.
3. Criar a tag `v<versão>` e enviar (`git tag v2.47.0 && git push origin v2.47.0`). O workflow **Release do Windows** (`.github/workflows/release-desktop.yml`) roda no `windows-latest`, testa, gera o instalador **assinado pelo atualizador** e cria o release como **rascunho**.
4. Gerar o APK (`gerar-apk.bat`), anexar ao **mesmo rascunho**, testar os dois e **publicar o release**. O app do celular só vê releases públicos (e filtra o arquivo pela extensão `.apk`, então os arquivos do Windows no mesmo release não atrapalham).

### Chave do atualizador

O atualizador só instala arquivos assinados. O par de chaves é gerado uma vez:

```bash
npx tauri signer generate -w ~/.tauri/moji-dojo.key
```

- A **chave pública** vai em `plugins.updater.pubkey` do `tauri.conf.json` (já está).
- A **chave privada e a senha NUNCA vão para o repositório.** Guarde-as num lugar seguro e cadastre como segredos do GitHub: `TAURI_SIGNING_PRIVATE_KEY` e `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` (Settings → Secrets and variables → Actions). **Sem elas não dá para assinar atualizações: quem perde a chave precisa lançar uma versão nova com outra chave pública, instalada à mão.**

O app consulta `https://github.com/EdineiMZ/Moji-Dojo/releases/latest/download/latest.json` ao abrir (uma vez por dia), pergunta antes de baixar e instalar, e nunca trava se estiver offline.

## Pendências e limites conhecidos

- **Ler texto de imagens (OCR) e reconhecimento de fala** usam `Windows.Media.Ocr` e `Windows.Media.SpeechRecognition` (`winrt.rs`) e precisam do idioma japonês instalado no Windows. Sem ele os comandos devolvem `LANGUAGE_MISSING` e a tela mostra o guia. O pipeline foi verificado com uma imagem em pt-BR (único idioma do PC de desenvolvimento); **o OCR e a fala em japonês em si não foram exercitados** por falta do pacote de idioma.
- A Web Speech API do WebView2 não funciona (falha com `not-allowed`), por isso a fala não usa o navegador.
- A câmera (webcam) não é usada: o app lê imagens escolhidas do disco.
- Verificado por automação no app compilado: instalação limpa e desinstalação mantendo o progresso, voz de anime, banco de frases, armazenamento, bandeja, atalhos, desenho com mouse, toque e caneta (`touch-action: none` no pad), gravação (com o diálogo de permissão do WebView2), OCR e atualização N → N+1 com servidor local e assinatura real.
- Windows Sandbox: exige ativar o recurso (administrador e reinício); não foi usado. Para testar numa máquina limpa, instale o `.exe` numa conta ou VM sem o app.
