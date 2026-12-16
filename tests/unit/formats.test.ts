import { describe, expect, it } from 'vitest';
import { descriptive, paragraphs, revised, toHtml, toMarkdown, toTxt, toVtt } from '../../src/export/formats';
import { buildChatContext, buildFocusedContext, extractTimestampRefs } from '../../src/session/chat-context';
import { cuesToSegments } from '../../src/session/captions';
import type { VideoSession } from '../../src/shared/types';

const session: VideoSession = {
  id: 's', generation: 0, pageUrl: 'https://youtube.com/watch?v=x', title: 'Aula <1>', durationMs: 60_000, source: 'youtube',
  language: 'pt-BR', status: 'done', createdAt: 0, provider: 'Gemini', rejectedItems: 0, chat: [],
  coverage: { analyzedFromMs: 0, analyzedToMs: 60_000, method: 'teste', notes: [] },
  segments: [
    { id: 'a', type: 'speech', startMs: 0, endMs: 2000, text: 'Olá olá turma.', speaker: 'Pessoa 1' },
    { id: 'a2', type: 'speech', startMs: 0, endMs: 2000, text: 'Olá turma.', speaker: 'Pessoa 1', revisionOf: 'a' },
    { id: 'b', type: 'speech', startMs: 2500, endMs: 4000, text: 'Vamos começar.', speaker: 'Pessoa 1' },
    { id: 'c', type: 'description', startMs: 3000, endMs: 4000, text: '<script>alert(1)</script> Slide com gráfico.' },
    { id: 'd', type: 'speech', startMs: 30_000, endMs: 31_000, text: 'Depois da pausa.', speaker: 'Pessoa 1' },
  ],
  chapters: [{ id: 'c1', startMs: 0, title: 'Abertura', summary: '' }],
};

describe('exportação e leitura', () => {
  it('usa a revisão sem apagar o original', () => {
    expect(revised(session).map((s) => s.text)).toEqual(['Olá turma.', 'Vamos começar.', 'Depois da pausa.']);
    expect(session.segments.find((s) => s.id === 'a')!.text).toBe('Olá olá turma.');
  });
  it('agrupa parágrafos e quebra em pausas longas', () => {
    expect(paragraphs(revised(session)).map((p) => p.text)).toEqual(['Olá turma. Vamos começar.', 'Depois da pausa.']);
  });
  it('transcrição descritiva intercala fala e audiodescrição', () => {
    expect(descriptive(session).map((s) => s.type)).toEqual(['speech', 'speech', 'description', 'speech']);
  });
  it('texto corrido não tem timestamps; versão com tempos tem', () => {
    expect(toTxt(session, false)).not.toMatch(/\[\d\d:\d\d\]/);
    expect(toTxt(session, true)).toContain('[00:02] Pessoa 1: Vamos começar.');
  });
  it('escapa HTML e VTT', () => {
    const html = toHtml(session);
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('<title>Aula &lt;1&gt; — Videle</title>');
    const vtt = toVtt([{ ...session.segments[3], text: 'a --> b <i>' }]);
    expect(vtt).toContain('00:00:03.000 --> 00:00:04.000');
    expect(vtt).toContain('a → b &lt;i>');
    expect(toMarkdown(session)).toContain('\\<script\\>');
  });
  it('chat recebe contexto com tempos e extrai referências', () => {
    const ctx = buildChatContext(session);
    expect(ctx).toContain('[00:03] Visual:');
    expect(extractTimestampRefs('Em [00:03] e [00:03] aparece; ver [1:00:00] e [00:30].', 60_000)).toEqual([3000, 30_000]);
  });
  it('legendas viram segmentos sem repetição', () => {
    const segs = cuesToSegments([
      { startMs: 1000, endMs: 2000, text: '<c>olá</c>' },
      { startMs: 2000, endMs: 3000, text: 'olá' },
      { startMs: 0, endMs: 1000, text: 'início' },
    ]);
    expect(segs.map((s) => s.text)).toEqual(['início', 'olá']);
  });
});

describe('contexto do pausar e perguntar (VID-028)', () => {
  it('envia só o trecho em torno do ponto, com o capítulo e o tempo atual', () => {
    const ctx = buildFocusedContext(session, 3000, 5000);
    expect(ctx).toContain('Trecho em foco: 00:00 a 00:08');
    expect(ctx).toContain('Tempo atual do vídeo: 00:03');
    expect(ctx).toContain('Capítulo atual: [00:00] Abertura');
    expect(ctx).toContain('Vamos começar.');
    expect(ctx).not.toContain('Depois da pausa.');
    expect(ctx.length).toBeLessThan(buildChatContext(session).length);
  });

  it('avisa quando não há dados no trecho ou ele está fora da cobertura', () => {
    const ctx = buildFocusedContext({ ...session, coverage: { ...session.coverage!, analyzedToMs: 10_000 } }, 45_000, 5000);
    expect(ctx).toContain('fora do trecho analisado');
    expect(ctx).toContain('(nenhum dado neste trecho)');
  });
});
