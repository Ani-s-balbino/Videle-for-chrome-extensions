# Videle — aplicação da identidade Ameixa e Cacau

O Videle mantém a aparência nativa da lateral do Chrome, com `Canvas` e `CanvasText` como superfícies e texto. A identidade compartilhada é aplicada somente no acento, no foco e nos estados.

- Claro: ameixa `#6D3F67`, com texto branco.
- Escuro: ameixa clara `#C69AC0`, com texto `#211A22`.
- Erro: vermelho profundo claro/escuro por variável.
- Foco: dourado escuro no tema claro e dourado claro no tema escuro.
- Contornos permanecem baseados nas cores do sistema e não dependem apenas da cor.

A implementação está em `src/sidepanel/styles.css`. Foram preservados `prefers-reduced-motion`, `forced-colors`, foco de 3 px, controles com tamanho mínimo e superfícies dinâmicas do navegador.

Não aplicar grandes blocos de rosa/roxo no painel lateral: a prioridade é vídeo, transcrição e audiodescrição. A cor de marca deve ser um acento, não competir com o texto.
