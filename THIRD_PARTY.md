# Componentes de terceiros

Inventário do que vai no pacote da extensão (`dist/`). Revisado em 16/12/2026 para a versão 0.3.0.
Os textos das licenças vão dentro do pacote, em `dist/licenses/` (gerado pelo `scripts/postbuild.mjs`).

| Componente | Versão / origem | Uso | Licença | Uso comercial | No pacote | Atribuição e avisos |
|---|---|---|---|---|---|---|
| Código do Videle | Este repositório | Extensão inteira | GPL-3.0 | Permitido nos termos da GPL | Sim (JS compilado) | `licenses/LICENSE-Videle-GPL-3.0.txt`; código-fonte no repositório |
| Ícones (`public/icons/`) | Criados para o Videle | Ícone da extensão | GPL-3.0 (parte do projeto) | Como o código | Sim | — |
| `phonon-tts` | 0.9.0, npm (Gradium) | Runtime Phonon em WebAssembly + worker | MIT OR Apache-2.0; crates Rust listadas no arquivo de terceiros | Permitido | Sim (JS + 4 arquivos `.wasm`) | `licenses/phonon-tts-LICENSE-MIT.txt`, `-LICENSE-APACHE.txt`, `-THIRD_PARTY_LICENSES.md` |
| Modelo Phonon 40m pt | `gradium/phonon-40m-pt`, revisão ad0847cb (Hugging Face) | Modelo de voz local (`config.json`, `tokenizer.json`, `model.q8.gguf`) | CC BY-NC 4.0. A licença do npm não cobre os pesos. | **Não** | Sim, em `models/phonon/pt/` (fora do git) | Crédito à Gradium; `licenses/MODELO-E-VOZES-PHONON.txt` |
| Vozes Isadora, Rafaela, Kaua | `gradium/phonon-voices` (catálogo público, revisão 48cc4f31) | Vozes pt-BR | CC BY-NC 4.0 | **Não** | Sim, em `models/phonon/pt/voices/` | Idem |
| Voz Lira | Criada por Ani com o desenho de voz do Phonon | Voz pt | Voz sintética original; gerada com o modelo Phonon, segue CC BY-NC 4.0 | **Não** | Sim | Idem |
| Arquivos de modelo/voz escolhidos pela pessoa (opção avançada) | Computador da pessoa | Voz local | De quem os criou | — | Não | Responsabilidade de quem escolhe |
| Google Gemini API | Serviço externo (BYOK) | Análise, chat, TTS remoto | Termos da API Gemini e política do Google | — | Não (só chamadas HTTPS) | Mencionado na política de privacidade |

Ferramentas de desenvolvimento (TypeScript, Vite, Vitest, jsdom, @types/*) não vão no pacote.

**Condição de distribuição:** o pacote com o modelo e as vozes só pode ser distribuído gratuitamente, sem anúncios e
sem venda, com o crédito à Gradium (CC BY-NC 4.0). Quem reaproveitar o código GPL-3.0 num projeto comercial precisa
retirar o modelo e as vozes.
