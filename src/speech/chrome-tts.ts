/** Vozes do sistema via chrome.tts (no Windows, as vozes instaladas que o Chrome expõe). Nada sai do dispositivo. */
import { abortError, type SpeakOptions, type SpeechEngine, type VoiceOption } from './engine';

export class ChromeTtsEngine implements SpeechEngine {
  readonly id = 'chrome' as const;
  readonly label = 'Vozes do sistema (Chrome TTS)';
  readonly remote = false;

  async listVoices(): Promise<VoiceOption[]> {
    const voices = await chrome.tts.getVoices();
    return voices
      .filter((v) => v.voiceName)
      .map((v) => ({ id: v.voiceName!, label: `${v.voiceName}${v.lang ? ` (${v.lang})` : ''}${v.remote ? ' — remota' : ''}`, lang: v.lang ?? '' }))
      .sort((a, b) => Number(b.lang.toLowerCase().startsWith('pt')) - Number(a.lang.toLowerCase().startsWith('pt')) || a.label.localeCompare(b.label));
  }

  speak(text: string, opts: SpeakOptions, signal: AbortSignal): Promise<void> {
    return new Promise((resolve, reject) => {
      if (signal.aborted) return reject(abortError());
      let settled = false;
      const done = (err?: unknown) => {
        if (settled) return;
        settled = true;
        signal.removeEventListener('abort', onAbort);
        if (err) reject(err);
        else resolve();
      };
      const onAbort = () => {
        chrome.tts.stop();
        done(abortError());
      };
      signal.addEventListener('abort', onAbort, { once: true });
      chrome.tts.speak(text, {
        voiceName: opts.voiceId || undefined,
        lang: opts.voiceId ? undefined : opts.lang,
        rate: opts.rate,
        volume: opts.volume,
        enqueue: false,
        onEvent: (ev) => {
          if (ev.type === 'end') done();
          else if (ev.type === 'interrupted' || ev.type === 'cancelled') done(abortError());
          else if (ev.type === 'error') done(new Error(ev.errorMessage || 'Falha na voz do sistema'));
        },
      });
      if (chrome.runtime.lastError) done(new Error(chrome.runtime.lastError.message));
    });
  }
}
