# Estado e eventos

## API

`estado.criar(aventura, ficha)` valida o par de entrada e devolve um estado congelado em profundidade.
`estado.verificar(aventura, estado)` lança erro se alguma invariante falhar.
`estado.restaurar(aventura, JSON.stringify(estado))` valida e congela uma nova cópia.
Use a aventura já validada ao restaurar. Esse módulo não acessa disco nem reconstrói o estado pelo diário.

O formato `limiar-nucleo`, versão 1, referencia a aventura por ID. Contém os seguintes dados.

- `relogio` usa dia a partir de 1 e minuto de 0 a 1439.
- `personagem` contém ID, local, atributos, proficiências, perícias, PV, recursos, dinheiro, inventário e equipamento.
- `npcs` guarda ID, local, condição e atitude de cada NPC exatamente uma vez.
- `conhecidos` e `visitados` são listas sem duplicatas. Visitar implica conhecer. O local atual já foi visitado.
- `missoes` e `encontros` mapeiam IDs a fases. `flags` e `direitos` mapeiam chaves declaradas a booleanos.
- `combate` é nulo fora da luta. Em luta contém o ID do encontro, a ordem de iniciativa (ID e face),
  o índice `turno` nessa ordem, rodada, movimento restante, ação e bônus disponíveis e o mapa de inimigos
  com PV e distância por ID. Os PV de Lia permanecem em `personagem`. O resultado do encontro continua
  intacto até a vitória. A presença de `combate` identifica a luta em curso.
- `pendencia` aceita null ou `{"tipo":"persuasao"}` com guarda presente na passagem,
  sem autorização nem tentativa gasta. Resolver encerra a pendência antes de marcar tentativa e eventual sucesso.

Leia `e.personagem.local` para obter a posição. `estado.entidade(e, id)` consulta Lia ou um NPC por ID.
`estado.presentes(e, local)` filtra NPCs ativos no local, por padrão o de Lia.
`estado.saidas(aventura, e)` copia as saídas do local atual, inclusive as condicionais.
`estado.ca(aventura, e)` consulta a defesa conforme os slots.

## Alterações

Use `e = eventos.aplicar(aventura, e, evento)`. Cada evento é um objeto com `tipo` e somente os campos da tabela.
Erros de contrato lançam exceção. O original permanece intacto. A cópia é validada antes de ser devolvida.

| tipo | Demais campos | Consequência |
|---|---|---|
| descobrir | local | Registra o lugar como conhecido. |
| pendencia | valor | Abre a persuasão ou encerra com null, sem consumir tentativa no cancelamento. |
| mover | local | Posiciona Lia e registra descoberta e visita. |
| moverNpc | npc, local | Altera a posição de um NPC. |
| condicaoNpc | npc, condicao | Define ativo ou afastado. |
| atitudeNpc | npc, atitude | Define um inteiro de −3 a +3. |
| moedas | delta | Altera o saldo. |
| inventario | item, delta | Soma ou subtrai unidades. Remove a entrada ao zerar. |
| equipar | slot, item | Vincula item possuído ao slot correspondente. null libera o slot. |
| pv | delta | Altera os PV atuais. |
| recurso | recurso, delta | Altera o valor atual do recurso indicado. |
| flag | id, valor | Define uma flag booleana. |
| direito | id, valor | Concede ou consome hospedagem. Repetir o mesmo valor é erro. |
| missao | id, estado | Avança uma fase autorizada. |
| encontro | id, estado | Registra intacto ou vencido a partir de intacto. Vitória é terminal. |
| iniciarCombate | id, faces | Monta a ordem, os inimigos e o primeiro turno. |
| aproximar | inimigo, pes | Reduz movimento e distância do par. |
| gastar | parte | Consome acao ou bonus uma vez. |
| danoInimigo | id, dano | Reduz PV pelo dano efetivo. Lia usa o evento pv. |
| proximoTurno | — | Pula derrotados, avança rodada ao voltar ao início e renova a economia. |
| encerrarCombate | — | Remove a luta após derrota de Lia ou de todos os inimigos. |
| avancarRelogio | minutos | Soma minutos positivos com passagem de dia. |

## Invariantes

A verificação exige campos exatos, dados JSON sem ciclos nem perdas, IDs e locais válidos e nenhum campo extra
de posição ou presença. Valores mecânicos usam inteiros seguros. Deltas são não nulos. Dinheiro não pode ficar
negativo. PV e fôlego aceitam de zero ao máximo. Exceder limites gera erro, sem arredondamento ou saturação.

O inventário mantém uma entrada positiva por item de catálogo. Arma, armadura e escudo referenciam itens
desse inventário. Remover o último exemplar equipado é inválido. Modificadores e bônus precisam corresponder
aos atributos e proficiências.

Cada missão segue `disponivel → oferecida → ativa → pronta → concluida`. O evento valida a transição.
Nas duas fases finais, inclusive na restauração, o resultado do encontro deve corresponder ao objetivo.
Registre a vitória antes de atualizar a missão, mesmo em uma única ação. Cada estado intermediário deve ser
válido. A conversa com Bram apresenta a oferta e, após vitória com missão ativa, pode marcar a fase pronta.
A entrega exige Bram na estalagem e vitória. Ela registra a fase pronta se necessário e confirma conclusão
e crédito juntos. A fase concluída impede novo pagamento, inclusive com outro ID de operação.

## Ação e turno

`eventos.aplicarConjunto(aventura, estado, eventos)` executa uma lista não vazia em ordem. Cada chamada
a `aplicar` verifica seu candidato imutável. Só o último resultado é publicado. Uma etapa inválida descarta
todo o conjunto. Aproximação e fôlego são comandos separados. Entrada, ataque ou passagem de turno incluem
as respostas automáticas até o próximo turno de Lia ou o desfecho na mesma confirmação. O resolvedor simula
cada passo via `aplicar` em memória e devolve os eventos ao serviço. Desfazer reverte o conjunto e o contador.

`verificarCombate` exige missão, local e encontro compatíveis, participantes exatos, iniciativa ordenada,
ativo vivo e limites de PV, rodada, movimento e distância. `verificarConfirmado` exige ainda turno de Lia
com ação disponível e ao menos um lobo vivo em qualquer luta salva, inclusive nos snapshots de Desfazer.

## Campanha persistida

O arquivo `armazenamento/<id>.json` guarda um envelope de formato 1. A revisão começa em 1 na criação
e coincide com o número de confirmações. Fica fora do estado mecânico.

| Campos | Uso |
|---|---|
| formato, id, revisao | Versão do envelope, identidade estável e controle de concorrência. |
| aventura, hashAventura | ID e SHA-256 do JSON da aventura com chaves ordenadas e ordem das listas preservada. |
| estado | Fonte de verdade mecânica. A ficha inicial só participa da criação. |
| diario | Registros de criar, acao e desfazer. A posição, iniciando em 1, é a revisão confirmada. |
| historico | Até 30 snapshots anteriores às ações, cada um com operacao, estado e contador. |
| semente, contador | Segredo da campanha e posição da próxima rolagem. |
| integridade | SHA-256 do envelope serializado sem este campo, para detectar corrupção acidental. |

Os botões usam `confirmar(id, { operacao, revisao, acao }, resolver)`. A ação contém `tipo`
e parâmetros estruturados. O servidor fornece `resolver(estado, rolar, acao, aberta)`, uma função síncrona pura,
em que `aberta` é a proposta comercial aberta ou null.
Estado, ação e resultados são imutáveis. Cada chamada a `rolar({ chave, quantidade, lados })` devolve
um grupo com faces e total. O resolvedor de exploração retorna `{ eventos, interacao }`. A fundação também
aceita a lista de eventos ao resolver operações internas. Uma lista vazia exige interação ou rolagem.
Só há snapshot com eventos ou rolagens. Conversas e recusas mantêm revisão, diário e idempotência.
Desfazer registra o ID revertido em `alvo` e oculta também as interações posteriores sem efeito que podem
depender dele (`ocultas`). Todos esses IDs continuam consumidos. Snapshots antigos de conversa são ignorados
na leitura. Alterações que já saíram da antiga pilha de 30 não podem ser recuperadas.

`texto` usa a mesma exclusão e confirmação. A identidade inclui o texto original. A preparação assíncrona
só começa após idempotência e revisão. A proposta validada segue para a resolução síncrona sem acesso à IA.
Um aceite literal com proposta aberta é decidido sob a mesma exclusão e dispensa o intérprete.
Uma entrada tem um ID, uma revisão, um registro com proposta e no máximo um snapshot. Falha de jogo,
esclarecimento, confirmação comercial, ação incompatível ou pendência interrompem a execução. Atacar, passar,
rolar ou cancelar também encerram a sequência. No contrato R2 a resposta nomeia os passos não executados.
Desfazer reverte o conjunto confirmado.

### Proposta comercial

A proposta fica no diário com a interação que a exibiu, em `interacao.proposta`, sem alterar o estado mecânico.

| Campo | Uso |
|---|---|
| cobrancas | Comandos do motor que o aceite cobra, todos ou nenhum. |
| depois | Comando da etapa posterior exibida, ou null. |
| total | Débito exibido, conferido de novo no aceite. |
| etapas | Um texto exibido para cada comando, na mesma ordem. |

Ela está aberta enquanto esse registro for o último do diário, e seu ID é a `operacao` dele. Reabrir a campanha
a mantém. Qualquer operação posterior a encerra, inclusive pergunta, recusa, ação por botão ou Desfazer.
Desfazer uma compra aceita mostra outra vez o texto da proposta, mas não a reabre.

O aceite por botão grava `acao: { tipo: 'confirmar', proposta }` e o textual grava `proposta: { aceite }` no
registro, ambos com o ID da proposta consumida. A conta é refeita no estado atual. Se oferta, preço, saldo ou
situação mudaram, nada é cobrado. Um ID diferente do da proposta aberta recebe 409 `proposta_vencida`, sem
gravação.

`termos` continua descrevendo as compras exibidas, para a projeção narrativa e o diagnóstico, e não autoriza
nada. Saves anteriores à 05.R3.A só têm `termos`: abrem normalmente, sem proposta aberta, e basta pedir de novo.

Erro técnico descarta o candidato inteiro. Após falha de gravação, o servidor retém até 64 propostas
validadas em memória para repetição idêntica na mesma revisão. Perder esse cache antes da confirmação pode
exigir nova interpretação. Depois da confirmação a idempotência é persistente.

## Confirmação e repetição

1. Serializar escritores pelo caminho do arquivo e ler a última confirmação. Verificar integridade,
   formato, aventura e invariantes do estado e snapshots. Conteúdo incompatível interrompe a abertura.
2. Procurar `operacao` antes de comparar revisões. Tipo de operação e conteúdo de `acao` definem a igualdade.
   A revisão é precondição. Uma repetição nunca executa novamente o resolvedor.
3. Em conflito de conteúdo, rejeitar. Se já revertida, responder `revertida` sem resultado histórico.
   Para repetição válida, responder `repetida` com o resultado original, se houver. Ambos retornam
   estado e revisão atuais, sem escrita. IDs consumidos não expiram.
4. Para ID novo, exigir a revisão atual. Dentro da exclusão, resolver e aplicar o conjunto ou restaurar o snapshot.
   Só ações entram na pilha. Desfazer não restaura o diário, a revisão ou IDs. Pilha vazia gera conflito.
5. Anexar o registro e incrementar a revisão. Verificar o conjunto e gravar um único temporário.
   Confirmar com a substituição do arquivo e só então responder `confirmada`. Não há refazer.
