# Passagem de contexto

## NÚCLEO.05.QA — ferramenta integrada; homologação pendente

- Mantenedor autorizou merge do PR #10 e atribuição da próxima tarefa em 2026-12-16. Merge `4a39120`, código `438a512`, [revalidação GPT](https://github.com/lucasmartinsf/Limiar/pull/10#pullrequestreview-6373608096). Revisão estática; testes 222/222 núcleo, 200/200 legado e replay público 64/64 reportados pelo Claude.
- O avaliador r3b.2 não foi homologado. [Guia](../limiar-nucleo/docs/HOMOLOGACAO-QA.md): gate aprovado e julgadores designados; falta geração dos pacotes, replay reservado pelo mantenedor, votos, arbitragem e consolidação. Preservar dados privados; Claude não acessa reservados. Nenhum voto foi aberto.
- A régua aprovada rubrica-qa.2/gate-qa.2 tem hash `1dc9971e3c084c15e38056935b9182ef5fd14e4c8febfa0450a89df38daea954`. Aprovação explícita do mantenedor em 2026-12-16, registro `b2be695`. J1 GPT (autoria dos reservados e exposição aos relatórios declaradas), J2 Codex em sessão isolada (sem autoria, declarar exposição real), A1 mantenedor (não vota). Material em dúvida adjudicado à parte.

## NÚCLEO.05.RESP.01 — próxima atribuição

[Tarefa](tasks/NUCLEO.05.RESP.01.md) | executor Claude Code | revisor GPT | base `4a39120` | especificação `8ac21fc`.

Apoiar o mantenedor na conclusão da QA e preparar plano mínimo offline. Não modificar servidor antes de ambos os pacotes históricos preservados e QA encerrada por decisão do mantenedor. Então melhorar esclarecimentos determinísticos, preservar consentimento, estado visível, regras e caminho histórico; novo instrumento em etapa separada. US$ 0 de inferência.

Parecer [Claude](reviews/824d1f5-claude.md) e [resposta GPT](https://github.com/lucasmartinsf/Limiar/pull/10#pullrequestreview-6373608096): adiar R4/CTX, RESP.01, QA.02, JOGO.01, PLAY.01 supervisionado, benchmark econômico progressivo, playtest do vencedor, 06. 432 chamadas são estimativa, não autorização. Nenhuma tarefa posterior autorizada nesta atribuição.

Preparação entregue pelo Claude em 2026-12-16, sem mudança de código: [checklist da QA](tasks/NUCLEO.05.QA-CHECKLIST.md) e [plano mínimo](tasks/NUCLEO.05.RESP.01-PLANO.md). PR #11 integrado em `d791a36`. Bloqueios restantes: pacotes, votos, arbitragem e encerramento da QA. O mantenedor aprovou manter a regra R3.A: qualquer operação posterior encerra a proposta anterior, sem renovação ou cobrança no esclarecimento. Claude deve conferir `regua` e gerar o pacote público; reservado exclusivamente pelo mantenedor. Não alterar servidor antes do encerramento. Replay público repetido na `2b363db`: 64/64.

## Formato para próximas entregas

Tarefa / autor / base / checkpoint de código / alterações / decisões aprovadas / testes executados e resultados / limitações / pendências / próximo passo.
