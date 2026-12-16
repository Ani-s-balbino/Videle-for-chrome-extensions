import { describe, expect, it, vi } from 'vitest';
import { Announcer } from '../../src/sidepanel/announcer';

describe('anúncios', () => {
  it('limita anúncios de progresso e não move o foco', () => {
    vi.useFakeTimers();
    let t = 0;
    const region = document.createElement('p');
    const button = document.createElement('button');
    document.body.append(region, button);
    button.focus();
    const a = new Announcer(region, () => t);
    a.progress('10%');
    vi.advanceTimersByTime(100);
    t = 500;
    a.progress('20%');
    vi.advanceTimersByTime(100);
    expect(region.textContent).toBe('10%');
    t = 2600;
    a.progress('30%');
    vi.advanceTimersByTime(100);
    expect(region.textContent).toBe('30%');
    a.say('Concluído');
    vi.advanceTimersByTime(100);
    expect(region.textContent).toBe('Concluído');
    expect(document.activeElement).toBe(button);
    vi.useRealTimers();
  });
});
