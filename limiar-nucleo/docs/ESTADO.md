# Estado e eventos

## API

`estado.criar(aventura, ficha)` valida o par de entrada e devolve um estado congelado em profundidade.
`estado.verificar(aventura, estado)` lança erro se alguma invariante falhar.
`estado.restaurar(aventura, JSON.stringify(estado))` valida e congela uma nova cópia.
Use a aventura já validada ao restaurar. Não há acesso a disco, diário ou reprodução de eventos.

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
