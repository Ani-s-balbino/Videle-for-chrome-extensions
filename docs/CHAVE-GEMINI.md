# Como criar a chave do Gemini para usar no Videle

A transcrição, a audiodescrição, o chat e a voz Gemini do Videle usam a API Gemini, do Google. Para isso o Videle
precisa de uma **chave de API**: um código que identifica você para o Google. A chave é sua; o Videle não tem
servidor próprio e manda os pedidos direto do seu Chrome para o Google.

Sem chave, ainda dá para testar a voz local Phonon (Configurações › Voz › Testar voz) e ler as legendas de vídeos do
YouTube.

> Conferido na documentação do Google em 16/12/2026 ([Using Gemini API keys](https://ai.google.dev/gemini-api/docs/api-key)).
> O Google muda as telas do AI Studio com frequência e a maior parte delas está em inglês. Se um nome de botão não
> bater, procure pelo nome em inglês que está entre aspas abaixo.

## O que você precisa

- Uma conta Google (a mesma do Gmail serve). Contas de escola ou empresa podem ter o AI Studio bloqueado pelo
  administrador; nesse caso, use uma conta pessoal.
- Para o nível gratuito o Videle não exige faturamento (billing). Se o Google pedir um cartão, leia a tela com
  atenção antes de confirmar.

## Passo a passo

1. No Chrome, abra o endereço **https://aistudio.google.com/apikey** e entre com a sua conta Google.
2. Na primeira vez, o Google AI Studio mostra os **Termos de Serviço**. Leia, marque a caixa de aceite e confirme.
   Para quem nunca usou o Google Cloud, o AI Studio cria sozinho um **projeto padrão** e, em muitos casos, já uma
   chave.
3. Na página **API Keys** (chaves de API), procure o botão **"Create API key"** (criar chave de API) e ative.
   - Se aparecer uma lista de projetos, escolha o projeto padrão (ou qualquer projeto seu) e confirme.
   - Se você já usava o Google Cloud antes, o AI Studio não cria projeto padrão: vá em **"Projects"** (projetos),
     use **"Import projects"** (importar projetos), escolha o projeto, confirme com **"Import"** e volte para
     **API Keys** para criar a chave.
   - Se o botão estiver indisponível com a mensagem "You do not have permission to create a key in this project",
     a conta não tem permissão naquele projeto (acontece em contas de escola ou empresa). Use uma conta pessoal ou
     peça permissão de Editor a quem administra o projeto.
4. A chave aparece numa linha da tabela, com um botão para **copiar** (em inglês, "Copy" ou um ícone de copiar).
   Copie. Ela é um texto longo de letras, números e sinais. As chaves novas (desde maio de 2026) começam com
   **AQ.** (A, Q e ponto); as antigas começam com **AIza**. O Videle aceita os dois formatos.
5. Abra o Videle (Alt+Shift+V), vá ao título **Configurações** (no NVDA, tecla 2 ou H), ative o botão para
   expandir e depois **Chave do Gemini**. Cole a chave no campo **Chave da API** e ative **Usar esta chave**.
   O Videle testa a chave na hora e anuncia "Funcionou" ou o motivo da recusa. O botão **Testar chave** repete o
   teste quando quiser (ele envia só a chave ao Google, nenhum vídeo).
   - Por padrão a chave vale só até fechar o Chrome e não é gravada no disco.
   - Para não colar de novo toda vez, marque **Lembrar a chave neste navegador** antes de usar a chave. Ela fica
     gravada neste computador, então só faça isso num computador que só você usa.

### Dicas com NVDA

- A tabela de chaves do AI Studio pode ser lida com a navegação de tabela do NVDA (Ctrl+Alt+setas). O botão de
  copiar costuma ficar na mesma linha da chave.
- Se o botão de copiar não for anunciado, a tecla B (próximo botão) no modo de navegação ajuda a encontrá-lo.
- Depois de colar no Videle, não é preciso ler a chave em voz alta: o campo é de senha e o Videle confirma por voz
  quando a chave foi aceita.

## Recomendado: limitar a chave à API Gemini

Assim, se a chave vazar, ela só serve para o Gemini.

1. Na página **API Keys** do AI Studio, ao lado da chave, há o rótulo **"Unrestricted"** (sem restrição).
2. Passe o mouse ou o foco nele e ative **"Add restrictions"** (adicionar restrições).
3. Escolha **"Restrict to Gemini API only"** (restringir à API Gemini) e confirme em **"Restrict key"**.

## Cuidados com a chave

- Trate a chave como uma senha. Não mande por e-mail, chat ou print, e não coloque em documentos públicos.
- Se achar que ela vazou: crie uma chave nova no AI Studio, troque no Videle (Configurações › **Remover chave** e
  depois cole a nova) e só então desative ou apague a antiga no AI Studio.
- No Videle, **Remover chave** apaga a chave do navegador na hora. **Apagar todos os dados do Videle** também apaga a chave.

## Nível gratuito, limites e privacidade

- O nível gratuito tem limite de pedidos por minuto e por dia. Se o Videle avisar que o limite foi atingido, espere
  alguns minutos ou tente no dia seguinte. Os limites valem por projeto e aparecem no AI Studio.
- Segundo a [página de preços do Google](https://ai.google.dev/gemini-api/docs/pricing), no nível gratuito o
  conteúdo enviado **pode ser usado para melhorar os produtos do Google**; no nível pago, não. Isso inclui os
  vídeos, áudios e perguntas que o Videle envia para análise. Não use o nível gratuito com vídeos privados ou
  sigilosos.
- Para sair do nível gratuito é preciso ativar o faturamento (billing) no projeto, no próprio AI Studio. O Videle
  não exige isso.

## Quando a chave não funciona

| O que o Videle diz | O que fazer |
| --- | --- |
| "Isso não parece uma chave do Gemini" | Copie de novo pelo botão de copiar do AI Studio. Espaços e quebras de linha são tirados sozinhos; a chave precisa ter só letras, números, ponto, hífen e sublinhado. (Até a versão 0.4.3 o Videle recusava por engano as chaves novas que começam com AQ.; corrigido na 0.4.4.) |
| "A chave do Gemini foi recusada" | Confira se a chave não foi apagada ou desativada no AI Studio; crie outra se preciso. |
| "A chave não tem permissão para este modelo ou recurso" ou "O modelo configurado pode não existir" | O projeto da chave pode estar sem acesso ao modelo escolhido. Em Configurações, troque o modelo de análise, ou crie a chave em outro projeto. |
| "O Google recusou o tipo desta chave (ACCESS_TOKEN_TYPE_UNSUPPORTED)" | Acontece com algumas chaves "AQ.". No AI Studio, em Get API key, confira se a chave está ligada a um projeto e não está restrita a outra API; se continuar, apague e crie outra chave dentro desse projeto. Use **Testar chave** depois. |
| "O Gemini respondeu com erro do servidor (indisponível ou sobrecarregado)" | O Videle já tenta de novo duas vezes. Espere alguns minutos ou troque o modelo de análise em Configurações › Modelos. Se acontecer sempre, use **Copiar diagnóstico da página** e mande o texto (ele traz o código do erro, nunca a chave). |
| "Limite de uso ou cota do Gemini atingido" | Espere alguns minutos (limite por minuto) ou até o dia seguinte (limite diário). |
