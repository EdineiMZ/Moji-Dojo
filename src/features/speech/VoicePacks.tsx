import { memo, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { showAlert } from '@/platform/dialogs';
import { openLink } from '@/platform/links';
import { AppText, Bold, Button, ProgressBar } from '@/components';
import { useSettingsStore } from '@/store';
import { fonts, fontSizes, radii, spacing, useTheme } from '@/theme';
import { usePreview, previewLabel } from './usePreview';
import { useVoicevoxStore } from './voicevox';
import type { VoicePack } from './voicevoxCatalog';
import { RECOMMENDED_PACK, VOICEVOX_TERMS_URL, downloadWarning, formatSize, orderedPacks, packSpeakers, partialPercent, speakerInfo } from './voicevoxPacks';
import { filterPacks } from './voiceFilter';
import { VOICE_DESC_PT, romanName, speakerLabel, styleLabel } from './voicevoxText';

/** Um personagem de um arquivo: nome, descrição da voz, estilos, amostra para ouvir e os termos dele. */
function SpeakerLine({ voice, installed }: { voice: VoicePack['voices'][number]; installed: boolean }) {
  const info = speakerInfo(voice.speaker);
  const first = voice.styles[0];
  const { state, error, fallbackUrl, play } = usePreview(info?.slug ?? '', first?.[0] ?? 0, installed);

  if (!info || !first) return <AppText>{voice.speaker}</AppText>;

  return (
    <View style={styles.speaker}>
      <AppText>
        <Bold>{speakerLabel(info.name, info.slug)}</Bold>
      </AppText>
      <AppText variant="caption" color="muted">
        {VOICE_DESC_PT[info.slug] || 'Sem descrição oficial ainda'}
      </AppText>
      <AppText variant="caption" color="muted">
        Tons: {voice.styles.map(([, name]) => styleLabel(name)).join(', ')}
      </AppText>
      <View style={styles.actions}>
        <Button label={previewLabel(state)} variant="soft" onPress={() => void play()} disabled={state === 'loading'} style={styles.action} />
        <Button label="Termos" variant="ghost" onPress={() => openLink(info.termsUrl)} style={styles.action} />
      </View>
      {state === 'playing' ? (
        <AppText variant="caption" color="muted">
          VOICEVOX:{info.name}
        </AppText>
      ) : null}
      {error ? (
        <AppText variant="caption" color="bad" accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : null}
      {fallbackUrl ? <Button label="Ouvir na página do personagem" variant="soft" onPress={() => openLink(fallbackUrl)} /> : null}
    </View>
  );
}

/**
 * O aceite que vem antes de cada download: lista os personagens do arquivo, cada um com o link dos termos dele, e só o botão
 * "Li e aceito" deixa o download começar. O aceite vale para este download (apagar a voz e baixar de novo pede de novo).
 */
function TermsPanel({ pack, warning, onAccept, onCancel }: { pack: VoicePack; warning: string | null; onAccept: () => void; onCancel: () => void }) {
  const { colors } = useTheme();
  const speakers = pack.voices.flatMap((v) => {
    const info = speakerInfo(v.speaker);
    return info ? [info] : [];
  });
  const names = speakers.map((s) => romanName(s.slug)).join(', ');

  return (
    <View style={[styles.terms, { borderColor: colors.warn }]}>
      <AppText>
        <Bold>Antes de baixar, aceite os termos</Bold>
      </AppText>
      <AppText color="muted">
        Cada personagem tem os próprios termos de uso. Em geral, dá para usar a voz citando <Bold>&ldquo;VOICEVOX:nome do personagem&rdquo;</Bold> (o app já mostra esse
        crédito), sem engenharia reversa dos arquivos, sem prejudicar o autor ou terceiros e sem uso contra a ordem pública. Alguns personagens têm regras extras: leia o
        link de cada um.
      </AppText>
      {warning ? (
        <AppText color="warn" accessibilityLiveRegion="polite">
          <Bold>{warning}</Bold>
        </AppText>
      ) : null}
      {speakers.map((s) => (
        <Button key={s.slug} label={`Termos de ${speakerLabel(s.name, s.slug)}`} variant="ghost" onPress={() => openLink(s.termsUrl)} />
      ))}
      <Button label="Termos gerais das vozes" variant="ghost" onPress={() => openLink(VOICEVOX_TERMS_URL)} />
      <Button label={`Li e aceito os termos de ${names} e quero baixar`} onPress={onAccept} />
      <Button label="Cancelar" variant="ghost" onPress={onCancel} />
    </View>
  );
}

/** A barra e a porcentagem do download em andamento: a única parte que muda a cada atualização do progresso. */
function DownloadProgress() {
  const progress = useVoicevoxStore((s) => s.download?.progress ?? 0);
  return (
    <>
      <ProgressBar value={progress} height={8} />
      <AppText variant="caption" color="muted">
        Baixando... {Math.round(progress * 100)}%
      </AppText>
    </>
  );
}

/** Um arquivo de voz: quem fala nele e o botão certo para o estado (baixar, baixando, baixada). */
const PackRow = memo(function PackRow({ pack }: { pack: VoicePack }) {
  const { colors } = useTheme();
  const [confirming, setConfirming] = useState(false);
  const installed = useVoicevoxStore((s) => s.installed.includes(pack.file));
  // Só o que esta linha usa: o progresso (várias vezes por segundo) fica em DownloadProgress, e as outras linhas não redesenham.
  const mine = useVoicevoxStore((s) => s.download?.file === pack.file);
  const busy = useVoicevoxStore((s) => s.download !== null);
  const network = useVoicevoxStore((s) => s.network);
  const downloadPack = useVoicevoxStore((s) => s.downloadPack);
  const cancelDownload = useVoicevoxStore((s) => s.cancelDownload);
  const removePack = useVoicevoxStore((s) => s.removePack);
  const refreshNetwork = useVoicevoxStore((s) => s.refreshNetwork);
  const have = useVoicevoxStore((s) => s.partial[pack.file] ?? 0);
  const names = packSpeakers(pack).join(' · ');
  const count = pack.voices.length;

  const confirmRemove = () =>
    showAlert('Apagar esta voz?', `${names} sai do dispositivo (${formatSize(pack.bytes)}). Dá para baixar de novo quando quiser.`, [
      { text: 'Manter', style: 'cancel' },
      { text: 'Apagar', style: 'destructive', onPress: () => void removePack(pack.file) },
    ]);

  const accept = () => {
    setConfirming(false);
    void downloadPack(pack.file, true);
  };

  // O aviso de dados móveis vale para o que ainda falta baixar.
  const warningFor = (kind: typeof network) => downloadWarning(kind, pack.bytes - have);

  const start = () => {
    // A rede é lida ao tocar (não ao desenhar): mudar o estado durante a renderização é proibido no React.
    refreshNetwork();
    const warning = warningFor(useVoicevoxStore.getState().network);
    if (have > 0) {
      // Continuar um download que a pessoa já aceitou: não pede o aceite de novo, só confirma se for dados móveis.
      if (!warning) return void downloadPack(pack.file, true);
      return showAlert('Continuar o download?', warning, [
        { text: 'Agora não', style: 'cancel' },
        { text: 'Continuar', onPress: () => void downloadPack(pack.file, true) },
      ]);
    }
    setConfirming(true);
  };

  return (
    <View style={[styles.pack, { borderTopColor: colors.line }]}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <AppText variant="caption" color="muted">
            {count} {count === 1 ? 'personagem' : 'personagens'} · {formatSize(pack.bytes)}
            {pack.file === RECOMMENDED_PACK ? ' · recomendada' : ''}
            {installed ? ' · baixada ✓' : ''}
          </AppText>
        </View>
        {mine ? (
          <Button label="Cancelar" variant="ghost" onPress={cancelDownload} />
        ) : installed ? (
          <Button label="Apagar" variant="ghost" onPress={confirmRemove} disabled={busy} />
        ) : confirming ? null : (
          <Button label={have > 0 ? `Continuar (${partialPercent(have, pack)}%)` : `Baixar ${formatSize(pack.bytes)}`} variant="soft" onPress={start} disabled={busy} />
        )}
      </View>
      {confirming ? <TermsPanel pack={pack} warning={warningFor(network)} onAccept={accept} onCancel={() => setConfirming(false)} /> : null}
      {have > 0 && !installed && !mine && !confirming ? (
        <View style={styles.actions}>
          <AppText variant="caption" color="muted" style={styles.action}>
            Download interrompido: já vieram {formatSize(have)} de {formatSize(pack.bytes)}.
          </AppText>
          <Button label="Descartar" variant="ghost" onPress={() => void removePack(pack.file)} disabled={busy} />
        </View>
      ) : null}
      {mine ? <DownloadProgress /> : null}
      {pack.voices.map((voice) => (
        <SpeakerLine key={voice.speaker} voice={voice} installed={installed} />
      ))}
    </View>
  );
});

/**
 * Vozes do VOICEVOX para baixar (cada arquivo da release oficial traz um ou mais personagens). O APK leva só o motor. Ao
 * tocar em "Baixar", a pessoa vê os termos de cada personagem do arquivo e precisa aceitar. Dá para ouvir uma amostra antes.
 */
export function VoicePacks() {
  const installed = useVoicevoxStore((s) => s.installed);
  const packError = useVoicevoxStore((s) => s.packError);
  const [showAll, setShowAll] = useState(false);

  const favorites = useSettingsStore((s) => s.favoriteVoices);
  const { colors } = useTheme();
  const [query, setQuery] = useState('');

  const all = orderedPacks();
  const searching = query.trim() !== '';
  // Com busca, a lista mostra todos os arquivos que têm o personagem; sem busca, o recomendado e os já baixados (ou todos).
  const shown = searching ? filterPacks(query, favorites) : showAll ? all : all.filter((p) => p.file === RECOMMENDED_PACK || installed.includes(p.file));

  return (
    <View style={styles.root}>
      <AppText variant="caption" color="muted">
        BAIXAR VOZES
      </AppText>
      <AppText variant="caption" color="muted">
        Cada arquivo tem de 55 a 65 MB: baixe no Wi-Fi. Depois de baixada, a voz aparece em &ldquo;Minhas vozes&rdquo;, acima, e funciona sem internet. Ao baixar, você aceita os termos dos personagens do arquivo.
        &ldquo;Ouvir amostra&rdquo; toca a voz do dispositivo (se já baixada) ou a amostra do site oficial (precisa de internet). Os nomes estão em letras latinas e as
        descrições foram traduzidas do site do VOICEVOX.
      </AppText>
      <TextInput
        value={query}
        onChangeText={setQuery}
        autoCorrect={false}
        autoCapitalize="none"
        placeholder="Buscar personagem para baixar"
        placeholderTextColor={colors.muted}
        accessibilityLabel="Buscar personagem para baixar"
        returnKeyType="search"
        style={[styles.input, { color: colors.ink, backgroundColor: colors.background, borderColor: colors.field }]}
      />
      {searching && shown.length === 0 ? <AppText color="muted">Nenhum personagem com esse nome.</AppText> : null}
      {shown.map((pack) => (
        <PackRow key={pack.file} pack={pack} />
      ))}
      {searching ? null : <Button label={showAll ? 'Mostrar menos' : `Ver todas as vozes (${all.length} arquivos)`} variant="ghost" onPress={() => setShowAll((v) => !v)} />}
      {packError ? (
        <AppText color="bad" accessibilityLiveRegion="polite">
          {packError}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.md },
  input: { borderWidth: 1.5, borderRadius: radii.md, paddingHorizontal: spacing.md, minHeight: 48, fontFamily: fonts.regular, fontSize: fontSizes.body },
  pack: { gap: spacing.md, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.md },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  headerText: { flex: 1 },
  terms: { gap: spacing.md, borderWidth: 2, borderRadius: radii.md, padding: spacing.md },
  speaker: { gap: 2 },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  action: { flex: 1 },
});
