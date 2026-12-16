# Componentes de terceiros

| Componente | Uso | Licença | Distribuído com o Videle? |
|---|---|---|---|
| phonon-tts 0.9.0 (Gradium) | Runtime Phonon em WebAssembly | MIT OR Apache-2.0 (crates Rust: ver `node_modules/phonon-tts/THIRD_PARTY_LICENSES.md`) | Sim, no build |
| Modelo Phonon 40m pt (`gradium/phonon-40m-pt`, rev. ad0847cb) | Modelo-base de voz local | CC BY-NC 4.0 (uso não comercial). A licença do npm não cobre os pesos. | **Sim**, em `models/phonon/pt/` (fora do git) |
| Vozes Isadora, Rafaela, Kaua (`gradium/phonon-voices`) | Vozes pt-BR | CC BY-NC 4.0 | **Sim**, em `models/phonon/pt/voices/` |
| Voz Lira (`Lira.safetensors`) | Voz própria de Ani, criada no desenho de voz do Phonon | Voz sintética original de Ani; gerada com o modelo Phonon, segue CC BY-NC 4.0 (uso não comercial) | Sim |
| Outros arquivos de voz/modelo escolhidos pelo usuário | Opção avançada | Definida por quem os criou | Não: ficam no computador do usuário |
| Google Gemini API | Análise, chat, TTS remoto | Termos do Google | Serviço externo (BYOK) |

O pacote com o modelo só pode ser compartilhado para uso não comercial, com atribuição à Gradium (CC BY-NC 4.0).
Ao gerar um pacote para distribuição, inclua `node_modules/phonon-tts/LICENSE-MIT`, `LICENSE-APACHE` e `THIRD_PARTY_LICENSES.md`.
