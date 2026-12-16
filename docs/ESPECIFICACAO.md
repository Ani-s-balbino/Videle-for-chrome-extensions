# Videle — Especificação técnica

Versão 0.1 · 16/12/2026. Complementa a especificação funcional v1.3 (produto) com o desenho de implementação.
Onde este documento diverge da v1.3, a divergência está registrada em `DECISIONS.md`.

## 1. Componentes

| Componente | Arquivo | Responsabilidade |
|---|---|---|
| Service worker | `src/background/service-worker.ts` | `sidePanel.setPanelBehavior({openPanelOnActionClick:true})`; atalhos. Sem estado em memória. |
| Content script | `src/content/video-bridge.ts` | Injetado sob demanda (`scripting.executeScript`) após o usuário conceder o domínio. Detecta `<video>`, envia metadados e eventos, executa `seek/play/pause/setVolume`, lê `textTracks`. |
| Painel lateral | `src/sidepanel/*` | Toda a interface, consentimento, orquestração da sessão, reprodução de voz (inclusive Phonon) e exportação. |
| Provedores | `src/providers/gemini.ts` | Análise multimodal, chat e TTS do Gemini. Formatos de requisição isolados em funções puras. |
| Voz | `src/speech/*` | `SpeechEngine` comum; `ChromeTtsEngine`, `GeminiTtsEngine`, `PhononEngine`; `DescriptionScheduler`. |
| Phonon | `src/phonon/*` | Seleção e validação de arquivos locais; carregamento do runtime WASM `phonon-tts`. |
| Sessão | `src/session/*` | Modelo de dados, persistência em `chrome.storage.local`/IndexedDB, limpeza. |
| Exportação | `src/export/*` | TXT, Markdown, WebVTT, JSON, HTML acessível — sempre a partir de ação do usuário. |

O processamento pesado fica fora da thread da interface: análise é remota (Gemini) e o Phonon gera áudio no
seu próprio Web Worker. A voz toca no painel lateral, que permanece aberto durante a sessão — por isso não
usamos documento offscreen (ele é encerrado após 30 s sem áudio, o que descartaria o modelo Phonon).

## 2. Permissões (manifest)

| Permissão | Motivo |
|---|---|
| `sidePanel` | Painel principal. |
| `storage` | Preferências, sessão e credencial (com aviso de risco). |
| `scripting` | Injetar `video-bridge` na aba quando o usuário inicia. |
| `tts` | Vozes do sistema (SAPI 5 no Windows). |
| `activeTab` | Acesso temporário à aba ao clicar no ícone, usar o atalho ou o item do menu de contexto. |
| `contextMenus` | Item "Abrir o Videle" no menu de contexto da página (tecla Aplicação, Shift+F10, botão direito), pedido de Ani para acesso por teclado e leitor de tela. Não lê o conteúdo da página. |
| `optional_host_permissions: <all_urls>` | Pedido **por domínio**, no clique em "Conectar ao vídeo"; nada é concedido na instalação. |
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
Atalhos: `Alt+Shift+V` abre o painel; dentro do painel `Esc` para a voz.

## 10. Segurança e privacidade

- Chave Gemini em `chrome.storage.local` sob chave própria, separada da sessão, com aviso explícito de que não é cofre.
- Nada de `innerHTML` com conteúdo do modelo ou da página; texto sempre via `textContent`. Exportação HTML escapa tudo.
- Logs sem chave, URL privada, transcrição, caminhos ou áudio.
- Retenção padrão: sessão apagada ao fechar o painel, salvo "Manter sessão" marcado pelo usuário.

## 11. Rastreabilidade

| Requisito | Onde |
|---|---|
| VID-001 | manifest + service worker |
| VID-002 | `content/video-bridge.ts`, `sidepanel/video-panel.ts` |
| VID-003, RN-001 | `sidepanel/consent.ts` |
| VID-004, 015, 016 | `session/model.ts`, `sidepanel/results.ts` |
| VID-005 | `sidepanel/results.ts` (índice) + `seek` |
| VID-006, 017, 018 | `providers/analysis-schema.ts` |
| VID-007 | `speech/*`, configurações |
| VID-008, 009, 019, 023 | `speech/scheduler.ts` |
| VID-010 | `sidepanel/chat.ts` |
| VID-011 | `export/*` |
| VID-012, 022 | `session/storage.ts`, configurações |
| VID-013, 024 | toda a UI + `docs/ACCESSIBILITY.md` |
| VID-014, 021 | `Coverage` + aviso de limitações |
