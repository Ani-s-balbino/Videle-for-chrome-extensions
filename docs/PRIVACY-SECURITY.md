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

## Inventário de dados

| Dado | Origem | Finalidade | Onde fica | Quem acessa | Destinatário externo | Retenção | Como apagar |
|---|---|---|---|---|---|---|---|
| URL e título da página com vídeo | Aba conectada | Identificar o vídeo | Memória do painel; sessão | Painel | Gemini, só a URL do YouTube e só após consentimento | Sessão | Apagar sessão |
| Arquivo de vídeo escolhido | Usuário | Análise | Memória (não persistido) | Painel | Gemini, após consentimento | Não guardado pelo Videle | — |
| Transcrição, descrições, índice | Gemini / legendas | Leitura, voz, exportação | `chrome.storage.session` (ou `local` se "Manter sessão") | Painel | Gemini (chat), após consentimento | Até fechar o navegador ou apagar | Apagar sessão |
| Perguntas e respostas do chat | Usuário / Gemini | Chat | Sessão | Painel | Gemini, após consentimento | Igual à sessão | Limpar conversa / sessão |
| Chave Gemini | Usuário | Autenticar chamadas | `chrome.storage.local` (chave separada) | Painel | Google (cabeçalho) | Até remover | Remover chave |
| Preferências | Usuário | Configuração | `chrome.storage.local` | Painel | Nenhum | Até apagar | Apagar todos os dados |
| Modelo Phonon pt e vozes incluídos | Pacote da extensão | Voz local | Arquivos da própria extensão (só leitura) | Painel | Nenhum | Enquanto a extensão estiver instalada | Desinstalar a extensão |
| Referência à pasta do modelo e ao arquivo de voz Phonon (opção avançada) | Usuário | Voz local | IndexedDB (handle, sem cópia, sem caminho absoluto) | Painel | Nenhum | Até "Esquecer" | Esquecer arquivos escolhidos |
| Áudio sintetizado | Motor de voz | Reprodução | Memória (cache Gemini TTS por sessão) | Painel | Gemini TTS recebe o texto, após consentimento | Sessão do painel | Apagar sessão / fechar painel |

O Videle não tem servidor, telemetria nem logs remotos.

## Consentimento

Diálogo antes de cada finalidade: análise (a cada envio), chat (uma vez por sessão do painel), Gemini TTS (uma vez por
sessão do painel). Recusar não impede funções locais (legendas da página, vozes do sistema, Phonon).

## Riscos tratados no código

| Risco | Controle |
|---|---|
| R-01 envio sem consentimento | Funções de provedor exigem `ConsentToken`; teste de UI confirma zero requisições após recusar. |
| R-02 chave exposta | Aviso explícito; chave em cabeçalho, nunca na URL; nunca em logs, exportações ou sessão. |
| R-04 XSS | Conteúdo do modelo e da página só via `textContent`; exportação HTML/VTT/MD escapada (testes). |
| R-05 permissões | Host por domínio sob demanda; apenas `generativelanguage.googleapis.com` fixo. |
| R-06 host local | Não existe: Phonon roda em WASM dentro da extensão (D-001). |
| R-07 prompt injection | Instrução trata o vídeo como dado; saída validada por schema; respostas nunca executam ações. |
| R-10 fala desatualizada | `generation` + `AbortController`; testes de corrida no `scheduler`. |
| R-11 licenças | Código GPL-3.0 separado do modelo e das vozes CC BY-NC 4.0 (seção "Finalidade e licenças"); pesos fora do git; `THIRD_PARTY.md`. |
| Menu de contexto (`contextMenus`) | Só cria o item "Abrir o Videle"; não lê o conteúdo da página (D-009). |
| Mensagens entre páginas | Content script aceita só porta do próprio ID da extensão e comandos validados. |

## Reporte de vulnerabilidades

Abrir issue privada / contato do mantenedor (a definir antes da publicação).

## Antes de publicar

Revisão jurídica da política de privacidade e termos (LGPD), decisão sobre BYOK vs backend (spec §26.1, §32).
Manter o item gratuito e o crédito ao modelo Phonon (ver "Finalidade e licenças" e `docs/PUBLICAR-CHROME-WEB-STORE.md`).
