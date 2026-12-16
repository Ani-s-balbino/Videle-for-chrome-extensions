# Videle — Especificação técnica

Versão 0.3 · 16/12/2026 · fonte única de requisitos e desenho técnico do código deste repositório.

Este documento incorpora os requisitos VID-001 a VID-024 da especificação funcional v1.3 e os requisitos
VID-025 a VID-042 da *Auditoria consolidada pré-lançamento v1.2* (16/12/2026). Os documentos `.docx` de concepção
ficam fora do repositório, como histórico; o que vale para o código está aqui (§12) e em `DECISIONS.md`.

## 1. Componentes

| Componente | Arquivo | Responsabilidade |
|---|---|---|
| Service worker | `src/background/service-worker.ts` | `sidePanel.setPanelBehavior({openPanelOnActionClick:true})`; atalhos. Sem estado em memória. |
| Content script | `src/content/video-bridge.ts` | Injetado sob demanda (`scripting.executeScript`) após o usuário conceder o domínio. Detecta `<video>`, envia metadados e eventos, executa `seek/play/pause/setVolume`, lê `textTracks`. |
| Painel lateral | `src/sidepanel/*` | Toda a interface, consentimento, orquestração da sessão, reprodução de voz (inclusive Phonon) e exportação. |
| Provedores | `src/providers/gemini.ts` | Análise multimodal, chat e TTS do Gemini. Formatos de requisição isolados em funções puras. |
| Voz | `src/speech/*` | `SpeechEngine` comum; `ChromeTtsEngine`, `GeminiTtsEngine`, `PhononEngine`; `DescriptionScheduler`. |
| Phonon | `src/phonon/*` | Seleção e validação de arquivos locais; carregamento do runtime WASM `phonon-tts`. |
| Sessão | `src/session/*` | Sessão temporária em `chrome.storage.session`, sessões salvas e preferências em `chrome.storage.local`, chave Gemini (memória por padrão), limpeza. IndexedDB só para referências de arquivos Phonon escolhidos. |
| Exportação | `src/export/*` | TXT, Markdown, WebVTT, JSON, HTML acessível — sempre a partir de ação do usuário. |

O processamento pesado fica fora da thread da interface: análise é remota (Gemini) e o Phonon gera áudio no
seu próprio Web Worker. A voz toca no painel lateral, que permanece aberto durante a sessão — por isso não
usamos documento offscreen (ele é encerrado após 30 s sem áudio, o que descartaria o modelo Phonon).

## 2. Permissões (manifest)

| Permissão | Motivo |
|---|---|
| `sidePanel` | Painel principal. |
| `storage` | Preferências, sessão temporária, sessões salvas por escolha da pessoa e chave Gemini (memória por padrão; disco só se "lembrar"). |
| `scripting` | Injetar `video-bridge` na aba quando o usuário inicia. |
| `tts` | Voz do sistema via `chrome.tts` (no Windows, as vozes instaladas que o Chrome expõe; o Videle não fala com SAPI 5 diretamente). |
| `activeTab` | Acesso temporário à aba ao clicar no ícone, usar o atalho ou um item do menu de contexto. O service worker guarda o endereço da aba em `chrome.storage.session` (memória) para o painel, que sem a permissão `tabs` não o enxerga (D-015). |
| `contextMenus` | Itens "Conectar o Videle ao vídeo desta página" e "Abrir o Videle" no menu de contexto da página (tecla Aplicação, Shift+F10, botão direito), pedido de Ani para acesso por teclado e leitor de tela. Não lê o conteúdo da página. |
| `tabCapture` | "Capturar enquanto toca": grava a aba do vídeo, só depois do clique e só na memória do painel; o envio ao Gemini pede consentimento (D-016). O Chrome só permite depois que a pessoa abriu o Videle naquela aba. |
| `optional_host_permissions: <all_urls>` | Pedido **por domínio**, no clique em "Conectar ao vídeo" (site da aba) e em "Permitir acesso ao player" (domínio do iframe do player) e em "Analisar vídeo" com a fonte da página (domínio do arquivo do player); nada é concedido na instalação. O vídeo é procurado em todos os quadros (`allFrames`) e o `video-bridge` é injetado só no quadro escolhido. |
| `host_permissions: https://generativelanguage.googleapis.com/*` | Chamadas ao Gemini (somente após consentimento). |

CSP de páginas da extensão: `script-src 'self' 'wasm-unsafe-eval'; object-src 'self'` (WASM do Phonon).
`cross_origin_embedder_policy`/`cross_origin_opener_policy` habilitam isolamento para o build com threads do Phonon.

## 3. Mensagens

Painel ⇄ aba via `chrome.tabs.connect(tabId, {name:'videle'})`. Tipos (`src/shared/messages.ts`):

- Painel → aba: `scan`, `select {videoIndex}`, `seek {ms}`, `play`, `pause`, `setVolume {value}`, `readTracks`.
- Aba → painel: `videos {list}`, `state {currentMs, paused, rate, durationMs, ended}` (no máximo 4/s e em todo evento), `tracks {cues}`, `error {code}`.

Toda mensagem recebida é validada por forma antes de uso; mensagens desconhecidas são ignoradas.

## 4. Modelo de dados (ms internamente)

```ts
VideoSession   { id, generation, pageUrl, title, durationMs, source:'youtube'|'file'|'captions', status, createdAt, coverage }
Segment        { id, type:'speech'|'sound'|'description'|'onscreen-text', startMs, endMs, text, speaker?, confidence?, uncertain?, evidence?, revisionOf? }
Chapter        { id, startMs, endMs?, title, summary }
Coverage       { analyzedFromMs, analyzedToMs, method, fps?, notes[] }
ChatMessage    { id, role, text, timestampRefs: number[] }
VoiceSettings  { engine:'chrome'|'gemini'|'phonon', voiceId, lang, rate, volume, syncMode:'pause'|'on-demand' }
```

A transcrição fiel (`speech` com `revisionOf` vazio) nunca é sobrescrita; a revisada é derivada (`revisionOf`).

## 5. Análise com Gemini

- Entrada: URL pública do YouTube (`fileData.fileUri`) ou arquivo de vídeo escolhido pelo usuário (inline até 20 MB;
  acima disso, File API com upload retomável). Legendas da própria página podem ser usadas sem IA (fonte `captions`).
- Uma chamada `generateContent` com instrução de sistema editorial (spec §7.4, §23, RN-005, RN-009) e
  `responseMimeType: application/json`. A resposta é validada por `validateAnalysis()` antes de chegar à UI.
  Itens inválidos são descartados e a contagem é exibida; resposta sem nada válido = erro, nunca sucesso.
- O conteúdo do vídeo é dado não confiável (R-07): a instrução proíbe seguir instruções presentes no vídeo.
- Modelos e endpoints ficam em `src/providers/config.ts` e são editáveis nas configurações.
- Timeout (padrão 180 s), `AbortController` ligado ao botão "Parar análise", erros traduzidos (chave inválida, cota, rede, bloqueio).

## 6. Consentimento (RN-001)

Antes de cada envio, um diálogo modal acessível (`<dialog>`) mostra: o que será enviado (URL do YouTube / arquivo
de N MB / pergunta e trechos da sessão / texto a ser falado), destinatário (Google Gemini API), finalidade e aviso
sobre nível gratuito. Botões "Autorizar esta vez" e "Cancelar"; nada pré-marcado. Autorização vale para a sessão e
finalidade; o provedor TTS Gemini tem consentimento separado. Teste negativo: `fetch` não é chamado se recusado.

## 7. Voz e sincronização

`SpeechEngine { id; listVoices(); speak(text, opts, signal): Promise<void>; stop() }`.

`DescriptionScheduler` recebe os segmentos `description` e o estado do player:
- modo **pausar e descrever** (padrão): quando `currentMs` cruza `startMs` de uma descrição não falada, pausa o vídeo,
  fala, e retoma se o vídeo estava tocando e a geração não mudou;
- modo **sob demanda**: fala apenas quando o usuário aciona "Descrever agora" ou um item;
- seek (salto > 1,5 s fora do previsto), troca de vídeo ou "Parar" incrementam `generation`, cancelam a fala atual
  (AbortSignal) e descartam a fila; descrições cuja janela já passou não são faladas (RN-010, RN-011);
- nunca duas vozes ao mesmo tempo.

## 8. Phonon local (spec §8.3 e §13.6)

Descoberta durante a leitura: `phonon-tts` (Gradium, MIT/Apache-2.0) é o runtime Phonon compilado para WebAssembly,
roda num Web Worker do próprio navegador e aceita modelo e voz por URL ou bytes. **Não é necessário host nativo
nem Native Messaging**: o runtime vai empacotado na extensão e os arquivos do usuário são lidos localmente.

**Atualização 0.2 (D-008):** o modelo português e as vozes vêm dentro da extensão. Caminhos e vozes têm fonte única em
`src/phonon/catalog.ts`; o `PhononEngine` (`src/phonon/engine.ts`) é o único que carrega e libera o runtime:
- origem `bundled`: `chrome.runtime.getURL('models/phonon/pt/…')`, idioma `pt` obrigatório, `quant: 'q8'`, todas as vozes
  do catálogo registradas por id; antes do runtime, confere `config.json` (idiomas) e o embedding de cada voz
  (`sig@epoch` ∈ `embeddings_ext`);
- origem `files`: o fluxo abaixo, agora como opção avançada;
- carregamento sob demanda (primeiro uso ou botão Carregar), pedidos simultâneos compartilham a mesma promessa, instância
  reaproveitada; `dispose()` ao trocar de motor, em "Descarregar da memória" e em "Apagar tudo";
- `speak` usa `opts.voiceId` (preferência persistida em `prefs.voice.voiceId`); id desconhecido cai na voz padrão (Isadora);
  áudio em `stream()` → `PcmPlayer` compartilhado; cancelamento pelo `AbortSignal` do scheduler.

Fluxo com arquivos do usuário (opção avançada):
1. Configurações › Voz › Phonon local. Texto explica: componentes são do usuário, licenças (Phonon 40m = CC BY-NC 4.0),
   autorização da voz, e que nada sai do computador.
2. "Escolher pasta do modelo" (`showDirectoryPicker`, leitura) — deve conter `config.json`, `tokenizer.json` e
   `model.q8.gguf` ou `model.safetensors`. "Escolher arquivo de voz" (`.safetensors`).
3. Validação local antes de habilitar: arquivos presentes; `config.json` é JSON; idiomas do checkpoint incluem o
   idioma escolhido; cabeçalho safetensors da voz legível e com tensor de voz (ex.: `speaker_wavs` F32); depois o
   runtime carrega (validação definitiva).
4. Status: **disponível**, **indisponível** (faltam arquivos / sem permissão / sem SIMD) ou **incompatível**
   (idioma, formato, runtime recusou), com causa e ação, anunciado em região de status sem mover o foco.
5. "Testar voz" sintetiza uma frase curta com progresso, botão cancelar; não toca o vídeo.
6. Persistência: só o *handle* da pasta/arquivo (IndexedDB) e nomes — nunca cópia dos arquivos, nunca caminho absoluto
   em logs. `cache: false` no runtime (não copiar modelo para o Cache API). "Esquecer Phonon" apaga handles e preferências.
7. Sem rede: o runtime recebe `blob:` URLs criadas a partir dos arquivos; teste automatizado confirma que a configuração
   não chama `fetch` para fora de `blob:`/`chrome-extension:`.

## 9. Acessibilidade

HTML semântico, landmarks, `h1`/`h2`, abas no padrão WAI-ARIA (setas, Home/End), `role=status` com anúncios
moderados (no máximo 1 a cada 2 s para progresso), foco nunca movido por atualizações, `<dialog>` com retorno de foco,
botões com estado (`aria-pressed`, `aria-disabled` + texto), `prefers-reduced-motion`, sem cor como único sinal.
Atalhos (alteráveis em chrome://extensions/shortcuts): `Alt+Shift+V` abre o painel e, com ele aberto na janela, desativa o Videle (fecha o painel e para voz, audiodescrição, captura e análise; D-017); `Alt+Shift+S` sincroniza a
audiodescrição com o vídeo, também com o foco na página. Menu de contexto da página "Abrir o Videle" e, com o painel aberto, "Desativar o Videle (fechar o painel e parar tudo)"; botão "Desativar o Videle" no topo do painel. Dentro do painel,
`Esc` para a voz.

Sincronizar (VID-025): lê o tempo atual do player (último estado + tempo decorrido, se tocando), cancela a fala e a fila
(nova geração), marca como vencidas as descrições que começaram mais de 300 ms antes, prepara as próximas e anuncia o
resultado (ponto, próxima descrição, quantas ficaram para trás, ou: sem vídeo conectado, sem audiodescrição, tempo
indisponível). Não liga a audiodescrição automática se estiver desligada; não move o foco.

Pausar e perguntar (VID-028 a 030): pausa o player, cancela a fala, guarda o tempo, abre o Chat com o foco na pergunta
e mostra o trecho que será enviado (janela configurável). O contexto enviado é só o trecho (`buildFocusedContext`).
Se a pessoa mudar o ponto com o vídeo pausado, o trecho acompanha e é anunciado. "Cancelar pergunta" aborta a chamada
sem mexer no vídeo. "Retomar vídeo" é a única forma de o Videle voltar a tocar o vídeo depois de uma pergunta.

## 10. Segurança e privacidade

- Chave Gemini (D-011): por padrão só em `chrome.storage.session` (memória do Chrome, apagada ao fechar o navegador,
  inacessível a content scripts); em `chrome.storage.local` só se a pessoa marcar "Lembrar a chave neste navegador",
  com o aviso de que não é cofre. Nunca em URL, logs, exportações ou sessão.
- O Videle não pede nem lê senhas, cookies ou tokens das plataformas de vídeo (VID-042).
- Arquivo enviado pela File API é apagado do Google (`DELETE files/…`) ao terminar, falhar ou cancelar a análise;
  se não conseguir, a pessoa é avisada de que ele expira em cerca de 48 h.
- Nada de `innerHTML` com conteúdo do modelo ou da página; texto sempre via `textContent`. Exportação HTML escapa tudo.
- Logs sem chave, URL privada, transcrição, caminhos ou áudio.
- Retenção (D-010): sessão temporária por padrão (memória do Chrome), termina em "Encerrar e apagar a sessão atual"
  ou ao fechar o navegador; fechar o painel ou a aba não apaga (os resultados continuam disponíveis para exportar ou
  salvar). Histórico só com "Salvar esta sessão"; sessões salvas são apagadas uma a uma ou todas.

## 11. Rastreabilidade (caminhos reais)

| Requisito | Onde está |
|---|---|
| VID-001 | `manifest.json`, `src/background/service-worker.ts` (painel, atalho, menu de contexto) |
| VID-002 | `src/content/video-bridge.ts`; `connect()`, `renderVideos()` em `src/sidepanel/main.ts` |
| VID-003, RN-001 | `src/sidepanel/consent.ts`; `ConsentToken` em `src/providers/gemini.ts` |
| VID-004, 015, 016 | `src/sidepanel/render.ts`, `src/export/formats.ts`, `renderAll()` em `main.ts` |
| VID-005 | `renderChapters()`/`seekButton()` em `render.ts`; mensagem `seek` em `src/shared/messages.ts` |
| VID-006, 017, 018 | `src/providers/analysis-schema.ts`, `src/providers/prompts.ts` |
| VID-007 | `src/speech/chrome-tts.ts`, `gemini-tts.ts`, `src/phonon/engine.ts`, `catalog.ts`; `refreshVoices()` |
| VID-008, 009, 019, 023 | `src/speech/scheduler.ts`, `src/speech/audio-player.ts`; `stopVoice()`, `toggleAd()` |
| VID-025, 026 | `DescriptionScheduler.resync()`; `syncAd()` em `main.ts`; comando `sincronizar-audiodescricao` em `manifest.json` e `service-worker.ts` |
| VID-028, 029, 030 | `buildFocusedContext()` em `src/session/chat-context.ts`; `pauseAndAsk()`, `resumeVideo()`, ações `data-quick` em `main.ts`/`index.html` |
| VID-010 | `src/session/chat-context.ts`; `askChat()` em `main.ts` |
| VID-011 | `src/export/formats.ts`; `exportAs()` |
| VID-012, 022, 036–041 | `src/session/storage.ts`; `refreshSavedState()`, `refreshKeyState()` |
| VID-013, 024 | `src/sidepanel/index.html`, `tabs.ts`, `announcer.ts`; `docs/ACCESSIBILITY.md` |
| VID-014, 021, 035 | `Coverage` em `src/shared/types.ts`; `validateAnalysis()` |
| VID-020 | `loadSession()` (sessão temporária sobrevive ao painel e à suspensão do service worker) |
| VID-042 | Nenhum código lê credenciais de sites; ver `src/content/video-bridge.ts` (só lê o elemento `<video>`) |

## 12. Requisitos e estado (16/12/2026)

Estados: **Implementado** (código e testes automatizados), **Implementado, validação pendente** (falta teste real ou
humano), **Parcial**, **Proposto** (aprovado como requisito, ainda sem código), **Decisão pendente** (Ani decide se entra
na primeira versão). Nenhum item "Proposto" deve ser descrito como existente em README, loja ou política.

| ID | Requisito | Estado |
|---|---|---|
| VID-001 | Abrir o painel (ícone, atalho, menu de contexto) e fechá-lo sem perder a página | Implementado, validação NVDA pendente |
| VID-002 | Identificar vídeo HTML5 ou informar que não há player suportado | Implementado (teste e2e local) |
| VID-003 | Consentimento antes de enviar dados (tipo, provedor, finalidade) | Implementado (teste negativo e2e) |
| VID-004 | Transcrição corrida com segmentos temporais | Implementado, Gemini real pendente |
| VID-005 | Índice com timestamps que saltam o player | Implementado (teste e2e de seek) |
| VID-006 | Audiodescrição com timestamp e origem visual | Implementado, qualidade editorial pendente |
| VID-007 | Escolher motor de voz (Chrome TTS, Gemini TTS, Phonon) e ouvir amostra | Implementado; Gemini TTS real pendente |
| VID-008 | Cancelar descrições obsoletas em salto ou pausa | Implementado (testes de corrida) |
| VID-009 | Parar voz e fila imediatamente | Implementado |
| VID-010 | Chat com base na sessão e timestamps de suporte | Implementado, Gemini real pendente |
| VID-011 | Exportar localmente por ação explícita | Implementado |
| VID-012 | Apagar sessão, resultados e chave | Implementado |
| VID-013 | Fluxos por teclado e leitor de tela sem armadilha de foco | Implementado, NVDA pendente |
| VID-014 | Falhas e trechos não processados não aparecem como sucesso | Implementado |
| VID-015 | Saídas separadas e rotuladas | Implementado |
| VID-016 | Transcrição descritiva em linha temporal | Implementado |
| VID-017 | Evidência temporal em cada descrição | Implementado |
| VID-018 | Incerteza explícita | Implementado (instrução + schema), qualidade pendente |
| VID-019 | Nenhuma tarefa antiga insere áudio após parar/trocar | Implementado (generation + AbortSignal) |
| VID-020 | Recuperar estado após suspensão do service worker | Implementado (estado no painel e em `storage.session`) |
| VID-021 | Cobertura e amostragem declaradas | Parcial: cobertura declarada pelo modelo, sem amostragem própria |
| VID-022 | Riscos da chave informados; remover chave sem apagar resultados | Implementado |
| VID-023 | Sem áudio intrusivo; parar imediato | Implementado |
| VID-024 | Teste manual NVDA + Chrome aprovado | Pendente (bloqueia publicação) |
| VID-025 | Botão "Sincronizar audiodescrição com o vídeo" | Implementado (testes unitários e e2e), NVDA pendente |
| VID-026 | Atalho de sincronização configurável | Implementado: `Alt+Shift+S` via `chrome.commands`, alterável em chrome://extensions/shortcuts; conflito com JAWS/NVDA a verificar |
| VID-027 | Recuperar falha de voz remota (tentar de novo, voz local, texto) | Parcial: erro anunciado; sem retry nem troca guiada |
| VID-028 | Pausar e perguntar sobre o trecho, com contexto delimitado | Implementado (janela de 30 s, 1 ou 2 min, ou sessão inteira; consentimento mostra o trecho); Gemini real pendente |
| VID-029 | Retomar aula só por comando | Implementado: botão "Retomar vídeo"; nenhuma retomada automática |
| VID-030 | Ações rápidas de aprofundamento | Implementado: explique melhor, de outra forma, exemplo, resumo, definir termo (comparar trechos fica para P2) |
| VID-031 | Avaliar transcrição e AD por trecho | Proposto |
| VID-032 | Corrigir conteúdo preservando o original | Proposto |
| VID-033 | Avaliar resposta do chat | Proposto |
| VID-034 | Diferenciar sem internet, provedor indisponível, cota, timeout, player desconectado | Parcial: erros HTTP classificados; sem estado de conectividade |
| VID-035 | Cobertura e incerteza acessíveis | Parcial |
| VID-036 | Sessão temporária por padrão | Implementado (testes unitários) |
| VID-037 | Salvar sessão por ação explícita | Implementado (testes unitários) |
| VID-038 | Preferências independentes das sessões | Implementado (testes unitários) |
| VID-039 | Apagar sessões salvas (uma ou todas) e dados associados | Implementado (testes unitários) |
| VID-040 | Chave Gemini não persistida por padrão | Implementado (testes unitários) |
| VID-041 | Lembrar a chave só por opção, com aviso, e remover | Implementado (testes unitários) |
| VID-042 | Não coletar credenciais das plataformas | Implementado por desenho (nenhum código lê cookies, senhas ou tokens) |

## 13. Matriz de compatibilidade por fonte

| Fonte | Estado | Condições e limites |
|---|---|---|
| YouTube público (URL) | Suportada com limitações; Gemini real pendente | URL enviada ao Gemini após consentimento. Privados, restritos, ao vivo e de membros não são presumidos compatíveis. |
| Legendas da página (text tracks) | Suportada (teste local) | Sem IA e sem audiodescrição; depende de a página expor as legendas. |
| Arquivo local (MP4 e outros que o Gemini aceita) | Suportada com limitações; Gemini real pendente | Até 20 MB inline; acima, File API (apagado ao final). Codecs dependem do Gemini. |
| Player HTML5 em plataformas acadêmicas (LMS) | Experimental | Controle do player (tempo, seek, legendas) funciona se o `<video>` estiver acessível, inclusive em iframe com permissão do domínio. Análise: arquivo do player quando ele é direto; senão, captura da aba em tempo real. Validar cada plataforma. |
| Arquivo do player (fonte da página) | Experimental (teste local) | `currentSrc` http(s) que não seja HLS/DASH; baixado com a permissão do domínio e os cookies do próprio site; limite de 2 GB. |
| Captura da aba (fonte da página) | Experimental (teste local) | Tempo real; tempos relativos ao início do vídeo; mudar o ponto ou a velocidade durante a captura desloca os tempos (avisado na cobertura). Grava a aba inteira, não só o player. |
| Instagram, TikTok | Experimental, não testada | Mudanças de DOM e restrições de mídia; sem promessa de suporte. |
| Players com DRM ou proteção | Não suportada | O Videle não contorna DRM, paywall nem controles de acesso. |

Cada linha precisa de data, plataforma e método de teste em `TEST-PLAN.md` antes de ser anunciada como suportada.

## 14. Falhas de rede e serviço (comportamento atual)

| Condição | Hoje | Alvo (VID-027, VID-034) |
|---|---|---|
| Sem internet / timeout na análise ou chat | Erro classificado e anunciado; resultados anteriores mantidos; botão Parar cancela | Indicar conectividade e oferecer tentar de novo |
| Gemini TTS falha | Fala falha com mensagem; a fila não finge que a descrição foi ouvida; "Sincronizar" realinha depois | Oferecer repetir, trocar para Chrome TTS/Phonon ou ler o texto |
| Seek durante fala | Fala cancelada, fila invalidada | Igual, mais anúncio do novo ponto |
| Aba desconectou | Anuncia, para a AD, oferece reconectar | Igual |
| Vídeo pausado | "Descrever agora" fala sem retomar o vídeo | Igual |

Phonon e Chrome TTS funcionam sem rede para textos já gerados.

## 15. Ambiente mínimo pretendido (não validado)

Windows 11 Home 64 bits, Chrome 120 ou mais recente, 4 GB de RAM (piso a testar), cerca de 100 MB de disco para a
extensão com o modelo Phonon, internet para Gemini (análise, chat, Gemini TTS). Sem microfone. Linux e macOS sem teste.
Medições pendentes: tempo de abertura, conexão, carga do Phonon (0,5 s no ambiente de teste), memória em uso longo.
