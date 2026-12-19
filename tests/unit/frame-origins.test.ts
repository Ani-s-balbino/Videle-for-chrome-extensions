import { describe, expect, it } from 'vitest';
import { COURSE_PLAYER_ORIGINS, framesToRequest, originLabel } from '../../src/capture/frame-origins';

const none = () => false;

describe('framesToRequest', () => {
  it('Canvas com Studio: iframe do próprio site que mudou de site pede os players de curso', () => {
    // Diagnóstico real (PUC Minas, 0.4.5): o iframe do Studio aponta para instructure.com e não foi lido.
    const frames = [
      { url: 'https://pucminas.instructure.com/courses/1/pages/a', iframes: ['https://pucminas.instructure.com/courses/1/external_tools/retrieve?x=1', 'https://sso.canvaslms.com/post_message_forwarding'], movedFrames: 1 },
      { url: 'https://sso.canvaslms.com/post_message_forwarding', iframes: [] },
      { url: 'about:blank', iframes: [] },
    ];
    const r = framesToRequest(frames, (p) => p === 'https://sso.canvaslms.com/*');
    expect(r.moved).toBe(true);
    expect(r.origins).toContain('https://*.instructuremedia.com/*');
    expect(r.origins).not.toContain('https://pucminas.instructure.com/*');
  });

  it('sem quadro que mudou de site, pede só os sites dos iframes não lidos', () => {
    const frames = [{ url: 'https://curso.exemplo/aula', iframes: ['https://player.exemplo/v/1'] }];
    expect(framesToRequest(frames, none)).toEqual({ origins: ['https://player.exemplo/*'], moved: false });
  });

  it('iframe de site já permitido e não lido conta como mudou de site', () => {
    const frames = [{ url: 'https://a.exemplo/', iframes: ['https://b.exemplo/launch'] }];
    const r = framesToRequest(frames, (p) => p === 'https://b.exemplo/*');
    expect(r.moved).toBe(true);
    expect(r.origins).toEqual([...COURSE_PLAYER_ORIGINS]);
  });

  it('não pede o que já foi permitido', () => {
    const frames = [{ url: 'https://a.exemplo/', iframes: [], movedFrames: 1 }];
    expect(framesToRequest(frames, () => true).origins).toEqual([]);
  });
});

describe('originLabel', () => {
  it('nomeia serviços conhecidos e domínios', () => {
    expect(originLabel('https://*.instructuremedia.com/*')).toBe('Canvas Studio');
    expect(originLabel('https://player.exemplo/*')).toBe('player.exemplo');
  });
});

describe('Canvas sem quadro marcado como mudado', () => {
  it('página do Canvas sem vídeo oferece Canvas Studio mesmo sem movedFrames', () => {
    const frames = [
      { url: 'https://pucminas.instructure.com/courses/1/pages/a', iframes: ['https://pucminas.instructure.com/x', 'https://sso.canvaslms.com/post_message_forwarding'] },
      { url: 'https://sso.canvaslms.com/post_message_forwarding', iframes: [] },
    ];
    const r = framesToRequest(frames, (p) => p === 'https://sso.canvaslms.com/*');
    expect(r.origins[0]).toBe('https://*.instructuremedia.com/*');
  });
});
