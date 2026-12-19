# Videlê — Plano de pendências e evolução

Versão 0.3 · revisão documental em 19/12/2026. Substitui o plano de fatias S0–S8, concluídas conforme o `CHANGELOG.md`.

Base: *Auditoria consolidada pré-lançamento v1.2* (16/12/2026). Requisitos e estado: `ESPECIFICACAO.md` §12. Decisões: `DECISIONS.md`.

O Videlê tem uma base funcional, mas **ainda não está pronto para publicação**. Os itens P0 precisam estar concluídos com evidência registrada em `TEST-PLAN.md`.

## Estrutura do repositório

```text
videle/
├── manifest.json             Manifest V3
├── src/
│   ├── background/           service worker: painel, atalho e menu de contexto
│   ├── content/              detector de vídeo e ponte de controle do player
│   ├── sidepanel/             interface acessível e orquestração da sessão
│   ├── shared/                tipos, tempo e mensagens
│   ├── providers/             Gemini (análise, chat, TTS e File API) — BYOK
│   ├── speech/                motores de voz e sincronização
│   ├── phonon/                catálogo, motor WASM e validação
│   ├── session/               sessão temporária, sessões salvas e preferências
│   └── export/                TXT, Markdown, VTT, JSON e HTML acessível
├── public/models/phonon/pt/  modelos e vozes fora do Git; necessários ao build
├── scripts/postbuild.mjs     verificações e preparação do pacote
├── tests/unit/               Vitest
└── docs/                     especificação, plano, decisões, privacidade, acessibilidade e testes
```

## P0 — antes de publicar

| ID | Pendência | Estado em 19/12/2026 | Critério de conclusão |
|---|---|---|---|
| AUD-001 | README com versão e estado reais | Feito: README identifica 0.4.11 e pré-lançamento | README sem afirmações além do que foi verificado |
| AUD-002 | Especificação em fonte única | Feito: `ESPECIFICACAO.md` incorpora VID-001 a VID-042 | Nenhum documento externo necessário para entender o contrato atual |
| AUD-003 | Rastreabilidade com caminhos reais | Feito: `ESPECIFICACAO.md` §11 | Todos os caminhos documentados existem |
| AUD-004 | Plano com estado real | Feito: este documento | Estados e critérios atualizados |
| AUD-005 | Gemini real: YouTube, arquivo, chat, TTS e erros | **Executado em parte (16 a 19/12/2026): transcrição passou; audiodescrição ao vivo/sob demanda e a velocidade falharam** | Corrigir MAN-004 a MAN-006 e repetir com tempos medidos; cobrir também arquivo grande, chave inválida, cota, timeout e sem rede |
| AUD-006 | NVDA + Chrome + Windows 11, fluxo completo | **Parcial (16 a 19/12/2026): botões e guias passaram com o NVDA (MAN-002, MAN-003)** | Preencher o roteiro de `ACCESSIBILITY.md` com versões do NVDA e do Chrome e registrar bloqueadores |
| AUD-007 | Qualidade de transcrição e audiodescrição com pessoas cegas e com baixa visão | **Pendente** | Avaliação com participantes, critérios editoriais e evidências em `TEST-PLAN.md` |
| AUD-008 | Privacidade, retenção, consentimento e declarações da loja | Revisado contra o código; revisão jurídica e conferência final da loja pendentes | `PRIVACY-SECURITY.md` deve corresponder ao código e às declarações públicas |
| AUD-009 | Licenças, atribuições e arquivos distribuídos | Inventário atualizado; licenças incluídas no pacote | `THIRD_PARTY.md` deve corresponder ao ZIP final |
| AUD-018 | Testes do pacote final exato | Parcial: build limpo e e2e do `dist/` | Instalar e testar o ZIP final em Chrome limpo |
| AUD-019 | Permissões e justificativas da loja | Revisado em `ESPECIFICACAO.md` §2 | Texto de permissões da loja deve refletir o comportamento real |
| AUD-020 | Canais de suporte e vulnerabilidade | **Parcial:** `SUPPORT.md` define GitHub Issues para suporte geral; `SECURITY.md` define relato privado de vulnerabilidade. Ainda falta conferir e configurar o contato exigido pela Chrome Web Store antes da publicação. | README e loja com canal válido; teste de acesso ao fluxo privado de segurança |
| — | Teste em ambiente acadêmico (LMS) | **Testado em 16 a 19/12/2026 em Alura, Azimov Academy, DIO, Canva e Stack, sem resultado por plataforma** | Preencher a matriz de compatibilidade com o resultado de cada plataforma |

## P1 — recomendado para a primeira versão pública

| ID | Recurso | Estado |
|---|---|---|
| AUD-010 / VID-025, 026 | Botão e atalho para sincronizar audiodescrição com o vídeo | Implementado (D-014); falta validação NVDA no fluxo completo |
| AUD-011 / VID-027 | Recuperar falha de Gemini TTS | Parcial: tentativa de recuperação e alternativas precisam de validação real |
| AUD-012 / VID-028, 029 | Pausar e perguntar sobre o trecho; retomar por comando | Implementado (D-014); falta validar Gemini real e NVDA |
| AUD-013 / VID-030 | Ações rápidas para perguntas sobre o trecho | Implementadas; falta avaliação de qualidade com Gemini real |
| AUD-014 / VID-031, 032 | Feedback local por trecho e correção preservando original | Proposto |
| AUD-016 | Retry de análise/upload após falha de rede | Parcial; não há retomada integral do upload |
| AUD-017 / VID-035 | Cobertura e incerteza compreensíveis | Parcial |
| VID-034 | Estados de conectividade e serviço | Parcial |

## P2 — evolução

Comparar trechos (VID-030 P2); avaliar respostas do chat (VID-033); métricas de qualidade; cache de áudio delimitado; histórico de correções; processamento de vídeos longos em blocos com checkpoints; captura genérica de aba, atualmente fora do escopo (D-003).

## Decisões ainda abertas

1. A sessão temporária deve terminar também ao fechar a aba de origem? Proposta atual: não (D-010).
2. Quais plataformas entram como “suportadas” no lançamento? Depende dos testes.
3. O modo de roteiro completo de audiodescrição será integral, progressivo ou sob demanda?
4. O fallback entre Gemini TTS, Phonon e Chrome TTS será automático ou apenas oferecido?
5. Correções locais valem apenas na sessão atual ou também nas sessões salvas?

## Defeitos conhecidos (relatados pela autora em 19/12/2026)

1. **MAN-004:** a audiodescrição instantânea (ao vivo) e a sob demanda ainda não funcionam como esperado.
2. **MAN-005:** lentidão ao audiodescrever e ao transcrever vídeos.
3. **MAN-006:** lentidão ao analisar vídeos.

Para investigar, repetir cada caso com o diagnóstico da página aberto e anotar tempos, versão, plataforma e mensagens.

## Regra de atualização deste plano

Quando uma pendência mudar de estado, registre a data, a evidência e o responsável. Não marque como concluída apenas porque o código foi escrito ou porque um teste automatizado passou. Preserve a diferença entre implementação, teste automatizado, validação manual e avaliação com pessoas usuárias.
