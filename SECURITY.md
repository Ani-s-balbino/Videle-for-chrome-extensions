# Segurança

O Videlê para Chrome é uma extensão que transcreve e audiodescreve vídeos, com narração local e uso opcional do Gemini. Uma extensão roda dentro do navegador, com acesso às páginas que a pessoa visita, e pode lidar com chaves de API. Esta revisão foi feita em 19/12/2026, lendo o código do repositório (versão 0.4.11) e rodando `npm audit`. Não houve auditoria de segurança independente nem teste de intrusão.

Há também uma descrição mais ampla de dados, retenção e consentimento em [`docs/PRIVACY-SECURITY.md`](docs/PRIVACY-SECURITY.md).

## Como a extensão funciona

- **Permissões fixas** (`manifest.json`, Manifest V3): `sidePanel`, `storage`, `scripting`, `tts`, `activeTab`, `contextMenus` e `tabCapture`.
- **Acesso a sites:** o único domínio com acesso permanente é `https://generativelanguage.googleapis.com/*`, da API do Gemini. O manifest declara `<all_urls>` como permissão opcional, e o código pede ao Chrome só a origem do site em questão (por exemplo `https://exemplo.com/*`), no momento em que a pessoa aciona uma função que precisa dela. A pessoa pode negar no aviso do Chrome.
- **Sem script permanente nas páginas:** o manifest não declara `content_scripts`. O `video-bridge.js` é injetado com `chrome.scripting.executeScript` na aba que a pessoa conectou ao Videlê. Também não há `web_accessible_resources` nem `externally_connectable`, então páginas da web e outras extensões não conseguem enviar mensagens à extensão. As conexões internas conferem que o remetente é a própria extensão.
- **Chave do Gemini:** por padrão fica só em `chrome.storage.session`, na memória do Chrome, e some ao fechar o navegador. Só vai para `chrome.storage.local` se a pessoa marcar essa opção. A chave é enviada no cabeçalho `x-goog-api-key` em todas as chamadas, nunca na URL.
- **Sessão atual:** fica em `chrome.storage.session` e não é gravada em disco. Sessões só são salvas por escolha da pessoa.
- **Modelo de voz local:** o modelo e as vozes do Phonon vêm dentro do pacote da extensão e são lidos com `chrome.runtime.getURL`. A extensão não baixa modelo da internet ao rodar.
- **Código na página:** não encontrei uso de `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `eval`, `new Function` nem `document.write` no código-fonte. A política de segurança de conteúdo das páginas da extensão é `script-src 'self' 'wasm-unsafe-eval'; object-src 'self'`. O `'wasm-unsafe-eval'` existe para o runtime de voz em WebAssembly.
- **Dependências:** o `npm audit` sobre o `package-lock.json` em 19/12/2026 não apontou vulnerabilidades (2 dependências de produção e 97 no total). A base OSV também não lista avisos para o `phonon-tts` 0.9.0, a versão em uso, nem para a 0.10.0, a mais recente na época. O `npm audit` não examina o conteúdo dos arquivos `.wasm` nem dos modelos.

## Limitações conhecidas

- O conteúdo enviado ao Gemini (áudio, vídeo, trechos ou texto) sai do computador para o Google. O painel pede consentimento antes, mas depois do envio o tratamento segue as regras do serviço. Os arquivos enviados pela File API são apagados ao final da análise; se a exclusão falhar, o arquivo expira sozinho em cerca de 48 horas, segundo `docs/PRIVACY-SECURITY.md`.
- **Download do arquivo do player.** Para analisar o vídeo de uma página, o Videlê pode baixar o arquivo que o player usa, com `credentials: 'include'`: o Chrome envia os cookies do próprio site do vídeo, como o player faria. A extensão não lê esses cookies. O endereço do arquivo vem da página, que é uma fonte não confiável, e o código aceita `http:` além de `https:`. A proteção é o aviso de permissão do Chrome para aquela origem. Autorize só sites que você reconhece.
- **Captura da aba.** A função "Capturar enquanto toca" usa `tabCapture` e grava imagem e som da aba inteira, não só do vídeo. O conteúdo gravado vai ao Gemini depois do consentimento.
- **Endereço de envio da File API.** O arquivo é enviado para o endereço que a própria resposta do Google informa (`x-goog-upload-url`), sem checagem do domínio no código. A chave de API não é enviada nessa segunda chamada.
- **Arquivos de modelo e voz escolhidos pela pessoa** (opção avançada) são lidos do computador e processados pelo runtime em WebAssembly. O Videlê confere cabeçalho e configuração, mas isso não prova que o arquivo é seguro. Use apenas arquivos de fonte confiável.
- `chrome.storage.local` não é um cofre. Quem lembra a chave no navegador a deixa legível para quem tiver acesso ao perfil do Chrome e ao computador.
- Páginas e vídeos são tratados como dados não confiáveis, mas respostas de IA podem conter erros ou texto inesperado. Segundo `docs/PRIVACY-SECURITY.md`, as respostas não disparam ações; no código, não encontrei caminho que as execute como código.
- O modelo e as vozes do Phonon têm licenças próprias, incluindo restrição de uso comercial; consulte `THIRD_PARTY.md`.
- Não executei a extensão nesta revisão. A versão ainda não foi publicada na Chrome Web Store.

## O que reportar

- Permissão da extensão maior do que a necessária, ou acesso a páginas além das que a função exige.
- Envio de conteúdo de páginas, vídeos, transcrições ou chaves de API a terceiros sem aviso e sem consentimento.
- Armazenamento da chave de API diferente do descrito acima.
- Injeção de script, XSS ou execução de código vindo de página ou de resposta externa.
- Forma de uma página ou de outra extensão enviar mensagens à extensão ou fazê-la baixar um arquivo sem a ação da pessoa.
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
