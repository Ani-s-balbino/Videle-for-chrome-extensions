# Acessibilidade

Alvo: WCAG 2.2 AA para a interface. Não declaramos conformidade sem teste manual.

## Implementado
- Landmarks (`header`, `main`, `footer`), títulos `h1`→`h3`, link "Ir para os resultados".
- Uma região `role=status` para anúncios; progresso limitado a 1 anúncio a cada 2 s; o foco nunca é movido por atualizações.
- Abas WAI-ARIA com setas, Home e End; estado preservado entre abas.
- Botões com nome completo; tempos como botões "Ir para 3 minutos e 12 segundos".
- Botão de audiodescrição com `aria-pressed`; "Parar voz" sempre visível no topo e tecla `Esc`.
- Diálogo de consentimento modal nativo; foco inicial em "Cancelar"; `Esc` recusa; foco volta ao controle de origem.
- Sem estado comunicado só por cor; foco visível; `prefers-reduced-motion`; `forced-colors`.
- Texto corrido sem timestamps; versões com tempos e fiel sob demanda; transcrição descritiva para leitura linear/Braille.

## Roteiro manual (NVDA + Chrome + Windows 11) — pendente
1. Abrir o painel por `Alt+Shift+V` e também pela tecla Aplicação / `Shift+F10` › "Abrir o Videle"; ouvir o título e o status; usar `F6` se o foco ficar na página.
2. Conectar ao vídeo só com teclado; ouvir o anúncio do vídeo encontrado.
3. Cadastrar a chave; ouvir confirmação.
4. Analisar: diálogo lido por completo; recusar com `Esc`; aceitar; anúncio de conclusão sem perder o foco.
5. Navegar pelas abas com setas; ler a transcrição em modo de leitura; usar um tempo para saltar o vídeo.
6. Iniciar audiodescrição; confirmar pausa, fala e retomada; `Esc` interrompe na hora.
7. Configurar Phonon: escolher pasta e arquivo pelo diálogo do sistema; ouvir status disponível/indisponível/incompatível.
8. Exportar HTML e ler o arquivo; apagar sessão; apagar tudo.
Registrar cada defeito com passo, esperado e obtido. Defeito impeditivo bloqueia o release (VID-024).

Também: JAWS, zoom 200%/400%, alto contraste, painel estreito.
