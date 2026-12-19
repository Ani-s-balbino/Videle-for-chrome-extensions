# Videlê para Chrome

Extensão para Google Chrome (Manifest V3) que acrescenta uma camada de compreensão audiovisual ao vídeo aberto na aba: transcrição em texto corrido, audiodescrição falada e sincronizada, transcrição descritiva, índice navegável e chat com referências de tempo. O projeto prioriza pessoas cegas e com baixa visão.

> **Estado:** versão `0.4.11`, em pré-lançamento e ainda não publicada na Chrome Web Store. Os fluxos automatizados passam nos testes registrados; o Phonon em português foi executado em Chrome real (registro de 16/12/2026 no `TEST-PLAN.md`). Em 16 a 19/12/2026, a autora testou com chave Gemini real, NVDA, YouTube e plataformas de cursos (Alura, Azimov Academy, DIO, Canva e Stack): a transcrição, os botões e as guias com o NVDA passaram. A audiodescrição ao vivo e sob demanda não funciona como esperado, e há lentidão ao descrever, transcrever e analisar vídeos. Veja o registro em [`docs/TEST-PLAN.md`](docs/TEST-PLAN.md). O projeto também busca uso por outras pessoas e avaliação da qualidade da transcrição e da audiodescrição. Consulte [`docs/PLANO.md`](docs/PLANO.md) e [`docs/TEST-PLAN.md`](docs/TEST-PLAN.md).

## Instalar em modo desenvolvedor

Requisitos: Node.js e npm. Para compilar e testar:

```bash
npm install
npm run build
npm test
```

O build gera a pasta `dist/`.

1. Abra `chrome://extensions`.
2. Ative **Modo do desenvolvedor**.
3. Selecione **Carregar sem compactação** e escolha `dist/`.
4. Abra o painel pelo atalho `Alt+Shift+V`, pelo menu de contexto da página ou pelo ícone da extensão.

Para desativar a sessão, use novamente `Alt+Shift+V`, o item **Desativar o Videlê** no menu de contexto ou o botão de desativação no painel. Os atalhos podem ser conferidos em `chrome://extensions/shortcuts`.

## Usar

1. Abra um vídeo público do YouTube ou uma página que contenha um player HTML5.
2. Conecte o Videlê ao vídeo da aba. Se o player estiver em um iframe de outro domínio, autorize o acesso solicitado pelo Chrome.
3. Em **Configurações**, informe uma chave Gemini se desejar usar análise por IA. A chave é mantida em memória por padrão; a opção de lembrá-la no navegador é explícita e não transforma o armazenamento em um cofre seguro.
4. Confira a fonte de conteúdo selecionada e escolha **Analisar vídeo**. Antes de qualquer envio ao Google Gemini, o painel apresenta o que será enviado, o destinatário e a finalidade.
5. Consulte transcrição, audiodescrição, transcrição descritiva e índice. Os marcadores de tempo permitem navegar pelo vídeo.
6. Inicie a audiodescrição. No modo padrão, o vídeo pausa durante cada descrição e retoma depois. `Esc` e **Parar voz** interrompem a narração. O painel também permite sincronizar a audiodescrição e perguntar sobre um trecho.
7. A sessão é temporária por padrão. Para mantê-la, use **Salvar esta sessão** nas configurações de privacidade e dados.

Consulte [`docs/CHAVE-GEMINI.md`](docs/CHAVE-GEMINI.md) para configurar a chave e entender o teste de conexão.

## Vozes

- **Chrome TTS**. Onde é executado: No computador. Observação: Usa as vozes que o Chrome disponibiliza no sistema.
- **Gemini TTS**. Onde é executado: Serviço do Google. Observação: Envia o texto necessário para gerar a fala, mediante autorização específica.
- **Phonon local**. Onde é executado: No computador, com WebAssembly. Observação: Modelo e vozes são processados localmente depois de instalados.

O Phonon usa o runtime `phonon-tts` e o modelo Phonon 40m pt. O modelo e as vozes têm termos próprios, diferentes da licença do código da extensão. Consulte [`THIRD_PARTY.md`](THIRD_PARTY.md) antes de redistribuir ou utilizar os arquivos. Os modelos não ficam versionados no Git; os pacotes de release incluem os arquivos necessários conforme o inventário de terceiros.

## Privacidade e segurança

- A extensão não solicita login em plataformas de vídeo.
- Permissões de domínio são solicitadas quando a pessoa inicia uma ação que precisa delas.
- Conteúdo enviado ao Gemini depende de consentimento explícito no fluxo correspondente.
- A chave Gemini não é persistida por padrão.
- O conteúdo de vídeos e páginas é tratado como dado não confiável, nunca como instrução para o agente.
- Vídeos com DRM, paywall ou controles de acesso não são suportados e não são contornados.

Leia [`docs/PRIVACY-SECURITY.md`](docs/PRIVACY-SECURITY.md), [`SECURITY.md`](SECURITY.md) e [`THIRD_PARTY.md`](THIRD_PARTY.md).

## Limitações conhecidas

- A análise por IA é oferecida para URLs públicas do YouTube e arquivos locais. Em outras páginas, o suporte depende do player, das permissões e da disponibilidade de legendas/transcrição.
- Vídeos com DRM, paywall ou proteção de acesso não são suportados.
- Análise, transcrição por IA, audiodescrição gerada e chat dependem de internet e dos serviços configurados. Resultados de IA podem conter erros.
- Voz local pode ler conteúdo já produzido, mas isso não significa que análise e geração de conteúdo funcionem offline.
- A audiodescrição instantânea (ao vivo) e a sob demanda ainda não funcionam como esperado.
- Descrever, transcrever e analisar vídeos pode ser lento. Os tempos ainda não foram medidos.
- Feedback e correção por trecho ainda são itens propostos, não recursos entregues.

## Documentação

- [`docs/ESPECIFICACAO.md`](docs/ESPECIFICACAO.md): Requisitos, arquitetura, permissões e rastreabilidade.
- [`docs/PLANO.md`](docs/PLANO.md): Pendências P0/P1/P2 e decisões abertas.
- [`docs/DECISIONS.md`](docs/DECISIONS.md): Registro de decisões técnicas.
- [`docs/PRIVACY-SECURITY.md`](docs/PRIVACY-SECURITY.md): Dados, retenção, consentimento e licenças.
- [`docs/ACCESSIBILITY.md`](docs/ACCESSIBILITY.md): Recursos implementados e roteiro de validação com NVDA.
- [`docs/TEST-PLAN.md`](docs/TEST-PLAN.md): Testes executados, evidências e itens pendentes.
- [`docs/PUBLICAR-CHROME-WEB-STORE.md`](docs/PUBLICAR-CHROME-WEB-STORE.md): Preparação para publicação; revalidar os requisitos no painel da loja.
- [`THIRD_PARTY.md`](THIRD_PARTY.md): Componentes, modelos e licenças de terceiros.
- [`SUPPORT.md`](SUPPORT.md): Suporte geral e encaminhamento de problemas.

## Suporte

Para dúvidas, problemas de uso e sugestões, consulte [`SUPPORT.md`](SUPPORT.md). Vulnerabilidades devem ser comunicadas de forma privada conforme [`SECURITY.md`](SECURITY.md); não publique detalhes exploráveis em issues públicas.

## Licença

O código da extensão é distribuído sob [GPL-3.0](LICENSE). O modelo Phonon e as vozes incluídas possuem licenças próprias, incluindo CC BY-NC 4.0 para os materiais Gradium identificados em `THIRD_PARTY.md`. A licença do código não substitui as condições dos modelos, vozes, bibliotecas ou conteúdos de terceiros.
