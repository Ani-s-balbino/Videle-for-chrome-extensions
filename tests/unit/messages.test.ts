import { describe, expect, it } from 'vitest';
import { parsePanelToTab, parseTabToPanel, youtubeVideoId } from '../../src/shared/messages';

describe('protocolo painel ⇄ aba', () => {
  it('aceita comandos válidos e recusa o resto', () => {
    expect(parsePanelToTab({ kind: 'seek', ms: 1000 })).toEqual({ kind: 'seek', ms: 1000 });
    expect(parsePanelToTab({ kind: 'seek', ms: -1 })).toBeNull();
    expect(parsePanelToTab({ kind: 'select', videoIndex: 1.5 })).toBeNull();
    expect(parsePanelToTab({ kind: 'setVolume', value: 2 })).toBeNull();
    expect(parsePanelToTab({ kind: 'eval', code: 'x' })).toBeNull();
    expect(parsePanelToTab('play')).toBeNull();
  });
  it('normaliza mensagens da aba', () => {
    const m = parseTabToPanel({ kind: 'videos', pageTitle: 't', pageUrl: 'https://x', list: [{ index: 0, title: 'v', src: 'blob:abc', durationMs: 5 }] });
    expect(m).toMatchObject({ kind: 'videos', list: [{ index: 0, src: null, durationMs: 5 }] });
    expect(parseTabToPanel({ kind: 'state', state: { currentMs: 'x' } })).toBeNull();
    expect(parseTabToPanel({ kind: 'state', state: { currentMs: 10, rate: 0 } })).toMatchObject({ state: { rate: 1 } });
    expect(parseTabToPanel({ kind: 'error', code: 'other' })).toBeNull();
  });
  it('reconhece vídeos do YouTube', () => {
    expect(youtubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=3')).toBe('dQw4w9WgXcQ');
    expect(youtubeVideoId('https://youtu.be/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(youtubeVideoId('https://m.youtube.com/shorts/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(youtubeVideoId('https://vimeo.com/123')).toBeNull();
    expect(youtubeVideoId('https://youtube.com.evil.com/watch?v=dQw4w9WgXcQ')).toBeNull();
    expect(youtubeVideoId('não é url')).toBeNull();
  });
});
