# Limiar para quem chega ao projeto

## O que Lucas quer jogar

Uma mesa de RPG em que o jogador possa agir em linguagem natural, compreender as consequências
e confiar que o mundo lembrará do que aconteceu. O prazer vem de tomar decisões próprias, conversar
com pessoas com interesses distintos e descobrir possibilidades que as regras sustentam.
Uma partida deve continuar fazendo sentido após uma falha, uma pausa ou a reabertura de um save.

O teste central é conseguir explicar, para cada mudança, o que o jogador tentou, o que o mundo permitiu,
o que de fato mudou e o que o personagem pôde perceber. Um texto bonito que encobre uma ação incorreta falha.
Uma lista de comandos tecnicamente correta ainda pode deixar a partida cansativa.

## Três camadas que não devem se confundir

1. O produto é o jogo. O desenvolvimento usa agentes nomeados. Os perfis de desenvolvimento não são NPCs,
   modelos do jogo, provedores, nem novos componentes da arquitetura em execução.
2. O núcleo ativo em `limiar-nucleo/` é uma fatia experimental. Consulte seu AGENTS.md, README,
   docs/MODELO.md, docs/ESTADO.md e as seções pertinentes de docs/DECISOES.md. Há servidor de campanhas
   e sessão experimental do Alpha com entradas distintas. Reproduza na entrada da tarefa.
   A documentação da Mesa e do Narrador na raiz também descreve o legado. Preserve-o isolado.
3. A ambição de longo prazo inclui campanhas duradouras e sistemas diferentes, com regras próprias.
   Uma convenção de uma campanha não vira regra universal. Não importar material privado ou biblioteca externa.
   Use aventuras sintéticas. O que segue como visão não constitui autorização de implementação.

## Caminho de uma intenção

- Texto livre expressa fala, pergunta, hipótese, plano ou tentativa. O intérprete propõe uma leitura.
  O contexto pode limitar opções. Uma proposta não basta para mudar dinheiro, posição ou missão.
- O núcleo resolve referências, valida pré-condições e determina consequências. Consulte
  `nucleo/referencias.js`, `etapas.js`, `jogada.js` e `acoes.js` conforme a hipótese.
  Alterações passam por `eventos.aplicar()`. Preserve validação, atomicidade, IDs e proveniência.
  Objetos entram na lógica pura. Disco e HTTP ficam em `servidor/`.
- A borda controla sessão, revisão, armazenamento e autorização. O navegador recebe projeção pública.
  Em uma falha, diferencie pedido enviado, resposta recebida, recibo confirmado e ação aplicada.
  Repetir um pedido não pode duplicar um efeito. Desfazer uma ação não estorna inferência já consumida.
- O narrador experimental 06.P recebe fatos confirmados e públicos. Não emite eventos nem decide pelo jogador.
  A resposta determinística preserva o resultado quando a prosa falha. Não presuma integração ao Alpha.
  Verifique o fluxo vigente antes de tocar nessa fronteira.
- A seleção do intérprete documentada em docs/ALPHA-INT-01.md dentro do núcleo usa GPT-6 Luna como principal
  e GPT-5.1 como alternativa mediante outra ordem. Não há troca automática. O 80/20 do desenvolvimento
  não muda essa seleção. Não alterar parâmetros congelados, teto ou conjunto cego sem decisão específica.
  Use mock local e dados temporários. Sem provedor pago, chave, sessão real ou repetição de benchmark por padrão.

## Como uma boa campanha se comporta

Parte destas ideias vem das diretrizes originais da campanha do Wyrdal, anteriores à arquitetura atual. Elas ficam
em três categorias. Só a primeira vale para toda a plataforma. Nenhuma delas autoriza implementação por si só.

### 1. Princípios universais do produto

Valem para qualquer sistema e campanha.

- Autonomia do jogador: ele controla ações, pensamentos, falas, consentimento e objetivos do protagonista.
  Nunca executar uma ação diferente da intenção.
- Autoridade mecânica do servidor: a IA interpreta e narra, e o motor decide o que acontece.
- Conhecimento limitado dos NPCs: cada NPC tem motivos próprios e sabe só o que presenciou, ouviu de uma fonte
  plausível ou inferiu. Uma conversa privada não vira conhecimento coletivo. NPCs podem recusar, enganar ou se enganar.
- Persistência: tempo, lugar, grupo, ferimentos, recursos e destino dos itens continuam valendo após pausa,
  falha ou reabertura. Um diário ajuda a explicar o estado, mas texto livre não o substitui.
- Coerência: narrativa e estado contam a mesma história. Na falta de evidência, preservar a incerteza.

### 2. Preferências configuráveis de narrativa

São o padrão atual, ajustável por campanha.

- Narração em segunda pessoa, com detalhes sensoriais e diálogo natural.
- Espaço para silêncio, humor e rotina. Descanso pode ser tranquilo.
- Mostrar consequências em vez de explicar a emoção que o jogador deveria sentir.

### 3. Referências de design para sistemas e campanhas

São mecânicas particulares de sistemas e campanhas, como o universo original do Wyrdal. Servem de inspiração e
seguem as regras de cada sistema. Nenhuma vira regra universal sem decisão de Lucas.

- Treinamento com retornos decrescentes e progressão por experiência vivida.
- Possibilidades emergentes e uma interface de conhecimento limitado.
- Sistemas de relacionamento: amizade e romance podem divergir. Evitar reduzir toda interação a otimizar uma barra.
- Mundo que avança fora de cena: eventos com causa, janela e consequências persistentes. Rumores levam tempo
  para circular.
- Exploração com achados de origem plausível, inclusive ferramentas, registros e pistas incompletas. Perdas e
  fracassos podem abrir outros caminhos.
- Combate, inventário, relações, memória longa e simulação de mundo são frentes possíveis. Antes de propor
  trabalho, verifique o que já existe e priorize a menor melhoria jogável observável.

## Aprendizados para o próximo ciclo

Na base 679ab22, o PR #41 já integrou correções de foco, diário e retomada. Os registros de entrega podem
representar um momento anterior ao merge. Confira Git, tarefa vigente e testes. Os exemplos abaixo são relatos
de playtest e critérios propostos. Reproduza antes de concluir a causa ou afirmar que o defeito persiste.

| Entrada sintética | O que verificar |
|---|---|
| “Vou até Bram”, com Bram presente | Não sair do local por associação do nome a outro lugar. Verificar também NPC ausente, ambíguo e destino explícito. |
| “Sim” após uma pergunta | Identificar a pergunta válida. Nunca reutilizar consentimento de outro turno, preço ou sessão. |
| “Cerveja” após escolha de bebida | Distinguir resposta contextual de compra autorizada. Confirmar o custo aplicável antes do efeito. |
| “Pergunto o preço e depois decido” | Informação sem débito, item ou compromisso. |
| Ação composta seguida de retomada | Preservar ordem e efeitos únicos. Distinguir duplicação do diário de execução duplicada. |
| NPC ausente durante conversa privada | Nenhum segredo aparece na fala sem uma fonte plausível. |

Começar pelo risco de alteração involuntária. Fixar cenário, estado anterior e resposta simulada do intérprete.
Comparar proposta, resolução, evento e projeção. Se a proposta original não está disponível, não atribuir culpa
ao modelo. Isolar as hipóteses com mocks. Depois avaliar continuidade das perguntas e clareza da interface.
Uma nova sessão humana pode revelar se o diálogo flui. Testes automáticos não provam diversão.
