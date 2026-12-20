# ALPHA.INT.01 — integrar o intérprete selecionado ao Alpha jogável

Pedido de Lucas em 20/12/2026, 03:41 UTC, junto com o encerramento da BENCH.01 (feito em outra frente, PR #23).
Executor Claude Code; revisão GPT; merge só com aprovação de Lucas.

## Objetivo

Permitir que quem joga interaja com o mundo do núcleo por linguagem natural, com o intérprete selecionado.

## Escopo aprovado

- GPT-6 Luna (c05) com a configuração validada na confirmação; GPT-5.1 (c10) como alternativa configurável manualmente.
- Reutilizar gateway, adaptadores e contratos. Servidor é o único autor do estado; o modelo só interpreta e propõe.
- Preservar confirmações obrigatórias e validações determinísticas.
- Tratar indisponibilidade, timeout, HTTP 429, respostas inválidas e truncamento sem alterar o estado indevidamente.
- Sem retry nem fallback automático. Registrar latência, tokens, custo e falhas operacionais.
- Isolamento entre AI Lab e campanhas; compatibilidade com MockProvider e testes offline.
- Verificar a experiência da entrada do jogador até a consequência.

## Fora do escopo

Backlog técnico da BENCH.01 (recusas, condições comerciais, referências ambíguas, gravidade de autonomia,
independência de fornecedor, falsos negativos do avaliador), funcionalidades do legado, novo benchmark, seleção do
narrador, inferência paga sem autorização e merge sem revisão do GPT e aprovação de Lucas.

## Critérios de aceite

Fluxo jogável de ponta a ponta; nenhuma alteração de estado sem validação do servidor; nenhuma decisão inventada em nome
do jogador; falhas recuperáveis sem corrupção; custos controlados e rastreáveis; testes e regressão completos;
demonstração reproduzível; limitações documentadas.

Entrega: [ALPHA-INT-01.md](../../limiar-nucleo/docs/ALPHA-INT-01.md).
