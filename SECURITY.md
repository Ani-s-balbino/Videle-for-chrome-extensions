# Segurança

O Videlê para Chrome é uma extensão que transcreve e audiodescreve vídeos, com narração local e uso opcional do Gemini. Uma extensão roda dentro do navegador, com acesso às páginas que a pessoa visita, e pode lidar com chaves de API.

## O que reportar

- Permissão da extensão maior do que a necessária, ou acesso a páginas além das que a função exige.
- Envio de conteúdo de páginas, vídeos, transcrições ou chaves de API a terceiros sem aviso e sem consentimento.
- Armazenamento inseguro da chave de API do serviço opcional.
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
