# Decisões e limites

## Arquitetura consolidada

A autoridade do jogo cabe ao servidor. O motor de ações verifica as regras de gameplay, separadamente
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
  A cerveja fica no inventário sem efeito de uso. O tônico só é consumido com ferimento e cura até 4 PV.
  O botão de compra confirma a quantidade integral. Não há controle de estoque.
- A diária é um direito booleano não acumulável, sem expiração definida. Como a aventura não indica duração,
  o descanso avança 480 minutos por decisão experimental, inclusive quando PV e fôlego já estão completos.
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
Os resolvedores aplicam modificadores e determinam resultados. O servidor seleciona código confiável, sem E/S, IA
ou efeitos externos. Retornos assíncronos são rejeitados. Não há isolamento de código arbitrário.

## Combate experimental

- Iniciativa por d20 mais Destreza de Lia (+1). Os lobos usam +0 por falta de modificador declarado.
  Em empate, `rodada.primeiro` e `ordemInimigos` dão prioridade a Lia e depois à ordem da lista.
  A expectativa de F042 pressupõe o cinza como próximo vivo na iniciativa.
- Cada lobo começa a 20 pés de Lia. Movimento de 15 pés por turno e alcance de 5 pés para todos.
  Aproximar reduz só a distância do par escolhido até o alcance. Não há geometria entre lobos nem fuga.
- Uma ação e um bônus por turno. Interpretamos a ação de F048 como bônus de fôlego, disponível antes do
  ataque com ferimento e carga. F048 agora explicita bônus consumido e ação principal disponível.
  Apenas a consequência mudou. Recupera até 5 PV. Tônico permanece exclusivo de fora do combate.
  Atacar ou passar encerra o turno. Cada lobo vivo aproxima-se se preciso e ataca Lia se em alcance.
  No máximo um turno por lobo por confirmação automática, limitado pelo tamanho do elenco.
- O ataque de Lia usa a chave estável `ataque.lia`, independente do alvo. O contador distingue ataques sucessivos.
- Acerto com d20 mais bônus igual ou superior à CA. Espada equipada usa Força e proficiência, lobos usam
  o bônus do perfil. Dano fixo sem críticos, limitado aos PV restantes. Sem regra de CA desarmadurada,
  a entrada exige CA definida. Essas medidas são escolhas da fatia experimental.
- Vitória muda o encontro antes da missão. Derrota descarta os adversários dinâmicos, aplica o resgate e
  permite nova iniciativa com os dois lobos restaurados. Sem custo ou cura extra.

## Limites para a próxima etapa

O movimento usa uma saída por ação. Passagens comuns ficam visíveis antes da visita. A trilha ligada à
missão aparece ao examinar o pátio ou cumprir sua condição. Entrar exige missão ativa e encontro intacto.
Persuasão é o único teste e igualar a CD basta. Enquanto pendente, só rolar ou cancelar resolve a interação.
Uma falha mantém o suborno disponível. Conversas usam respostas locais determinísticas.
Cada interlocutor da fatia oferece no máximo uma missão. Há um único encontro por local na aventura.

Permanecem em aberto a defesa sem armadura e o equilíbrio após derrota.

## Integração de IA

O Gateway, MockProvider, adaptadores local e OpenRouter, catálogo, cotação e estimativa de consumo são
compartilhados. O executor do AI Lab exige snapshots e validadores dos contratos narrativos legados.
`ai/gameplay.js` usa identidades, limites de turnos e registros próprios do legado. Para o núcleo, o serviço
de campanhas mantém a exclusão e o diário, e o benchmark aplica os critérios próprios aos 72 estados.
A interpretação ocupa a exclusão da campanha até completar ou expirar. Campanhas distintas seguem independentes.
Uma proposta estruturalmente válida ainda pode interpretar mal o pedido. O mock não estima esse risco.

## Interpretação 05.R2

O intérprete descreve o pedido. O servidor resolve referências, preço, saldo, antecedente e viabilidade.
Referências não especificadas ficam nulas. Um candidato único é resolvido, e vários candidatos geram uma
pergunta sem gasto. Uma referência textual só é resolvida contra entidades conhecidas no estado da etapa e
só corresponde a quem contém todas as suas palavras. A elegibilidade não desempata identidades nomeadas.
Até dois passos por entrada. Detalhes, medidas e limites em [INTERPRETE-R2.md](INTERPRETE-R2.md).
As regras de compra, suborno e `confirmar` descritas ali valem só no resolvedor histórico da avaliação.
No jogo vale a seção seguinte.

## Consentimento comercial 05.R3.A

Aprovado pelo mantenedor em 2026-12-15, depois da 05.V. Corrige o caminho do jogo sem mudar o contrato do
intérprete.

- Nenhuma saída do modelo debita moedas. Compra, suborno e `confirmar` por texto só criam ou reapresentam uma
  proposta, mesmo quando a frase cita o preço certo. Preço citado não prova consentimento. A função que
  resolve propostas do modelo lança erro se produzir um débito.
- Só dois aceites cobram, e nenhum passa pelo modelo: o botão Confirmar, com o ID da proposta exibida, e a frase
  inteira igual a uma das doze de `aceites` em `nucleo/jogada.js`. A comparação ignora maiúsculas, acentos,
  vírgula, ponto e exclamação. Interrogação ou palavra a mais reprova. A lista não interpreta linguagem.
- Cada aceite vale para uma proposta específica. O ID é o da operação que a exibiu, e ela só existe enquanto for
  o último registro do diário. Outro pedido, um botão ou Desfazer a encerram. Revisão, ID de operação e
  idempotência, que já existiam, impedem o reúso por clique duplo, reenvio ou outra aba.
- A proposta mostra todas as etapas, e o aceite executa só os comandos guardados com elas. No máximo uma etapa
  posterior entra, se puder ser exibida e se o motor não a recusar no estado que o pagamento deixará. Caso
  contrário, a resposta diz o que ficou de fora e por quê.
- As cobranças de um pedido são aceitas ou recusadas inteiras. Pagamento e etapa posterior formam uma operação,
  que Desfazer reverte. Se a etapa posterior falhar, o pagamento permanece, a resposta informa e nada mais é
  tentado. O resultado de dados ou a entrada em combate só existem depois do aceite.
- Os botões de oferta e de suborno continuam cobrando direto: mostram o preço e são um clique explícito.
- Atacar ou aproximar com mais de um adversário de pé, e usar item, exigem que a frase cite o alvo. É uma
  proteção parcial, não prova de intenção. Compara palavras inteiras, não entende sinônimo, plural, negação
  nem condição, e não deve crescer para tentar. “Bebo um gole.” pergunta mesmo com um só item.
- A mesma citação vale para a etapa posterior de uma proposta: usar um item que a frase não cita fica de fora, com o
  aviso. Reafirmar uma proposta não exige citar de novo a etapa que ela já exibe.
- Os IDs do intérprete valem para a cena em que ele respondeu. Se a primeira etapa gasta o item ou deixa a loja, a
  segunda é recusada como qualquer ação impossível, sem trocar o alvo e sem perder o que já foi feito.
- Continuam possíveis erros de intenção sem cobrança, como andar, atacar o alvo citado ou abrir uma conversa que
  a pessoa não pediu. O servidor não tem como detectá-los.
- ALPHA.A1 (“Vou até Bram”): num pedido de uma etapa só, se a frase cita uma pessoa e não cita o destino, o
  deslocamento escolhido pelo intérprete não vale. Com a pessoa ali, Lia fica, e a resposta diz isso e lista as
  saídas. Longe, só vale ir aonde Lia a viu, se o intérprete deixou o alvo nulo, nomeou a pessoa ou esse lugar;
  outro destino pergunta. Pessoa que Lia não conhece recebe a resposta de lugar não reconhecido. O cartão de revisão
  usa a mesma regra.
  Com duas etapas (“Saio e falo com Bram.”), a citação pode ser da outra e nada muda; “Vou até Bram e falo com ele.”
  continua sujeito ao erro. Mesmas palavras inteiras e mesmos limites da citação acima.
- ALPHA.A2 (pergunta pendente): só há pendência quando a resposta exibida termina numa pergunta de sim ou não que
  cita uma única etapa possível agora: “Você quer ir para X?”, “Você quer X por N moedas?”, “Quer fazer assim
  mesmo?” (condição) ou “Quer descansar?”, que o motor acrescenta quando sobra uma única etapa em “Não executado”.
  Perguntas com várias opções, termos vencidos, pedidos com mais de duas etapas, combate e teste pendente não deixam
  pendência. Ela fica em `interacao.pergunta` e tem o vínculo da proposta: vale enquanto o registro que perguntou for
  o último. Um registro nunca guarda proposta e pergunta juntas, e a proposta tem precedência. Só a frase inteira da
  lista `aceites`, decidida pelo servidor antes do intérprete (sem chamada e sem custo), responde: executa só a etapa
  citada, pela revisão do Alpha. “Não”, outra frase, outra ação ou Desfazer gravam outro registro e a expiram. Uma
  compra pendente volta como proposta, com o próprio aceite. O `confirmar` do R3 e os botões não respondem à pergunta.
- ALPHA.A3 (resposta sem cartão): leitura da JOGO.01 item 4. A revisão é exigida para o que altera o estado; uma
  resposta que não muda nada não exige. A mesa só dispensa o cartão quando duas condições do motor valem: a etapa
  traduzida é `informar`, `interagir`, `esclarecer` ou `naoSuportada` (ou a resposta da A1 que não sai do lugar), e a
  prévia, sem dados e sem gravar, não tem evento, termos, proposta nem pergunta. Exige um pedido de uma etapa, vindo
  do intérprete, sem proposta ou pergunta aberta (o novo registro as encerraria), sem combate e sem teste pendente.
  Botões, aceites e o “Sim” da A2 passam sempre pelo cartão; tipos mutáveis também, mesmo quando falham sem efeito.
  A resposta grava o mesmo registro da confirmação (`revisada`), na mesma escrita da sessão, sob a trava e com a
  versão da reserva; se a sessão mudou durante a espera, volta o cartão, sem nova chamada. A linha “Entendido como:
  … · nada mudou no jogo.” é montada pelo servidor com o rótulo de `intencoes.rotulo` (sem palavras do modelo) e fica
  só na tela Alpha, fora do diário da campanha. A parada pedida durante a espera vale se, depois da revisão vista,
  só houver respostas diretas. `playtest.diretas` conta essas respostas.
- ALPHA.A6 (saída com despedida e “Sim” sem pergunta): decisão do mantenedor de 23/12/2026, que substitui a A1 só
  neste caso. A frase não distingue “Vou até Bram” de “Me despeço de Bram e saio”; com a pessoa citada presente, quem
  joga decide, sempre antes do deslocamento. Se o intérprete deu um alvo, como ID ou texto, que é uma saída visível, o
  cartão propõe esse lugar com o aviso “Você citou Bram, que está aqui. Se confirmar, Lia sai daqui.”; se o motor
  recusa a passagem, o cartão mostra a recusa no lugar do aviso. Com alvo nulo e uma única saída visível que o motor
  aceita, Lia fica, a resposta continua direta (exceção da A3, reconhecida pela etapa oferecida) e termina em “Quer ir
  para X?”, com a pendência da A2. Nos demais casos, a A1 não mudou. O lugar do intérprete só vale em quem mostra o
  cartão (`cartao` em `jogada.resolver`, usado pela revisão do Alpha). A rota de texto do núcleo executa sem cartão e
  continua recusando essa saída.
  A resposta de condição só termina em “Quer fazer assim mesmo?” quando a pergunta foi registrada. Sem registro (em
  combate, alvo não reconhecido, item não citado, duas etapas), termina em “Se quiser, peça sem a condição.”

`nucleo/intencoes.js` é o resolvedor histórico e não mudou. O jogo usa `nucleo/jogada.js`. A especificação
previa alterar `intencoes.js`; o módulo separado evita confundir os dois caminhos e mantém reproduzíveis as 216
avaliações da 05.V.

## Respostas de esclarecimento 05.RESP.01

Aprovado pelo mantenedor em 2026-12-16 (opção A: a proposta comercial expira como na R3.A) e liberado após o encerramento
da 05.QA. Muda só o texto de `esclarecer` quando o servidor não reconhece um candidato, em `nucleo/jogada.js`.

- A primeira situação que valer decide a resposta: teste pendente, proposta que o pedido acabou de encerrar, combate,
  cena livre. Com candidato reconhecido, a pergunta já era específica e não mudou.
- Com proposta aberta, o texto mostra os termos no passado e diz para pedir de novo. Ele não renova nem cobra, e “sim”
  ou o botão antigo continuam sem efeito depois dele.
- No combate, a pergunta lista os adversários de pé. Na cena livre, lista ofertas disponíveis e saídas, com a marca de
  bloqueada. Tudo vem das mesmas consultas que já escondem o que Lia não conhece. Itens e pessoas ficam de fora.
- Os termos antigos e os avisos “Nada foi cobrado.” e “Nenhuma ação foi gasta.” só aparecem quando o esclarecimento é a
  primeira etapa. Depois de outra etapa vale a cena nova, e o aviso poderia contradizer o que já foi feito.
- O `detalhe` do intérprete não é lido nem repetido. Não há código de motivo nem outra inferência.
- O instrumento `r3b.2`, os casos e os resultados não mudaram. Reproduzir as 128 respostas da QA exige o código do
  checkpoint `2929845`.

## Contrato experimental 05.R3.B

Autorizado pelo mantenedor em 2026-12-16, só para preparar o experimento offline. O tratamento de condições e a
correção da resposta de trabalho pago são escolhas do executor, a conferir na revisão. Descrição completa em
[INTERPRETE-R3.md](INTERPRETE-R3.md).

- O padrão do jogo continua `nucleo-05r2`. As versões `nucleo-05r2c`, `nucleo-05r2i` e `nucleo-05r3` só valem quando
  pedidas pelo nome, e todas passam pelo mesmo caminho protegido da R3.A.
- Uma condição não autoriza a ação. No R3, `detalhe` preenchido em uma ação sem cobrança leva a uma pergunta. Em compra
  ou suborno, leva a uma proposta que vale só pelos termos escritos. O servidor olha se o campo existe e não lê o texto.
- A resposta sobre trabalho já pago informa o pagamento. É a única mudança visível no jogo atual. Está em `jogada.js`,
  e o resolvedor histórico não mudou.
- A origem de Lia é calculada dos deslocamentos confirmados no diário e enviada só ao intérprete.
- A triagem escolhe ou descarta configurações. Ela não aprova modelo, não muda o padrão e não inicia a 06.

## Narrador 06.P

O narrador recebe só fatos confirmados: o estado anterior e o registro da confirmação, projetados por
allowlist. Ele nunca lê a proposta do intérprete e nunca produz eventos. A prosa é só texto, sem validação
semântica. Sem narração válida, o texto é a resposta determinística, e o resultado de jogo não muda.
Uma rota própria (`narrador`), uma tentativa e só MockProvider nesta etapa. A ligação ao fluxo, a persistência
e o Desfazer da narração ficam para a 06. Detalhes em [NARRADOR-06P.md](NARRADOR-06P.md).


## Consumíveis narrativos ALPHA.A4

Especificação em `.agents/tasks/ALPHA.A4.md`, revisada pela Têmis. No primeiro playtest, Lia comprou cerveja e não
conseguiu bebê-la, porque `acoes.usar` só aceitava itens com `uso`.

- Item sem `slot` e sem `uso` é consumível narrativo. Se Lia o possui, usar gasta 1 e não tem outro efeito, com
  qualquer PV. O texto vem do motor e é genérico ("Item consumido: Cerveja."). Sem o item, a recusa nomeia o item
  pedido ("Você não tem Cerveja.") e não cita tônico nem Rui.
- Ordem em `acoes.usar`: consumível narrativo; depois item com `uso` (tônico), que só é gasto quando cura e mantém o
  texto literal "Sem tônico. Procure Rui no pátio."; por fim item com `slot` ou desconhecido, "Não pode usar esse item."
- O botão "Usar" aparece para consumível narrativo fora de combate e sem pendência, com qualquer PV. Para itens com
  `uso`, só com PV incompletos. No cartão do Alpha, o efeito do consumível narrativo é "Consumir 1 unidade do item, sem
  outro efeito no jogo.", sem prometer PV; o tônico mantém o texto de cura.
- `fortaleza-fatia.json` e `conteudo.js` não mudaram: o hash da aventura entra em cada campanha e outro conteúdo daria
  `409 aventura_incompativel`. Um teste fixa o hash atual.
- Limite: a regra é implícita. Um item futuro sem `slot` que não deva ser gasto (chave, carta) terá de declarar isso no
  conteúdo, o que já muda o hash da aventura. Efeitos mecânicos da cerveja são decisão de design do mantenedor.
