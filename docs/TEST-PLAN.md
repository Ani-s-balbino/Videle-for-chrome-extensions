# Plano e relatório de testes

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

## Ponta a ponta no Chrome (Playwright, extensão carregada) — executado em 16/12/2026
- Content script detectou o vídeo, título, duração e legendas; `seek` para 7 s levou o vídeo a 7 s; mensagem inválida ignorada.
- Painel abre sem erros; página isolada (`crossOriginIsolated = true`, necessário para threads do Phonon).
- Runtime Phonon (WASM) iniciou dentro da extensão sob a CSP e leu os arquivos por `blob:` (recusou o tokenizer falso com erro do próprio runtime, como esperado).
- Fluxo de análise com Gemini simulado: recusar consentimento ⇒ 0 requisições; aceitar ⇒ 1 requisição com chave no cabeçalho e não na URL; transcrição, descritiva e índice renderizados; abas por setas; exportação HTML gerada.

- Phonon real no Chrome (16/12/2026, `dist/` carregado como extensão): 4 vozes listadas; carregamento ~0,5 s, primeira fala
  ~1 s após o clique, 24 kHz; Parar interrompe sem novos trechos; trocar de motor descarrega; nenhuma requisição externa,
  nenhum erro de CSP/worker/WASM. Amostras WAV das 4 vozes geradas para escuta.

## Pendentes (precisam de Ani)
| Gate | Por quê |
|---|---|
| Análise com chave Gemini real (YouTube e arquivo) | Formato da API mudou em 2026; confirmar modelo `gemini-3.8-flash` e schema. |
| Gemini TTS real | Confirmar formato de áudio retornado. |
| Roteiro NVDA (ACCESSIBILITY.md) | Teste humano obrigatório (VID-024). |
| Qualidade editorial da audiodescrição | Avaliação com pessoas cegas e com baixa visão. |
