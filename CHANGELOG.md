# Changelog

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
