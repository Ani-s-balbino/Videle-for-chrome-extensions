# Decisões

Formato: contexto → decisão → alternativas → consequências. Decisões marcadas **(a confirmar)** aguardam Ani.

## D-023 · Audiodescrição ao vivo automática por troca de cena (19/12/2026, escolha de Ani)
Ani: no sob demanda "o usuário precisa adivinhar" quando pedir, e no Canvas a análise exige gravar a aula inteira antes.
Decisão: modo 'live' — a aba é amostrada a cada 2 s (tabCapture só imagem, 960 px, 2 qps), com uma assinatura 32×18 em
cinza; quando difere da última cena descrita (média ≥ 14/255) e está estável (≤ 6 entre amostras), a imagem vai ao
Gemini com a descrição anterior e o pedido de dizer só o que é novo, ou "NADA". Fala sem pausar o vídeo; intervalo
mínimo 8 s (limite de requisições do nível gratuito); amostragem parada com vídeo pausado ou fala em andamento.
Consentimento 'frame' próprio. Limites conhecidos: animações e vídeos com muito movimento podem gerar descrições
demais ou de menos (os limiares são constantes em src/capture/live-watcher.ts). Testado: unidade; falta Chrome real.

## D-022 · Audiodescrição sob demanda ao vivo (19/12/2026, inconsistência relatada por Ani no Canvas)
Com o player conectado e sem análise, os botões de audiodescrição só pediam "analise primeiro", e no Canvas a análise
depende de capturar a aula inteira. Decisão: Descrever agora, sem descrições prontas ou fora do trecho analisado,
captura um quadro da aba (tabCapture, só imagem, até 960 px, permissão que já existia), envia ao Gemini com
consentimento próprio (finalidade "frame", vale enquanto o painel estiver aberto) e fala a resposta, pausando e
retomando o vídeo. O modo automático (pausar e descrever) continua exigindo a análise, porque precisa saber antes
onde estão as descrições. Alternativas descartadas: desenhar o <video> num canvas no quadro do player (vídeos de CDN
sem CORS "sujam" o canvas) e captureVisibleTab (exige activeTab ou <all_urls>). Testado: tipos e testes unitários;
falta Ani testar no Chrome real (captura do quadro e resposta do Gemini).
0.4.10: no modo sob demanda a descrição ao vivo não pausa o vídeo (Ani: "o usuário receba a audiodescrição com o
vídeo tocando"); a voz das próximas descrições é pré-gerada (SpeechEngine.warm) para acabar a espera com o vídeo pausado.

## D-021 · Players abertos por LTI (Canvas Studio): quadro que muda de site (19/12/2026, falha relatada por Ani na PUC Minas)
No Canvas, o Studio entra num iframe com endereço do próprio Canvas (`external_tools/retrieve`), que ao carregar vai
para `<escola>.instructuremedia.com`. O `src` do iframe continua o do Canvas, então o Videle achava que já tinha acesso
e não oferecia permissão; o `executeScript` pulava o quadro em silêncio. Decisão: a procura marca o iframe de mesmo site
cujo documento não é acessível ("mudou de site") e, nesse caso, o botão pede uma lista curta de players de curso
conhecidos (Canvas Studio, Kaltura, Panopto, Vimeo, YouTube) dentro de `optional_host_permissions` (nada novo no
manifesto). Alternativa descartada: permissão `webNavigation` para saber o endereço real de cada quadro (mais um aviso
do Chrome, "ler seu histórico", e dois pedidos seguidos). Consequência: um player de LTI fora da lista continua sem
conexão (fica Capturar enquanto toca e o diagnóstico mostra "quadros que mudaram de site"). Testado no Chrome com
iframe que redireciona para outra origem; falta Ani testar no Canvas real.
0.4.7: em página do Canvas o pedido do Studio aparece mesmo sem quadro marcado; o diagnóstico mostra se o painel
está com código de outra versão (o teste da 0.4.6 rodou com o painel da 0.4.5).

## D-020 · Painel em seções recolhíveis; Configurações fora das abas; erros do Gemini com o motivo do Google (16/12/2026, pedido de Ani)
Ani relatou que as seções e as Configurações ficavam sempre abertas, deixando o painel longo, e que o painel ganhava
rolagem horizontal com texto cortado (causa: o `<pre>` do diagnóstico não quebrava linha e alargava a grade inteira).
Decisão: cada seção tem um botão no título (padrão disclosure do WAI-ARIA, `aria-expanded`), que funciona com Enter e
Espaço e mantém a navegação por títulos do NVDA; o estado fica em `localStorage`. Configurações virou seção própria,
fechada por padrão, com subseções fechadas. Audiodescrição falada começa fechada; Vídeo, Análise e Resultados abertos.
Gemini "sempre indisponível": a mensagem genérica escondia o motivo. Agora o erro mostra o status HTTP e o motivo do
Google; 5xx tem duas novas tentativas; ACCESS_TOKEN_TYPE_UNSUPPORTED (chaves AQ. recusadas pelo tipo) e 404 de modelo
têm mensagens próprias; "Testar chave" (GET da ficha do modelo, só a chave vai ao Google, sem conteúdo, por isso sem
diálogo de consentimento) roda ao usar uma chave nova; o diagnóstico da página inclui o resultado e o último erro.

## D-019 · Fonte como lista com escolha automática; diagnóstico da página (16/12/2026, teste de Ani na DIO)
Ani: a fonte em botões de opção começava sempre em "YouTube público" e falhava na primeira tentativa em plataformas
de curso; pediu lista de seleção ou detecção pela página. Decisão: `<select>` com escolha automática a cada conexão
(YouTube > vídeo da página com chave > legendas/transcrição sem chave), anunciada; troca manual vale até a próxima
conexão. Na DIO o player não foi encontrado e não temos acesso à aula: em vez de adivinhar, botão "Copiar
diagnóstico da página" (só domínios e contagens) e busca de iframes também em shadow DOM.

## D-018 · Player em shadow DOM e transcrição da página como fonte local (16/12/2026, teste de Ani na Stack)
Na Stack o painel dizia "Não encontrei nenhum vídeo": o player (estilo media-chrome/Mux) fica em shadow DOM, que
`querySelectorAll('video')` não alcança. Decisão: procurar `<video>` percorrendo shadow roots, com
`chrome.dom.openOrClosedShadowRoot` para os fechados. Ani pediu ainda para aproveitar a transcrição que a plataforma
mostra: a fonte de legendas passa a ler, se o player não tiver legendas, linhas "tempo + texto" do DOM
(`src/capture/page-transcript.ts`), sem IA e sem envio, e o texto corrido deixa de mostrar tempos (Ani: tempos só
quando pedir, pela visão "Com tempos"). Limites: se a plataforma só desenha as linhas visíveis ou o painel estiver
fechado, a leitura fica parcial e o Videle diz até onde cobriu.

## D-017 · Alt+Shift+V também desativa o Videle (16/12/2026, pedido de Ani após teste com NVDA)
Ani: o atalho abria o painel mas não fechava, e não havia como parar a extensão pelo teclado. Decisão: o ícone e o
atalho (`_execute_action`) alternam por janela; o menu de contexto ganha "Desativar o Videle (fechar o painel e parar
tudo)", visível só com painel aberto; o painel ganha o botão "Desativar o Videle". Desativar fecha o painel
(`window.close()`), o que para voz, audiodescrição, captura e análise; a sessão atual continua em
`chrome.storage.session`; o vídeo não é pausado. O painel mantém uma porta (`videle-panel`) com o service worker para
ele saber, sem await, se a janela tem painel (o `sidePanel.open` perde o gesto depois de um await); ping a cada 25 s e
reconexão se o service worker reiniciar. Alternativas: `sidePanel.close`/`onClosed` (só Chrome 141/142, e o mínimo é
120); desligar a extensão em si (o Chrome não deixa uma extensão se desativar sem desinstalar).

## D-001 · 16/12/2026 · Phonon roda dentro da extensão, em WebAssembly
Contexto: a spec v1.3 §8.3 e o plano mestre T2.5/T9.6 presumem um host local via Native Messaging. O projeto
`phonon-test` usa `phonon-tts@0.9.0`, que é o runtime Phonon compilado para WASM, executado em Web Worker no navegador.
Decisão: empacotar `phonon-tts` (MIT/Apache-2.0) na extensão e carregar modelo e voz a partir de arquivos que o
usuário escolhe. Sem instalador, sem processo nativo, sem porta local.
Alternativas: host nativo (mais superfície de ataque, instalador, manutenção); servidor localhost (vetado pela spec).
Consequências: elimina os riscos R-06 e os requisitos de instalação/desinstalação de host; exige CSP
`wasm-unsafe-eval` e ~11 MB de WASM no pacote; desempenho depende do CPU (threads exigem isolamento de origem).
Atualizado por D-008: o modelo português e as vozes passaram a ir no pacote.

## D-002 · Voz toca no painel lateral, não em documento offscreen
Offscreen com motivo `AUDIO_PLAYBACK` fecha após 30 s sem áudio, descartando o modelo carregado. O painel fica
aberto durante a sessão. Se o painel fechar, a voz para — comportamento coerente com "parar".

## D-003 · Fontes de análise: URL pública do YouTube, arquivo escolhido e legendas da página
A direção de produto (auditoria v1.2, §19) inclui plataformas acadêmicas, Instagram e TikTok. A primeira versão
analisa por URL pública do YouTube ou arquivo; nas demais, controla o player e lê legendas quando a página permite, e
a compatibilidade é publicada por fonte (ESPECIFICACAO §13). **Captura de aba (`tabCapture`) e amostragem própria de
quadros ficam fora do escopo atual** (exigem documento offscreen, segmentação e revisão de privacidade). Nunca
contornar DRM, paywall ou login.

## D-004 · BYOK, sem backend
Cada pessoa usa a própria chave Gemini; o Videle não tem servidor nem chave do desenvolvedor. Armazenamento: D-011.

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

## D-010 · Sessões temporárias por padrão; salvar só por ação explícita (16/12/2026, aprovada por Ani)
Contexto: auditoria v1.2 §24.1. Decisão: a sessão atual fica em `chrome.storage.session` (memória do Chrome, nunca
no disco). Ela termina em "Encerrar e apagar a sessão atual" ou ao fechar o navegador. Fechar o painel ou a aba **não**
apaga, para a pessoa não perder uma análise longa por engano e ainda poder exportar ou salvar. **(proposta, a confirmar
por Ani: a auditoria sugeria considerar também o fechamento da aba.)** "Salvar esta sessão" cria uma cópia em
`chrome.storage.local`, que passa a acompanhar as mudanças da sessão até ser apagada. Preferências persistem à parte.
A opção antiga "Manter a sessão" (0.1/0.2) foi removida; uma sessão mantida antes vira sessão salva na atualização.

## D-011 · Chave Gemini só na memória por padrão; "lembrar" é opcional (16/12/2026, aprovada por Ani)
Contexto: auditoria v1.2 §24.2. Decisão: a chave fica em `chrome.storage.session` (memória, some ao fechar o Chrome,
inacessível a content scripts). A caixa "Lembrar a chave neste navegador", desmarcada por padrão e com o aviso da
auditoria ao lado, grava em `chrome.storage.local`. Na atualização, uma chave gravada pela 0.1/0.2 sem essa escolha é
movida para a memória e a pessoa é avisada. Alternativa descartada: só uma variável no painel (perderia a chave a cada
vez que o painel fecha, cansativo com leitor de tela) — `storage.session` também não grava em disco.

## D-012 · Arquivo enviado pela File API é apagado ao final (16/12/2026)
Após análise concluída, falha ou cancelamento, o painel chama `DELETE files/<id>`. Se falhar, avisa que o arquivo expira
em cerca de 48 h. O Videle não promete apagar outros dados do provedor (políticas do Google).

## D-013 · Documentação como fonte única no repositório (16/12/2026)
Contexto: auditoria v1.2 (AUD-001 a AUD-004). Requisitos VID-001 a VID-042 e estado real ficam em
`docs/ESPECIFICACAO.md` §12; pendências e prioridades em `docs/PLANO.md`. Os `.docx` de concepção e a auditoria são
histórico, fora do git. Recursos P1/P2 da auditoria (sincronizar, pausar e perguntar, feedback) estão registrados como
**propostos**; nenhum texto público pode tratá-los como existentes.

## D-016 · Analisar qualquer vídeo da página: arquivo do player, depois captura da aba (16/12/2026, escolha de Ani)
Ani escolheu "os dois, nessa ordem". Primeiro, se o `<video>` usa um arquivo http(s) direto, o painel pede a permissão
do domínio do arquivo no clique, pede consentimento, baixa (cookies só do próprio site, como o player) e envia como um
arquivo local. Se não houver arquivo único (HLS/DASH, blob:, MediaSource) ou o download falhar, o painel oferece
"Capturar enquanto toca": `chrome.tabCapture` no próprio painel, sem offscreen; 640 px e 2 qps em WebM; o áudio volta
para a pessoa por AudioContext; a gravação pausa com o vídeo e fica só na memória; consentimento antes do envio pela
File API, apagado ao final (D-012). Nova permissão `tabCapture`. Não contorna DRM. Alternativas descartadas: só captura
(lenta quando há arquivo) e só arquivo (falha na maior parte das plataformas de curso).

## D-015 · Conexão com vídeos de plataformas e players em iframe (16/12/2026, falha relatada por Ani na Stack)
Com `openPanelOnActionClick` o painel não recebia o endereço da aba e a conexão parava antes de pedir a permissão.
Agora o ícone, o atalho e o menu de contexto passam pelo service worker (`action.onClicked`, `contextMenus.onClicked`),
que abre o painel e guarda `{tabId: url, frameUrl}` em `chrome.storage.session` (memória, apagada ao fechar o Chrome
ou a aba). O painel pede a permissão do site como primeira ação do clique, procura `<video>` em todos os quadros e,
quando o player está em iframe de outro domínio, oferece "Permitir acesso ao player" para esse domínio. Não usamos a
permissão `tabs` (veria o endereço de todas as abas). Vídeos com DRM ou em canvas continuam fora de alcance.

## D-014 · Sincronizar AD e pausar e perguntar entram na primeira versão (16/12/2026, escolha de Ani)
Atalho de sincronizar como comando da extensão (`chrome.commands`, padrão `Alt+Shift+S`): funciona com o foco na página
ou no painel e a pessoa troca a tecla em chrome://extensions/shortcuts. Chrome, NVDA e Windows não usam essa
combinação por padrão; JAWS e atalhos de sites de vídeo ainda precisam de verificação. O botão continua sendo a forma
principal. Pausar e perguntar envia só um trecho (padrão 1 min antes e depois), reduzindo dados enviados; a pessoa
pode escolher a sessão inteira. Nenhuma retomada automática do vídeo após resposta.
