# Privacidade e segurança (rascunho técnico — não é texto jurídico)

## Inventário de dados

| Dado | Origem | Finalidade | Onde fica | Quem acessa | Destinatário externo | Retenção | Como apagar |
|---|---|---|---|---|---|---|---|
| URL e título da página com vídeo | Aba conectada | Identificar o vídeo | Memória do painel; sessão | Painel | Gemini, só a URL do YouTube e só após consentimento | Sessão | Apagar sessão |
| Arquivo de vídeo escolhido | Usuário | Análise | Memória (não persistido) | Painel | Gemini, após consentimento | Não guardado pelo Videle | — |
| Transcrição, descrições, índice | Gemini / legendas | Leitura, voz, exportação | `chrome.storage.session` (ou `local` se "Manter sessão") | Painel | Gemini (chat), após consentimento | Até fechar o navegador ou apagar | Apagar sessão |
| Perguntas e respostas do chat | Usuário / Gemini | Chat | Sessão | Painel | Gemini, após consentimento | Igual à sessão | Limpar conversa / sessão |
| Chave Gemini | Usuário | Autenticar chamadas | `chrome.storage.local` (chave separada) | Painel | Google (cabeçalho) | Até remover | Remover chave |
| Preferências | Usuário | Configuração | `chrome.storage.local` | Painel | Nenhum | Até apagar | Apagar todos os dados |
| Referência à pasta do modelo e ao arquivo de voz Phonon | Usuário | Voz local | IndexedDB (handle, sem cópia, sem caminho absoluto) | Painel | Nenhum | Até "Esquecer" | Esquecer configuração do Phonon |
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
| R-11 licenças | Modelo e voz não são distribuídos; `THIRD_PARTY.md`. |
| Mensagens entre páginas | Content script aceita só porta do próprio ID da extensão e comandos validados. |

## Reporte de vulnerabilidades

Abrir issue privada / contato do mantenedor (a definir antes da publicação).

## Antes de publicar

Revisão jurídica da política de privacidade e termos (LGPD), confirmação das licenças, decisão sobre BYOK vs backend
(spec §26.1, §32).
