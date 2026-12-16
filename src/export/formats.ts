/**
 * Exportação local (spec §6.8, VID-011). Sempre gerada por ação explícita.
 * O HTML exportado escapa todo o conteúdo (R-04).
 */
import { formatMs, vttTime } from '../shared/time';
import type { Segment, VideoSession } from '../shared/types';

const LABEL: Record<Segment['type'], string> = {
  speech: 'Fala',
  sound: 'Som',
  description: 'Audiodescrição',
  'onscreen-text': 'Texto na tela',
};

/** Fala fiel (sem revisões). */
export const faithful = (s: VideoSession) => s.segments.filter((x) => x.type === 'speech' && !x.revisionOf);

/** Fala revisada: usa a revisão quando existe, senão o original. */
export function revised(s: VideoSession): Segment[] {
  const byOrig = new Map(s.segments.filter((x) => x.revisionOf).map((x) => [x.revisionOf!, x]));
  return faithful(s).map((x) => byOrig.get(x.id) ?? x);
}

/** Transcrição descritiva: fala revisada + sons + textos na tela + audiodescrição, em ordem (RN-007). */
export function descriptive(s: VideoSession): Segment[] {
  return [...revised(s), ...s.segments.filter((x) => x.type !== 'speech')].sort((a, b) => a.startMs - b.startMs);
}

/** Junta falas em parágrafos: quebra quando muda o falante ou há pausa longa. */
export function paragraphs(segments: Segment[], gapMs = 4000): { speaker?: string; startMs: number; text: string }[] {
  const out: { speaker?: string; startMs: number; endMs: number; text: string }[] = [];
  for (const seg of segments) {
    const last = out[out.length - 1];
    if (last && last.speaker === seg.speaker && seg.startMs - last.endMs < gapMs && last.text.length < 900) {
      last.text += ` ${seg.text}`;
      last.endMs = seg.endMs;
    } else out.push({ speaker: seg.speaker, startMs: seg.startMs, endMs: seg.endMs, text: seg.text });
  }
  return out.map(({ speaker, startMs, text }) => ({ speaker, startMs, text }));
}

function header(s: VideoSession): string[] {
  return [
    `Título: ${s.title}`,
    `Endereço: ${s.pageUrl}`,
    `Processado em: ${new Date(s.createdAt).toLocaleString('pt-BR')}`,
    `Duração: ${formatMs(s.durationMs)}`,
    `Idioma: ${s.language}`,
    `Provedor: ${s.provider}`,
    s.coverage ? `Cobertura: ${formatMs(s.coverage.analyzedFromMs)} a ${formatMs(s.coverage.analyzedToMs)} (${s.coverage.method})` : 'Cobertura: não informada',
    ...(s.coverage?.notes.length ? [`Limitações: ${s.coverage.notes.join('; ')}`] : []),
    'Gerado automaticamente por IA; pode conter erros.',
  ];
}

export function toTxt(s: VideoSession, withTimes: boolean): string {
  const lines = [...header(s), ''];
  if (withTimes) for (const seg of revised(s)) lines.push(`[${formatMs(seg.startMs)}] ${seg.speaker ? `${seg.speaker}: ` : ''}${seg.text}`);
  else for (const p of paragraphs(revised(s))) lines.push(`${p.speaker ? `${p.speaker}: ` : ''}${p.text}`, '');
  return lines.join('\n');
}

export function toMarkdown(s: VideoSession): string {
  const md = (t: string) => t.replace(/([\\`*_[\]#<>|])/g, '\\$1');
  const lines = [`# ${md(s.title)}`, '', ...header(s).map((h) => `- ${md(h)}`), ''];
  if (s.summary) lines.push('## Resumo', '', md(s.summary), '');
  lines.push('## Índice', '');
  for (const c of s.chapters) lines.push(`- **${formatMs(c.startMs)}** — ${md(c.title)}${c.summary ? `: ${md(c.summary)}` : ''}`);
  lines.push('', '## Transcrição', '');
  for (const p of paragraphs(revised(s))) lines.push(`${p.speaker ? `**${md(p.speaker)}:** ` : ''}${md(p.text)}`, '');
  lines.push('## Transcrição descritiva', '');
  for (const seg of descriptive(s)) {
    lines.push(`- ${formatMs(seg.startMs)} · ${LABEL[seg.type]}${seg.speaker ? ` (${md(seg.speaker)})` : ''}: ${md(seg.text)}${seg.uncertain ? ' _(incerto)_' : ''}`);
  }
  return lines.join('\n');
}

export function toVtt(segments: Segment[]): string {
  const lines = ['WEBVTT', ''];
  segments.forEach((seg, i) => {
    const end = seg.endMs > seg.startMs ? seg.endMs : seg.startMs + 2000;
    lines.push(String(i + 1), `${vttTime(seg.startMs)} --> ${vttTime(end)}`);
    const text = `${seg.speaker ? `<v ${seg.speaker.replace(/[<>&]/g, '')}>` : ''}${seg.text.replace(/-->/g, '→').replace(/&/g, '&amp;').replace(/</g, '&lt;')}`;
    lines.push(text, '');
  });
  return lines.join('\n');
}

export function toJson(s: VideoSession): string {
  const { chat: _chat, ...rest } = s;
  return JSON.stringify(rest, null, 2);
}

export function escapeHtml(t: string): string {
  return t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

export function toHtml(s: VideoSession): string {
  const e = escapeHtml;
  const rows = descriptive(s)
    .map(
      (seg) =>
        `<li><span class="t">${formatMs(seg.startMs)}</span> <strong>${LABEL[seg.type]}${seg.speaker ? ` — ${e(seg.speaker)}` : ''}:</strong> ${e(seg.text)}${seg.uncertain ? ' <em>(incerto)</em>' : ''}</li>`,
    )
    .join('\n');
  const chapters = s.chapters.map((c) => `<li><span class="t">${formatMs(c.startMs)}</span> ${e(c.title)}${c.summary ? ` — ${e(c.summary)}` : ''}</li>`).join('\n');
  return `<!doctype html>
<html lang="${e(s.language || 'pt-BR')}">
<head><meta charset="utf-8"><title>${e(s.title)} — Videle</title>
<style>body{font:1rem/1.6 system-ui,sans-serif;max-width:48rem;margin:2rem auto;padding:0 1rem}.t{font-variant-numeric:tabular-nums}</style></head>
<body>
<header><h1>${e(s.title)}</h1><ul>${header(s).map((h) => `<li>${e(h)}</li>`).join('')}</ul></header>
<main>
${s.summary ? `<section><h2>Resumo</h2><p>${e(s.summary)}</p></section>` : ''}
<section><h2>Índice</h2><ol>${chapters}</ol></section>
<section><h2>Transcrição</h2>${paragraphs(revised(s)).map((p) => `<p>${p.speaker ? `<strong>${e(p.speaker)}:</strong> ` : ''}${e(p.text)}</p>`).join('\n')}</section>
<section><h2>Transcrição descritiva</h2><ol>${rows}</ol></section>
</main>
</body></html>`;
}

export function safeFileName(title: string): string {
  return (title || 'video').normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-').slice(0, 60) || 'video';
}
