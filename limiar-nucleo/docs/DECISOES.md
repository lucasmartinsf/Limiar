# Decisões e limites

## Arquitetura consolidada

A autoridade do jogo cabe ao servidor. O futuro motor de ações verificará as regras de gameplay, separadamente
da interpretação da intenção e da narração. Dadas as mesmas entradas autorizadas, a resolução deve ser
determinística e independente de IA. A avaliação considera efeitos e ausências de efeito. Uma tentativa
inviável pede uma resposta dentro da ficção. Eventos inválidos são erros internos.

O estado explícito é suficiente para continuar a campanha com sua aventura. Cada evento produz uma nova
versão em memória, sem alterar a anterior. Copiar e verificar o estado inteiro é uma escolha proporcional ao
tamanho da fatia. A [fronteira de confirmação](ESTADO.md) é uma ação, incluindo seus eventos e rolagens.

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

## Disco e concorrência

Um escritor por campanha por vez no processo. Não há coordenação entre processos ou caminhos alternativos
que apontem para a mesma pasta. O serviço não retém estados em cache. Cada confirmação reescreve o envelope
inteiro. O diário cresce sem expiração, com custo de leitura, verificação e escrita crescente.

O temporário exclusivo fica no diretório do destino. Usamos `writeFile` com `flush`, seguido de `rename`.
Se o Windows bloquear a substituição, a operação falha sem apagar o destino. Restos de temporários não entram
na listagem. Testes interrompem a escrita e simulam recusa da substituição, inclusive durante Desfazer.
Não há garantia contra queda de energia, defeito físico ou edição deliberada do arquivo. Uma resposta perdida
após a substituição pode ser recuperada repetindo o pedido com o mesmo ID.

O hash integral da aventura mudou com as coleções por ID. Os saves do NÚCLEO.02b continuam em disco,
incompatíveis com a aventura atual. Até alterações de descrição invalidam a abertura. Erros de leitura,
JSON, integridade ou compatibilidade interrompem a carga. Não há reparo, recuperação ou migração automática.

## Rolagens

Cada campanha nasce com 32 bytes aleatórios privados. HMAC-SHA-256 recebe contador, chave lógica,
quantidade, lados, índice do dado e índice de tentativa para descarte de viés. O resolvedor escolhe uma
chave mecânica estável (1 a 64 caracteres, letra minúscula inicial, letras minúsculas ASCII, dígitos,
ponto, sublinhado ou hífen), independente da frase livre ou do ID HTTP. Cada grupo usa 1 a 100 dados iguais
com 2 a 1000 lados. Uma ação pode chamar o gerador várias vezes.
O contador avança uma vez por grupo confirmado. A semente não muda e Desfazer restaura o contador.
Repetir a mesma chave e configuração nessa posição gera as mesmas faces, independentemente de revisão
ou ID de transporte. Inserir ou reordenar ações que consomem dados pode mudar as faces seguintes.
Não há modificadores nem adjudicação. O servidor deve selecionar resolvedores confiáveis, sem E/S, IA
ou efeitos externos. Retornos assíncronos são rejeitados. Não há isolamento de código arbitrário.

## Regras fixas reservadas ao futuro motor

Igualar a CD ou a CA basta. Comprar requer vendedor presente e confirmação, sem entrega parcial nem limite
de estoque. A espada soma proficiência. Apenas vivos agem ou são alvos. Não há saída durante o combate.
Vitória e derrota encerram o combate. Derrota restaura os inimigos. Só se cura quem está ferido, com tônico
fora do combate ou fôlego durante o combate. Essas decisões não são opções configuráveis nem regras executadas
neste incremento. A recuperação de PV por descanso permanece um efeito declarado da hospedagem.

## Limites para a próxima etapa

O movimento usa uma saída por ação. Passagens comuns ficam visíveis antes da visita. A trilha ligada à
missão aparece ao examinar o pátio ou cumprir sua condição, mas destinos de encontro ainda estão desativados.
Persuasão é o único teste. Enquanto pendente, só rolar ou cancelar resolve a interação.
Uma falha mantém o suborno disponível. Conversas usam respostas locais sem interpretação de texto.
O futuro motor de comércio e missões precisa verificar elegibilidade e agrupar consequências como débito e entrega.
Idempotência técnica não impede que IDs diferentes sejam usados para solicitar a mesma recompensa.

Permanecem em aberto a duração do descanso, a defesa sem armadura e o equilíbrio após derrota.
