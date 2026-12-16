import { describe, expect, it } from 'vitest';
import { formatMs, parseTimestamp, spokenTime, vttTime } from '../../src/shared/time';

describe('tempo', () => {
  it('formata mm:ss e hh:mm:ss', () => {
    expect(formatMs(0)).toBe('00:00');
    expect(formatMs(192_000)).toBe('03:12');
    expect(formatMs(3_723_456)).toBe('01:02:03');
    expect(vttTime(3_723_456)).toBe('01:02:03.456');
  });
  it('interpreta timestamps do modelo', () => {
    expect(parseTimestamp('03:12')).toBe(192_000);
    expect(parseTimestamp('1:02:03.5')).toBe(3_723_500);
    expect(parseTimestamp('00:05,250')).toBe(5_250);
    expect(parseTimestamp(12.5)).toBe(12_500);
    expect(parseTimestamp('7')).toBe(7_000);
  });
  it('recusa valores inválidos', () => {
    for (const v of ['', 'abc', '01:75', '-3', null, undefined, Number.NaN, -1, '1:2:3:4']) expect(parseTimestamp(v)).toBeNull();
  });
  it('gera texto falado em português', () => {
    expect(spokenTime(0)).toBe('0 segundos');
    expect(spokenTime(61_000)).toBe('1 minuto e 1 segundo');
    expect(spokenTime(3_725_000)).toBe('1 hora, 2 minutos e 5 segundos');
  });
});
