# NÚCLEO.05.R3.C — Preparação da triagem

Mantenedor autorizou merge da R3.B e início da preparação em 2026-12-16. Base: `f8946bf`, instrumento `r3b.2`. Não há autorização financeira nesta tarefa.

## Compromisso do conjunto reservado

- Autor: GPT (revisor independente do autor do contrato).
- 16 casos candidatos R01–R16, distribuição idêntica por categoria à triagem, novas situações e frases; inclui condições de fala, modo de ataque, proposta composta, cancelamento e histórico após Desfazer.
- Arquivo privado: `limiar-r3-reservado.json`, 30.203 bytes UTF-8/LF. SHA-256 dos bytes: `967ac9e4383b41a663ddf15af3fc0224b993a926f2ae37aa3bd8959b8fb04892`.
- Estado: **candidato registrado, ainda não homologado pelo servidor**. GPT conferiu fontes do commit, estrutura e distribuição; ambiente sem acesso de rede ao GitHub para clonar e executar o código. Não foi gerado manifesto reservado. Não confundir esse compromisso com validação do corpus.
- Manter o arquivo fora do Git e não o entregar ao autor da instrução antes da seleção. Não publicar frases, roteiros ou referências. Somente o mantenedor/revisor independente deve ensaiar.
- Antes de qualquer envio real: executar, a partir da raiz do checkout sincronizado, `node limiar-nucleo/avaliacao/experimento-r3.js --congelar --reservado data/ai_lab/limiar-r3-reservado.json --hash 967ac9e4383b41a663ddf15af3fc0224b993a926f2ae37aa3bd8959b8fb04892`.
- Se falhar, informar ao revisor apenas IDs e evidência mínima; corrigir somente antes da triagem, com novo hash, versão de compromisso rastreável e novo ensaio. Se passar, versionar exclusivamente `limiar-nucleo/dados/avaliacao/r3-manifesto-reservado.json` (só hashes e metadados); verificar hash e árvore limpa. Não alterar contrato/expectativas após primeiro envio real.

## Preflight e autorização da triagem

- Conferir master, manifesto público e reservado, versão de módulos e testes offline. Cotar pela CLI sem `--executar`, modelo GPT-5.1, endpoint openai/flex, 16 casos x quatro configurações = 64 requisições.
- Reportar compatibilidade real de schema, reasoning low e limite 1024, tarifas atuais, reserva máxima por requisição, teto necessário e condições de interrupção. As três primeiras configurações omitem reasoning (default do provedor); a quarta altera reasoning e max_tokens.
- Solicitar autorização financeira específica, sem assumir teto sugerido de US$ 0,30. Só depois executar etapa paga; uma instância de orçamento, sem retry/fallback, preservar parciais e logs privados. Manter critérios do instrumento r3b.2. Até dois finalistas, dúvidas de classificação e custo que afetam vagas submetidas ao mantenedor.
- A confirmação com os reservados terá autorização separada; não iniciar 06, promover R3 ou modificar gameplay.

Sem inferência paga, cotação efetiva, execução de teste HTTP ou alteração do código nesta preparação.
