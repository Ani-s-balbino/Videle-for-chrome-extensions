import { describe, expect, it } from 'vitest';
import { checkConfig, checkModelFiles, checkVoiceFile, languagesInConfig, parseSafetensorsHeader, pickModelFiles } from '../../src/phonon/validate';

/** Arquivo safetensors sintético (mesma estrutura da voz Lira: speaker_wavs F32 [1,512,125]). */
function safetensors(header: Record<string, unknown>, dataBytes: number): ArrayBuffer {
  const json = new TextEncoder().encode(JSON.stringify(header));
  const buf = new ArrayBuffer(8 + json.length + dataBytes);
  new DataView(buf).setUint32(0, json.length, true);
  new Uint8Array(buf, 8).set(json);
  return buf;
}
const voice = () => safetensors({ speaker_wavs: { dtype: 'F32', shape: [1, 512, 125], data_offsets: [0, 256000] }, __metadata__: { epoch: '300' } }, 256000);

describe('validação do Phonon', () => {
  it('lê o cabeçalho de uma voz', () => {
    const h = parseSafetensorsHeader(voice());
    expect(h.tensors.speaker_wavs).toEqual({ dtype: 'F32', shape: [1, 512, 125] });
    expect(h.metadata.epoch).toBe('300');
    expect(checkVoiceFile(voice()).status).toBe('available');
  });

  it('recusa arquivos que só têm a extensão certa', () => {
    expect(checkVoiceFile(new TextEncoder().encode('não sou safetensors').buffer as ArrayBuffer).status).toBe('incompatible');
    expect(checkVoiceFile(safetensors({ x: { dtype: 'F32', shape: [1], data_offsets: [0, 999] } }, 4)).status).toBe('incompatible');
    expect(checkVoiceFile(safetensors({ ids: { dtype: 'I64', shape: [1], data_offsets: [0, 8] } }, 8)).status).toBe('incompatible');
  });

  it('exige os arquivos do modelo-base', () => {
    const f = (n: string) => new File(['{}'], n);
    expect(checkModelFiles(pickModelFiles([f('config.json')])).status).toBe('unavailable');
    expect(checkModelFiles(pickModelFiles([f('config.json'), f('tokenizer.json'), f('model.q8.gguf')])).status).toBe('available');
    expect(checkModelFiles(pickModelFiles([f('CONFIG.JSON'), f('tokenizer.json'), f('model.safetensors')])).status).toBe('available');
    expect(checkModelFiles(pickModelFiles([f('config.json'), f('tokenizer.json')])).message).toContain('model.q8.gguf');
  });

  it('confere o idioma quando o config o declara', () => {
    expect(languagesInConfig({ model: { conditioners: { languages: ['pt', 'en'] } } })).toEqual(['pt', 'en']);
    expect(checkConfig(JSON.stringify({ languages: ['en'] }), 'pt').status).toBe('incompatible');
    expect(checkConfig(JSON.stringify({ languages: ['pt'] }), 'pt').status).toBe('available');
    expect(checkConfig(JSON.stringify({ dim: 512 }), 'pt').status).toBe('available');
    expect(checkConfig('{', 'pt').status).toBe('incompatible');
  });
});
