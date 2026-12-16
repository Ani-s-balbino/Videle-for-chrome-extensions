import { describe, expect, it } from 'vitest';
import { AnalysisValidationError, extractJson, validateAnalysis } from '../../src/providers/analysis-schema';

const base = {
  language: 'pt-BR',
  summary: 'Aula sobre testes.',
  coverage: { analyzedFrom: '00:00', analyzedTo: '02:00', notes: ['Trecho final sem áudio.'] },
  transcript: [
    { start: '00:02', end: '00:05', speaker: 'Pessoa 1', text: 'Hoje, hoje vamos comparar dois métodos.', revisedText: 'Hoje vamos comparar dois métodos.' },
    { start: '00:08', end: '00:10', text: 'O primeiro segue casos definidos.' },
  ],
  descriptions: [{ start: '00:05.4', end: '00:07', text: "Surge um slide com o título 'Teste funcional'.", evidence: 'slide em 00:05' }],
  sounds: [{ start: '00:00', end: '00:02', text: 'Música de abertura.' }],
  chapters: [{ start: '00:00', title: 'Abertura' }],
};

describe('validação da análise', () => {
  it('normaliza um resultado válido, ordenado e em ms', () => {
    const r = validateAnalysis(base, 120_000, 'teste');
    expect(r.rejected).toBe(0);
    expect(r.segments.map((s) => s.startMs)).toEqual([0, 2000, 2000, 5400, 8000]);
    const rev = r.segments.find((s) => s.revisionOf);
    expect(rev?.text).toBe('Hoje vamos comparar dois métodos.');
    expect(r.segments.find((s) => s.id === rev!.revisionOf)?.text).toContain('Hoje, hoje');
    expect(r.coverage).toMatchObject({ analyzedFromMs: 0, analyzedToMs: 120_000, notes: ['Trecho final sem áudio.'] });
    expect(r.chapters[0]).toMatchObject({ startMs: 0, title: 'Abertura' });
  });

  it('descarta itens inválidos e conta', () => {
    const r = validateAnalysis(
      {
        ...base,
        transcript: [...base.transcript, { start: 'xx', end: '00:01', text: 'a' }, { start: '00:09', end: '00:03', text: 'fim antes do início' }, 'lixo'],
        descriptions: [...base.descriptions, { start: '09:00', end: '09:01', text: 'depois do fim do vídeo' }, { start: '00:01', end: '00:02', text: '   ' }],
      },
      120_000,
      'teste',
    );
    expect(r.rejected).toBe(5);
    expect(r.segments.filter((s) => s.type === 'description')).toHaveLength(1);
  });

  it('nunca declara sucesso sem trechos válidos', () => {
    expect(() => validateAnalysis({ language: 'pt', coverage: {}, transcript: [], descriptions: [], chapters: [] }, 0, 't')).toThrow(AnalysisValidationError);
    expect(() => validateAnalysis([], 0, 't')).toThrow(AnalysisValidationError);
  });

  it('remove caracteres de controle e limita tamanho', () => {
    const r = validateAnalysis({ ...base, transcript: [{ start: '0', end: '1', text: `a\u0000b${'x'.repeat(5000)}` }] }, 0, 't');
    const s = r.segments.find((x) => x.type === 'speech')!;
    expect(s.text.startsWith('ab')).toBe(true);
    expect(s.text.length).toBe(2000);
  });

  it('aceita JSON com cerca de código e recusa texto solto', () => {
    expect(extractJson('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(() => extractJson('Claro! Aqui está')).toThrow(AnalysisValidationError);
  });
});
