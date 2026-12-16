/** Renderização dos resultados. Todo texto vindo do modelo ou da página entra via textContent (R-04). */
import { descriptive, faithful, paragraphs, revised } from '../export/formats';
import { formatMs, spokenTime } from '../shared/time';
import type { Chapter, Segment, VideoSession } from '../shared/types';

export type SeekFn = (ms: number) => void;

const TYPE_LABEL: Record<Segment['type'], string> = {
  speech: 'Fala',
  sound: 'Som',
  description: 'Audiodescrição',
  'onscreen-text': 'Texto na tela',
};

export function seekButton(ms: number, onSeek: SeekFn): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'link';
  b.textContent = formatMs(ms);
  b.setAttribute('aria-label', `Ir para ${spokenTime(ms)}`);
  b.dataset.seek = String(ms);
  b.addEventListener('click', () => onSeek(ms));
  return b;
}

function highlight(el: HTMLElement, text: string, query: string): number {
  if (!query) {
    el.append(text);
    return 0;
  }
  const lower = text.toLocaleLowerCase();
  const q = query.toLocaleLowerCase();
  let i = 0;
  let count = 0;
  for (;;) {
    const j = lower.indexOf(q, i);
    if (j < 0) break;
    el.append(text.slice(i, j));
    const m = document.createElement('mark');
    m.textContent = text.slice(j, j + q.length);
    el.append(m);
    i = j + q.length;
    count++;
  }
  el.append(text.slice(i));
  return count;
}

export function renderTranscript(
  container: HTMLElement,
  session: VideoSession | null,
  view: 'clean' | 'timed' | 'faithful',
  query: string,
  onSeek: SeekFn,
): number {
  container.replaceChildren();
  if (!session || !session.segments.some((s) => s.type === 'speech')) {
    const p = document.createElement('p');
    p.className = 'muted';
    p.textContent = session ? 'Nenhuma fala foi identificada no trecho analisado.' : 'Ainda não há transcrição.';
    container.append(p);
    return 0;
  }
  let matches = 0;
  if (view === 'clean') {
    for (const para of paragraphs(revised(session))) {
      if (query && !para.text.toLocaleLowerCase().includes(query.toLocaleLowerCase())) continue;
      const p = document.createElement('p');
      if (para.speaker) {
        const s = document.createElement('strong');
        s.textContent = `${para.speaker}: `;
        p.append(s);
      }
      // Texto corrido sem tempos, para leitura contínua com leitor de tela; os tempos ficam na visão "Com tempos".
      matches += highlight(p, para.text, query);
      container.append(p);
    }
  } else {
    const ol = document.createElement('ol');
    const list = view === 'faithful' ? faithful(session) : revised(session);
    for (const seg of list) {
      if (query && !seg.text.toLocaleLowerCase().includes(query.toLocaleLowerCase())) continue;
      const li = document.createElement('li');
      li.append(seekButton(seg.startMs, onSeek), ' ');
      if (seg.speaker) li.append(`${seg.speaker}: `);
      matches += highlight(li, seg.text, query);
      if (seg.uncertain) li.append(' (incerto)');
      ol.append(li);
    }
    container.append(ol);
  }
  return matches;
}

export function renderSegmentList(
  ol: HTMLElement,
  segments: Segment[],
  onSeek: SeekFn,
  opts: { showType: boolean; onSpeak?: (s: Segment) => void; empty: string },
): void {
  ol.replaceChildren();
  if (segments.length === 0) {
    const li = document.createElement('li');
    li.className = 'muted';
    li.textContent = opts.empty;
    ol.append(li);
    return;
  }
  for (const seg of segments) {
    const li = document.createElement('li');
    li.dataset.segment = seg.id;
    li.append(seekButton(seg.startMs, onSeek), ' ');
    if (opts.showType) {
      const t = document.createElement('span');
      t.className = 'seg-type';
      t.textContent = `${TYPE_LABEL[seg.type]}${seg.speaker ? ` (${seg.speaker})` : ''}: `;
      li.append(t);
    }
    const text = document.createElement('span');
    text.textContent = seg.text;
    if (seg.uncertain) text.className = 'uncertain';
    li.append(text);
    if (seg.uncertain) li.append(' (incerto)');
    if (seg.evidence && seg.type === 'description') {
      const ev = document.createElement('span');
      ev.className = 'muted';
      ev.textContent = ` Evidência: ${seg.evidence}`;
      li.append(ev);
    }
    if (opts.onSpeak) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'link';
      b.textContent = 'Ouvir';
      b.setAttribute('aria-label', `Ouvir descrição de ${spokenTime(seg.startMs)}`);
      b.addEventListener('click', () => opts.onSpeak!(seg));
      li.append(' ', b);
    }
    ol.append(li);
  }
}

export function renderChapters(ol: HTMLElement, chapters: Chapter[], onSeek: SeekFn): void {
  ol.replaceChildren();
  if (chapters.length === 0) {
    const li = document.createElement('li');
    li.className = 'muted';
    li.textContent = 'Ainda não há índice.';
    ol.append(li);
    return;
  }
  for (const c of chapters) {
    const li = document.createElement('li');
    const b = seekButton(c.startMs, onSeek);
    b.textContent = `${formatMs(c.startMs)} — ${c.title}`;
    b.setAttribute('aria-label', `${c.title}, em ${spokenTime(c.startMs)}`);
    li.append(b);
    if (c.summary) {
      const p = document.createElement('p');
      p.textContent = c.summary;
      li.append(p);
    }
    ol.append(li);
  }
}

export { descriptive };
