/** Contexto do chat: somente dados da sessão atual, com tempos (spec §6.7, §11.3). */
import { descriptive } from '../export/formats';
import { formatMs, parseTimestamp } from '../shared/time';
import type { VideoSession } from '../shared/types';

const LABEL = { speech: 'Fala', sound: 'Som', description: 'Visual', 'onscreen-text': 'Texto na tela' } as const;

export function buildChatContext(s: VideoSession, maxChars = 200_000): string {
  const lines = [
    `Título: ${s.title}`,
    `Duração: ${formatMs(s.durationMs)}`,
    s.coverage
      ? `Trecho analisado: ${formatMs(s.coverage.analyzedFromMs)} a ${formatMs(s.coverage.analyzedToMs)}. Fora disso não há dados.`
      : 'Cobertura desconhecida.',
    ...(s.coverage?.notes ?? []).map((n) => `Limitação: ${n}`),
    s.summary ? `Resumo: ${s.summary}` : '',
    'Capítulos:',
    ...s.chapters.map((c) => `[${formatMs(c.startMs)}] ${c.title}${c.summary ? ` — ${c.summary}` : ''}`),
    'Linha do tempo:',
    ...descriptive(s).map(
      (x) => `[${formatMs(x.startMs)}] ${LABEL[x.type]}${x.speaker ? ` (${x.speaker})` : ''}: ${x.text}${x.uncertain ? ' (incerto)' : ''}`,
    ),
  ].filter(Boolean);
  let out = lines.join('\n');
  if (out.length > maxChars) out = `${out.slice(0, maxChars)}\n[Contexto truncado por tamanho: o fim do vídeo não está incluído.]`;
  return out;
}

/** Extrai referências [MM:SS] / [HH:MM:SS] da resposta, sem duplicatas, limitadas à duração. */
export function extractTimestampRefs(text: string, durationMs: number): number[] {
  const out = new Set<number>();
  for (const m of text.matchAll(/\[(\d{1,2}(?::\d{2}){1,2})\]/g)) {
    const ms = parseTimestamp(m[1]);
    if (ms !== null && (durationMs <= 0 || ms <= durationMs + 2000)) out.add(ms);
  }
  return [...out].sort((a, b) => a - b);
}

/** Janela padrão do "pausar e perguntar": 60 s antes e depois do ponto. */
export const DEFAULT_FOCUS_WINDOW_MS = 60_000;

/**
 * Contexto delimitado para "pausar e perguntar" (VID-028): só o trecho em torno do ponto atual,
 * com o capítulo em que ele está e a cobertura. Envia menos dados que a sessão inteira.
 */
export function buildFocusedContext(s: VideoSession, centerMs: number, windowMs = DEFAULT_FOCUS_WINDOW_MS): string {
  const from = Math.max(0, centerMs - windowMs);
  const to = s.durationMs > 0 ? Math.min(s.durationMs, centerMs + windowMs) : centerMs + windowMs;
  const chapter = [...s.chapters].reverse().find((c) => c.startMs <= centerMs);
  const covered = s.coverage ? s.coverage.analyzedFromMs <= centerMs && centerMs <= s.coverage.analyzedToMs : true;
  const items = descriptive(s).filter((x) => x.endMs >= from && x.startMs <= to);
  const lines = [
    `Título: ${s.title}`,
    `Trecho em foco: ${formatMs(from)} a ${formatMs(to)}. Tempo atual do vídeo: ${formatMs(centerMs)}.`,
    covered ? '' : 'Atenção: o tempo atual está fora do trecho analisado; não há dados sobre ele.',
    chapter ? `Capítulo atual: [${formatMs(chapter.startMs)}] ${chapter.title}${chapter.summary ? ` — ${chapter.summary}` : ''}` : '',
    'Linha do tempo do trecho:',
    ...(items.length
      ? items.map((x) => `[${formatMs(x.startMs)}] ${LABEL[x.type]}${x.speaker ? ` (${x.speaker})` : ''}: ${x.text}${x.uncertain ? ' (incerto)' : ''}`)
      : ['(nenhum dado neste trecho)']),
  ].filter(Boolean);
  return lines.join('\n');
}
