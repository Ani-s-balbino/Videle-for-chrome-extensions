/**
 * Modelos e endpoints ficam aqui e nas preferências, nunca espalhados pelo código (spec §8.1, §10.4).
 * Revalidar em https://ai.google.dev/gemini-api/docs antes de cada release.
 */
export const GEMINI_BASE = 'https://generativelanguage.googleapis.com';
export const DEFAULT_ANALYSIS_MODEL = 'gemini-3.8-flash';
export const DEFAULT_TTS_MODEL = 'gemini-3.8-flash-tts';
export const DEFAULT_GEMINI_VOICE = 'Kore';
/** Lista documentada em dez/2026; a interface permite digitar outra. */
export const GEMINI_VOICES = [
  'Zephyr', 'Puck', 'Charon', 'Kore', 'Fenrir', 'Leda', 'Orus', 'Aoede', 'Callirrhoe', 'Autonoe',
  'Enceladus', 'Iapetus', 'Umbriel', 'Algieba', 'Despina', 'Erinome', 'Algenib', 'Rasalgethi',
  'Laomedeia', 'Achernar', 'Alnilam', 'Schedar', 'Gacrux', 'Pulcherrima', 'Achird', 'Zubenelgenubi',
  'Vindemiatrix', 'Sadachbia', 'Sadaltager', 'Sulafat',
];
export const INLINE_LIMIT_BYTES = 20 * 1024 * 1024;
export const ANALYSIS_TIMEOUT_MS = 10 * 60 * 1000;
export const CHAT_TIMEOUT_MS = 90 * 1000;
export const TTS_TIMEOUT_MS = 60 * 1000;
