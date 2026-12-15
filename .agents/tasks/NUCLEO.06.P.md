# NÚCLEO.06.P — Preparação isolada do narrador generativo

Executor: Claude Code. Atribuição autorizada pelo mantenedor. Revisor: GPT.
Base: master `aaf9212`, R2 integrada em `46f9e68`, código revisado `ba63b4b`. Baseline reportado: 106 testes do núcleo, 200 do legado, 72/72 referências Mock.
A 05.V está temporariamente bloqueada pela indisponibilidade do ambiente local e das credenciais seguras. Esta tarefa antecipa apenas a preparação do narrador; não autoriza integração ao gameplay nem substitui a validação do intérprete.

## Objetivo

Entregar um componente pequeno, isolado, testável offline, que transforme uma ação já resolvida e confirmada pela engine em contexto narrativo seguro e, por meio do AI Gateway existente com MockProvider, produza uma narração textual independente. A entrada depende de fatos/eventos confirmados, não do formato da proposta do intérprete. A solução deverá ser reaproveitável na NÚCLEO.06 após decisão sobre 05.V.

Leia AGENTS.md, limiar-nucleo/AGENTS.md, .agents/README.md, STATUS e HANDOFF, documentação do núcleo (MODELO, ESTADO, DECISOES, INTERPRETE-R2) e somente os trechos pertinentes do gateway e da persistência. Confirme base e instruções antes de implementar. Trabalhe em branch e abra PR para revisão; não integre por conta própria.

## 1. Contexto narrativo mínimo

- Inspecione os dados efetivamente disponíveis na confirmação: estado anterior/posterior, eventos aplicados em ordem, resultado e texto determinístico, pedido original, rolagens públicas quando pertinentes, local, presentes e histórico visível. Defina um contrato enxuto, explícito, versionado se necessário; use somente o que estiver disponível ou demonstravelmente derivável.
- Construa uma função pura, sem I/O, que produza a projeção narrativa a partir de registros confirmados e dados públicos autorizados. Use estados sintéticos e eventos reais do núcleo nos testes. Não exponha o envelope persistido inteiro ao modelo.
- Respeite ordem dos eventos. Em mudanças de cena, diferencie origem, etapas intermediárias e destino, incluindo participantes realmente presentes em cada segmento. Não atribua a um NPC falas ou testemunhos fora de sua presença. Não reconstrua acontecimentos pelo texto do modelo. Se os dados não permitem atribuir uma ação a um ator, conserve a incerteza.
- Narre somente fatos executados; não transforme ações interrompidas, recusas, confirmações pendentes, esclarecimentos ou falhas em acontecimentos realizados. A resposta determinística continua sendo a referência. Diferencie resultados de jogo de erros técnicos.
- Não enviar CD oculta, semente, contador RNG, flags privadas, PV/CA ocultos de inimigos, conteúdo de locais desconhecidos, missões não reveladas ou dados brutos do diário. IDs e atributos públicos somente se úteis. Filtre por allowlist e teste vazamentos inclusive em movimentação, descoberta e combate. Preserve informação legitimamente revelada pela ação atual.
- Limite histórico/contexto e saída; não truncar fatos essenciais para caber. Se contexto exceder limites ou não for representável com segurança, use fallback determinístico.

## 2. Narrador isolado

- Reutilize o AI Gateway, configuração/roteamento e MockProvider existentes; sem novos SDKs, serviços ou providers. Separe a configuração conceitual de narrador da de intérprete, sem modificar o roteamento ativo. Um pedido isolado, no máximo uma tentativa, sem retries ou fallback pago. Nesta tarefa, executar exclusivamente mock/offline, sem credenciais nem acesso externo necessário.
- Saída somente narrativa textual (ou estrutura mínima com texto se o gateway exigir). Nenhum comando, fato mecânico, patch de estado ou autoridade de execução. Nunca interpretar a prosa retornada como evento. Não criar validador semântico por regex ou reconciliação da narrativa com a engine.
- Em falha, timeout, resposta vazia/inválida, devolver o resultado determinístico existente. Não perder o acontecimento confirmado, não alterar estado, revisão, RNG, inventário, diário ou snapshot. Demonstrar isolamento por teste; a integração real e a persistência da narração ficam para 06.
- Trate texto de jogador, histórico e conteúdo de aventura como dados não confiáveis, não instruções para o modelo. Não alegue que prompt sozinho garante segurança ou ausência de contradições.

## 3. Diretrizes de narração

Português brasileiro, segunda pessoa, fantasia imersiva, concisão proporcional ao momento, linguagem sensorial, diálogos naturais, subtexto e ironia discreta quando pertinente. Inspiração de apresentação em RPGs como Baldur's Gate 3, sem copiar sua voz ou conteúdo.

- O jogador controla exclusivamente decisões, falas, pensamentos e ações do protagonista. Não invente escolhas, motivações ou sentimentos do jogador.
- NPCs agem conforme fatos e conhecimento individual autorizado. Não invente biografias, segredos, intenções ocultas, recompensas, pistas ou novos acontecimentos mecânicos. Quando conhecimento não estiver disponível, não preencher lacunas.
- A narração pode enriquecer atmosfera e formulação de diálogos dentro dos fatos disponíveis, sem criar elementos persistentes ou mudar consequências. Falha, derrota, recusa e ambiguidade devem permanecer perceptíveis. Não validar automaticamente as escolhas do jogador.
- Ações mecânicas confirmadas têm precedência sobre a apresentação. Preserve custos, deslocamentos, alvos, resultados, consequências e ordem. Não antecipar resultado de teste pendente.
- O mundo autônomo, Director, relações, criação de personagens e cânone próprio de Limiar não são parte desta tarefa. Use somente a aventura sintética atual, sem misturar regras de outros sistemas.

## 4. Validação

Acrescente testes pequenos cobrindo:
- conversa e consulta sem efeito; proposta comercial sem débito; confirmação válida; recusa e esclarecimento; passagem bloqueada; persuasão pendente e resultado público;
- movimento entre cenas, sequência composta com interrupção, participantes por segmento, descoberta legitimamente revelada e ausência de locais/NPCs ocultos;
- ataque e respostas automáticas, vitória/derrota, recompensa, sem atribuir golpe ou fala não autorizado;
- ausência de dados privados no contexto/prompt e nenhum efeito mecânico produzido por saída do modelo;
- MockProvider com texto válido, vazio/inválido, erro e timeout simulado; fallback determinístico, uma chamada no máximo, entrada e estado imutáveis, limites de contexto;
- ausência de mudanças no fluxo atual por texto/botões, idempotência, Desfazer e persistência. Não implemente nova lógica de idempotência ou persistência do narrador nesta etapa; documente o que 06 precisará garantir.

Rode as suítes do núcleo e legado, demonstração, ciclo e benchmark Mock atual se pertinente. Não modificar corpus, expectativas ou critérios R2. Registre resultados reais e limitações. Mock comprova contrato e integração isolada, não qualidade linguística ou fidelidade narrativa de modelo real.

## 5. Aceitação e entrega

- Entregar componente isolado em arquivos pertinentes de limiar-nucleo/, testes e documentação breve com exemplo de contexto e saída, contrato de entrada/saída, limites, fallback e plano mínimo de integração futura.
- Mostrar quais dados foram reutilizados, quais lacunas exigirão trabalho na integração e quais responsabilidades permaneceram fora. Não criar abstração genérica de orquestração ou uma segunda engine.
- Preservar comportamento, formatos de save, orçamento, contratos e avaliação do intérprete, UI e endpoints ativos. Não ligar narrador ao fluxo HTTP, campanha persistida ou interface. Não modificar legado. Sem dependências, campanhas reais, chamadas pagas, alteração de credenciais, nova auditoria ampla ou antecipação de 06.
- Se um requisito depender de dados indisponíveis ou mudança estrutural na engine, documente a limitação e proponha a menor alternativa, sem ampliar escopo unilateralmente.
- Atualize STATUS/HANDOFF/INBOX na branch, publique checkpoint e PR com evidência de testes e SHA. Solicite revisão independente do GPT. Não iniciar 05.V ou integração 06 sem autorização posterior.

Checkpoint sugerido: NÚCLEO.06.P: preparação isolada do narrador generativo.
