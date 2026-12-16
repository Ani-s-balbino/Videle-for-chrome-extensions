# Privacidade e segurança (rascunho técnico — não é texto jurídico)

## Finalidade e licenças

O Videle é um projeto **pessoal, gratuito e sem fins lucrativos**: não tem venda, assinatura, anúncios, servidor
próprio nem coleta de dados pelo desenvolvedor. Cada parte mantém a sua licença, e elas não se misturam:

| Parte | Licença | O que isso significa |
|---|---|---|
| Código do Videle (este repositório) | **GPL-3.0** (`LICENSE`) | Qualquer pessoa pode usar, estudar, modificar e redistribuir; versões modificadas distribuídas também precisam ser GPL-3.0 e trazer o código-fonte. |
| Runtime `phonon-tts` (Gradium) | MIT ou Apache-2.0 | Compatível com a GPL-3.0; os textos das licenças vão no pacote. |
| Modelo Phonon 40m pt e vozes Isadora, Rafaela e Kaua (Gradium) | **CC BY-NC 4.0** | **Não são GPL.** Podem ser redistribuídos de graça, só para uso não comercial e com crédito à Gradium. |
| Voz Lira | Voz sintética original criada por Ani com o desenho de voz do Phonon | Gerada com o modelo Phonon, segue as mesmas condições não comerciais (CC BY-NC 4.0). Não é clone de pessoa real. |

Consequências práticas, para não haver conflito:
- A GPL-3.0 vale para o código; ela **não** relicencia os pesos do modelo nem as vozes. Quem usar o código do Videle
  num projeto comercial precisa tirar o modelo e as vozes do pacote (ou obter outra licença da Gradium).
- O pacote do Videle com o modelo incluído deve continuar **gratuito**, sem anúncios e sem venda, e sempre com o crédito
  ao modelo (README, `THIRD_PARTY.md`, descrição da loja).
- Os arquivos do modelo e das vozes ficam fora do git (`.gitignore`); o repositório público contém só código GPL-3.0.

## Inventário de dados (conferido com o código em 16/12/2026)

| Dado | Origem | Finalidade | Onde fica | Destinatário externo | Retenção | Como apagar |
|---|---|---|---|---|---|---|
| URL e título da página | Aba conectada | Identificar o vídeo | Memória do painel; sessão | Só a URL pública do YouTube vai ao Gemini, após consentimento de análise | Sessão | Encerrar sessão |
| Arquivo de vídeo escolhido | Pessoa usuária | Análise | Memória do painel (não gravado) | Gemini: inline até 20 MB ou File API acima disso, após consentimento | O Videle não guarda; o upload da File API é apagado do Google ao final (D-012), senão expira em ~48 h | Automático |
| Arquivo do player (fonte da página) | Servidor do vídeo, com a permissão do domínio dada pela pessoa | Análise | Memória do painel (não gravado) | Gemini, após consentimento; igual ao arquivo local | O Videle não guarda; upload apagado ao final (D-012) | Automático |
| Gravação da aba ("Capturar enquanto toca") | Imagem (640 px) e som da aba enquanto o vídeo toca, inclusive o resto da página visível | Análise | Memória do painel (não gravado) | Gemini pela File API, após consentimento que avisa que a aba inteira foi gravada | Descartada ao enviar, descartar ou perder a conexão; upload apagado ao final (D-012) | Descartar captura / automático |
| Transcrição, descrições, sons, índice | Gemini ou legendas da página | Leitura, voz, exportação | `chrome.storage.session` (memória do Chrome) | Nenhum por si; partes vão no contexto do chat | Até encerrar a sessão ou fechar o navegador | Encerrar e apagar a sessão atual |
| Sessão salva | Ação "Salvar esta sessão" | Reabrir depois | `chrome.storage.local` (disco) | Nenhum | Até a pessoa apagar | Apagar a sessão salva / todas / Apagar tudo |
| Perguntas e respostas do chat | Pessoa / Gemini | Chat | Na sessão | Gemini recebe a pergunta e o contexto: a sessão (título, capítulos e linha do tempo, até 200 mil caracteres) ou, em "Pausar e perguntar", só o trecho escolhido (padrão 1 min antes e depois), após consentimento que mostra qual dos dois | Igual à sessão | Limpar conversa / encerrar sessão |
| Texto das descrições faladas | Sessão | Voz Gemini TTS | — | Gemini TTS, após consentimento próprio | Áudio em cache só na memória do painel | Fechar o painel / encerrar sessão |
| Chave Gemini | Pessoa usuária | Autenticar chamadas | `chrome.storage.session` por padrão; `chrome.storage.local` só com "Lembrar" (D-011) | Google, no cabeçalho `x-goog-api-key` | Até fechar o Chrome; ou até remover, se lembrada | Remover chave |
| Preferências (voz, velocidade, modelos, visualização) | Pessoa usuária | Configuração | `chrome.storage.local` | Nenhum | Até redefinir ou apagar | Redefinir preferências / Apagar tudo |
| Modelo Phonon e vozes incluídos | Pacote | Voz local | Arquivos da extensão (só leitura) | Nenhum | Enquanto instalada | Desinstalar |
| Referência a arquivos Phonon escolhidos (opção avançada) | Pessoa usuária | Voz local | IndexedDB (handle; sem cópia, sem caminho absoluto) | Nenhum | Até esquecer | Esquecer arquivos escolhidos / Apagar tudo |

O Videle não tem servidor, telemetria, analytics nem logs remotos, e não registra a chave, URLs privadas, transcrições
ou áudio no console. **Apagar no Videle não apaga o que já foi enviado ao Google**: isso segue os termos e a política
do Gemini (no nível gratuito, o Google pode usar o conteúdo para melhorar produtos).

## Credenciais

- A chave Gemini é a única credencial que o Videle usa. Por padrão vale só até fechar o Chrome; lembrá-la é opcional,
  com o aviso: "Se você escolher lembrar, a chave fica gravada neste navegador. Esse armazenamento não é um cofre
  criptográfico e não elimina o risco de acesso por software malicioso ou por alguém com acesso ao seu perfil do Chrome."
- O Videle **não pede, não lê e não guarda** senhas, cookies ou tokens do YouTube, Instagram, TikTok ou de plataformas
  acadêmicas. Estar logado no site permite que a página carregue o vídeo, mas não dá ao Videle acesso à mídia.

## Consentimento

Diálogo antes de cada finalidade, com o que será enviado, para quem, finalidade e retenção: análise (a cada envio),
chat (uma vez por sessão do painel), Gemini TTS (uma vez por sessão do painel). Nada pré-marcado; `Esc` recusa.
Recusar não impede funções locais (legendas da página, vozes do sistema, Phonon). Feedback por trecho, quando existir,
ficará local por padrão; compartilhar será uma ação separada com consentimento próprio (auditoria §6).

## Riscos tratados no código

| Risco | Controle |
|---|---|
| R-01 envio sem consentimento | Funções de provedor exigem `ConsentToken`; teste de UI confirma zero requisições após recusar. |
| R-02 chave exposta | Memória por padrão; disco só com "Lembrar" e aviso; cabeçalho, nunca URL; nunca em logs, exportações ou sessão. |
| R-04 XSS | Conteúdo do modelo e da página só via `textContent`; exportação HTML/VTT/MD escapada (testes). |
| R-05 permissões | Host por domínio sob demanda; apenas `generativelanguage.googleapis.com` fixo. |
| R-06 host local | Não existe: Phonon roda em WASM dentro da extensão (D-001). |
| R-07 prompt injection | Instrução trata o vídeo como dado; saída validada por schema; respostas nunca executam ações. |
| R-10 fala desatualizada | `generation` + `AbortController`; testes de corrida no `scheduler`. |
| R-11 licenças | Código GPL-3.0 separado do modelo e das vozes CC BY-NC 4.0 (seção "Finalidade e licenças"); pesos fora do git; `THIRD_PARTY.md`. |
| Menu de contexto (`contextMenus`) | Cria os itens "Conectar o Videle ao vídeo desta página" e "Abrir o Videle"; não lê o conteúdo da página (D-009). |
| Endereço das abas onde a pessoa abriu o Videle | Guardado em `chrome.storage.session` (memória) para o painel saber qual aba conectar; sai ao fechar a aba ou o Chrome; nunca enviado (D-015). |
| Mensagens entre páginas | Content script aceita só porta do próprio ID da extensão e comandos validados. |

## Reporte de vulnerabilidades e suporte

**A definir por Ani antes da publicação** (AUD-020): um e-mail de suporte e um canal privado para vulnerabilidades,
publicados no README, na loja e na política de privacidade.

## Antes de publicar

Revisão jurídica da política de privacidade e termos (LGPD); publicar a política em uma URL acessível; conferir as
respostas da loja com esta página (BYOK sem backend: D-004).
Manter o item gratuito e o crédito ao modelo Phonon (ver "Finalidade e licenças" e `docs/PUBLICAR-CHROME-WEB-STORE.md`).
