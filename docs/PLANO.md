# Videle — Plano de pendências e evolução

Versão 0.3 · 16/12/2026 · substitui o plano de fatias S0–S8 (todas entregues, ver `CHANGELOG.md`).
Base: *Auditoria consolidada pré-lançamento v1.2* (Ani, 16/12/2026). Requisitos e estado de cada um:
`ESPECIFICACAO.md` §12. Decisões: `DECISIONS.md`.

O Videle tem uma base funcional, mas **não está pronto para publicação**: os itens P0 abaixo precisam estar concluídos,
com evidência registrada em `TEST-PLAN.md`.

## Estrutura do repositório

```
videle/
├── manifest.json            # Manifest V3 (copiado para dist/)
├── src/
│   ├── background/          # service worker: painel, atalho, menu de contexto
│   ├── content/             # detector de vídeo + ponte de controle do player
│   ├── sidepanel/           # interface acessível (HTML, CSS, controllers)
│   ├── shared/              # tipos, tempo, mensagens
│   ├── providers/           # Gemini (análise, chat, TTS, File API) — BYOK
│   ├── speech/              # contrato SpeechEngine, Chrome TTS, Gemini TTS, player PCM, fila sincronizada
│   ├── phonon/              # catálogo, motor Phonon (WASM), validação, arquivos escolhidos
│   ├── session/             # sessão temporária, sessões salvas, chave, legendas, contexto do chat
│   └── export/              # TXT, Markdown, VTT, JSON, HTML acessível
├── public/models/phonon/pt/ # modelo e vozes (fora do git; necessário para o build)
├── scripts/postbuild.mjs    # content script, manifest, licenças no pacote, verificações
├── tests/unit/              # Vitest (jsdom)
└── docs/                    # este plano, especificação, decisões, privacidade, acessibilidade, testes, loja
```

## P0 — antes de publicar

| ID | Pendência | Estado em 16/12/2026 | Quem | Critério de conclusão |
|---|---|---|---|---|
| AUD-001 | README com versão e estado reais | Feito (0.3.0) | Claude | README sem afirmações além do testado |
| AUD-002 | Especificação em fonte única | Feito: `ESPECIFICACAO.md` §12 incorpora VID-001 a 042 | Claude | Nenhum documento externo necessário |
| AUD-003 | Rastreabilidade com caminhos reais | Feito: `ESPECIFICACAO.md` §11 | Claude | Todos os caminhos existem |
| AUD-004 | Plano com estado real | Feito: este documento | Claude | — |
| AUD-005 | Gemini real: YouTube, arquivo, chat, TTS, erros | **Pendente** | Ani (chave) + Claude | Registro com data, modelo, resultado em `TEST-PLAN.md` |
| AUD-006 | NVDA + Chrome + Windows 11, fluxo completo | **Pendente** | Ani | Roteiro de `ACCESSIBILITY.md` executado, sem bloqueadores |
| AUD-007 | Qualidade de transcrição e AD com pessoas cegas e com baixa visão | **Pendente** | Ani + participantes | Critérios de `TEST-PLAN.md` §Editorial |
| AUD-008 | Privacidade, retenção, consentimento, declarações da loja | Revisado contra o código (sessão e chave novas) | Claude; revisão jurídica: Ani | `PRIVACY-SECURITY.md` igual ao código; política pública publicada |
| AUD-009 | Licenças, atribuições e arquivos distribuídos | Inventário atualizado; licenças vão no pacote (`dist/licenses/`) | Claude | `THIRD_PARTY.md` confere com o ZIP |
| AUD-018 | Testes do pacote final exato | Parcial: build limpo e e2e do `dist/` | Claude + Ani | ZIP da loja instalado e testado em Chrome limpo |
| AUD-019 | Permissões e justificativas da loja | Revisado: cada permissão tem uso no código (`ESPECIFICACAO.md` §2) | Claude | Texto da loja igual à tabela |
| AUD-020 | Canal de suporte e de vulnerabilidades | **Pendente** | Ani | E-mail/canal definido no README e na loja |
| — | Teste em ambiente acadêmico (LMS) | **Pendente**: Ani vai enviar o link | Ani + Claude | Linha da matriz de compatibilidade preenchida |

## P1 — recomendado para a primeira versão pública (decisão de Ani)

| ID | Recurso | Estado |
|---|---|---|
| AUD-010 / VID-025, 026 | Botão "Sincronizar audiodescrição com o vídeo" e atalho no painel | Proposto |
| AUD-011 / VID-027 | Recuperar falha de Gemini TTS: tentar de novo, voz local, ler texto | Parcial |
| AUD-012 / VID-028, 029 | Pausar e perguntar sobre o trecho; retomar só por comando | Parcial |
| AUD-013 / VID-030 | Ações rápidas: explique melhor, de outra forma, exemplo, resumo, definir termo | Proposto |
| AUD-014 / VID-031, 032 | Feedback local por trecho e correção preservando o original | Proposto |
| AUD-016 | Retry de análise/upload após falha de rede | Parcial (upload apagado ao final; sem retomada) |
| AUD-017 / VID-035 | Cobertura e incerteza compreensíveis | Parcial |
| VID-034 | Estados de conectividade e serviço | Parcial |

## P2 — evolução

Comparar trechos (VID-030 P2); avaliação de respostas do chat (VID-033); métricas de qualidade; cache de áudio
delimitado; histórico de correções; processamento de vídeos longos em blocos com checkpoints (auditoria §20.2);
captura de aba (fora do escopo atual, D-003).

## Decisões ainda abertas (auditoria §22)

1. A sessão temporária deve terminar também ao fechar a aba de origem? (proposta atual: não, D-010)
2. Quais plataformas entram como "suportadas" no lançamento (depende dos testes).
3. Modo de roteiro completo de AD: análise integral, progressiva ou sob demanda.
4. Fallback entre Gemini TTS, Phonon e Chrome TTS: automático ou só oferecido.
5. Sincronizar e pausar/perguntar entram na primeira versão ou numa atualização logo depois?
6. Correções locais valem só na sessão atual ou também nas salvas?
