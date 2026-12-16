# Acessibilidade

Alvo: WCAG 2.2 AA para a interface. Não declaramos conformidade sem teste manual.

## Implementado
- Landmarks (`header`, `main`, `footer`), títulos `h1`→`h3`, link "Ir para os resultados".
- Uma região `role=status` para anúncios; progresso limitado a 1 anúncio a cada 2 s; o foco nunca é movido por atualizações.
- Abas WAI-ARIA com setas, Home e End; estado preservado entre abas.
- Seções recolhíveis (padrão disclosure): o título h2/h3 contém um botão com `aria-expanded`; Enter ou Espaço abre e fecha; conteúdo fechado fica `hidden` (fora da ordem de Tab e do modo de navegação); estado lembrado. Configurações e suas subseções começam fechadas. Nada no painel fica mais largo que ele (sem rolagem horizontal).
- Botões com nome completo; tempos como botões "Ir para 3 minutos e 12 segundos".
- Botão de audiodescrição com `aria-pressed`; "Parar voz" sempre visível no topo e tecla `Esc`.
- Diálogo de consentimento modal nativo; foco inicial em "Cancelar"; `Esc` recusa; foco volta ao controle de origem.
- Sem estado comunicado só por cor; foco visível; `prefers-reduced-motion`; `forced-colors`.
- Texto corrido sem timestamps; versões com tempos e fiel sob demanda; transcrição descritiva para leitura linear/Braille.

## Roteiro manual (NVDA + Chrome + Windows 11) — pendente
1. Abrir o painel por `Alt+Shift+V` e também pela tecla Aplicação / `Shift+F10` › "Abrir o Videle"; ouvir o título e o status; usar `F6` se o foco ficar na página. Desativar com `Alt+Shift+V` de novo (com o foco na página e no painel), pela tecla Aplicação › "Desativar o Videle" e pelo botão "Desativar o Videle"; conferir que a voz e a audiodescrição param e que, ao reabrir, a sessão continua lá.
2. Conectar ao vídeo só com teclado (botão do painel, ou menu de contexto "Conectar o Videle ao vídeo desta página"); ouvir o anúncio do vídeo encontrado; em player de iframe, achar e acionar "Permitir acesso ao player".
   Fonte "Vídeo que está tocando nesta página": ouvir a ajuda (arquivo direto ou captura); em "Capturar enquanto toca", conferir que o som do vídeo continua audível com o NVDA falando, que "Parar captura e analisar" e "Descartar captura" são alcançáveis e que o consentimento é lido.
3. Recolher e expandir cada seção pelo título (Enter e Espaço) e ouvir "recolhido"/"expandido"; navegar por títulos (H, 2, 3) com seções fechadas. Informar a chave; ouvir o resultado do teste automático e de "Testar chave"; ouvir "só até fechar o Chrome"; marcar "Lembrar a chave" e confirmar que o aviso de risco é lido (descrição da caixa); remover a chave.
4. Analisar: diálogo lido por completo; recusar com `Esc`; aceitar; anúncio de conclusão sem perder o foco.
5. Navegar pelas abas com setas; ler a transcrição em modo de leitura; usar um tempo para saltar o vídeo.
6. Iniciar audiodescrição; confirmar pausa, fala e retomada; `Esc` interrompe na hora.
7. Phonon: escolher a voz em Configurações › Voz, Testar voz (carrega sob demanda, status anunciado), Descarregar da memória; opção avançada de escolher arquivos pelo diálogo do sistema.
8. Exportar HTML e ler o arquivo.
9. Privacidade: Salvar esta sessão; ouvir a confirmação; achar a sessão na lista "Sessões salvas", abrir e apagar (o foco vai para o título da lista); Encerrar e apagar a sessão atual; Redefinir preferências; Apagar tudo.
10. Sincronizar: com a AD ligada, saltar o vídeo pelo player e usar o botão e depois `Alt+Shift+S` com o foco na página; ouvir o anúncio (ponto, próxima descrição) sem o foco sair do lugar; nenhuma descrição antiga é falada depois.
11. Pausar e perguntar: o vídeo pausa, o foco vai para a pergunta, o trecho enviado é lido; usar uma ação rápida; ouvir a resposta; mudar o ponto pelo player e ouvir "trecho atualizado"; "Cancelar pergunta"; "Retomar vídeo". Confirmar que o vídeo nunca volta sozinho.
12. Verificar se `Alt+Shift+S` conflita com JAWS ou com atalhos do site de vídeo usado.
13. Quando existir (proposto): feedback por trecho.
Registrar cada defeito com passo, esperado e obtido. Defeito impeditivo bloqueia o release (VID-024).

Também: JAWS, zoom 200%/400%, alto contraste, painel estreito.
