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
- `combate` e `pendencia` aceitam somente null. Não há invariantes internas dessas estruturas.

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
| avancarRelogio | minutos | Soma minutos positivos com passagem de dia. |

## Invariantes

A verificação exige campos exatos, dados JSON sem ciclos nem perdas, IDs e locais válidos e nenhum campo extra
de posição ou presença. Valores mecânicos usam inteiros seguros. Deltas são não nulos. Dinheiro não pode ficar
negativo. PV e fôlego aceitam de zero ao máximo. Exceder limites gera erro, sem arredondamento ou saturação.

O inventário mantém uma entrada positiva por item de catálogo. Arma, armadura e escudo referenciam itens
desse inventário. Remover o último exemplar equipado é inválido. Modificadores e bônus precisam corresponder
aos atributos e proficiências.

A missão segue `disponivel → oferecida → ativa → pronta → concluida`. O estado isolado permite verificar a
fase atual. Apenas o evento conhece a fase anterior e valida a transição. O vínculo da vitória com a entrega é
uma condição de gameplay a ser verificada pelo emissor. O mecanismo não move, cura ou credita automaticamente
em resposta a outro evento.

## Ação e turno

`eventos.aplicarConjunto(aventura, estado, eventos)` executa uma lista não vazia em ordem. Cada chamada
a `aplicar` verifica seu candidato imutável. Só o último resultado é publicado. Uma etapa inválida descarta
todo o conjunto. Um futuro turno pode conter várias ações e conservar as anteriores diante de uma falha
posterior de gameplay. Não existe executor de turnos.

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

O método interno `confirmar(id, { operacao, revisao, eventos, rolagem })` recebe eventos já autorizados.
`rolagem` é opcional e permite uma lista vazia de eventos. O diário guarda os eventos e, quando houver,
o pedido lógico e o resultado dos dados. Uma operação de Desfazer registra o ID revertido em `alvo`.

## Confirmação e repetição

1. Serializar escritores pelo caminho do arquivo e ler a última confirmação. Verificar integridade,
   formato, aventura e invariantes do estado e snapshots. Conteúdo incompatível interrompe a abertura.
2. Procurar `operacao` no diário da campanha antes de comparar revisões. Tipo, eventos ordenados e pedido
   de rolagem definem a igualdade. A revisão é precondição, não parte da identidade.
3. Em conflito de conteúdo, rejeitar. Se já revertida, responder `revertida` sem resultado histórico.
   Para repetição válida, responder `repetida` com o resultado original, se houver. Ambos retornam
   estado e revisão atuais, sem escrita. IDs consumidos não expiram.
4. Para ID novo, exigir a revisão atual. Preparar a ação ou restaurar o último snapshot.
   Só ações entram na pilha. Desfazer não restaura o diário, a revisão ou IDs. Pilha vazia gera conflito.
5. Anexar o registro e incrementar a revisão. Verificar o conjunto e gravar um único temporário.
   Confirmar com a substituição do arquivo e só então responder `confirmada`. Não há refazer.
