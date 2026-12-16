import { describe, expect, it } from 'vitest';
import { decodePcm16 } from '../../src/speech/pcm';

function wav(samples: number[], rate: number): Uint8Array {
  const data = samples.length * 2;
  const b = new DataView(new ArrayBuffer(44 + data));
  const s = (o: number, t: string) => [...t].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
  s(0, 'RIFF'); b.setUint32(4, 36 + data, true); s(8, 'WAVE'); s(12, 'fmt ');
  b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, rate, true);
  b.setUint32(28, rate * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); s(36, 'data'); b.setUint32(40, data, true);
  samples.forEach((v, i) => b.setInt16(44 + i * 2, v, true));
  return new Uint8Array(b.buffer);
}

describe('PCM', () => {
  it('decodifica WAV com cabeçalho', () => {
    const r = decodePcm16(wav([0, 16384, -32768], 16000), 'audio/wav');
    expect(r.sampleRate).toBe(16000);
    expect(Array.from(r.samples)).toEqual([0, 0.5, -1]);
  });
  it('decodifica L16 sem cabeçalho usando a taxa do mime', () => {
    const raw = new Uint8Array([0x00, 0x40, 0x00, 0xc0]);
    const r = decodePcm16(raw, 'audio/L16;codec=pcm;rate=24000');
    expect(r.sampleRate).toBe(24000);
    expect(Array.from(r.samples)).toEqual([0.5, -0.5]);
  });
});
