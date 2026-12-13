# Decisões e limites

## Arquitetura consolidada

A autoridade do jogo cabe ao servidor. O futuro motor de ações verificará as regras de gameplay, separadamente
da interpretação da intenção e da narração. Dadas as mesmas entradas autorizadas, a resolução deve ser
determinística e independente de IA. A avaliação considera efeitos e ausências de efeito. Uma tentativa
inviável pede uma resposta dentro da ficção. Eventos inválidos são erros internos.

O estado explícito é suficiente para continuar a campanha com sua aventura. Cada evento produz uma nova
versão em memória, sem alterar a anterior. Copiar e verificar o estado inteiro é uma escolha proporcional ao
tamanho da fatia. A atomicidade cobre um evento por chamada. Não existe transação entre várias chamadas.

## Escolhas experimentais

- Dia 1 às 08h00, só o portão conhecido e visitado, NPCs ativos com atitude zero. Afastado mantém local,
  mas exclui o NPC da presença. Não se deduz visibilidade a partir de atitude.
- Itens equipados também constam no inventário. A CA 16 inicial confere a cota de 14 e o escudo de 2.
  Sem cota a CA consultada é null, pois não há regra de defesa sem armadura nesta fatia.
- A espada usa Força (+3) e proficiência (+2). O dano fixo de 4 e o dos lobos de 2 são dados experimentais
  para testes. Estas estatísticas não especificam regras oficiais de D&D 2024.
- Os IDs tonico e cerveja identificam itens. Suas ofertas têm IDs distintos, venda-tonico e venda-cerveja.
  A diária é um direito booleano não acumulável, sem expiração definida.
- A oferta é uma fase explícita anterior ao aceite. Os 72 casos e sua proveniência permanecem inalterados.

## Limites para a próxima etapa

Não há cálculo de rotas, autorização de passagem, confirmação de pedidos, testes de perícia, combate,
persistência ou resolução de ações. Uma sequência de eventos diretos não comprova jogabilidade.
O emissor futuro precisa garantir as precondições entre fatos relacionados, como débito e entrega ou vitória,
missão pronta e pagamento único. O núcleo não decide como agrupar essas alterações.

Permanecem em aberto a duração do descanso, a defesa sem armadura, a política de ações compostas e o equilíbrio
de uma nova tentativa após derrota. O formato identifica a aventura por ID, sem versionar suas revisões autorais.
A restauração requer o mesmo conteúdo compatível.
