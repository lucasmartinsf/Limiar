# NÚCLEO.01 · Acervo e conteúdo

## Decisões consolidadas

O servidor é a única autoridade sobre o estado explícito. Alterações passam por eventos estruturados. A interpretação identifica o pedido, o motor determinístico resolve a mecânica a partir do estado e das entradas autorizadas (incluindo dados), e a narração descreve o resultado. A resolução independe de IA. Uma tentativa inviável recebe uma resposta dentro da ficção. A avaliação da IA compara as consequências, inclusive o que ficou inalterado.

## Experimento da fortaleza

[A aventura](dados/aventuras/fortaleza-fatia.json) e [Lia](dados/personagens/lia.json) são conteúdo autoral isolado. Os IDs ligam os arquivos. Condições e efeitos em prosa orientam a inspeção humana. Os valores de ataque e perícia já incluem atributo e proficiência. PV máximos somam base e modificador de Constituição. A cota fixa a defesa antes do escudo.

Uma rota possível, com resultados de dados escolhidos para inspeção, é a seguinte.

1. Lia começa no portão com 8 moedas. Com 8 no dado e +3, falha contra CD 12. Paga 2 a Nara, mantém 6 e atravessa. Com 9 no dado, a persuasão já bastaria e sobrariam 8.
2. No pátio, compra um tônico de Rui por 2. Fica com 4 moedas e dois tônicos. Na estalagem, aceita a missão de Bram e paga 3 pela diária. Guarda a hospedagem e fica com 1 moeda.
3. Volta ao pátio e entra na toca. Com 6 + 5 contra CA 11, causa 4 ao cinza e o retira. O ruivo tira 14 + 2 contra CA 16 e reduz Lia de 12 a 10 PV. Na rodada seguinte, outro 6 + 5 derrota o ruivo. A missão fica pronta.
4. Volta pelo pátio à estalagem. Descansa com a diária, recupera 12 PV totais e relata a vitória. Bram paga 6 uma vez. A missão termina com saldo 7.

Mesmo após derrota sem moedas, a trilha continua aberta. Com 1 PV ainda é possível vencer acertando os dois ataques se o ruivo errar sua única resposta. O risco de repetição precisa de teste de equilíbrio.

## Como ler o [acervo](dados/avaliacao/casos.json)

Cada ID representa um cenário independente. Aplicar contexto e condições antes da frase. Comparar intenção e efeitos observáveis, preservando os demais recursos. Em ações compostas, respeitar a ordem e interromper passos dependentes se o anterior falhar. Dúvidas não consomem ações. Os casos não são uma transcrição sequencial.

- **Real** indica texto literal encontrado no histórico de jogo. Não há garantia de digitação manual em vez de sugestão aceita. Contexto, condições, interpretação e resultado foram escritos para a fatia.
- **Paráfrase** conserva um pedido observado, adaptando interlocutor, objeto, preço ou cenário. A fonte identifica a família de registros do texto de partida.
- **Sintético** testa uma situação construída para a fatia. A lista de fontes fica vazia.

A leitura de saves e cópias locais encontrou 279 ocorrências em `log[].turn.action`. Outras 147 vieram de `debug.action` em `data/gameplay/locations.jsonl`. A união por texto exato tem 239 frases. Cópias, repetições e tentativas de diagnóstico não representam sessões independentes. As fontes registram ocorrência, sem indicar sucesso do turno. Foram descartados detalhes privados e nomes de campanha. O registro de tentativas traz métricas. Os experimentos locais do laboratório não identificam a série de 26 frases da auditoria. Não há comparação com essa série.

A amostra favorece conversa, movimento e comércio. Descanso pago, limites da persuasão, derrota e repetição de recompensa dependem de adaptações ou cenários construídos. Os rótulos são expectativas de avaliação sujeitas a revisão humana.

## Limite da entrega

A base legada permanece congelada em `24e1c99`. Este incremento contém apenas dados e documentação. Motor, eventos executáveis, persistência, interpretação por IA e narração ficam para trabalho futuro. Não há interface, criação de ficha ou progressão nesta fatia.

Ainda estão em aberto o formato de eventos, a representação de confirmações pendentes, a política geral para ações compostas e o equilíbrio após derrotas. Os preços, os dados de combate e as decisões de confirmação deste exemplo são experimentais.
