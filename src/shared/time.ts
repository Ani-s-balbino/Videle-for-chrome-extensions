/** Utilitários de tempo. Internamente tudo é em milissegundos (spec §19.1). */

export function formatMs(ms: number, opts: { forceHours?: boolean; millis?: boolean } = {}): string {
  const safe = Math.max(0, Math.round(Number.isFinite(ms) ? ms : 0));
  const totalSeconds = Math.floor(safe / 1000);
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  const pad = (n: number, w = 2) => String(n).padStart(w, '0');
  let out = h > 0 || opts.forceHours ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  if (opts.millis) out += `.${pad(safe % 1000, 3)}`;
  return out;
}

/** Texto falado/lido por leitor de tela: "3 minutos e 12 segundos". */
export function spokenTime(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const parts: string[] = [];
  if (h) parts.push(`${h} ${h === 1 ? 'hora' : 'horas'}`);
  if (m) parts.push(`${m} ${m === 1 ? 'minuto' : 'minutos'}`);
  if (s || parts.length === 0) parts.push(`${s} ${s === 1 ? 'segundo' : 'segundos'}`);
  if (parts.length === 1) return parts[0];
  return `${parts.slice(0, -1).join(', ')} e ${parts[parts.length - 1]}`;
}

/**
 * Aceita "SS", "MM:SS", "HH:MM:SS", com fração opcional (".mmm" ou ",mmm"), ou número de segundos.
 * Retorna null se não for reconhecível.
 */
export function parseTimestamp(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) && value >= 0 ? Math.round(value * 1000) : null;
  if (typeof value !== 'string') return null;
  const t = value.trim().replace(',', '.');
  if (!/^\d+(:\d{1,2}){0,2}(\.\d+)?$/.test(t)) return null;
  const [main, frac] = t.split('.');
  const nums = main.split(':').map(Number);
  if (nums.slice(1).some((n) => n >= 60)) return null;
  let seconds = 0;
  for (const n of nums) seconds = seconds * 60 + n;
  const fracMs = frac ? Math.round(Number(`0.${frac}`) * 1000) : 0;
  return seconds * 1000 + fracMs;
}

/** WebVTT exige HH:MM:SS.mmm. */
export function vttTime(ms: number): string {
  return formatMs(ms, { forceHours: true, millis: true });
}
