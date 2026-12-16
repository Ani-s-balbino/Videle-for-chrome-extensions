/**
 * Validação local dos componentes Phonon escolhidos pelo usuário (spec §8.3).
 * Não presume compatibilidade pelo nome do arquivo: lê o cabeçalho e o config.
 * A validação definitiva é o carregamento pelo runtime.
 */

export type PhononStatus = 'available' | 'unavailable' | 'incompatible';

export interface PhononCheck {
  status: PhononStatus;
  /** Mensagem para a pessoa usuária, com a ação de recuperação. */
  message: string;
}

export interface TensorInfo {
  dtype: string;
  shape: number[];
}

export interface SafetensorsHeader {
  tensors: Record<string, TensorInfo>;
  metadata: Record<string, string>;
}

const MAX_HEADER = 1024 * 1024;

/** Lê o cabeçalho de um arquivo .safetensors (u64 LE com o tamanho + JSON). */
export function parseSafetensorsHeader(bytes: ArrayBuffer): SafetensorsHeader {
  if (bytes.byteLength < 10) throw new Error('arquivo curto demais');
  const view = new DataView(bytes);
  const lo = view.getUint32(0, true);
  const hi = view.getUint32(4, true);
  if (hi !== 0 || lo === 0 || lo > MAX_HEADER || 8 + lo > bytes.byteLength) throw new Error('cabeçalho safetensors inválido');
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 8, lo))) as Record<string, unknown>;
  const tensors: Record<string, TensorInfo> = {};
  let metadata: Record<string, string> = {};
  for (const [k, v] of Object.entries(json)) {
    if (k === '__metadata__') {
      metadata = typeof v === 'object' && v ? (v as Record<string, string>) : {};
      continue;
    }
    const t = v as { dtype?: unknown; shape?: unknown; data_offsets?: unknown };
    if (typeof t?.dtype !== 'string' || !Array.isArray(t.shape) || !Array.isArray(t.data_offsets)) {
      throw new Error(`tensor ${k} malformado`);
    }
    const [start, end] = t.data_offsets as number[];
    if (!(end >= start) || 8 + lo + end > bytes.byteLength) throw new Error(`dados do tensor ${k} fora do arquivo`);
    tensors[k] = { dtype: t.dtype, shape: t.shape as number[] };
  }
  return { tensors, metadata };
}

const FLOAT_TYPES = new Set(['F32', 'F16', 'BF16']);

/** Arquivo de voz: precisa ser safetensors legível com ao menos um tensor de ponto flutuante. */
export function checkVoiceFile(bytes: ArrayBuffer): PhononCheck & { header?: SafetensorsHeader } {
  let header: SafetensorsHeader;
  try {
    header = parseSafetensorsHeader(bytes);
  } catch (e) {
    return { status: 'incompatible', message: `O arquivo de voz não é um .safetensors válido (${(e as Error).message}). Escolha outro arquivo exportado para Phonon.` };
  }
  const names = Object.keys(header.tensors);
  if (names.length === 0 || !names.some((n) => FLOAT_TYPES.has(header.tensors[n].dtype))) {
    return { status: 'incompatible', message: 'O arquivo de voz não contém um embedding de voz reconhecível. Escolha outro arquivo de voz.' };
  }
  return { status: 'available', message: 'Arquivo de voz legível.', header };
}

export interface ModelFiles {
  config?: File;
  tokenizer?: File;
  weightsQ8?: File;
  weightsF32?: File;
}

export function pickModelFiles(files: Iterable<File>): ModelFiles {
  const out: ModelFiles = {};
  for (const f of files) {
    const n = f.name.toLowerCase();
    if (n === 'config.json') out.config = f;
    else if (n === 'tokenizer.json') out.tokenizer = f;
    else if (n === 'model.q8.gguf') out.weightsQ8 = f;
    else if (n === 'model.safetensors') out.weightsF32 = f;
  }
  return out;
}

export function checkModelFiles(files: ModelFiles): PhononCheck {
  const missing: string[] = [];
  if (!files.config) missing.push('config.json');
  if (!files.tokenizer) missing.push('tokenizer.json');
  if (!files.weightsQ8 && !files.weightsF32) missing.push('model.q8.gguf ou model.safetensors');
  if (missing.length) {
    return {
      status: 'unavailable',
      message: `A pasta escolhida não tem: ${missing.join(', ')}. Escolha a pasta do modelo-base Phonon baixada do Hugging Face.`,
    };
  }
  return { status: 'available', message: 'Arquivos do modelo-base encontrados.' };
}

/** Procura uma lista de idiomas no config (o formato exato pode variar entre checkpoints). */
export function languagesInConfig(config: unknown): string[] | null {
  const seen = new Set<unknown>();
  const visit = (v: unknown, depth: number): string[] | null => {
    if (depth > 4 || typeof v !== 'object' || v === null || seen.has(v)) return null;
    seen.add(v);
    for (const [k, val] of Object.entries(v)) {
      if (/^(languages|langs)$/i.test(k) && Array.isArray(val) && val.every((x) => typeof x === 'string')) return val as string[];
    }
    for (const val of Object.values(v)) {
      const r = visit(val, depth + 1);
      if (r) return r;
    }
    return null;
  };
  return visit(config, 0);
}

export function checkConfig(text: string, lang: string): PhononCheck {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { status: 'incompatible', message: 'O config.json do modelo não é JSON válido. Baixe o modelo novamente.' };
  }
  const langs = languagesInConfig(json);
  if (langs && langs.length && !langs.includes(lang)) {
    return {
      status: 'incompatible',
      message: `Este modelo foi treinado para ${langs.join(', ')}, não para "${lang}". Escolha um modelo Phonon que fale esse idioma.`,
    };
  }
  return { status: 'available', message: 'Configuração do modelo legível.' };
}

/**
 * A voz precisa ter sido gerada para o mesmo codificador de voz do modelo: o config lista
 * em embeddings_ext os embeddings aceitos ("sig@epoch") e o arquivo de voz traz sig e epoch
 * nos metadados. Sem essas informações a decisão fica para o runtime.
 */
export function checkVoiceMatchesModel(voice: SafetensorsHeader, configText: string): PhononCheck {
  let accepted: unknown;
  try {
    accepted = (JSON.parse(configText) as { embeddings_ext?: unknown }).embeddings_ext;
  } catch {
    return { status: 'incompatible', message: 'O config.json do modelo não é JSON válido. Baixe o modelo novamente.' };
  }
  const { sig, epoch } = voice.metadata;
  if (!Array.isArray(accepted) || !sig || !epoch) return { status: 'available', message: 'Compatibilidade da voz será confirmada pelo runtime.' };
  if (!accepted.includes(`${sig}@${epoch}`)) {
    return {
      status: 'incompatible',
      message: `Esta voz foi feita para outro modelo (${sig}@${epoch}); o modelo aceita ${accepted.join(', ')}. Escolha uma voz do catálogo deste modelo.`,
    };
  }
  return { status: 'available', message: 'Voz compatível com o modelo.' };
}
