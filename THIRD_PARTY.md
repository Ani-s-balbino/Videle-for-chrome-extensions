# Componentes de terceiros

| Componente | Uso | Licença | Distribuído com o Videle? |
|---|---|---|---|
| phonon-tts 0.9.0 (Gradium) | Runtime Phonon em WebAssembly | MIT OR Apache-2.0 (crates Rust: ver `node_modules/phonon-tts/THIRD_PARTY_LICENSES.md`) | Sim, no build |
| Modelo Phonon 40m (português/multilíngue) | Modelo-base de voz local | CC BY-NC 4.0 (uso não comercial) | **Não**: obtido pelo usuário |
| Arquivos de voz `.safetensors` (ex.: Lira) | Voz personalizada | Definida por quem criou a voz | **Não**: fornecido pelo usuário |
| Google Gemini API | Análise, chat, TTS remoto | Termos do Google | Serviço externo (BYOK) |

Ao gerar um pacote para distribuição, inclua `node_modules/phonon-tts/LICENSE-MIT`, `LICENSE-APACHE` e `THIRD_PARTY_LICENSES.md`.
