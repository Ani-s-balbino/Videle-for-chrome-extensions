/**
 * Transcrição que a própria plataforma mostra na página (ex.: painel "Transcrição" da Stack/Circle), lida do DOM
 * sem IA e sem envio. Serve quando o vídeo não oferece legendas acessíveis à extensão.
 *
 * `extractTimedLines` é injetada com `chrome.scripting.executeScript`, por isso não pode usar nada de fora dela.
 * Ela só lê linhas no formato "tempo + texto" (00:21 dentro da pasta…), nada mais da página (RN-015).
 */
import type { Cue } from '../shared/messages';

export interface TimedLine {
  time: string;
  text: string;
}

export function extractTimedLines(): TimedLine[] {
  const TIME = /^\s*\d{1,2}:\d{2}(?::\d{2})?\s*$/;
  const LETTER = /\p{L}/u;
  const out: TimedLine[] = [];
  const rows = new Set<Element>();
  const clean = (s: string) => s.replace(/\s+/g, ' ').trim();
  const leaves = (root: Document | ShadowRoot | Element): Element[] => {
    const found: Element[] = [];
    for (const el of Array.from(root.querySelectorAll('*'))) {
      if (el.shadowRoot) found.push(...leaves(el.shadowRoot));
      if (el.children.length === 0 && TIME.test(el.textContent ?? '')) found.push(el);
    }
    return found;
  };
  for (const stamp of leaves(document)) {
    if (stamp.closest('[aria-hidden="true"]')) continue;
    const time = clean(stamp.textContent ?? '');
    // Sobe até o primeiro ancestral que tenha texto além do tempo: é a linha da transcrição.
    let row = stamp.parentElement;
    for (let i = 0; row && i < 5 && clean(row.textContent ?? '').length <= time.length; i++) row = row.parentElement;
    if (!row || rows.has(row)) continue;
    // Uma linha com mais de um tempo é a lista inteira, não uma fala.
    if (leaves(row).length !== 1) continue;
    rows.add(row);
    const text = clean((row.textContent ?? '').replace(stamp.textContent ?? '', ' '));
    if (LETTER.test(text) && text.length < 2000) out.push({ time, text });
  }
  return out;
}

export function parseClock(t: string): number | null {
  const m = t.trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (!m) return null;
  const [a, b, c] = [Number(m[1]), Number(m[2]), m[3] === undefined ? undefined : Number(m[3])];
  const secs = c === undefined ? a * 60 + b : a * 3600 + b * 60 + c;
  return secs * 1000;
}

/** Ordena, tira repetições (a mesma linha pode aparecer na legenda do player e no painel) e calcula o fim de cada fala. */
export function timedLinesToCues(lines: TimedLine[], durationMs = 0): Cue[] {
  const seen = new Set<string>();
  const items: { startMs: number; text: string }[] = [];
  for (const l of lines) {
    const startMs = parseClock(l.time);
    if (startMs === null) continue;
    const key = `${startMs}|${l.text}`;
    if (seen.has(key)) continue;
    seen.add(key);
    items.push({ startMs, text: l.text });
  }
  items.sort((a, b) => a.startMs - b.startMs);
  return items.map((it, i) => {
    const next = items[i + 1]?.startMs;
    const endMs = next !== undefined && next > it.startMs ? next : Math.max(it.startMs + 3000, Math.min(durationMs, it.startMs + 10_000));
    return { startMs: it.startMs, endMs, text: it.text };
  });
}

/** Mínimo de falas para considerar que a página tem uma transcrição (evita confundir com o relógio do player). */
export const MIN_TRANSCRIPT_LINES = 3;
