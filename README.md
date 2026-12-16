# Videle

Extensão para Google Chrome (Manifest V3) que acrescenta uma camada de compreensão audiovisual ao vídeo da aba:
transcrição em texto corrido, audiodescrição falada e sincronizada, transcrição descritiva, índice clicável e chat
com referências de tempo. Prioridade: pessoas cegas e com baixa visão.

> Estado: **protótipo 0.1**. Os fluxos funcionam em testes automatizados e num Chrome real com respostas simuladas do
> Gemini, e o Phonon em português já fala num Chrome real com o modelo incluído. Ainda faltam o teste com chave Gemini
> real e o teste com NVDA (veja `docs/TEST-PLAN.md`).

## Instalar (modo desenvolvedor)

```bash
npm install
npm run build      # gera dist/
npm test           # testes unitários
```

1. Abra `chrome://extensions`, ative **Modo do desenvolvedor**.
2. **Carregar sem compactação** → escolha a pasta `dist/`.
3. Abra o painel lateral de um destes jeitos:
   - atalho `Alt+Shift+V` (funciona com o NVDA no modo de navegação e no modo de foco; para trocar, abra
     chrome://extensions/shortcuts). Se o foco não for para o painel, `F6` alterna entre a página e o painel;
   - menu de contexto da página (tecla Aplicação, `Shift+F10` ou botão direito) › **Abrir o Videle**;
   - ícone do Videle na barra (fixe-o pelo menu Extensões, o ícone de quebra-cabeça).

## Usar

1. Abra um vídeo (YouTube público ou página com `<video>` HTML5) e clique em **Conectar ao vídeo desta aba**.
   O Chrome pede permissão só para aquele site.
2. Em **Configurações**, cole sua chave do Gemini ([Google AI Studio](https://aistudio.google.com/api-keys)).
   Leia o aviso: a chave fica no navegador e não é protegida.
3. Escolha a fonte (YouTube, arquivo do computador ou só as legendas da página) e **Analisar vídeo**.
   Antes de qualquer envio aparece um diálogo dizendo o que vai, para quem e para quê.
4. Leia a transcrição, a audiodescrição, a transcrição descritiva e o índice; os tempos são botões que levam o vídeo ao ponto.
5. **Iniciar audiodescrição**: no modo padrão o vídeo pausa em cada descrição, a voz fala e o vídeo continua.
   `Esc` ou **Parar voz** interrompe tudo na hora.

## Vozes

| Motor | Onde roda | Observação |
|---|---|---|
| Vozes do sistema | No computador (SAPI 5 no Windows) | Padrão. Instale uma voz pt-BR no Windows se não houver. |
| Gemini TTS | Google | Pede autorização própria; envia o texto das descrições. |
| Phonon local | No computador (WebAssembly) | Modelo em português e vozes incluídos na extensão. Veja abaixo. |

### Phonon local

O runtime (`phonon-tts`, MIT/Apache-2.0) e o modelo **Phonon 40m pt** (Gradium, CC BY-NC 4.0, uso não comercial)
vão dentro da extensão, com as vozes Isadora (padrão), Rafaela e Kaua do catálogo oficial e a voz Lira (voz própria de
Ani, criada no desenho de voz do Phonon). Fonte única: `src/phonon/catalog.ts`.

- Os arquivos ficam em `public/models/phonon/pt/` (`config.json`, `tokenizer.json`, `model.q8.gguf`, `voices/*.safetensors`)
  e **não vão para o git** (`.gitignore`). Quem clonar o código precisa colocá-los ali antes do `npm run build`; o build
  avisa se faltar algum e remove pastas ocultas (como `.cache/` do Hugging Face) do pacote.
- O modelo só é carregado quando a voz Phonon for usada (ou em Configurações › Phonon local › **Carregar Phonon**) e é
  liberado ao trocar de motor ou em **Descarregar da memória**.
- Escolha a voz em Configurações › Voz. "Usar outro modelo ou voz do computador" continua disponível para modelos de
  outros idiomas ou vozes próprias.

Nada é enviado à internet no Phonon.

## Estrutura

Veja `docs/PLANO.md` (fatias e estrutura), `docs/ESPECIFICACAO.md` (arquitetura) e `docs/DECISIONS.md`.
Os documentos de concepção (`.docx`) na pasta acima continuam sendo a fonte de verdade do produto.

## Limitações conhecidas

- Fontes de análise: URL pública do YouTube e arquivo local. Captura da aba (`tabCapture`) ainda não implementada.
- Vídeos com DRM, dentro de iframes de outro domínio ou de serviços de streaming comerciais não são suportados (por decisão).
- A audiodescrição é gerada por IA e pode errar; trechos incertos são marcados.

## Licença

Projeto pessoal, gratuito e sem fins lucrativos. O **código** do Videle é GPL-3.0 (`LICENSE`). O **modelo Phonon e as
vozes** incluídos não são GPL: são CC BY-NC 4.0 (Gradium), só para uso não comercial e com crédito. Detalhes em
`docs/PRIVACY-SECURITY.md` (Finalidade e licenças) e `THIRD_PARTY.md`.
