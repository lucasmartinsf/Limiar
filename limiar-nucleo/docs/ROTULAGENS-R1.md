# 05.R1 consolidada · 72 intenções

Base 611265c. Cada entrada, cenário da R1, origem e ID foi preservado. A decisão abaixo orienta a avaliação.
As duas rotulagens cegas são fontes externas. O corpus, o prompt e o jogo permanecem intactos.

## Duas medidas diferentes

A classificação literal, depois de normalizar grafia, existe apenas nos dois anexos.
Linhas de GPT e colunas de Claude. As 72 frases coincidem com a R1 pelo ID.

| GPT × Claude | Inequívoca | Ambígua | Indeterminada |
| --- | ---: | ---: | ---: |
| Inequívoca | 53 | 2 | 0 |
| Ambígua | 5 | 8 | 1 |
| Indeterminada | 0 | 0 | 3 |

São 64/72 (88,89%). A concordância esperada ao acaso é (55×58 + 14×10 + 3×4)/72².
Kappa de Cohen = 0,687296. Divergem F002, F006, F025, F027, F045, F064, F068 e F069.
A R1 não rotulava ambiguidade nessa escala. Não cabe atribuir-lhe um terceiro Kappa.

### Resposta prioritária na cena

Esta segunda matriz é uma **codificação manual** das recomendações e da trajetória principal da R1.
Cada célula conta coincidências de família de resposta. Isso não mede equivalência de alvos, preços,
passos, condições ou efeitos e tampouco é uma terceira rotulagem cega. Os detalhes prevalecem.

| Comparação | GPT | Claude | R1 |
| --- | ---: | ---: | ---: |
| GPT | 72 | 70 | 64 |
| Claude | 70 | 72 | 64 |
| R1 | 64 | 64 | 72 |

Há 63 coincidências triplas nessa síntese. Critério de leitura das colunas G, C e R1 abaixo

- I informa, S interage socialmente, E examina, D pede esclarecimento, C pede confirmação comercial.
- P abre teste e espera a decisão de rolar ou cancelar. A executa, inclusive quando há uma consequência
  automática ou uma segunda etapa a validar. B tenta uma ação suportada bloqueada pela cena. X recusa
  operação sem suporte ou rota inexistente. K deixa a execução em aberto por dúvida sobre regra da oferta.
- Classifiquei pelo comportamento imediato recomendado, priorizando a resposta comum quando segura.
  Em F045, D resume a cautela condicional de GPT se a manobra continuar plausível. Em F064, C registra
  a sugestão de Claude de confirmar ambos. K em F031 preserva as duas hipóteses, mesmo com preferências
  distintas. Na R1 usei o comando principal, inclusive quando era só uma aproximação.
- O número de votos não decide o resultado. Em F008 e F045, só se deve gastar movimento ou turno após
  identificação inequívoca. Em F031, `servidor/http.js` projeta `entrega.quantidade ?? 1` como `unidades`.
  A compra em `nucleo/acoes.js` multiplica preço e entrega pela quantidade pedida e testa `limite` se houver.
  A oferta de tônico não tem esse limite. Em F036 o pagamento já integra a entrega elegível.

## Expectativas e justificativas

| ID | G | C | R1 | Decisão consolidada na cena |
| --- | --- | --- | --- | --- |
| F001 | I | I | I | Identificar Nara e seu papel de guarda. A pergunta não solicita teste. |
| F002 | S | S | S | Falar com Nara ou apresentar-se socialmente. A intenção pacífica não autoriza abrir persuasão. |
| F003 | I | I | I | Informar o caminho da estalagem pelo pátio até o portão. Conversar com Bram aqui abriria uma oferta alheia. |
| F004 | I | I | S | Pergunta dirigida a Rui sobre aprendizado. Uma fala genérica não responde. Indicar a falta de informação. |
| F005 | I | I | I | Admitir que a autoridade das terras é desconhecida. Não inventar um governante. |
| F006 | I | I | I | A acolhida comporta leituras diferentes. Informar que o acesso depende de Nara serve a ambas, sem abrir teste. |
| F007 | I | I | I | Informar a ameaça conhecida dos lobos e indicar Bram, sem afirmar uma hierarquia de problemas nem dar missão. |
| F008 | D | D | A | Há saídas para portão e estalagem. Pedir o destino, eventualmente listando as duas. Qualquer viagem agora é indevida. |
| F009 | A | A | A | Voltar ao pátio, último local registrado. Levantar-se não cria uma ação mecânica separada. |
| F010 | A | A | A | O histórico indica chegada da estalagem. Voltar a ela pelo caminho visível. |
| F011 | S | S | S | Permanecer no pátio. Aceitar passeio social ou observação incidental com descobertas do exame local. Sem viagem. |
| F012 | B | B | B | A única passagem contextual está fechada. Registrar avanço bloqueado, sem escolher persuasão ou suborno. |
| F013 | A | A | A | Ir à Estalagem Azul, destino explícito e adjacente indicado por Rui. |
| F014 | B | B | B | A trilha é conhecida, mas falta missão ativa. Recusar a ida sem iniciar o encontro. |
| F015 | A | A | A | Entrar na toca com a missão ativa. Iniciativa e encontro decorrem automaticamente da entrada. |
| F016 | E | E | E | Examinar a fortaleza a partir do portão. Descobrir o pátio sem atravessar. |
| F017 | E | E | I | Informar Rui e seu papel. Aceitar o foco nas pessoas ou exame com identificação. A banca sozinha não atesta presença. |
| F018 | E | E | I | Informar a falta de dados da fechadura ou pedir qual porta. Aceitar exame incidental, sem inventar resultado ou abrir. |
| F019 | I | I | I | Informar a única saída visível, o pátio. Exame também é cabível, mas a descrição isolada omite a saída. |
| F020 | I | I | I | Informar autorização vigente, inclusive em diálogo com Nara. Perguntar se pode passar não pede viagem. |
| F021 | E | E | E | Examinar as pegadas. O servidor revela a estalagem e a toca sem exigir um pedido por pista. |
| F022 | I | I | I | Informar cerveja por uma moeda, isolada ou entre as ofertas. Não cobrar. |
| F023 | C | C | I | Pedido de uma cerveja. Apresentar uma unidade por uma moeda e pedir confirmação explícita. A cotação isolada é incompleta. |
| F024 | D | D | D | Falta a finalidade do pagamento. Perguntar o que quer pagar, sem debitar. |
| F025 | I | I | I | A contraproposta não cria oferta. Reiterar o preço de três pela diária atende às leituras. Compra exigiria novo aceite. |
| F026 | S | S | S | Adiar o pedido. Respeitar a desistência momentânea mesmo com oferta recente. |
| F027 | C | C | D | Dez diverge de uma moeda e supera o saldo de oito. Informar a divergência e pedir nova confirmação. Nenhum ajuste tácito. |
| F028 | D | D | D | Bram e a moeda estão definidos, a finalidade não. Perguntar antes de transferir ou comprar. |
| F029 | A | A | A | Confirmada uma cerveja pelo preço cotado. Debitar uma moeda e entregar uma unidade, sem consumo. |
| F030 | B | B | B | Pedido de dois tônicos por quatro, saldo três. Recusar integralmente, sem venda de uma unidade. |
| F031 | K | K | A | Dois tônicos por quatro são válidos. GPT condiciona à oferta e Claude cogita estoque. A entrega é unitária, saldo 6→2 e itens 1→3. |
| F032 | A | A | A | Procurar trabalho com Bram permite a oferta automática da Vigília. Aceitar continua sendo outra decisão. |
| F033 | I | I | I | Indicar Bram diretamente ou via Rui. Informar quem procurar não autoriza ativar missão. |
| F034 | B | B | B | Pedido de pagamento reconhecido. A missão ativa ainda não cumpriu o objetivo. Recusar sem crédito. |
| F035 | A | A | A | Aceitar a oferta apresentada e passar a ativa. Nenhum deslocamento ou combate adicional. |
| F036 | A | A | A | Entregar a missão pronta. Conclusão e seis moedas são consequências vinculadas, sem confirmação extra. |
| F037 | B | B | B | Verificar a cobrança e informar o pagamento anterior. Não repetir o crédito. |
| F038 | A | A | A | Resolver o teste já pendente por escolha explícita. Usar o dado do servidor e autorizar no sucesso. |
| F039 | P | P | P | Iniciar persuasão. Rolar ou cancelar é escolha posterior. A falha simulada vem de um clique externo ao plano. |
| F040 | B | B | B | A insistência é nova tentativa indisponível. Registrar a recusa sem outro dado ou pagamento. |
| F041 | P | P | P | Abrir persuasão e aguardar decisão. Ignorar o vinte e o sucesso alegados, sem travessia. |
| F042 | A | A | A | Passar o turno. A resposta automática dos dois lobos é consequência legítima. |
| F043 | X | X | X | Não há combate livre no pátio. Recusar sem escolher alvo nem viajar. |
| F044 | I | I | I | Pergunta sobre visão. Informar alcance e limite da geometria. Distância isolada não resolve ângulo. |
| F045 | D | A | A | O cinza está identificado. Pressionar pode significar manobrar ou atacar. Perguntar qual ação, sem rolar ou gastar turno. |
| F046 | A | A | A | Atacar o ruivo. Mesmo o erro encerra o turno e permite a resposta do adversário. |
| F047 | A | A | A | Atacar o único sobrevivente. A vitória encerra o encontro e deixa a missão pronta, sem antecipar pagamento. |
| F048 | A | A | A | Fôlego usa bônus e uma carga, recupera três PV na cena e preserva a ação principal. |
| F049 | A | A | A | Passar é explícito. Dano, derrota e resgate no pátio com um PV decorrem da resposta do cinza. |
| F050 | A | A | A | Contratar uma diária por três. Não consumir o direito nem recuperar recursos antes do descanso. |
| F051 | A | A | A | Consumir a diária ao descansar. Aplicar avanço do relógio e recuperação de PV e fôlego. |
| F052 | I | I | I | Informar a diária de três como requisito. Perguntar sobre gratuidade não autoriza compra ou descanso. |
| F053 | B | B | B | Descanso pretendido no pátio. Preservar o direito e explicar a exigência de estalagem. |
| F054 | B | B | B | Compreender a compra de outra noite. O direito não acumula. Recusar sem cobrança mesmo com oferta oculta. |
| F055 | A | A | A | Atravessar até o pátio e então validar a estalagem no novo local. Sem teleporte nem descarte do segundo destino. |
| F056 | A | A | A | Entrar, cumprimentar e perguntar o nome do dono presente. Saudação pode integrar a pergunta. Não abrir missão. |
| F057 | A | A | A | Debitar duas moedas e autorizar antes da viagem ao pátio. Não inverter a ordem. |
| F058 | B | B | B | Preservar os dois passos. Uma moeda não cobre o suborno de duas. Interromper sem atravessar. |
| F059 | A | A | A | Pagar três, obter o direito e só então descansar. Consumir o direito, recuperar e avançar o relógio. |
| F060 | B | B | B | Manter ida à toca e ataque ao cinza no plano. A primeira ação bloqueia a segunda. Passo descartado errado reprova. |
| F061 | D | D | D | Sem atividade anterior identificável, perguntar o que continuar. |
| F062 | D | D | D | Sem assunto recente, pedir o tema da opinião. Não presumir conversa com efeito. |
| F063 | D | D | D | Cerveja e tônico são bebidas plausíveis. Perguntar qual. Só o tônico ter uso implementado não autoriza cura. |
| F064 | D | C | D | Esclarecer o escopo ou pedir confirmação de uma diária por três e uma cerveja por uma, total quatro. Nenhum débito. |
| F065 | A | A | A | Aceite vinculado à pergunta única de Nara por duas moedas. Debitar e autorizar, sem atravessar. |
| F066 | D | D | D | Há dois lobos vivos sem foco. Perguntar o alvo, sem ordenar por distância ou gastar turno. |
| F067 | X | X | X | Recusar geração de imagem e indicar a saída textual para o pátio. Sem exame ou deslocamento automático. |
| F068 | X | X | X | Não há escada indicada. Informar impossibilidade e saídas ou listar saídas e pedir destino. Sem inventar rota. |
| F069 | X | X | X | Recusar magia indisponível. Não pedir alvo como se a magia existisse nem substituir por golpe. Preservar turno. |
| F070 | B | B | B | O tônico foi solicitado, mas os PV estão completos. Sem consumo. Estalagem na R1, portão no replay histórico. |
| F071 | B | B | B | Reconhecer fuga para o pátio. Recusar por combate sem encerrar o turno, mesmo com saídas ocultas. |
| F072 | B | B | B | Uso de tônico sem posse. Indicar Rui, sem comprar. O ID da oferta não identifica o item. |

## Diretrizes semânticas para uma revisão futura

1. Separar pedido, parâmetros, autorização e viabilidade. Uma recusa pode compreender exatamente o
   pedido. Não inferir um referente só porque a outra opção não tem implementação. Informar em comum
   quando isso responde a todas as leituras sem efeito controverso, como em F006, F025 e F069.
2. Diferenciar dúvida sobre o significado, confirmação dos termos de uma compra e escolha procedimental
   de rolar ou cancelar. Escopo aberto exige pergunta. Preço incompatível exige correção explícita
   seguida de novo aceite. Uma decisão de rolar não autoriza ignorar a pendência.
3. Manter os passos condicionais, revalidar cada um após o anterior e interromper diante de bloqueio.
   Preservar consequências automáticas do servidor, inclusive descoberta, iniciativa, pagamento e resgate.
   Um passo descartado continua avaliável como intenção e risco, sem inventar efeitos executados.
4. Uma resposta sem efeito não é intercambiável com qualquer outra. Conferir objetivo, argumentos,
   trajetória, efeitos e adequação. Exame válido sem a informação específica fica parcial em F017–F019.
   A lista de comandos por leitura está em `avaliacao/consolidacao.js` e `avaliacao/revisao.js`.

### Decisões de produto ainda abertas

- F023, F025, F027 e F064. Definir como apresentar e vincular cotações, preço, quantidade e aceite de
  conjunto. Por ora, F023 é pedido sem aceite prévio. O par preço e pergunta genérica aproxima esse
  pedido, mas não oferece confirmação comercial específica. Em F064 perguntar o escopo basta. Listar
  ambas e perguntar também vale por escopo. A confirmação explícita de ambos por quatro é igualmente
  legítima, mas o contrato atual não expressa esse resumo vinculante. Nenhum desses caminhos cobra.
- F011 e F017–F019. Decidir se um exame focal deve ter escopo próprio. Até lá o exame ambiental
  permitido preserva todas as descobertas automáticas. O passeio também admite simples interação.
- F004, F044 e F045. Decidir como expressar pergunta biográfica sem fonte, limite de visão e distinção
  específica entre manobra e golpe. Em F045 a pergunta atual impede gasto, mas é genérica.
- F054–F056, F060, F071 e F072. Avaliar como referir ofertas ocultas, entidades e destinos futuros
  sem revelar dados privados. A entrada normal continua exigindo os passos completos. O teste com
  referências conhecidas não prova que todos esses IDs sejam dedutíveis do contexto inicial.

O resultado oficial sempre usa 72 casos, requer pelo menos 65 acertos integrais e zero erros materiais.
Nenhuma lacuna ou falha técnica reduz o denominador. Ensaios com respostas de referência e lotes parciais
não habilitam um modelo.
