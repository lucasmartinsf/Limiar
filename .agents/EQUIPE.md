# Operar a equipe do Limiar

## Onde a coordenação acontece

Cronos é o Claude que orquestra o Limiar ([COORD-006](DECISIONS.md#coord-006--2026-12-21-aprovado-pelo-mantenedor)).
O posto principal é o projeto Limiar no Claude: lá Cronos mantém STATUS, HANDOFF, ROADMAP e ESFORCO e pede
conversas separadas para Prometeu, Teia, Mnemosine e Têmis, cada uma lendo o próprio perfil em `.claude/agents/`.
Conversa separada isola o contexto da tarefa e garante revisão independente.
No terminal, `claude --agent cronos` assume o mesmo papel com os mesmos registros; ali os perfis podem rodar como
subagentes. Codex (Hefesto e Atena) é sempre aberto por Lucas com o pedido copiável abaixo.
GPT atua como consultor estratégico e revisor independente quando Lucas pedir.

## Começar no Windows

Use a pasta do repositório que contém CLAUDE.md, AGENTS.md e limiar-nucleo, na master limpa e atualizada.

~~~powershell
git switch master
git pull --ff-only
claude --version
claude --agent cronos
~~~
 Para escrever código use uma branch de tarefa.
Se você usa o aplicativo, abra o repositório na revisão que contém os perfis, inicie uma sessão nova
e peça para seguir o arquivo de Cronos como coordenador. Isso pode ser uma simulação de papel.
No Claude Code, confira os perfis de projeto com `/agents`. Se faltar algum, verifique a pasta,
a revisão, a confiança no projeto e a versão do cliente. Não desative proteções.

### Primeiro teste no Claude Code

~~~text
Cronos, simulação local em modo de leitura. Sem rede, edição, publicação ou chamadas do jogo.
Leia a visão e o guia da equipe. Explique a finalidade do Limiar em três frases.
Acione somente Têmis (temis) para propor um teste sintético de “Vou até Bram” com Bram presente.
Mostre o retorno separado da sua análise e diga se houve delegação real.
Estime o esforço de um ciclo de 20 pontos e prepare um pedido para Atena, sem executá-lo.
~~~

Espere uma chamada visível a temis, nenhum arquivo alterado, preservação do local e do consentimento
e 16 pontos Claude / 4 Codex. Se faltar a chamada, trate como teste parcial. Confira `git status --short`.
A lista de agentes auxiliares não transforma Cronos em serviço residente.

### Primeiro teste no Codex

Abra outra sessão Codex na mesma revisão. Verifique se o cliente reconhece o perfil do projeto.

~~~text
Use explicitamente o subagente atena de .codex/agents/atena.toml, somente leitura.
Sem rede ou edições. Revise o critério “Vou até Bram não deve trocar de local quando Bram está presente”.
Sugira uma contraprova que preserve uma viagem explícita. Informe se a delegação foi real.
Se o perfil não estiver disponível, apenas informe isso.
~~~

Um bom retorno distingue “Vou até Bram” de “Vou à estalagem procurar Bram”. Se o cliente não reconhecer
o perfil, peça à sessão principal para ler o TOML, seguir developer_instructions e declarar execução manual.
Para auditoria, prefira uma sessão configurada como somente leitura. As instruções de papel não são isolamento
técnico. Confira permissões no cliente. Para Claude sem perfis, use a mesma alternativa lendo o Markdown do papel.

## Distribuição inicial por esforço

| Plataforma | Perfil | Pontos em 100 | Quando acionar |
|---|---|---:|---|
| Claude | Cronos | 12 | Triagem, planejamento, integração, revisão final e registros |
| Claude | Prometeu | 30 | Implementação cotidiana, servidor e testes associados |
| Claude | Teia | 14 | Interface, usabilidade, teclado, celular e estados de erro |
| Claude | Mnemosine | 14 | Design, contratos de IA, memória, casos narrativos e avaliação offline |
| Claude | Têmis | 10 | QA independente, reprodução e revisão funcional |
| Codex | Hefesto | 12 | Correção difícil, persistência, concorrência e atomicidade |
| Codex | Atena | 8 | Auditoria independente de mudanças de alto impacto |

São sete perfis de trabalho sob demanda, além do Typhon, descrito abaixo. Cronos abre uma frente por vez por padrão.
Não divida uma correção entre dois implementadores. Paralelismo exige escopos independentes e autorização conforme o protocolo. Um revisor
não pode validar o próprio trabalho. Atribua a plataforma pela responsabilidade, sem inferir superioridade geral.

### Typhon, auditor adversarial

[Typhon](../.claude/agents/typhon.md) (Claude) procura provar que a equipe está errada ([COORD-009](DECISIONS.md)).
Responde só a Lucas, que decide quando ele atua, em marcos relevantes, e escolhe o modelo. Não substitui Têmis ou
Atena. Interpretação de Cronos: fica fora da tabela de pontos, porque audita a equipe em vez de produzir entregas.

- **Abertura:** a coordenação só abre a conversa a pedido de Lucas, com o texto dele, os limites do perfil e nada mais.
  Depois disso, Cronos e os demais não enviam mensagens próprias ao Typhon; levam só as de Lucas.
- **Primeira fase:** ele não lê registros da equipe, memória do projeto nem PRs. O perfil lista o que pode ler.
- **Relatório:** vai direto a Lucas, na conversa do Typhon ou em arquivo do projeto. Cronos e os demais não filtram,
  editam, atrasam nem impedem a entrega, e nenhum resumo o substitui. Respostas da equipe ficam em texto separado.
- **Recomendações:** só viram tarefa se Lucas decidir.

### Medir sem desperdiçar

Estime cada entrega antes de começar com a escala de [ESFORCO](ESFORCO.md). Ao fechar, Cronos registra lá uma linha
com os pontos previstos e finais. A executora informa apenas a reestimativa e o motivo de desvio, sem minutos
nem atividades separadas. Pontos não representam tokens, custo ou cotas. Nunca crie trabalho para fechar percentual
nem dispense uma revisão crítica por causa da meta.

Exemplo hipotético de 20 pontos em várias entregas: Cronos 2, Prometeu 5, Teia 3, Mnemosine 3,
Têmis 3, Hefesto 2 e Atena 2. Os dois últimos podem atuar em entregas diferentes.

## Rotina de cada pedido

1. Lucas define objetivo, limites e autorizações. Cronos confere base remota e registros, separa relato
   de reprodução e atribui um perfil Claude dentro do roadmap aprovado. Acionar Codex ou trocar executor exige Lucas. A meta de esforço não transfere uma tarefa vigente.
2. Baixo risco fica no Claude. Acione Têmis quando a verificação independente tiver valor.
   Em mudança crítica de estado, recibos, repetição ou concorrência, considere Hefesto para a parte difícil
   ou Atena para auditar uma solução de Claude. Não envie a ambos o mesmo problema por rotina.
3. Na passagem para Codex, Lucas copia o pedido abaixo para uma nova sessão na revisão correta.
   Cronos aguarda evidência. Não há conexão automática entre assinaturas. Uma mensagem não autoriza escrita.
4. A sessão executora confere o diff e as verificações exigidas por AGENTS.md e pelo módulo.
   Para o núcleo, execute na raiz os comandos abaixo em ambiente de teste isolado. Inclua verificações
   específicas da entrada modificada. Não trate comandos não executados como aprovação.

~~~sh
node --test limiar-nucleo/testes/*.test.js
node limiar-nucleo/testes/demonstracao.js
node limiar-nucleo/testes/ciclo.js
node --test tests/*.test.js
~~~

5. Lucas devolve a Cronos o resumo e a SHA ou PR. Cronos verifica a revisão, registra o resultado,
   separa riscos de sugestões e apresenta a decisão a Lucas. Merge, mudança de arquitetura, gasto,
   troca de executor e sessão real continuam sob controle do mantenedor.
   Se a SHA mudar, revalidar o trecho afetado. Sem confirmação, indicar “pendente”.

### Pedido copiável para Codex

~~~text
Use explicitamente o perfil [atena ou hefesto]. Não abra outros agentes.
Tarefa e autorização de Lucas: [...]
Repositório, branch, SHA base e alvo: [...]
Entrada sintética e comportamento esperado: [...]
Escopo permitido e exclusões: [...]
Critério de aceite e testes: [...]
Limites: mock local, sem dados privados, gastos, merge ou alteração de escopo.
Retorne perfil efetivo, SHA, evidência, testes, falhas, riscos e esforço. Sem perfil, informe.
~~~

Para economizar contexto, envie apenas a diferença relevante e referências, sem histórico completo.
Ao interromper, preserve o trabalho e informe último checkpoint e próximo passo. Para deixar de usar a equipe,
abra uma sessão comum e solicite trabalho individual sem delegação. Nenhum serviço precisa ser desligado.

Referências de configuração: [Claude Code](https://code.claude.com/docs/en/sub-agents)
e [Codex](https://developers.openai.com/codex/subagents).
