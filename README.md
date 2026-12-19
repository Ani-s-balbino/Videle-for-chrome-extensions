# Videle

Extensão para Google Chrome (Manifest V3) que acrescenta uma camada de compreensão audiovisual ao vídeo da aba:
transcrição em texto corrido, audiodescrição falada e sincronizada, transcrição descritiva, índice clicável e chat
com referências de tempo. Prioridade: pessoas cegas e com baixa visão.

> Estado: **versão 0.4.10, pré-lançamento, ainda não publicada na Chrome Web Store.** Os fluxos passam nos testes
> automatizados, o Phonon em português fala num Chrome real, e a autora testou com chave Gemini real e com o NVDA.
> **Em teste agora:** uso por outras pessoas, para achar situações ainda não previstas, e qualidade da transcrição e
> da audiodescrição com pessoas cegas e com baixa visão. Pendências em `docs/PLANO.md`; evidências em `docs/TEST-PLAN.md`.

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
4. Para desativar o Videle (fechar o painel e parar voz, audiodescrição, captura e análise): `Alt+Shift+V` de novo,
   menu de contexto › **Desativar o Videle**, ou o botão **Desativar o Videle** no topo do painel. A sessão atual fica
   guardada até fechar o Chrome.

## Usar

1. Abra um vídeo (YouTube público ou página com `<video>` HTML5) e clique em **Conectar ao vídeo desta aba**, ou, com o foco na página, abra o menu de contexto (tecla Aplicação ou Shift+F10) e escolha **Conectar o Videle ao vídeo desta página**. Se o player estiver num quadro de outro site, use **Permitir acesso ao player**.
   O Chrome pede permissão só para aquele site.
2. Em **Configurações**, cole sua chave do Gemini (passo a passo em [docs/CHAVE-GEMINI.md](docs/CHAVE-GEMINI.md)) e use
   **Usar esta chave**. Por padrão ela vale só até fechar o Chrome e não é gravada no disco. Marque **Lembrar a chave
   neste navegador** só se quiser; leia o aviso (não é um cofre). O Videle nunca pede login das plataformas de vídeo.
3. Confira a fonte na lista **Fonte do conteúdo** (o Videle já escolhe a mais adequada ao conectar): YouTube, arquivo do computador, vídeo que está tocando nesta página ou só as legendas ou a transcrição que a página mostra)
   e **Analisar vídeo**. Na fonte da página, se o player não oferecer um arquivo direto, use **Capturar enquanto toca**:
   o vídeo volta ao início e o Videle grava a aba até o fim (leva o tempo do vídeo).
   Antes de qualquer envio aparece um diálogo dizendo o que vai, para quem e para quê.
4. Leia a transcrição, a audiodescrição, a transcrição descritiva e o índice; os tempos são botões que levam o vídeo ao ponto.
5. **Iniciar audiodescrição**: no modo padrão o vídeo pausa em cada descrição, a voz fala e o vídeo continua.
   `Esc` ou **Parar voz** interrompe tudo na hora. Se a fala ficar fora de lugar (depois de um salto, pausa longa ou
   falha de rede), use **Sincronizar audiodescrição com o vídeo** ou `Alt+Shift+S`, que funciona até com o foco na página.
   **Pausar e perguntar sobre este trecho** pausa o vídeo e abre o chat só com aquele trecho; há ações rápidas
   (explique melhor, de outra forma, exemplo, resumo, definir termo). O vídeo só volta com **Retomar vídeo**.
6. A sessão é **temporária**: some ao encerrá-la ou fechar o navegador. Para guardar, use **Salvar esta sessão** em
   Configurações › Privacidade e dados; lá também ficam as sessões salvas (abrir ou apagar) e **Redefinir preferências**.

## Vozes

| Motor | Onde roda | Observação |
|---|---|---|
| Vozes do sistema (Chrome TTS) | No computador | Padrão. Usa as vozes instaladas no Windows que o Chrome expõe; instale uma voz pt-BR se não houver. |
| Gemini TTS | Google | Pede autorização própria; envia o texto das descrições. |
| Phonon local | No computador (WebAssembly) | Modelo em português e vozes incluídos na extensão. Veja abaixo. |

### Phonon local

O runtime (`phonon-tts`, MIT/Apache-2.0) e o modelo **Phonon 40m pt** (Gradium, CC BY-NC 4.0, uso não comercial)
vão dentro da extensão, com as vozes Isadora (padrão), Rafaela e Kaua do catálogo oficial e a voz Lira (voz própria de
Ani, criada no desenho de voz do Phonon). Fonte única: `src/phonon/catalog.ts`.

- Os arquivos ficam em `public/models/phonon/pt/` (`config.json`, `tokenizer.json`, `model.q8.gguf`, `voices/*.safetensors`)
  e **não vão para o git** (`.gitignore`). Quem clonar o código precisa colocá-los ali antes do `npm run build`; o build
  avisa se faltar algum e remove pastas ocultas (como `.cache/` do Hugging Face) do pacote.
- Onde conseguir: o zip de cada versão em
  [Releases](https://github.com/Ani-s-balbino/Videle-for-chrome-extensions/releases) já traz o modelo e todas as vozes.
  Para gerar a partir do código, baixe o modelo em [gradium/phonon-40m-pt](https://huggingface.co/gradium/phonon-40m-pt)
  e as vozes Isadora, Rafaela e Kaua do catálogo [gradium/phonon-voices](https://huggingface.co/gradium/phonon-voices)
  (nomes dos arquivos em `src/phonon/catalog.ts`). A voz Lira não está no catálogo público: só vem no zip do Release.
- O modelo só é carregado quando a voz Phonon for usada (ou em Configurações › Phonon local › **Carregar Phonon**) e é
  liberado ao trocar de motor ou em **Descarregar da memória**.
- Escolha a voz em Configurações › Voz. "Usar outro modelo ou voz do computador" continua disponível para modelos de
  outros idiomas ou vozes próprias.

Nada é enviado à internet no Phonon.

## Estrutura

| Documento | Conteúdo |
|---|---|
| `docs/ESPECIFICACAO.md` | Requisitos VID-001 a VID-042 com estado, arquitetura, rastreabilidade, matriz de compatibilidade |
| `docs/PLANO.md` | Pendências P0/P1/P2 e decisões abertas |
| `docs/DECISIONS.md` | Registro de decisões |
| `docs/PRIVACY-SECURITY.md` | Dados, retenção, consentimento, licenças |
| `docs/ACCESSIBILITY.md` | O que foi implementado e roteiro de teste com NVDA |
| `docs/TEST-PLAN.md` | Testes executados, evidências e pendentes |
| `docs/PUBLICAR-CHROME-WEB-STORE.md` | Guia de publicação (revalidar no painel da loja antes de enviar) |
| `THIRD_PARTY.md` | Componentes de terceiros e licenças |

## Limitações conhecidas

- Análise por IA só com URL pública do YouTube ou arquivo local. Em outras páginas (plataformas acadêmicas, Instagram,
  TikTok) o Videle controla o player e lê legendas quando a página permite; compatibilidade experimental (veja
  `docs/ESPECIFICACAO.md` §13). Captura da aba está fora do escopo atual.
- Vídeos com DRM, paywall ou proteção não são suportados; o Videle não contorna controles de acesso.
- Transcrição, audiodescrição e chat dependem de internet e do Gemini; a IA pode errar e os trechos incertos são marcados.
  Sem internet, as vozes locais (Chrome TTS, Phonon) leem o que já foi gerado.
- Feedback e correção por trecho são **propostos**, ainda não existem.

## Suporte e segurança

Canal de suporte e de reporte de vulnerabilidades: **a definir antes da publicação** (pendência AUD-020).

## Licença

Projeto pessoal, gratuito e sem fins lucrativos. O **código** do Videle é GPL-3.0 (`LICENSE`). O **modelo Phonon e as
vozes** incluídos não são GPL: são CC BY-NC 4.0 (Gradium), só para uso não comercial e com crédito. Detalhes em
`docs/PRIVACY-SECURITY.md` (Finalidade e licenças) e `THIRD_PARTY.md`.
