import { beforeEach, describe, expect, it } from 'vitest';
import { extractTimedLines, parseClock, timedLinesToCues } from '../../src/capture/page-transcript';
import { cuesToSegments } from '../../src/session/captions';
import { paragraphs } from '../../src/export/formats';

beforeEach(() => {
  document.body.innerHTML = '';
});

describe('transcrição mostrada pela página', () => {
  it('lê linhas "tempo + texto" do painel e ignora o relógio do player', () => {
    document.body.innerHTML = `
      <div class="player"><span>0:00</span> / <span>15:37</span></div>
      <div class="legenda-atual"><span>00:04</span><span>Como eu falei então,</span></div>
      <div role="dialog"><h2>Transcrição</h2><ul>
        <li><button><span>00:04</span></button><p>Como eu falei então,</p></li>
        <li><button><span>00:21</span></button><p>dentro da pasta de contexto, que ele criou o readme,</p></li>
        <li><button><span>00:24</span></button><p>eu vou pegar e eu vou criar, né, o, eu</p></li>
        <li><button><span>01:02:03</span></button><p>fim da aula</p></li>
      </ul></div>`;
    const lines = extractTimedLines();
    expect(lines.map((l) => l.time)).toEqual(['00:04', '00:04', '00:21', '00:24', '01:02:03']);
    const cues = timedLinesToCues(lines, 4_000_000);
    expect(cues.map((c) => c.startMs)).toEqual([4000, 21000, 24000, 3723000]);
    expect(cues[0]).toEqual({ startMs: 4000, endMs: 21000, text: 'Como eu falei então,' });
  });

  it('acha linhas dentro de shadow DOM', () => {
    const host = document.createElement('div');
    document.body.append(host);
    host.attachShadow({ mode: 'open' }).innerHTML = '<div><b>00:10</b> <i>olá turma</i></div>';
    expect(extractTimedLines()).toEqual([{ time: '00:10', text: 'olá turma' }]);
  });

  it('vira texto corrido, sem tempos, juntando os pedaços de frase', () => {
    const cues = timedLinesToCues([
      { time: '01:53', text: 'Ele está falando que tem 1 atualização, então, talvez dê' },
      { time: '01:55', text: '1 problema aqui, porque talvez ele não consiga, ele está' },
      { time: '01:59', text: 'conseguindo.' },
    ]);
    const paras = paragraphs(cuesToSegments(cues));
    expect(paras).toHaveLength(1);
    expect(paras[0].text).toBe('Ele está falando que tem 1 atualização, então, talvez dê 1 problema aqui, porque talvez ele não consiga, ele está conseguindo.');
  });

  it('entende mm:ss e h:mm:ss', () => {
    expect(parseClock('02:18')).toBe(138000);
    expect(parseClock('1:00:00')).toBe(3600000);
    expect(parseClock('abc')).toBeNull();
  });
});
