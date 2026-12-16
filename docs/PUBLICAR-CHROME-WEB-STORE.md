# Como publicar o Videle na Chrome Web Store e gerar o link para testadores

Versão 1.1 · 16/12/2026 · conferido na documentação oficial do Google em dezembro de 2026 (links no fim).

> **Antes de enviar:** este guia não garante aprovação. Revalide cada passo no painel e nas políticas oficiais no dia do
> envio, e só envie depois dos itens P0 de `docs/PLANO.md` (Gemini real, NVDA, avaliação editorial, suporte). Os
> textos abaixo só podem afirmar o que estiver validado em `docs/TEST-PLAN.md`.

Este guia foi escrito para ser lido com leitor de tela. Cada parte é um título de nível 2, então no NVDA dá para pular entre elas com a tecla 2. Os nomes de botões aparecem em português e, entre parênteses, em inglês, porque o painel nem sempre está traduzido.

## Resumo em 6 passos

1. Criar a conta de desenvolvedor na Chrome Web Store e pagar a taxa única de 5 dólares.
2. Configurar a conta: nome do editor, e-mail verificado e, se for o caso, a lista de testadores confiáveis.
3. Gerar o arquivo .zip a partir da pasta `videle\dist`.
4. Enviar o .zip e preencher quatro abas: Pacote, Ficha da loja, Privacidade e Distribuição.
5. Escolher a visibilidade (não listada ou privada) e enviar para revisão.
6. Quando o Google aprovar, copiar o link da página da extensão e mandar o convite.

## Uma coisa importante antes de começar: público e teste ao mesmo tempo

Um mesmo item da loja tem uma só visibilidade de cada vez: pública, não listada ou privada. Não dá para ele estar público para todo mundo e, ao mesmo tempo, restrito a algumas pessoas. Existem três caminhos:

1. **Não listada agora, pública depois (recomendado para começar).** A extensão não aparece na busca, e só instala quem tem o link. Quando o teste terminar, você muda para Pública e envia de novo. O link continua o mesmo, então os testadores não precisam reinstalar.
2. **Privada agora, pública depois.** Igual ao anterior, mas só instala quem você cadastrou por e-mail. Mais controle, um pouco mais de trabalho para os testadores (precisam estar com a conta Google certa no Chrome).
3. **Dois itens: o público e uma versão de teste.** A documentação permite publicar uma versão de teste ao lado da versão pública, desde que o nome termine com "BETA" ou "DEVELOPMENT BUILD" e a descrição diga que é para testes. Sem essas marcas, as duas podem ser removidas. Contas novas podem publicar só duas extensões no início, e a versão de teste ocupa uma dessas vagas.

Se o objetivo é deixar o Videle público e ter sempre um canal de testes para as próximas versões, o caminho 3 é o certo. Se é só testar antes de lançar, o caminho 1 basta.

## Parte 1: criar a conta de desenvolvedor

1. Escolha a conta Google que vai publicar. O Google recomenda uma conta só para isso, porque **o e-mail da conta de desenvolvedor não pode ser trocado depois**. Para trocar, seria preciso criar outra conta e pedir a transferência dos itens ao suporte.
2. Ative a verificação em duas etapas nessa conta Google (myaccount.google.com, seção Segurança). O painel exige isso para publicar.
3. Abra o painel do desenvolvedor: https://chrome.google.com/webstore/devconsole
4. Na primeira visita aparece a tela de cadastro. Leia e aceite o contrato do desenvolvedor e as políticas.
5. Pague a taxa de registro, única, de 5 dólares, com cartão. O valor aparece na própria tela de pagamento.
6. Depois do pagamento, a tela de cadastro não aparece mais e você cai na lista de itens, que estará vazia.

O Google pode pedir que você declare se é "comerciante" (trader) ou "não comerciante" (non-trader). Como o Videle é um projeto pessoal, gratuito e sem venda, a declaração esperada é **não comerciante**. Comerciantes precisam informar nome legal, endereço e documentos; não comerciantes só declaram.

## Parte 2: configurar a conta

No painel, abra **Conta (Account)** no menu da esquerda.

1. **Nome do editor (Publisher name)**, obrigatório. Aparece na loja como "Oferecido por". Pode ser seu nome ou "Videle".
2. **E-mail de contato**, obrigatório. Ative **Adicionar e-mail (Add email)**, digite o endereço e peça a verificação. Chega um link no e-mail; abra para confirmar. Se não chegar, use **Verificar e-mail (Verify email)** para reenviar.
3. **Endereço físico**: só é exigido para quem vende algo. Não se aplica ao Videle.
4. **Contas de testadores confiáveis (Trusted tester accounts)**, opcional. Só use se escolher a visibilidade Privada. Digite os e-mails separados por vírgula, por exemplo: `pessoa1@gmail.com, pessoa2@gmail.com`. Cada e-mail precisa ser de uma conta Google. Essa lista vale para a conta toda, não para um item só.
5. **Notificações por e-mail**: marque também os avisos de "publicado" (published), porque por padrão só chegam os avisos de rejeição e remoção. Assim você sabe quando o link passou a funcionar.

Quer usar um Grupo do Google em vez de digitar e-mails? Também funciona, mas o grupo é adicionado dentro do item, na aba Distribuição, e não nesta tela.

## Parte 3: preparar o pacote antes do .zip

Três ajustes recomendados antes de gerar o .zip:

1. **Voz Lira.** Confirmado: a Lira foi criada por você com o desenho de voz do Phonon, não é clone de uma pessoa real. Então pode ir no pacote. Como foi gerada com o modelo Phonon, ela segue as mesmas condições de uso não comercial do item 2. Se um dia alguém perguntar, a resposta é "voz sintética original, criada para o Videle com o desenho de voz do Phonon".
2. **Licença do modelo Phonon (CC BY-NC 4.0).** Permite distribuir de graça, para uso não comercial, desde que dê o crédito. Então: o Videle precisa continuar gratuito, sem anúncios e sem venda; a descrição da loja deve dar o crédito ao modelo; e os arquivos de licença do `phonon-tts` (LICENSE-MIT, LICENSE-APACHE, THIRD_PARTY_LICENSES.md) devem ir dentro do pacote, como o `THIRD_PARTY.md` já pede.
3. **Versão.** O `manifest.json` está com `"version": "0.4.0"`. Cada novo envio para a loja precisa de um número maior que o anterior. Se fizer a versão BETA separada, acrescente " BETA" ao campo `name` do manifest dela.

O pacote tem cerca de 94 MB por causa do modelo. O limite da loja é 2 GB, então cabe sem problema, mas o download para os testadores leva alguns segundos a mais.

## Parte 4: gerar o .zip

O `manifest.json` precisa ficar na raiz do .zip, e não dentro de uma subpasta "dist". O jeito mais seguro é pelo PowerShell:

1. Pressione Windows+R, digite `powershell` e Enter.
2. Cole este comando e pressione Enter:

```
Compress-Archive -Path "C:\Projetos\Videle-chrome-estencion\videle\dist\*" -DestinationPath "C:\Projetos\Videle-chrome-estencion\videle-0.4.0.zip" -Force
```

3. O arquivo `videle-0.4.0.zip` aparece em `C:\Projetos\Videle-chrome-estencion`.

Alternativa pelo Explorador de Arquivos: entre na pasta `videle\dist`, selecione tudo com Ctrl+A, abra o menu de contexto (tecla Aplicação ou Shift+F10), vá em "Compactar para arquivo ZIP" (no Windows 11) ou "Enviar para" e depois "Pasta compactada". Note que é para selecionar o **conteúdo** da pasta dist, não a pasta dist em si.

## Parte 5: enviar e preencher as abas

1. No painel, ative **Adicionar novo item (Add new item)**.
2. Ative **Escolher arquivo (Choose file)**, selecione o .zip e depois **Enviar (Upload)**. Se o manifest estiver válido, abre a página de edição do item.
3. No menu da esquerda há as abas abaixo. Preencha uma por uma e salve cada uma com **Salvar rascunho (Save draft)**.

### Aba Pacote (Package)

Só mostra os dados do pacote enviado. Aqui aparece o **ID do item**, uma sequência de 32 letras minúsculas. Anote: é ele que forma o link.

### Aba Ficha da loja (Store listing)

1. **Descrição (Description)**: use a descrição longa da Parte 9.
2. **Categoria (Category)**: "Acessibilidade" (Accessibility).
3. **Idioma (Language)**: Português (Brasil).
4. **Ícone da loja (Store icon)**: obrigatório, PNG de 128 por 128 pixels. Pode usar `videle\public\icons\icon128.png`. O Google recomenda que o desenho ocupe 96 por 96 e tenha 16 pixels de margem transparente de cada lado.
5. **Capturas de tela (Screenshots)**: obrigatório pelo menos uma, de 1280 por 800 ou 640 por 400 pixels, até cinco. Sem bordas arredondadas e sem margem. Posso gerar essas capturas para você abrindo a extensão num Chrome automatizado, se quiser.
6. **Bloco promocional pequeno (Small promo tile)**, 440 por 280, e **bloco de destaque (Marquee)**, 1400 por 560: opcionais.
7. **Vídeo do YouTube**: opcional.
8. **Página inicial (Homepage URL)** e **URL de suporte (Support URL)**: opcionais. Um repositório no GitHub ou um e-mail de contato servem.
9. **Conteúdo adulto (Mature content)**: deixe desmarcado.

O resumo curto que aparece na busca vem do campo `description` do `manifest.json`, que tem limite de 132 caracteres. O atual ("Transcrição, audiodescrição e navegação acessível de vídeos.") já serve.

### Aba Privacidade (Privacy practices)

Esta é a aba que mais causa rejeição. Respostas sugeridas:

**Finalidade única (Single purpose):**

> Tornar vídeos acessíveis para pessoas cegas e com baixa visão: o Videle gera transcrição, audiodescrição e um índice navegável do vídeo aberto na aba e lê as descrições em voz alta no painel lateral.

**Justificativa de cada permissão:**

- `sidePanel`: A interface inteira do Videle fica no painel lateral do Chrome, ao lado do vídeo, para o usuário navegar pelo teclado e leitor de tela sem sair da página.
- `storage`: Guarda as preferências do usuário (voz, velocidade, modo de descrição) e mantém na memória do Chrome a sessão em andamento e a chave de API do Gemini que o próprio usuário informa. Sessões e chave só são gravadas no computador se o usuário escolher "Salvar esta sessão" ou "Lembrar a chave". Nada é enviado a servidores do desenvolvedor.
- `scripting`: Injeta, somente depois que o usuário clica em "Conectar ao vídeo" e autoriza o site, um script que encontra o elemento de vídeo da página e permite pausar, tocar e saltar para um trecho a partir do painel.
- `tts`: Usa as vozes de síntese instaladas no sistema para ler as audiodescrições em voz alta.
- `activeTab`: Dá acesso temporário à aba atual quando o usuário abre o Videle pelo ícone, pelo atalho Alt+Shift+V ou pelo menu de contexto, para identificar o vídeo dessa aba.
- `tabCapture`: Só quando o usuário aciona "Capturar enquanto toca", grava o som e a imagem da aba do vídeo para gerar transcrição e audiodescrição de vídeos de plataformas que não oferecem o arquivo. A gravação fica na memória e só é enviada ao Gemini depois do consentimento do usuário.
- `contextMenus`: Adiciona os itens "Conectar o Videle ao vídeo desta página" e "Abrir o Videle" ao menu de contexto, para que usuários de leitor de tela abram o painel pela tecla Aplicação ou Shift+F10.
- **Permissão de host** `https://generativelanguage.googleapis.com/*`: Envia o vídeo escolhido para a API Google Gemini, com a chave do próprio usuário, para gerar transcrição e audiodescrição. Cada envio só acontece depois de um diálogo de consentimento explícito.
- **Permissão de host opcional** `<all_urls>`: Não é concedida na instalação. É pedida site por site, apenas quando o usuário quer conectar o Videle a um vídeo naquele site, porque os vídeos podem estar em qualquer domínio.

**Código remoto (Remote code):** escolha **"Não, não uso código remoto"** (No, I am not using remote code). O motor de voz Phonon em WebAssembly e o modelo vão dentro do pacote; nada é baixado e executado depois.

**Uso de dados (Data usage):** marque os tipos de dado que a extensão manipula. Sugestão conservadora:

- **Informações de autenticação (Authentication information)**: a chave de API do Gemini, mantida na memória do Chrome (gravada no computador só se o usuário escolher lembrar) e enviada só ao Google. O Videle não coleta senhas, cookies ou tokens de sites.
- **Conteúdo de sites (Website content)**: o endereço e o título da página do vídeo, e o vídeo enviado ao Gemini quando o usuário autoriza.

E marque as três declarações obrigatórias: não vender dados a terceiros; não usar dados para fins fora da finalidade única; não usar dados para avaliar crédito ou conceder empréstimos.

**Política de privacidade (Privacy policy URL):** obrigatória, porque o Videle envia conteúdo ao Gemini. Precisa ser um endereço público. Opções simples: um documento do Google Docs publicado na web ("Arquivo › Compartilhar › Publicar na web"), uma página do Google Sites ou um arquivo no GitHub. Há um rascunho na Parte 10. O texto precisa bater com o que foi marcado acima.

### Aba Distribuição (Distribution)

1. **Pagamento**: Gratuito (Free). Obrigatório pela licença do Phonon.
2. **Visibilidade (Visibility)**: escolha uma das três:
   - **Pública (Public)**: aparece na busca para todo mundo.
   - **Não listada (Unlisted)**: não aparece na busca, só instala quem tem o link.
   - **Privada (Private)**: só instalam os testadores confiáveis da Parte 2 e os membros dos Grupos do Google que você adicionar aqui. Ao escolher Privada, marque "Somente testadores confiáveis das configurações atuais do editor" (Only trusted testers from the current publisher settings) ou adicione o e-mail do grupo.
3. **Regiões (Regions)**: deixe "Todas as regiões" (All regions) marcado, ou restrinja ao Brasil durante o teste.

As três visibilidades passam pela mesma revisão e pelas mesmas políticas. Não listada ou privada não pulam a revisão.

### Aba Instruções de teste (Test instructions)

Opcional, mas ajuda o revisor do Google. Sugestão:

> O Videle não exige login. Para testar a análise com IA, é preciso uma chave gratuita da API Gemini (aistudio.google.com), informada em Configurações. Sem chave, é possível testar a voz local Phonon em Configurações › Voz › Testar voz, e a leitura das legendas de um vídeo do YouTube.

## Parte 6: enviar para revisão

1. Ative **Enviar para revisão (Submit for review)**.
2. Abre um diálogo de confirmação. Há uma caixa de seleção para publicar automaticamente depois da aprovação. Se quiser escolher o momento, desmarque. Depois da aprovação você tem 30 dias para publicar; depois disso o envio volta a ser rascunho.
3. Confirme.

O tempo de revisão varia. Costuma ser de alguns dias, e pode demorar mais para extensões com permissões amplas como `<all_urls>` ou pacotes grandes. O e-mail de aviso chega na conta de desenvolvedor.

## Parte 7: pegar o link

Depois de aprovado e publicado, o link da extensão é:

```
https://chromewebstore.google.com/detail/ID-DO-ITEM
```

Troque `ID-DO-ITEM` pelo ID de 32 letras da aba Pacote. O link também aparece no painel, na linha do item, como um link para a página da loja.

- Não listada: qualquer pessoa com o link instala.
- Privada: o link abre para todos, mas só instala quem estiver com o Chrome conectado a uma conta cadastrada. Os outros veem uma mensagem de que o item não está disponível.

## Parte 8: tornar pública depois do teste

1. Abra o item no painel, aba Distribuição.
2. Mude a visibilidade para **Pública**.
3. Se houve correções, gere um novo .zip com número de versão maior e envie na aba Pacote.
4. Ative **Enviar para revisão** de novo.

O ID e o link continuam os mesmos.

## Parte 9: textos da ficha da loja

### Resumo curto (até 132 caracteres, vai no manifest)

> Transcrição, audiodescrição e navegação acessível de vídeos, com voz local em português.

(Tem 88 caracteres. O resumo atual do manifest também serve.)

### Descrição longa

> O Videle torna vídeos acessíveis para pessoas cegas e com baixa visão, direto no Chrome.
>
> Abra um vídeo, pressione Alt+Shift+V (ou use "Abrir o Videle" no menu de contexto) e o painel lateral mostra:
>
> • Transcrição do que é falado, com ou sem marcação de tempo.
> • Audiodescrição do que aparece na tela, lida em voz alta no momento certo. O vídeo pausa, a descrição é lida e o vídeo continua.
> • Índice de capítulos: escolha um item e o vídeo salta para aquele trecho.
> • Chat para perguntar sobre o vídeo, com respostas que indicam o momento citado.
> • Exportação em TXT, Markdown, WebVTT, JSON e HTML acessível.
>
> Feito para leitor de tela: toda a interface funciona pelo teclado, o foco nunca muda sozinho e os avisos de progresso são moderados. [Só escreva "testada com NVDA" depois que o roteiro de `docs/ACCESSIBILITY.md` for executado.]
>
> Para estudar: o botão ou o atalho Alt+Shift+S sincroniza a audiodescrição com o ponto do vídeo, e "Pausar e perguntar" pausa a aula para tirar dúvidas sobre aquele trecho, com explicações, exemplos e resumos. O vídeo só volta quando você pede.
>
> Vozes: use as vozes do sistema, a voz do Gemini ou as vozes locais Phonon em português (Isadora, Rafaela, Kauã e Lira, uma voz original criada para o Videle), que rodam no seu computador sem enviar nada para a internet.
>
> Privacidade: o Videle não tem servidor nem coleta dados. A análise usa a API Google Gemini com a sua própria chave, e nada é enviado sem a sua autorização explícita a cada vez. Por padrão, a chave vale só até fechar o Chrome; lembrá-la é opcional. As sessões são temporárias, a menos que você escolha salvar.
>
> Requisitos: Chrome 120 ou mais recente no computador. Para transcrição e audiodescrição com IA, uma chave gratuita da API Gemini (aistudio.google.com).
>
> Créditos e licenças: código do Videle sob licença GPL-3.0. Voz local com o runtime phonon-tts da Gradium (MIT/Apache-2.0) e o modelo Phonon 40m português da Gradium, licenciado sob CC BY-NC 4.0, somente para uso não comercial. O Videle é gratuito e não tem fins comerciais.

Se for a versão de teste separada, acrescente no início: "Esta é a versão BETA do Videle, para testes. A versão estável é [link]."

## Parte 10: rascunho da política de privacidade

Este é um ponto de partida, não um texto revisado por advogado. A documentação do projeto (`PRIVACY-SECURITY.md`) já pede uma revisão jurídica pela LGPD antes de publicar.

> **Política de privacidade do Videle**
>
> Última atualização: [data].
>
> O Videle é uma extensão gratuita para o Google Chrome que gera transcrição e audiodescrição de vídeos. O Videle não tem servidor próprio e o desenvolvedor não recebe, não armazena e não vende nenhum dado dos usuários.
>
> **Dados guardados no seu computador.** As preferências de voz e acessibilidade ficam no armazenamento local do Chrome. A sessão em andamento (transcrição, audiodescrição, índice e conversa) e a chave da API Gemini ficam só na memória do Chrome e somem ao fechar o navegador, a menos que você escolha "Salvar esta sessão" ou "Lembrar a chave neste navegador"; nesse caso ficam no armazenamento local até você apagar. A chave lembrada não fica num cofre criptográfico. Você pode apagar sessões salvas, a chave, as preferências ou tudo em Configurações, ou removendo a extensão.
>
> **Credenciais de sites.** O Videle não pede, não lê e não guarda senhas, cookies ou tokens de login de nenhum site de vídeo.
>
> **Dados enviados ao Google Gemini.** Quando você pede uma análise, uma pergunta no chat ou a voz do Gemini, o Videle mostra o que será enviado e só envia depois que você autoriza. Podem ser enviados: o endereço de um vídeo público do YouTube, um arquivo de vídeo que você escolheu, sua pergunta e trechos da transcrição, ou o texto a ser falado. Esses dados vão diretamente do seu navegador para a API Google Gemini, usando a sua chave, e são tratados pela política de privacidade do Google (policies.google.com/privacy) e pelos termos da API Gemini. Um arquivo enviado pela File API é apagado do Google pelo Videle ao final da análise; o que o Google já recebeu segue a política dele, e apagar dados no Videle não apaga cópias no provedor.
>
> **Voz local.** A voz Phonon e as vozes do sistema funcionam no seu computador e não enviam nada pela internet.
>
> **Acesso a sites.** O Videle só acessa a página de um site depois que você pede para conectar ao vídeo e autoriza aquele site.
>
> **Contato.** [seu e-mail de contato].

## Parte 11: convite para os testadores

Troque o que está entre colchetes antes de mandar.

> Assunto: Convite para testar o Videle
>
> Oi, [nome]!
>
> Estou desenvolvendo o Videle, uma extensão para o Chrome que faz transcrição e audiodescrição de vídeos, pensada para pessoas cegas e com baixa visão. Queria muito sua ajuda para testar antes do lançamento.
>
> Link para instalar: [LINK DA CHROME WEB STORE]
>
> Como instalar:
> 1. Use o Google Chrome no computador (Windows, Mac ou Linux). Não funciona no celular.
> 2. [Só se for privada:] Confira se o Chrome está conectado à conta [e-mail que você cadastrou]. Com outra conta, a loja não deixa instalar.
> 3. Abra o link e ative o botão "Usar no Chrome". Depois confirme em "Adicionar extensão". O download tem cerca de 94 MB, então pode levar alguns segundos.
> 4. Abra um vídeo do YouTube e pressione Alt+Shift+V para abrir o painel do Videle. Também dá para abrir pelo menu de contexto da página, no item "Abrir o Videle".
>
> Para usar a transcrição e a audiodescrição com IA, você precisa de uma chave gratuita da API Gemini. Crie em aistudio.google.com, na opção "Get API key", e cole em Configurações dentro do Videle. Por padrão a chave vale só até fechar o Chrome. Sem a chave, dá para testar a voz local e a leitura das legendas do YouTube.
>
> O que eu gostaria de saber:
> • Conseguiu instalar e abrir o painel?
> • A transcrição e a audiodescrição fizeram sentido? Algo errado ou faltando?
> • A voz ficou boa? Qual voz você usou?
> • Se você usa leitor de tela: qual (NVDA, JAWS, VoiceOver), e se algo ficou confuso ou sem rótulo.
> • Qualquer erro, com o endereço do vídeo, se possível.
>
> Pode me responder por aqui mesmo. Agradeço muito a sua ajuda!
>
> [seu nome]

## Fontes

- Registro da conta: https://developer.chrome.com/docs/webstore/register
- Configuração da conta e testadores confiáveis: https://developer.chrome.com/docs/webstore/set-up-account
- Publicar (envio, abas, revisão, publicação adiada, limite de 2 GB): https://developer.chrome.com/docs/webstore/publish
- Distribuição e visibilidade: https://developer.chrome.com/docs/webstore/cws-dashboard-distribution
- Ficha da loja: https://developer.chrome.com/docs/webstore/cws-dashboard-listing
- Imagens: https://developer.chrome.com/docs/webstore/images
- Privacidade: https://developer.chrome.com/docs/webstore/cws-dashboard-privacy
- Comerciante e não comerciante: https://developer.chrome.com/docs/webstore/trader-disclosure
