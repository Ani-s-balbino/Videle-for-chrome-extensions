# Videle — Plano de execução

Versão 0.1 · 16/12/2026 · derivado de `Videle_Plano_Mestre_v1.2` e `Videle_Especificacao_Revisada_v1.3`.

Este plano transforma os documentos de concepção em fatias verticais pequenas. Cada fatia deixa a extensão
instalável, com testes automatizados executados e um roteiro manual de verificação. Os documentos de origem
continuam sendo a fonte de verdade de produto; este arquivo registra **como** e **em que ordem** o código é feito.

## Fontes lidas

| Arquivo | Papel |
|---|---|
| `Videle_Especificacao_Revisada_v1.3_Phonon_Privacidade.docx` | Especificação funcional vigente (seções 1–32). |
| `Videle_Plano_Mestre_v1.2_Phonon_Privacidade.docx` | Processo, regras de negócio RN-001…RN-015, riscos R-01…R-16, fases 0–10. |
| `Videle_Especificacao_Revisada_e_Plano_de_Desenvolvimento.docx` | Versão anterior da especificação (substituída pela v1.3). |
| `phonon-test/` | Projeto Vite com `phonon-tts@0.9.0` e a voz `Lira.safetensors` (embedding `speaker_wavs` F32 [1,512,125]). |

## Estrutura do repositório

```
videle/
├── manifest.json            # Manifest V3 (copiado para dist/)
├── src/
│   ├── background/          # service worker: abre o painel, nada de estado crítico
│   ├── content/             # detector de vídeo + ponte de controle do player
│   ├── sidepanel/           # interface acessível (HTML, CSS, controllers)
│   ├── shared/              # tipos, tempo, mensagens, validação de schema
│   ├── providers/           # Gemini (análise multimodal, chat, TTS) — BYOK
│   ├── speech/              # contrato SpeechEngine, chrome.tts, Gemini TTS, fila sincronizada
│   ├── phonon/              # adaptador Phonon local (WASM) e validação de arquivos
│   ├── session/             # sessão, persistência, limpeza
│   └── export/              # TXT, Markdown, VTT, JSON, HTML acessível
├── tests/unit/              # Vitest (jsdom)
├── docs/                    # PLANO, ESPECIFICACAO, DECISIONS, PRIVACY-SECURITY, ACCESSIBILITY, TEST-PLAN
└── dist/                    # build carregável em chrome://extensions (não versionado)
```

Ferramentas: TypeScript estrito, Vite (build multi-entrada, sem plugin de terceiros), Vitest + jsdom.
Nenhum código remoto é carregado; o WASM do Phonon é empacotado na extensão.

## Fatias

| Fatia | Entrega | Requisitos cobertos | Critério de saída |
|---|---|---|---|
| S0 | Leitura, estrutura, plano, especificação, decisões | — | Documentos revisados por Ani |
| S1 | Fundação: manifest, build, painel lateral acessível (cabeçalho, ações, abas, região de status), preferências | VID-001, VID-013 | Extensão carrega; abas por teclado; testes de UI passam |
| S2 | Detecção de vídeo HTML5/YouTube, escolha entre vários vídeos, eventos (play/pause/seek/rate), seek por comando, leitura de legendas acessíveis (text tracks) | VID-002, VID-005 (seek) | Painel mostra título/duração/tempo; salto funciona na página de teste |
| S3 | Consentimento granular + provedor Gemini (BYOK) + análise do vídeo (URL pública do YouTube ou arquivo escolhido) com saída JSON validada | VID-003, VID-014, VID-017, VID-018, VID-021, VID-022 | Nenhuma requisição sem consentimento (teste negativo); JSON inválido é rejeitado |
| S4 | Resultados: transcrição corrida / com tempos, audiodescrição, transcrição descritiva alternada, sons, índice clicável, busca | VID-004, VID-005, VID-006, VID-015, VID-016 | Leitura contínua sem timestamps; índice salta o player |
| S5 | Voz: contrato SpeechEngine, chrome.tts (SAPI 5), Gemini TTS, fila temporal com generationId, modos "pausar e descrever" e "sob demanda", parar/repetir | VID-007, VID-008, VID-009, VID-019, VID-023 | Parar cancela fala e fila; seek invalida itens vencidos (testes de corrida) |
| S6 | **Phonon local**: seleção de modelo-base e voz pelo usuário, validação, status disponível/indisponível/incompatível, "Testar voz", motor na fila | Seções 8.3 e 13.6 | Nenhuma transmissão de rede durante configuração/síntese; cancelamento imediato |
| S7 | Exportação (TXT, MD, VTT, JSON, HTML), limpar sessão / chave / Phonon separadamente, chat com evidências temporais | VID-010, VID-011, VID-012 | Arquivos gerados por ação explícita; limpeza verificável |
| S8 | PRIVACY-SECURITY, ACCESSIBILITY, TEST-PLAN, roteiro NVDA | VID-024 | Roteiro manual pronto para execução por Ani |

Fora deste ciclo (conforme spec §14.3 e §27): captura da aba (`tabCapture`) e amostragem própria de quadros,
ducking, descrição em pausas naturais, Gradium, Instagram/TikTok/EAD, helper nativo para cofre de chaves.
A captura da aba fica planejada como S9 depois de validar o fluxo com YouTube e arquivo local.

## Gates

O plano mestre pede execução estritamente sequencial com aprovação humana a cada tarefa. Proposta para este
ciclo: executar S1–S8 em sequência, cada uma com testes automatizados verdes antes da próxima, e entregar
tudo para revisão de Ani; os gates humanos (NVDA, qualidade editorial, licenças) ficam registrados em
`TEST-PLAN.md` como pendentes, porque dependem de pessoas e de uma chave real.

## O que só Ani pode validar

1. Teste com chave Gemini real (o formato das APIs Gemini mudou em 2026; o código isola os formatos para ajuste rápido).
2. Teste manual com NVDA + Chrome + Windows 11.
3. Licença do modelo Phonon 40m em português (CC BY-NC 4.0) para o uso pretendido.
4. Autorização de uso da voz Lira.
