# Auditoria do Bloco A — pedido para Atena (Codex)

Auditoria única e independente das frentes A1 a A5, prevista no [roadmap](../ROADMAP.md). Executor: Atena, somente
leitura, numa sessão Codex aberta por Lucas. Cronos registra o parecer e apresenta as decisões a Lucas.

- Base (antes da A1): master `3eeb038`.
- Alvo: master `5fe0edd`, merge da A5 (PR #53).
- Diferença de código (sem testes e sem `docs/`): 9 arquivos, 271 inserções e 39 remoções, em `limiar-nucleo/`:
  `nucleo/jogada.js`, `nucleo/acoes.js`, `servidor/alpha/revisao.js`, `servidor/alpha/sessoes.js`,
  `servidor/campanhas.js`, `servidor/http.js`, `interface/jogo.js`, `interface/alpha-relatorio.js` e `interface/tema.css`.
- PRs e pareceres da Têmis: #44 (A1), #46 (A2), #48 e #49 (A3), #50 e #51 (A4), #52 e #53 (A5). As especificações estão
  em `.agents/tasks/ALPHA.A1.md` a `ALPHA.A5.md`.

## Pedido copiável

~~~text
Use explicitamente o perfil atena de .codex/agents/atena.toml. Não abra outros agentes.
Tarefa e autorização de Lucas: auditoria única, somente leitura, do Bloco A do Alpha (A1 a A5), antes do 2º playtest.
Repositório lucasmartinsf/Limiar. Base 3eeb038, alvo 5fe0edd (master). Comece por .agents/tasks/ALPHA.AUDITORIA.md.
Entrada sintética e comportamento esperado: o servidor Alpha com mock nunca executa uma ação diferente da intenção
nem muda estado sem cartão de revisão; nada é cobrado, consumido ou movido duas vezes; Desfazer restaura o estado.
Pontos a auditar, por prioridade:
1. A3: resposta direta sem cartão (semEfeito e direta em servidor/alpha/revisao.js e sessoes.js). Alguma etapa com
   efeito, proposta ou pergunta aberta passa sem cartão? A trava disco.exclusivo e o CAS de versão cobrem a corrida
   entre prévia, intérprete e gravação? Atenção a parar, que grava fora da trava (pendência conhecida). A trava
   disco.exclusivo não tem teste próprio: o teste de aceites simultâneos da A5 passa também só pelo CAS.
2. A2: pergunta de sim ou não em interacao.pergunta. Um "Sim" pode executar outra etapa que não a perguntada, ou
   uma pergunta expirada?
3. A1: procurar em nucleo/jogada.js. "Vou até <pessoa>" pode mover Lia com a pessoa presente ou ausente?
4. A4: consumível narrativo em acoes.usar (item sem slot e sem uso). Algum item pode ser gasto indevidamente? O hash
   da aventura continua o mesmo de 3eeb038 (campanhas antigas abrem)?
5. A5: os testes de alpha-a5.test.js de fato detectariam cobrança, consumo ou registro duplicado?
Escopo permitido: leitura, testes offline e scripts temporários fora do repositório. Exclusões: contrato R3 para
pedidos compostos, Desfazer composto num clique e narrador (decididos para depois do 2º playtest).
Critério de aceite e testes: node --test limiar-nucleo/testes/*.test.js, node limiar-nucleo/testes/demonstracao.js,
node limiar-nucleo/testes/ciclo.js e node --test tests/*.test.js verdes no alvo; cada achado com gravidade (P0 a P3),
arquivo e linha, cenário sintético reproduzível e contraprova.
Limites: mock local, sem dados privados, campanhas reais, inferência paga, gastos, edição, commit, merge ou alteração
de escopo. Publique só o parecer como review no PR #53 ou, se já integrado, como comentário nele.
Retorne perfil efetivo, SHA, evidência, testes, falhas, riscos e esforço. Sem perfil, informe.
~~~
