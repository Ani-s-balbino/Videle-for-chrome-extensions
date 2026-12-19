/**
 * Quais sites pedir para alcançar o player quando ele está num quadro (iframe) que o Videle ainda não lê.
 *
 * Caso comum: o quadro aponta para o próprio site, mas troca de site ao carregar. No Canvas, o Canvas Studio
 * é aberto por LTI: o iframe começa em `<escola>.instructure.com/.../external_tools/retrieve` e termina em
 * `<escola>.instructuremedia.com`. O endereço do iframe na página continua o primeiro, então o Videle não
 * sabia que site pedir. Esses quadros chegam aqui como "quadros que mudaram de site".
 */

/** Players de vídeo usados por plataformas de curso por LTI. Pedidos só quando há quadro que mudou de site. */
export const COURSE_PLAYER_ORIGINS: readonly string[] = [
  'https://*.instructuremedia.com/*', // Canvas Studio
  'https://*.kaltura.com/*', // Kaltura (Canvas, Moodle)
  'https://*.panopto.com/*',
  'https://*.panopto.eu/*',
  'https://player.vimeo.com/*',
  'https://www.youtube.com/*',
  'https://www.youtube-nocookie.com/*',
];

export interface ProbeForOrigins {
  url: string;
  iframes: string[];
  movedFrames?: number;
}

const originOf = (u: string): string | null => {
  try {
    const o = new URL(u).origin;
    return o === 'null' ? null : o;
  } catch {
    return null;
  }
};

/**
 * Origens a pedir: as dos iframes de outros sites ainda não lidos e, se algum quadro mudou de site, os players
 * de curso conhecidos que ainda não têm permissão (`granted` diz se uma origem já foi concedida).
 */
/** Página do Canvas (instructure.com, domínio próprio com o quadro sso.canvaslms.com): o player costuma ser o Studio. */
export function isCanvasPage(frames: ProbeForOrigins[]): boolean {
  return frames.some((f) => /(^|\.)instructure\.com$/.test(hostOf(f.url)) || f.iframes.some((u) => hostOf(u) === 'sso.canvaslms.com'));
}

const hostOf = (u: string): string => {
  try {
    return new URL(u).hostname;
  } catch {
    return '';
  }
};

export function framesToRequest(frames: ProbeForOrigins[], granted: (pattern: string) => boolean): { origins: string[]; moved: boolean } {
  const reached = new Set(frames.map((f) => originOf(f.url)).filter(Boolean));
  const unreached = [...new Set(frames.flatMap((f) => f.iframes).map(originOf))]
    .filter((o): o is string => !!o && !reached.has(o))
    .map((o) => `${o}/*`);
  const fromSrc = unreached.filter((p) => !granted(p));
  // Iframe de um site já permitido que mesmo assim não foi lido: também mudou de site ao carregar.
  // No Canvas, o quadro do Studio pode nem aparecer como "mudou de site" (ainda carregando, ou isolado): vale como se mudasse.
  const moved = frames.some((f) => (f.movedFrames ?? 0) > 0) || unreached.some((p) => granted(p)) || isCanvasPage(frames);
  const known = moved ? COURSE_PLAYER_ORIGINS.filter((p) => !granted(p) && !fromSrc.includes(p)) : [];
  return { origins: [...fromSrc, ...known], moved };
}

/** Nome curto para o botão e o aviso: domínio ou, para os players conhecidos, o nome do serviço. */
export function originLabel(pattern: string): string {
  if (pattern.includes('instructuremedia.com')) return 'Canvas Studio';
  if (pattern.includes('kaltura.com')) return 'Kaltura';
  if (pattern.includes('panopto.')) return 'Panopto';
  if (pattern.includes('vimeo.com')) return 'Vimeo';
  if (pattern.includes('youtube')) return 'YouTube';
  try {
    return new URL(pattern.replace(/\/\*$/, '')).hostname;
  } catch {
    return pattern;
  }
}
