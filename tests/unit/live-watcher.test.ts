import { describe, expect, it } from 'vitest';
import { MIN_GAP_MS, SceneDecider, signatureDiff, signatureFromRgba } from '../../src/capture/live-watcher';

const sig = (v: number, n = 576) => new Uint8Array(n).fill(v);

describe('signatureFromRgba e signatureDiff', () => {
  it('converte para cinza e mede a diferença média', () => {
    const rgba = new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255]);
    expect([...signatureFromRgba(rgba)]).toEqual([255, 0]);
    expect(signatureDiff(sig(10), sig(30))).toBe(20);
    expect(signatureDiff(sig(10, 4), sig(10, 5))).toBe(255);
  });
});

describe('SceneDecider', () => {
  it('descreve a primeira cena, ignora a mesma cena e descreve a troca quando a imagem estabiliza', () => {
    const d = new SceneDecider();
    let now = 0;
    expect(d.shouldDescribe(sig(50), now)).toBe(true);
    d.described(sig(50), now);
    now += MIN_GAP_MS + 1;
    expect(d.shouldDescribe(sig(55), now)).toBe(false); // quase igual: mesma cena
    now += 2000;
    expect(d.shouldDescribe(sig(150), now)).toBe(false); // mudou, mas ainda em transição
    now += 2000;
    expect(d.shouldDescribe(sig(152), now)).toBe(true); // mudou e estabilizou
    d.described(sig(152), now);
    now += 2000;
    expect(d.shouldDescribe(sig(20), now)).toBe(false); // dentro do intervalo mínimo
  });

  it('reset faz descrever de novo a próxima amostra', () => {
    const d = new SceneDecider();
    d.described(sig(50), 0);
    d.reset();
    expect(d.shouldDescribe(sig(50), 100)).toBe(true);
  });
});
