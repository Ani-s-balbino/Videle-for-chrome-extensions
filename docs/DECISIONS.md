# Decisões

Formato: contexto → decisão → alternativas → consequências. Decisões marcadas **(a confirmar)** aguardam Ani.

## D-001 · 16/12/2026 · Phonon roda dentro da extensão, em WebAssembly
Contexto: a spec v1.3 §8.3 e o plano mestre T2.5/T9.6 presumem um host local via Native Messaging. O projeto
`phonon-test` usa `phonon-tts@0.9.0`, que é o runtime Phonon compilado para WASM, executado em Web Worker no navegador.
Decisão: empacotar `phonon-tts` (MIT/Apache-2.0) na extensão e carregar modelo e voz a partir de arquivos que o
usuário escolhe. Sem instalador, sem processo nativo, sem porta local.
Alternativas: host nativo (mais superfície de ataque, instalador, manutenção); servidor localhost (vetado pela spec).
Consequências: elimina os riscos R-06 e os requisitos de instalação/desinstalação de host; exige CSP
`wasm-unsafe-eval` e ~11 MB de WASM no pacote; desempenho depende do CPU (threads exigem isolamento de origem).
O modelo/voz continuam **não distribuídos** pelo Videle.

## D-002 · Voz toca no painel lateral, não em documento offscreen
Offscreen com motivo `AUDIO_PLAYBACK` fecha após 30 s sem áudio, descartando o modelo carregado. O painel fica
aberto durante a sessão. Se o painel fechar, a voz para — comportamento coerente com "parar".

## D-003 · Primeira fonte de análise: URL pública do YouTube e arquivo escolhido **(a confirmar)**
A spec §32 deixa em aberto. Captura de aba (`tabCapture`) exige documento offscreen, segmentação e amostragem própria
de quadros; fica para a fatia S9. Legendas da página (text tracks) são aproveitadas sem IA.

## D-004 · BYOK em chrome.storage.local com aviso **(a confirmar)**
Protótipo pessoal (spec §26.1). A interface diz claramente que a chave não fica protegida. Sem backend.

## D-005 · TypeScript + Vite + Vitest, sem framework de UI
Painel pequeno, controle total da semântica e foco; menos dependências (R-16).

## D-006 · Formatos de API Gemini isolados
A documentação do Gemini em 2026 mostra a nova Interactions API ao lado de `generateContent`. Os construtores de
requisição e os leitores de resposta ficam em funções puras testadas, aceitando os dois formatos de resposta.
Necessário teste com chave real antes de declarar a integração validada.

## D-007 · Licença GPL-3.0 para o código do Videle (spec v1.3)
`phonon-tts` é MIT/Apache-2.0, compatível. Modelos e vozes mantêm suas licenças; inventário em `THIRD_PARTY.md`.

## D-008 · Modelo Phonon português incluído na extensão (16/12/2026, pedido de Ani)
Substitui parte de D-001: em vez de o usuário escolher a pasta, o modelo `gradium/phonon-40m-pt` (revisão ad0847cb)
vai em `public/models/phonon/pt/` e é lido por `chrome.runtime.getURL`. Motivo: uso pessoal/não comercial, menos passos
para uma pessoa cega configurar. Consequências: pacote ~94 MB; a licença CC BY-NC 4.0 do modelo e das vozes impede uso
comercial do pacote; os pesos ficam fora do git. Carregamento sob demanda, instância única reaproveitada, `dispose` ao
trocar de motor. Reprodução por `stream()` no `PcmPlayer` compartilhado (primeira fala em ~0,5 s após carregar, contra
esperar a frase inteira com `synthWav`). O fluxo de arquivos do usuário continua como opção avançada.
Voz Lira: voz própria de Ani, criada no desenho de voz do Phonon (por isso fora do catálogo público); embedding compatível (ba7a5a45@300).

## D-009 · Atalho e menu de contexto para abrir o painel (16/12/2026, pedido de Ani)
Atalho `_execute_action` (padrão Alt+Shift+V; Chrome e NVDA não usam essa combinação; alterável em
chrome://extensions/shortcuts) e item "Abrir o Videle" no menu de contexto da página, que abre o painel com
`chrome.sidePanel.open` no próprio gesto. Nova permissão `contextMenus` (não dá acesso ao conteúdo da página).
