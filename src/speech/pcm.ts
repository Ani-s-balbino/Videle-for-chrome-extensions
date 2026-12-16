/** Decodificação de áudio PCM 16 bits (WAV ou L16 sem cabeçalho) para Float32. */

export interface DecodedPcm {
  samples: Float32Array;
  sampleRate: number;
}

export function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function decodePcm16(bytes: Uint8Array, mimeType: string): DecodedPcm {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const isWav = bytes.length >= 12 && view.getUint32(0, false) === 0x52494646 && view.getUint32(8, false) === 0x57415645;
  if (isWav) {
    let offset = 12;
    let sampleRate = 24000;
    let channels = 1;
    let bits = 16;
    while (offset + 8 <= bytes.length) {
      const id = view.getUint32(offset, false);
      const size = view.getUint32(offset + 4, true);
      const body = offset + 8;
      if (id === 0x666d7420) {
        // "fmt "
        channels = view.getUint16(body + 2, true);
        sampleRate = view.getUint32(body + 4, true);
        bits = view.getUint16(body + 14, true);
      } else if (id === 0x64617461) {
        // "data"
        if (bits !== 16) throw new Error('WAV com profundidade não suportada');
        const end = Math.min(body + size, bytes.length);
        return { samples: s16le(view, body, end, channels), sampleRate };
      }
      offset = body + size + (size % 2);
    }
    throw new Error('WAV sem bloco de dados');
  }
  const rate = /rate=(\d+)/i.exec(mimeType);
  return { samples: s16le(view, 0, bytes.length, 1), sampleRate: rate ? Number(rate[1]) : 24000 };
}

function s16le(view: DataView, start: number, end: number, channels: number): Float32Array {
  const frames = Math.floor((end - start) / 2 / channels);
  const out = new Float32Array(frames);
  for (let i = 0; i < frames; i++) out[i] = view.getInt16(start + i * 2 * channels, true) / 32768;
  return out;
}
