/**
 * Contrato da resposta de análise e sua validação (spec §29.2: toda saída estruturada
 * da IA é validada antes de chegar à interface ou à voz).
 */
import { parseTimestamp } from '../shared/time';
import { newId, type Chapter, type Coverage, type Segment } from '../shared/types';

/** Schema enviado ao modelo (subconjunto OpenAPI aceito pelo Gemini). */
export const ANALYSIS_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    language: { type: 'string', description: 'Código BCP-47 do idioma falado, ex.: pt-BR' },
    summary: { type: 'string' },
    coverage: {
      type: 'object',
      properties: {
        analyzedFrom: { type: 'string' },
        analyzedTo: { type: 'string' },
        notes: { type: 'array', items: { type: 'string' } },
      },
      required: ['analyzedFrom', 'analyzedTo'],
    },
    transcript: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          start: { type: 'string' },
          end: { type: 'string' },
          speaker: { type: 'string' },
          text: { type: 'string', description: 'Transcrição fiel' },
          revisedText: { type: 'string', description: 'Versão revisada; omita se igual' },
          uncertain: { type: 'boolean' },
        },
        required: ['start', 'end', 'text'],
      },
    },
    sounds: {
      type: 'array',
      items: {
        type: 'object',
        properties: { start: { type: 'string' }, end: { type: 'string' }, text: { type: 'string' } },
        required: ['start', 'end', 'text'],
      },
    },
    descriptions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          start: { type: 'string' },
          end: { type: 'string' },
          text: { type: 'string' },
          evidence: { type: 'string' },
          uncertain: { type: 'boolean' },
        },
        required: ['start', 'end', 'text'],
      },
    },
    onscreenText: {
      type: 'array',
      items: {
        type: 'object',
        properties: { start: { type: 'string' }, end: { type: 'string' }, text: { type: 'string' } },
        required: ['start', 'end', 'text'],
      },
    },
    chapters: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          start: { type: 'string' },
          end: { type: 'string' },
          title: { type: 'string' },
          summary: { type: 'string' },
        },
        required: ['start', 'title'],
      },
    },
  },
  required: ['language', 'coverage', 'transcript', 'descriptions', 'chapters'],
} as const;

export interface ValidatedAnalysis {
  language: string;
  summary: string;
  coverage: Coverage;
  segments: Segment[];
  chapters: Chapter[];
  rejected: number;
}

export class AnalysisValidationError extends Error {}

const MAX_TEXT = 2000;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const cleanText = (v: unknown): string =>
  typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, MAX_TEXT) : '';

/** Remove cercas ```json que alguns modelos acrescentam. */
export function extractJson(text: string): unknown {
  const t = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try {
    return JSON.parse(t);
  } catch {
    throw new AnalysisValidationError('A resposta do provedor não é JSON válido.');
  }
}

/**
 * Valida e normaliza. `durationMs` (0 se desconhecida) limita os tempos.
 * Itens inválidos são descartados e contados — nunca "consertados" por suposição.
 */
export function validateAnalysis(raw: unknown, durationMs: number, method: string): ValidatedAnalysis {
  if (!isObj(raw)) throw new AnalysisValidationError('A resposta do provedor não tem o formato esperado.');
  let rejected = 0;
  const limit = durationMs > 0 ? durationMs + 2000 : Number.POSITIVE_INFINITY;

  const times = (item: Record<string, unknown>, requireEnd: boolean): [number, number] | null => {
    const start = parseTimestamp(item.start);
    const endRaw = item.end === undefined || item.end === '' ? null : parseTimestamp(item.end);
    if (start === null || start > limit) return null;
    if (requireEnd && endRaw === null) return null;
    const end = endRaw ?? start;
    if (end < start || end > limit) return null;
    return [start, end];
  };

  const list = (key: string): Record<string, unknown>[] => {
    const v = raw[key];
    if (v === undefined) return [];
    if (!Array.isArray(v)) {
      rejected++;
      return [];
    }
    return v.filter((x): x is Record<string, unknown> => {
      if (isObj(x)) return true;
      rejected++;
      return false;
    });
  };

  const segments: Segment[] = [];

  for (const item of list('transcript')) {
    const t = times(item, true);
    const text = cleanText(item.text);
    if (!t || !text) {
      rejected++;
      continue;
    }
    const id = newId('sp');
    const speaker = cleanText(item.speaker) || undefined;
    const uncertain = item.uncertain === true || undefined;
    segments.push({ id, type: 'speech', startMs: t[0], endMs: t[1], text, speaker, uncertain });
    const revised = cleanText(item.revisedText);
    if (revised && revised !== text) {
      segments.push({ id: newId('rv'), type: 'speech', startMs: t[0], endMs: t[1], text: revised, speaker, uncertain, revisionOf: id });
    }
  }

  const simple = (key: string, type: Segment['type']) => {
    for (const item of list(key)) {
      const t = times(item, true);
      const text = cleanText(item.text);
      if (!t || !text) {
        rejected++;
        continue;
      }
      segments.push({
        id: newId(type.slice(0, 2)),
        type,
        startMs: t[0],
        endMs: t[1],
        text,
        evidence: cleanText(item.evidence) || undefined,
        uncertain: item.uncertain === true || undefined,
      });
    }
  };
  simple('sounds', 'sound');
  simple('descriptions', 'description');
  simple('onscreenText', 'onscreen-text');

  const chapters: Chapter[] = [];
  for (const item of list('chapters')) {
    const t = times(item, false);
    const title = cleanText(item.title);
    if (!t || !title) {
      rejected++;
      continue;
    }
    chapters.push({
      id: newId('ch'),
      startMs: t[0],
      endMs: t[1] > t[0] ? t[1] : undefined,
      title: title.slice(0, 200),
      summary: cleanText(item.summary),
    });
  }

  segments.sort((a, b) => a.startMs - b.startMs || typeOrder(a.type) - typeOrder(b.type));
  chapters.sort((a, b) => a.startMs - b.startMs);

  const cov = isObj(raw.coverage) ? raw.coverage : {};
  const from = parseTimestamp(cov.analyzedFrom) ?? 0;
  const to = parseTimestamp(cov.analyzedTo) ?? (segments.length ? Math.max(...segments.map((s) => s.endMs)) : 0);
  const notes = Array.isArray(cov.notes) ? cov.notes.map(cleanText).filter(Boolean).slice(0, 20) : [];

  if (segments.length === 0 && chapters.length === 0) {
    throw new AnalysisValidationError('O provedor não retornou nenhum trecho válido. Nada foi considerado analisado.');
  }

  return {
    language: cleanText(raw.language).slice(0, 20) || 'und',
    summary: cleanText(raw.summary),
    coverage: { analyzedFromMs: from, analyzedToMs: Math.min(Math.max(to, from), limit), method, notes },
    segments,
    chapters,
    rejected,
  };
}

function typeOrder(t: Segment['type']): number {
  return { speech: 0, sound: 1, 'onscreen-text': 2, description: 3 }[t];
}
