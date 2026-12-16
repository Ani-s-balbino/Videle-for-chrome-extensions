/** Contrato comum dos motores de voz (spec §8, Plano Mestre T9.1). */
import type { EngineId } from '../shared/types';

export interface VoiceOption {
  id: string;
  label: string;
  lang: string;
}

export interface SpeakOptions {
  voiceId: string;
  lang: string;
  /** 0.5–2 */
  rate: number;
  /** 0–1 */
  volume: number;
}

export interface SpeechEngine {
  readonly id: EngineId;
  readonly label: string;
  /** true se o texto sai do dispositivo (exige consentimento). */
  readonly remote: boolean;
  listVoices(): Promise<VoiceOption[]>;
  /** Resolve ao terminar de falar; rejeita com AbortError se o sinal abortar. */
  speak(text: string, opts: SpeakOptions, signal: AbortSignal): Promise<void>;
}

export function abortError(): DOMException {
  return new DOMException('Fala interrompida', 'AbortError');
}

export const isAbort = (e: unknown) => e instanceof DOMException && e.name === 'AbortError';
