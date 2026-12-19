# Changelog

## 0.4.11 — 19/12/2026 (audiodescrição ao vivo automática)
- Novo modo em Audiodescrição falada › Modo: **"Ao vivo: descrever sozinho quando a cena mudar"** (escolha de Ani). Não precisa analisar o vídeo antes. Com o vídeo tocando, o Videle olha a aba a cada 2 segundos; quando o slide ou a cena muda e a imagem para de mudar, envia essa imagem ao Gemini e fala só o que é novo, sem pausar o vídeo. Se nada importante mudou, fica em silêncio. No máximo uma descrição a cada 8 segundos; com o vídeo pausado, não olha a tela.
- Liga e desliga em Iniciar audiodescrição (vira "Desativar audiodescrição ao vivo") ou Parar voz. Pede consentimento uma vez. Nada é gravado, e não há som na captura.
- O diagnóstico mostra quantas descrições ao vivo foram faladas e os tempos.

## 0.4.10 — 19/12/2026 (audiodescrição sem espera; sob demanda com o vídeo tocando)
- Audiodescrição automática (pausar e descrever): o vídeo pausava e a fala demorava muito a começar, porque a voz só era gerada na hora (Gemini TTS ou Phonon). Agora o Videle gera antes a voz das 2 próximas descrições (até 45 s adiante); quando o vídeo chega nelas, a fala começa na hora. Também no modo sob demanda, para Descrever agora.
- Descrever agora ao vivo (sem análise): no modo Somente sob demanda o vídeo continua tocando enquanto a descrição é feita e falada (pedido de Ani); só o modo Pausar o vídeo e descrever pausa.
- Apertar Descrever agora de novo enquanto descreve não cancela mais (antes cancelava e deixava o vídeo pausado): avisa há quantos segundos está descrevendo. Para cancelar, Parar voz, que também devolve o play.
- Descrição ao vivo mais rápida: imagem menor (960 px) e raciocínio curto no Gemini.
- Diagnóstico da página: nova linha "Voz" com o motor e a voz, o estado da audiodescrição, quantas descrições há na sessão e quanto tempo levaram a última descrição ao vivo (Gemini e voz) e a última fala.

## 0.4.9 — 19/12/2026 (nome da guia)
- A guia "Descritiva" dos resultados passou a se chamar "Transcrição descritiva", para não confundir com Audiodescrição (escolha de Ani). As guias ficam: Transcrição, Audiodescrição, Transcrição descritiva, Índice e Chat.

## 0.4.8 — 19/12/2026 (audiodescrição sob demanda ao vivo)
- Corrigida a inconsistência relatada no Canvas: com o vídeo conectado mas ainda não analisado, "Iniciar audiodescrição" e "Descrever agora" só diziam "Analise o vídeo primeiro". Agora, sem análise (ou num ponto fora do trecho analisado, como depois de uma captura parcial), **Descrever agora descreve na hora o que está na tela**: pausa o vídeo, tira uma imagem da aba, envia ao Gemini com consentimento próprio, fala a descrição e volta a tocar. Acionar de novo enquanto descreve cancela.
- "Iniciar audiodescrição" sem análise explica o caminho: no modo sob demanda, usar Descrever agora (ao vivo); no modo pausar e descrever, analisar antes (Analisar vídeo ou Capturar enquanto toca).
- Repetir última repete também a descrição ao vivo.
- Novo texto de ajuda na seção Audiodescrição falada.

## 0.4.7 — 19/12/2026 (Canvas: botão do Studio sempre; diagnóstico acusa arquivos antigos)
- No teste da 0.4.6 no Canvas da PUC Minas, o diagnóstico dizia 0.4.6 mas o painel ainda rodava o código da 0.4.5 (faltava a linha "quadros que mudaram de site"): a pasta da extensão ficou com arquivos antigos. Agora o diagnóstico compara a versão do painel com a do manifesto e avisa quando não batem.
- Em página do Canvas (instructure.com ou com o quadro sso.canvaslms.com) sem vídeo encontrado, o botão "Permitir acesso ao player (Canvas Studio, …)" aparece sempre, mesmo que o quadro do Studio ainda não tenha sido marcado como "mudou de site".

## 0.4.6 — 19/12/2026 (Canvas Studio e players abertos por LTI)
- Corrigido: no Canvas (ex.: pucminas.instructure.com), o vídeo do Canvas Studio não era encontrado e o Videle dizia "Sem conexão com o player". O quadro do Studio aponta para o próprio Canvas, mas ao carregar vai para outro site (`<escola>.instructuremedia.com`); o Videle via o endereço antigo, achava que já tinha acesso e não oferecia o botão de permissão. Agora ele percebe o quadro que mudou de site e oferece "Permitir acesso ao player (Canvas Studio, Kaltura, Panopto, Vimeo, YouTube)", os players que plataformas de curso abrem assim. O Videle só lê o vídeo nesses sites.
- Ao conectar, se a página tem quadros mas nenhum vídeo ainda, o Videle procura de novo até duas vezes (1,5 s), porque esses players demoram para carregar.
- Diagnóstico da página: nova contagem "quadros que mudaram de site"; quadros about:blank aparecem com esse nome em vez de vazio.

## 0.4.5 — 16/12/2026 (painel com seções recolhíveis; diagnóstico do Gemini)
- Corrigido: depois de "Copiar diagnóstico da página", o painel ficava com o dobro da largura, com rolagem horizontal e texto cortado (o texto do diagnóstico não quebrava linha e alargava todas as seções). Agora o diagnóstico quebra linha, tem o botão "Ocultar diagnóstico" e nada no painel fica mais largo que ele.
- Seções recolhíveis: Vídeo, Análise, Audiodescrição falada, Resultados e Configurações têm um botão no título que abre e fecha (Enter ou Espaço; o NVDA anuncia "recolhido" ou "expandido" e a navegação por títulos continua). O Videle lembra quais estavam abertas.
- Configurações saiu das abas de resultados e virou uma seção própria, fechada por padrão, dividida em Chave do Gemini, Modelos, Voz, Phonon local, Exportar e Privacidade e dados, cada uma recolhível. Sem chave, "Analisar vídeo" abre a parte da chave e põe o foco no campo.
- O texto longo do botão "Desativar o Videle" não ocupa mais o topo; continua sendo lido pelo leitor de tela como descrição do botão.
- Gemini: novo botão "Testar chave" (roda sozinho ao usar uma chave nova). Ele só lê a ficha do modelo no Google, sem enviar conteúdo, e diz se a chave e o modelo funcionam ou o motivo exato da recusa.
- Gemini: as mensagens de erro agora trazem o código do Google (por exemplo HTTP 503 ou ACCESS_TOKEN_TYPE_UNSUPPORTED). Erros de servidor (500 a 504, modelo sobrecarregado) são tentados de novo duas vezes antes de avisar. Chave "AQ." recusada pelo tipo e modelo inexistente têm mensagens próprias. O diagnóstico da página inclui o resultado do teste da chave e o último erro do Gemini (sem a chave).

## 0.4.4 — 16/12/2026 (chaves novas do Gemini)
- Corrigido: o Videle recusava as chaves novas do Google AI Studio (desde maio de 2026 elas começam com "AQ." e têm ponto) com "Isso não parece uma chave do Gemini". Agora aceita os dois formatos (AQ. e AIza) e tira sozinho espaços, quebras de linha e aspas que vêm ao copiar.
- `docs/CHAVE-GEMINI.md`: explica os dois formatos.

## 0.4.3 — 16/12/2026 (fonte automática, diagnóstico, teste na DIO)
- Corrigido (erro da 0.4.2): em páginas com ícones SVG, como YouTube e DIO, a procura do vídeo falhava inteira e o Videle dizia "Não encontrei o player de vídeo nesta página". A busca em shadow DOM agora ignora elementos que não são HTML.
- A fonte do conteúdo virou uma lista (caixa de combinação) e o Videle escolhe a mais adequada ao conectar: YouTube quando a página é ou embute um vídeo do YouTube; com chave do Gemini, o vídeo da página (arquivo do player ou captura); sem chave, legendas ou transcrição da página. Anuncia a escolha; se a pessoa trocar, o Videle não muda mais sozinho até a próxima conexão.
- O Videle procura também quadros (iframe) dentro de shadow DOM, que antes passavam despercebidos e não geravam o botão "Permitir acesso ao player".
- Novo botão "Copiar diagnóstico da página": copia só domínios e contagens (quadros, vídeos, shadow DOM, canvas), nada do conteúdo, para ajudar a descobrir por que um player não é encontrado.
- Na fonte "Vídeo que está tocando nesta página" sem acesso ao player, "Analisar vídeo" agora mostra e indica o botão Capturar enquanto toca.
- Aviso quando a sessão aberta é de outro vídeo (antes a transcrição da aula anterior continuava na tela sem aviso).

## 0.4.2 — 16/12/2026 (aula da Stack: player em shadow DOM e transcrição da página)
- Corrigido: na aula da Stack o Videle dizia "Não encontrei nenhum vídeo nesta página". Players como o da Stack/Circle escondem o `<video>` dentro de shadow DOM; agora o Videle procura lá também (inclusive em shadow DOM fechado, pela API `chrome.dom`). Testado no Chrome com um player simulado assim; falta conferir na Stack real.
- A fonte "Somente legendas" virou "Somente legendas ou transcrição da página": usa as legendas do player e, se não houver, lê a transcrição que a plataforma mostra na página (linhas com tempo e texto, como o painel Transcrição da Stack). Local, nada é enviado.
- Texto corrido da transcrição sem tempos, para ler direto com leitor de tela. Os tempos ficam na visão "Com tempos".
- Mensagem de vídeo não encontrado agora indica as alternativas (transcrição da página ou Capturar enquanto toca).

## 0.4.1 — 16/12/2026 (desativar pelo teclado, guia da chave Gemini)
- `Alt+Shift+V` (e o ícone) agora também desativam o Videle quando o painel já está aberto na janela: fecha o painel e para voz, audiodescrição, captura e análise. A sessão atual continua guardada até fechar o Chrome (D-017).
- Novo item no menu de contexto (tecla Aplicação, Shift+F10): "Desativar o Videle (fechar o painel e parar tudo)", que só aparece com o painel aberto.
- Novo botão "Desativar o Videle" no topo do painel.
- Novo guia `docs/CHAVE-GEMINI.md`: como criar, copiar, limitar e cuidar da chave do Gemini, com dicas para NVDA.

## 0.4.0 — 16/12/2026 (analisar qualquer vídeo da página, escolha de Ani)
- Nova fonte "Vídeo que está tocando nesta página", em duas formas, nessa ordem:
  - Arquivo do player: se o `<video>` usa um arquivo direto, o Videle pede a permissão do domínio do arquivo, baixa e envia ao Gemini (com consentimento). Streaming em partes (HLS/DASH) não tem arquivo único.
  - Capturar enquanto toca: grava som e imagem da aba (640 px, 2 quadros por segundo) enquanto o vídeo toca do início ao fim, pausando junto com o vídeo; o som continua audível. Ao terminar, pede consentimento e envia a gravação. Funciona mesmo sem acesso ao player (a pessoa controla o vídeo). DRM aparece em preto.
- Nova permissão `tabCapture` (D-016).

## 0.3.1 — 16/12/2026 (conexão com vídeos de plataformas de aula)
- Corrigido: "Conectar ao vídeo" falhava com "Não consigo acessar esta aba" quando o painel não recebia o endereço da aba (caso da aula na Stack/Circle).
- O ícone, o atalho Alt+Shift+V e o menu de contexto agora entregam ao painel o endereço da aba (guardado só na memória do Chrome).
- Novo item no menu de contexto: "Conectar o Videle ao vídeo desta página" (abre o painel e conecta, sem clicar em nada).
- O pedido de permissão do site sai do próprio botão "Conectar ao vídeo".
- Vídeos dentro de quadros (iframe), como os players de plataformas de curso: o Videle procura o vídeo em todos os quadros e, se o player vier de outro domínio, mostra "Permitir acesso ao player (domínio)". YouTube incorporado é reconhecido como YouTube.
- A mensagem "clique no ícone" foi trocada por instruções de teclado.

## 0.3.0 — 16/12/2026 (auditoria pré-lançamento v1.2)
- Privacidade: sessão temporária por padrão (memória do Chrome); "Salvar esta sessão" explícito; lista de sessões salvas com abrir e apagar; "Redefinir preferências". A opção "Manter a sessão" saiu (sessão mantida antes vira sessão salva).
- Chave Gemini só na memória por padrão; "Lembrar a chave neste navegador" opcional, com aviso de risco. Chave gravada pela 0.2 sem essa escolha passa para a memória.
- Arquivo enviado pela File API é apagado do Google ao terminar, falhar ou cancelar a análise.
- Sincronizar audiodescrição com o vídeo: botão e atalho global `Alt+Shift+S` (alterável), sem ligar a AD sozinho.
- Pausar e perguntar sobre o trecho: contexto só do trecho (janela configurável), ações rápidas, cancelar pergunta e "Retomar vídeo" sem retomada automática.
- Voz do sistema renomeada para "Chrome TTS" (o Videle não chama SAPI 5 diretamente).
- Licenças e avisos dentro do pacote (`licenses/`).
- Documentação: especificação como fonte única (VID-001 a VID-042 com estado), rastreabilidade com caminhos reais, plano de pendências P0/P1/P2, matriz de compatibilidade, decisões D-010 a D-013, privacidade conferida com o código, guia da loja sem afirmações não validadas.

## 0.2.0 — 16/12/2026
- Item "Abrir o Videle" no menu de contexto (tecla Aplicação, Shift+F10, botão direito); atalho Alt+Shift+V documentado.
- Phonon: modelo português e vozes Isadora (padrão), Rafaela, Kaua e Lira incluídos na extensão (catálogo único em `src/phonon/catalog.ts`).
- Carregamento sob demanda, sem carregamentos simultâneos, instância reaproveitada e liberada ao trocar de motor.
- Validação de compatibilidade voz × modelo (embedding) antes de carregar.
- Build remove pastas ocultas (ex.: `.cache/`) do pacote e avisa se faltar arquivo do modelo.
- Testes do motor Phonon com runtime simulado e conferência dos arquivos locais com o catálogo.

## 0.1.0 — 16/12/2026
- Estrutura do projeto, plano, especificação técnica e registro de decisões.
- Painel lateral acessível (abas WAI-ARIA, região de status, diálogo de consentimento).
- Detecção de vídeo HTML5/YouTube, escolha entre vários vídeos, seek, leitura de legendas da página.
- Análise com Gemini (URL do YouTube ou arquivo; File API acima de 20 MB) com validação da resposta.
- Transcrição corrida/com tempos/fiel, audiodescrição, transcrição descritiva, sons, índice, busca.
- Voz: sistema (chrome.tts/SAPI 5), Gemini TTS, Phonon local (WebAssembly); fila sincronizada com geração e cancelamento.
- Chat com referências de tempo; exportação TXT, Markdown, HTML, VTT, JSON; limpeza de sessão, chave e Phonon.
