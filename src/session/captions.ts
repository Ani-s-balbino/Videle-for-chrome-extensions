/** Transforma legendas da própria página em segmentos de fala, sem IA (fonte "captions"). */
import type { Cue } from '../shared/messages';
import { newId, type Segment } from '../shared/types';

export function cuesToSegments(cues: Cue[]): Segment[] {
  const out: Segment[] = [];
  let prev = '';
  for (const c of [...cues].sort((a, b) => a.startMs - b.startMs)) {
    const text = c.text.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
    // Legendas automáticas costumam repetir a linha anterior.
    if (!text || text === prev) continue;
    prev = text;
    out.push({ id: newId('cp'), type: 'speech', startMs: c.startMs, endMs: Math.max(c.endMs, c.startMs), text });
  }
  return out;
}
