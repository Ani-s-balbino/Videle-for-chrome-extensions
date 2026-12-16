# Videle

Extensão para Google Chrome (Manifest V3) que acrescenta uma camada de compreensão audiovisual ao vídeo da aba:
transcrição em texto corrido, audiodescrição falada e sincronizada, transcrição descritiva, índice clicável e chat
com referências de tempo. Prioridade: pessoas cegas e com baixa visão.

> Estado: **protótipo 0.1**. Os fluxos funcionam em testes automatizados e num Chrome real com respostas simuladas do
> Gemini. Ainda faltam o teste com chave Gemini real, o teste com NVDA e a validação do Phonon com o modelo em português
> (veja `docs/TEST-PLAN.md`).

## Instalar (modo desenvolvedor)

```bash
npm install
npm run build      # gera dist/
npm test           # testes unitários
```

1. Abra `chrome://extensions`, ative **Modo do desenvolvedor**.
2. **Carregar sem compactação** → escolha a pasta `dist/`.
3. Clique no ícone do Videle (ou `Alt+Shift+V`) para abrir o painel lateral.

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
| Phonon local | No computador (WebAssembly) | Você fornece o modelo-base e a voz. Veja abaixo. |

### Phonon local

O runtime (`phonon-tts`, MIT/Apache-2.0) já vem na extensão. O Videle **não distribui** modelos nem vozes.

1. No Hugging Face, aceite os termos do modelo **Phonon 40m** em português (CC BY-NC 4.0, uso não comercial) e baixe
   `config.json`, `tokenizer.json` e `model.q8.gguf` (ou `model.safetensors`) para uma pasta.
2. Tenha um arquivo de voz `.safetensors` exportado para Phonon (ex.: `Lira.safetensors`) e autorização para usar essa voz.
3. Configurações › Phonon local › **Escolher pasta do modelo** e **Escolher arquivo de voz** › **Validar e carregar** ›
   **Testar voz Phonon**. Depois escolha "Phonon" em Motor de voz.

Nada é enviado à internet nesse fluxo; o Videle guarda só a referência aos arquivos, nunca uma cópia.

## Estrutura

Veja `docs/PLANO.md` (fatias e estrutura), `docs/ESPECIFICACAO.md` (arquitetura) e `docs/DECISIONS.md`.
Os documentos de concepção (`.docx`) na pasta acima continuam sendo a fonte de verdade do produto.

## Limitações conhecidas

- Fontes de análise: URL pública do YouTube e arquivo local. Captura da aba (`tabCapture`) ainda não implementada.
- Vídeos com DRM, dentro de iframes de outro domínio ou de serviços de streaming comerciais não são suportados (por decisão).
- A audiodescrição é gerada por IA e pode errar; trechos incertos são marcados.

## Licença

GPL-3.0 (código do Videle). Componentes de terceiros: `THIRD_PARTY.md`.
