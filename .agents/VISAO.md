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

- O jogador controla ações, pensamentos, falas, consentimento e objetivos do protagonista.
  Narrar em segunda pessoa, com detalhes sensoriais e diálogo natural. Deixar espaço para silêncio,
  humor e rotina. Mostrar consequências em vez de explicar a emoção que o jogador deveria sentir.
- Cada NPC tem motivos próprios e conhecimento limitado. Distinguir o presenciado, o informado por uma
  fonte plausível, o inferido, o suspeitado e o desconhecido. Um rumor leva tempo para circular.
  Uma conversa privada não vira conhecimento coletivo. Personagens podem recusar, enganar ou se enganar.
- Guardar continuidade de tempo, lugar, grupo, ferimentos, recursos e destino dos itens. Preservar
  incerteza quando faltar evidência. Um diário ajuda a explicar o estado. Texto livre não substitui o estado.
- O mundo pode avançar fora de cena. Eventos têm causa, janela e consequências persistentes. Descanso
  pode ser tranquilo. Exploração oferece achados com origem plausível, inclusive ferramentas, registros
  e pistas incompletas. Perdas e fracassos podem abrir outros caminhos.
- Na fantasia própria, evolução orgânica, treino com retornos decrescentes, possibilidades emergentes
  e uma interface de conhecimento limitado são referências de design. Respeitar regras de cada sistema.
  Amizade e romance podem divergir. Evitar reduzir toda interação a otimizar uma barra.
- Combate, inventário, relações, memória longa e simulação de mundo são frentes possíveis.
  Verifique o que já existe antes de propor trabalho. Priorize a menor melhoria jogável observável.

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
