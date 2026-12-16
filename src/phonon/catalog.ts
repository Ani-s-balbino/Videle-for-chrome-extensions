/**
 * Fonte única do modelo Phonon empacotado e das suas vozes (caminhos, nomes, idiomas).
 * Os arquivos ficam em public/models/phonon/pt/ (fora do git) e vão para dist/ no build.
 *
 * Identificação das vozes: catálogo oficial gradium/phonon-voices, revisão 48cc4f31…,
 * amostras em samples/40m/pt/pt-br/<gênero>/<n>_<nome>_<id>/. Todas as três trazem o
 * embedding "ba7a5a45@300", o mesmo que o config do modelo declara em embeddings_ext.
 *
 * Lira: voz própria de Ani, criada por ela no desenho de voz do Phonon e baixada localmente
 * (original em phonon-Voices-and-pacages/phonon-voices/voices/Lira.safetensors). Por isso não está
 * no catálogo público. Mesmo embedding ba7a5a45@300, compatível com o modelo.
 */
export const BUNDLED_MODEL = {
  repo: 'gradium/phonon-40m-pt',
  revision: 'ad0847cbc01113a323a027963e1ee5fe9bc1b2d6',
  license: 'CC BY-NC 4.0',
  lang: 'pt',
  dir: 'models/phonon/pt/',
  config: 'config.json',
  tokenizer: 'tokenizer.json',
  weightsQ8: 'model.q8.gguf',
} as const;

export interface CatalogVoice {
  /** Identificador do catálogo oficial; também é o nome registrado no runtime. */
  id: string;
  name: string;
  locale: string;
  /** null quando não informado. */
  gender: 'feminina' | 'masculina' | null;
  file: string;
  /** true para vozes do catálogo público da Gradium; false para vozes próprias. */
  official: boolean;
}

export const BUNDLED_VOICES: readonly CatalogVoice[] = [
  { id: 'CtNvKUUMrx1h56ih', name: 'Isadora', locale: 'pt-BR', gender: 'feminina', file: 'voices/CtNvKUUMrx1h56ih.safetensors', official: true },
  { id: '6k6cRt7QJfm5ChrH', name: 'Rafaela', locale: 'pt-BR', gender: 'feminina', file: 'voices/6k6cRt7QJfm5ChrH.safetensors', official: true },
  { id: '6HftnVU1XqVBJS8t', name: 'Kaua', locale: 'pt-BR', gender: 'masculina', file: 'voices/6HftnVU1XqVBJS8t.safetensors', official: true },
  { id: 'Lira', name: 'Lira', locale: 'pt', gender: null, file: 'voices/Lira.safetensors', official: false },
];

export const DEFAULT_VOICE_ID = 'CtNvKUUMrx1h56ih';

/** Voz escolhida pelo usuário em um arquivo próprio (fluxo "outro modelo ou voz"). */
export const USER_VOICE_ID = 'arquivo-do-usuario';
