# Segurança

O Videlê para Chrome é uma extensão que transcreve e audiodescreve vídeos, com narração local e uso opcional do Gemini. Uma extensão roda dentro do navegador, com acesso às páginas que a pessoa visita, e pode lidar com chaves de API. Esta revisão foi feita em 19/12/2026, lendo o código do repositório. Não houve auditoria de segurança independente nem teste de intrusão.

Há também uma descrição mais ampla de dados, retenção e consentimento em [`docs/PRIVACY-SECURITY.md`](docs/PRIVACY-SECURITY.md).

## Como a extensão funciona

- **Permissões fixas** (`manifest.json`, Manifest V3): `sidePanel`, `storage`, `scripting`, `tts`, `activeTab`, `contextMenus` e `tabCapture`.
- **Acesso a sites:** o único domínio com acesso permanente é `https://generativelanguage.googleapis.com/*`, da API do Gemini. O acesso a outros sites (`<all_urls>`) é opcional e pedido ao Chrome quando a pessoa inicia uma ação que precisa dele.
- **Chave do Gemini:** por padrão fica só em `chrome.storage.session`, na memória do Chrome, e some ao fechar o navegador. Só vai para `chrome.storage.local` se a pessoa marcar essa opção. A chave é enviada no cabeçalho `x-goog-api-key`, não na URL.
- **Sessão atual:** fica em `chrome.storage.session` e não é gravada em disco. Sessões só são salvas por escolha da pessoa.
- **Código na página:** não encontrei uso de `innerHTML`, `eval` nem `document.write` no código-fonte. A política de segurança de conteúdo das páginas da extensão é `script-src 'self' 'wasm-unsafe-eval'; object-src 'self'`.
- **Dependências:** o `npm audit` sobre o `package-lock.json` em 19/12/2026 não apontou vulnerabilidades.

## Limitações conhecidas

- O conteúdo enviado ao Gemini (áudio, vídeo, trechos ou texto) sai do computador para o Google. O painel pede consentimento antes, mas depois do envio o tratamento segue as regras do serviço.
- `chrome.storage.local` não é um cofre. Quem lembra a chave no navegador a deixa legível para quem tiver acesso ao perfil do Chrome e ao computador.
- Páginas e vídeos são tratados como dados não confiáveis, mas respostas de IA podem conter erros ou texto inesperado.
- O modelo e as vozes do Phonon têm licenças próprias; consulte `THIRD_PARTY.md`.
- Não executei a extensão nesta revisão. A versão ainda não foi publicada na Chrome Web Store.

## O que reportar

- Permissão da extensão maior do que a necessária, ou acesso a páginas além das que a função exige.
- Envio de conteúdo de páginas, vídeos, transcrições ou chaves de API a terceiros sem aviso e sem consentimento.
- Armazenamento da chave de API diferente do descrito acima.
- Injeção de script, XSS ou execução de código vindo de página ou de resposta externa.
- Dependência com vulnerabilidade conhecida.
- Credencial, token ou dado pessoal publicado por engano.

## Como reportar

1. Use a opção **Security**, depois **Report a vulnerability**, nesta página do repositório. Ela mantém o relato privado entre você e a mantenedora.
2. Descreva o que acontece, como reproduzir, a versão ou o commit afetado e o impacto que você imagina. Não coloque credenciais, tokens nem dados pessoais de terceiros no relato.
3. Não abra uma issue pública com detalhes que permitam explorar o problema.

## O que esperar

Os relatos são analisados pela mantenedora, que mantém este projeto sozinha e sem prazo contratual. Se o relato envolver uma credencial ou token exposto, revogue-o você mesma antes de qualquer outra providência: remover o arquivo do histórico não desfaz a exposição.

## Versões com suporte

Apenas a versão mais recente, no branch principal, recebe correções.
