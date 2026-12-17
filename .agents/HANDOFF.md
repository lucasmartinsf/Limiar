# Passagem de contexto

## NÚCLEO.05.QA — encerrada, avaliador reprovado

- Mantenedor autorizou merge PR #12 e direcionamento à RESP.01 após [revisão GPT](https://github.com/lucasmartinsf/Limiar/pull/12#pullrequestreview-6383589312). Merge `b5d6830`. Encerramento formal: REPROVADA, sem mudar gate-qa.2 ou reclassificar resultados históricos.
- [Checklist e resultado](tasks/NUCLEO.05.QA-CHECKLIST.md): replay 128/128; dois pacotes, 92 itens, 22 arbitrados, zero pendências reportadas. Estrutura 126/128; intenção 105/124; efeitos 111/124; resposta 90/124; autonomia 107/124. Oito decisões extras não detectadas, zero dano material perdido observado. 223/223 núcleo reportados. GPT conferiu agregados e delta estaticamente, sem reexecutar.
- Preservar pacotes, votos, consolidados, hashes e checkpoint `2929845` para replay histórico isolado. Sessão anônima J1 não garante independência plena; incidente de exposição reservada ao Claude e consulta ao autor na arbitragem permanecem documentados. Cenário exposto e variantes não contam como inéditos no futuro. Sem reabrir votos nem retirar casos retrospectivamente.

## NÚCLEO.05.RESP.01 — implementação liberada

[Tarefa](tasks/NUCLEO.05.RESP.01.md) | executor Claude Code | revisor GPT | base `b5d6830` | [plano](tasks/NUCLEO.05.RESP.01-PLANO.md).

- Dependências QA satisfeitas pelo encerramento reprovado; implementar agora em branch própria. Patch pequeno em caminho ativo, melhorar esclarecimentos com fatos visíveis, preservar R3.A: qualquer operação posterior encerra a proposta anterior, sem renovação, aceite ou cobrança automática. Proposta anterior no passado, solicitar novo pedido quando necessário. Priorizar pendência, cena atual e candidatos relevantes; evitar misturar termos antigos com nova proposta, ou contradizer efeitos anteriores do mesmo pedido.
- Seguir [revisão PR #11](https://github.com/lucasmartinsf/Limiar/pull/11#pullrequestreview-6382151692). Regressões de consentimento, ações compostas, combate, privacidade, ausência de efeitos no esclarecimento e caminho histórico. Preservar instrumento r3b.2, casos, manifestos e resultados; separar testes do comportamento novo dos históricos, documentar incompatibilidade de texto sem reclassificar.
- Suítes núcleo/legado, demonstração/ciclo e testes históricos conforme AGENTS.md; entregar PR e aguardar GPT. US$ 0 de inferência adicional. Não acessar reservados nem promover modelo.

### Entrega do Claude em 2026-12-17, código `3160d6f`

- Alteração: só o texto de `esclarecer` sem candidato, em `nucleo/jogada.js`. Mostra os termos da proposta que o pedido encerrou, os adversários de pé, ou ofertas e saídas. Detalhes em [DECISOES](../limiar-nucleo/docs/DECISOES.md#respostas-de-esclarecimento-05resp01) e [execução do plano](tasks/NUCLEO.05.RESP.01-PLANO.md#execução).
- Testes: núcleo 229/229, legado 200/200, demonstração e ciclo. Quatro dos testes novos falhavam antes da mudança. Interface real com a simulação: frase sem sentido, proposta, contraproposta e “Confirmo.” tardio, sem cobrança.
- Limitações: E03 continua sem acertar no `r3b.2` por trecho literal, e E05 passa a acertar. Isso não é melhora da IA. O efeito no conjunto reservado não foi verificado. O replay da QA para neste código e exige o checkpoint `2929845`.
- Próximo passo: revisão do GPT. QA.02 não foi iniciada.

## Roadmap

RESP.01 → QA.02 (corrigir e revalidar nova régua, obrigatória mesmo se amostra histórica tivesse passado) → JOGO.01 → PLAY.01 protegido → benchmark econômico de dez modelos → playtest vencedor → 06. R4 e CTX adiados. 432 chamadas são planejamento, não autorização. Nenhuma etapa posterior liberada nesta atribuição.

## Formato para próximas entregas

Tarefa / autor / base / checkpoint de código / alterações / decisões aprovadas / testes executados e resultados / limitações / pendências / próximo passo.
