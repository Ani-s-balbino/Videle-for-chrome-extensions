# Plano e relatório de testes

Categorias obrigatórias (auditoria v1.2 §21): análise de requisitos, unitários, integração, funcionais, ponta a ponta,
acessibilidade, segurança e privacidade, performance, regressão, revisão documental e avaliação editorial.
Cada caso manual registra: ID, requisito, pré-condições, dados, passos, esperado, ambiente, obtido, evidência,
severidade, status, responsável e data. Nada é marcado como aprovado sem execução registrada.

## Automatizados (Vitest + jsdom) — `npm test`
| Arquivo | Cobre |
|---|---|
| time.test | Conversão e leitura de tempos (RN-008) |
| messages.test | Protocolo painel ⇄ aba validado; reconhecimento de URL do YouTube |
| analysis-schema.test | Validação da saída da IA, descarte contado, fiel × revisada (RN-004), nada vira sucesso sem trechos (VID-014) |
| gemini.test | Requisições, leitura das respostas nos dois formatos, erros, chave só no cabeçalho, cancelamento/timeout, fallback sem schema |
| pcm.test | Áudio WAV e L16 |
| scheduler.test | Sem fala sem ativação (VID-023), pausar-descrever-retomar, seek cancela (VID-008/019), parar (VID-009), vencidas, sem vozes sobrepostas |
| phonon-engine.test | Carregamento pt com caminhos do pacote, idioma errado, modelo ausente, voz incompatível, reuso e carregamentos simultâneos, falha do runtime, voz escolhida, cancelamento, dispose, catálogo × arquivos locais |
| phonon-validate.test | Cabeçalho safetensors, voz inválida, arquivos do modelo, idioma |
| formats.test | Exportações, escape HTML/VTT/MD (R-04), transcrição descritiva, contexto do chat |
| announcer.test | Limite de anúncios e foco preservado |
| storage.test | Sessão temporária sem histórico (VID-036), salvar explícito e reabrir (VID-037), preferências separadas (VID-038), apagar uma/todas (VID-039), chave só na memória por padrão (VID-040), lembrar/remover (VID-041), migração da 0.2 |

| scheduler.test (sincronizar) | Sincronizar cancela fala obsoleta, marca anteriores como vencidas, prepara a próxima, libera descrições ao voltar, não liga a AD desligada (VID-025) |
| formats.test (contexto do trecho) | Pausar e perguntar envia só o trecho, com capítulo e tempo; avisa sem dados ou fora da cobertura (VID-028) |

Execução mais recente: 16/12/2026, `npm run typecheck` sem erros, `npm test` com todos os testes passando, `npm run build` ok.

## Ponta a ponta no Chrome (Playwright, extensão carregada) — executado em 16/12/2026
- Content script detectou o vídeo, título, duração e legendas; `seek` para 7 s levou o vídeo a 7 s; mensagem inválida ignorada.
- Painel abre sem erros; página isolada (`crossOriginIsolated = true`, necessário para threads do Phonon).
- Runtime Phonon (WASM) iniciou dentro da extensão sob a CSP e leu os arquivos por `blob:` (recusou o tokenizer falso com erro do próprio runtime, como esperado).
- Fluxo de análise com Gemini simulado: recusar consentimento ⇒ 0 requisições; aceitar ⇒ 1 requisição com chave no cabeçalho e não na URL; transcrição, descritiva e índice renderizados; abas por setas; exportação HTML gerada.

- Sincronizar e pausar e perguntar no Chrome (16/12/2026, vídeo local de teste e Gemini simulado): atalho registrado
  como `Alt+Shift+S`; sincronizar em 12 s anuncia a próxima descrição (16 s) e 2 vencidas, sem ligar a AD; o comando
  global gera o mesmo resultado; pausar e perguntar pausou o vídeo, abriu o Chat com foco na pergunta, o consentimento
  mostrou o trecho, o contexto enviado tinha "Trecho em foco"; o vídeo seguiu pausado após a resposta; mudar o ponto
  atualizou o trecho; "Retomar vídeo" voltou a tocar; nenhum erro no console.
- Phonon real no Chrome (16/12/2026, `dist/` carregado como extensão): 4 vozes listadas; carregamento ~0,5 s, primeira fala
  ~1 s após o clique, 24 kHz; Parar interrompe sem novos trechos; trocar de motor descarrega; nenhuma requisição externa,
  nenhum erro de CSP/worker/WASM. Amostras WAV das 4 vozes geradas para escuta.
- Conexão 0.3.1 (16/12/2026, página com o player num iframe de outro domínio, painel sem o endereço da aba como no caso
  da Stack): sem permissão do domínio do player o painel mostrou "Permitir acesso ao player (127.0.0.1)"; com a
  permissão o vídeo do iframe foi encontrado (título, duração, legendas, tempo); o pedido vindo do menu de contexto
  conectou sozinho; nenhum erro. Não testado: o diálogo real de permissão do Chrome (o Playwright não o mostra), a
  plataforma Stack de verdade e o NVDA.
- Fonte da página 0.4.0 (16/12/2026, vídeo local de teste, Gemini simulado): ajuda reconheceu arquivo direto;
  consentimento citou o servidor do arquivo; o arquivo foi baixado e enviado inline como video/mp4; análise concluída.
  "Capturar enquanto toca" voltou o vídeo ao início e tocou, gravou ~5 s, pediu consentimento citando a gravação da aba,
  enviou WebM; cobertura registrou "captura da aba"; nenhum erro. Não testado: plataforma real, o pedido de captura no
  Chrome normal (o teste usou o aceite automático), vídeos longos e o NVDA.

## Rodada manual da autora (16 a 19/12/2026)

Registro feito em 19/12/2026 a partir do relato da autora, de memória, depois dos testes. Não foi anexada gravação nem
captura de tela; por isso a evidência de cada caso é o relato, não um arquivo. Vale como registro de resultado, não como prova
independente.

- **Período:** 16/12/2026 (primeiro commit do projeto) a 19/12/2026. A data exata de cada caso não foi anotada.
- **Versão da extensão:** a rodada atravessou as versões de 0.1 a 0.4.11; a versão de cada caso não foi anotada. A 0.4.11
  é a versão atual.
- **Ambiente:** Chrome no Windows, com o NVDA. A versão do NVDA, a do Chrome e a do Windows não foram informadas.
- **Gemini:** chave de API real da autora. O modelo usado em cada caso não foi anotado.
- **Plataformas e sites testados:** YouTube, Canva, Stack, Alura, Azimov Academy e DIO. O resultado não foi anotado por
  plataforma: os resultados abaixo valem para o conjunto.
- **Responsável:** Ani.

Casos que passaram:

- **MAN-001. Transcrição em vídeos.** Esperado: a transcrição é gerada e exibida. Obtido: funcionou nos vídeos testados.
  Status: passou.
- **MAN-002. Botões do painel.** Esperado: os botões funcionam e dão retorno à pessoa. Obtido: funcionam e dão feedback.
  Status: passou.
- **MAN-003. Guias (abas) do painel com o NVDA.** Esperado: as guias podem ser acionadas com o leitor de tela. Obtido:
  são acionáveis com o NVDA. Status: passou. O roteiro completo de `ACCESSIBILITY.md` não foi preenchido.

Casos que não passaram:

- **MAN-004. Audiodescrição instantânea (ao vivo) e sob demanda.** Esperado: descrever a cena no momento, sem análise
  prévia, ou quando a pessoa pede. Obtido: não funciona como esperado; o comportamento exato não foi descrito.
  Status: falhou. Requisito relacionado: VID-006 e `AUD-010` a `AUD-013`.
- **MAN-005. Velocidade da audiodescrição e da transcrição.** Esperado: resposta em tempo adequado ao uso. Obtido:
  lentidão ao audiodescrever e ao transcrever vídeos. Tempos não medidos. Status: falhou (desempenho).
- **MAN-006. Velocidade da análise de vídeo.** Esperado: análise concluída em tempo adequado. Obtido: lentidão ao
  analisar vídeos. Tempo não medido. Status: falhou (desempenho).

Não registrado: tempos medidos, mensagens de erro, tamanho e duração dos vídeos, e o que cada plataforma fez
individualmente. Para fechar os casos que falharam, repita-os com o diagnóstico da página aberto e anote os tempos que
ele mostra.

## Pendentes
| Grupo | Cenários mínimos | Precisa de |
|---|---|---|
| Gemini real | YouTube público; arquivo pequeno; arquivo acima de 20 MB (e confirmação de que é apagado do Google); chat; TTS; chave inválida, cota, timeout, sem rede | Chave de Ani. Executado em parte em 16 a 19/12/2026 (chave real; YouTube e demais plataformas): ver MAN-001 a MAN-006. Faltam arquivo grande, chave inválida, cota, timeout e sem rede |
| Ambiente acadêmico | Player da plataforma: conectar, tempo, seek, legendas, AD sob demanda | Executado em 16 a 19/12/2026 em Alura, Azimov Academy, DIO, Canva e Stack, sem resultado por plataforma. Faltam os resultados por plataforma e os tempos |
| Acessibilidade | Roteiro de `ACCESSIBILITY.md` com NVDA + Chrome + Windows 11 | Ani. Executado em parte com o NVDA (MAN-003). Falta o roteiro completo de `ACCESSIBILITY.md`, as versões e os bloqueadores |
| Recuperação | Internet cai antes/durante Gemini TTS; volta; troca para Chrome TTS/Phonon | Chave + Claude |
| Performance | Máquina de 4 GB; vídeo de 5 min e de 3 h; memória do Phonon em uso longo | Ani (máquina) |
| Editorial | Aulas com fala rápida, sotaques, siglas, números, slides, gráficos, código, música e silêncio | Ani + participantes |
| Pacote | Instalar o ZIP exato da loja num perfil limpo do Chrome | Claude + Ani |

## Avaliação editorial (critérios)
Transcrição: negações, números, nomes, siglas e termos preservados; fiel separada da revisada; inaudível marcado sem
suposição; tempos e falantes corretos. Audiodescrição: só o visual relevante que a fala não traz; precisa, clara,
concisa, no momento certo, sem redundância; gráficos, tabelas, slides e código com estrutura; observado separado de
inferido; nada de emoções, intenções ou identidade como fato sem evidência.
