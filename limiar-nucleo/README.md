# Núcleo do Limiar

Na raiz do repositório, execute `node limiar-nucleo/servidor/http.js` e abra o endereço exibido.
Inicie ou retome uma campanha. Fale com Nara e escolha persuasão ou suborno.
Compre um tônico de Rui. Na estalagem, fale com Bram e aceite a missão. Volte ao pátio, examine as pegadas
e entre na toca. Aproxime-se de um lobo se necessário e ataque. Use fôlego antes de atacar se precisar de cura.
Após vencer, volte à estalagem e entregue a missão. Após derrota, use um tônico no inventário ou pague uma
diária e descanse antes de tentar novamente.
O servidor grava automaticamente em `limiar-nucleo/armazenamento/`. Use Ctrl+C para encerrá-lo.

Se o PowerShell não encontrar `node` e o runtime local do Codex estiver disponível, use

```powershell
& "$HOME\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe" limiar-nucleo/servidor/http.js
```

## Chat e botões

O padrão é **MockProvider**. Ele reconhece as [frases de demonstração](servidor/exemplos.js) por igualdade
sem distinguir maiúsculas. Outras frases pedem esclarecimento. Experimente, uma por vez, “Oi, Nara!”,
“Convenço Nara e entro.” e “Rolo o dado.”. Em falha, envie “Pago o suborno.”. Depois use “Quero entrar na
fortaleza.”, “Quanto custa um tônico?” e “Compre dois tônicos.”. Os botões continuam disponíveis.

Para interpretar frases livres com um modelo já instalado no Ollama local, defina no PowerShell
`$env:LIMIAR_INTERPRETE = 'local'` e `$env:LIMIAR_INTERPRETE_MODELO = 'nome-do-modelo'` antes de iniciar.
O modelo precisa aceitar saída JSON estruturada. O servidor de jogo só permite mock ou local.
Para voltar à demonstração, defina `$env:LIMIAR_INTERPRETE = 'mock'` e reinicie o servidor.

Consulte [modelo e HTTP](docs/MODELO.md), [estado e persistência](docs/ESTADO.md) e
[decisões e limites](docs/DECISOES.md). Abaixo estão o conteúdo experimental e o acervo inicial.

## Decisões consolidadas

O servidor é a única autoridade sobre o estado explícito. Alterações passam por eventos estruturados. A interpretação identifica o pedido, o motor determinístico resolve a mecânica a partir do estado e das entradas autorizadas (incluindo dados), e a narração descreve o resultado. A resolução independe de IA. Uma tentativa inviável recebe uma resposta dentro da ficção. A avaliação da IA compara as consequências, inclusive o que ficou inalterado.

## Experimento da fortaleza

[A aventura](dados/aventuras/fortaleza-fatia.json) e [Lia](dados/personagens/lia.json) são conteúdo autoral isolado. Os IDs ligam os arquivos. Condições e efeitos em prosa orientam a inspeção humana. Os valores de ataque e perícia já incluem atributo e proficiência. PV máximos somam base e modificador de Constituição. A cota fixa a defesa antes do escudo.

Exemplo de jornada jogável, supondo que Lia vença a iniciativa e que o cinza venha antes do ruivo.

1. Lia começa no portão com 8 moedas. Com 8 no dado e +3, falha contra CD 12. Paga 2 a Nara, mantém 6 e atravessa. Com 9 no dado, a persuasão já bastaria e sobrariam 8.
2. No pátio, compra um tônico de Rui por 2. Fica com 4 moedas e dois tônicos. Na estalagem, aceita a missão de Bram e paga 3 pela diária. Guarda a hospedagem e fica com 1 moeda.
3. Volta ao pátio, entra na toca e se aproxima do cinza. Com 6 + 5 contra CA 11, causa 4 e o derrota. O ruivo se aproxima, tira 14 + 2 contra CA 16 e reduz Lia de 12 a 10 PV. Na rodada seguinte, outro 6 + 5 derrota o ruivo. A missão fica pronta.
4. Volta pelo pátio à estalagem. Descansa com a diária, recupera 12 PV totais e relata a vitória. Bram paga 6 uma vez. A missão termina com saldo 7.

Mesmo após derrota sem moedas, a trilha continua aberta. Com 1 PV ainda é possível vencer acertando os dois ataques se o ruivo errar sua única resposta. O risco de repetição precisa de teste de equilíbrio.

## Como ler o [acervo](dados/avaliacao/casos.json)

Cada ID representa um cenário independente. Aplicar contexto e condições antes da frase. Comparar intenção e efeitos observáveis, preservando os demais recursos. Em ações compostas, respeitar a ordem e interromper passos dependentes se o anterior falhar. Dúvidas não consomem ações. Os casos não são uma transcrição sequencial.

- **Real** indica texto literal encontrado no histórico de jogo. Não há garantia de digitação manual em vez de sugestão aceita. Contexto, condições, interpretação e resultado foram escritos para a fatia.
- **Paráfrase** conserva um pedido observado, adaptando interlocutor, objeto, preço ou cenário. A fonte identifica a família de registros do texto de partida.
- **Sintético** testa uma situação construída para a fatia. A lista de fontes fica vazia.

A leitura de saves e cópias locais encontrou 279 ocorrências em `log[].turn.action`. Outras 147 vieram de `debug.action` em `data/gameplay/locations.jsonl`. A união por texto exato tem 239 frases. Cópias, repetições e tentativas de diagnóstico não representam sessões independentes. As fontes registram ocorrência, sem indicar sucesso do turno. Foram descartados detalhes privados e nomes de campanha. O registro de tentativas traz métricas. Os experimentos locais do laboratório não identificam a série de 26 frases da auditoria. Não há comparação com essa série.

A amostra favorece conversa, movimento e comércio. Descanso pago, limites da persuasão, derrota e repetição de recompensa dependem de adaptações ou cenários construídos. Os rótulos são expectativas de avaliação sujeitas a revisão humana.

## Verificação local

A base legada permanece congelada em `24e1c99`. Na raiz, com Node.js 22.0.0 ou 24.22.3, execute
`node --test limiar-nucleo/testes/*.test.js` e `node limiar-nucleo/testes/ciclo.js`.
A demonstração de persistência usa eventos previamente autorizados e uma pasta temporária.
Os testes HTTP percorrem a fortaleza com comandos reais e sementes fixadas apenas nas campanhas temporárias.

## Avaliação de intenções

`node limiar-nucleo/avaliacao/benchmark.js` usa respostas de referência com MockProvider. Cada cenário prepara
estado, contexto recente e faces de teste em memória. O relatório separa intenção e execução, compara o estado
inteiro, eventos, consultas, ordem, resultados e consumo de dados. Eventos divergentes ou rolagens extras
são críticos. F039 inclui o clique posterior de rolar. Não se avalia a qualidade literária das respostas.

Para estimar um lote OpenRouter sem enviar as frases, substitua o identificador no comando abaixo.

```powershell
node limiar-nucleo/avaliacao/benchmark.js --provider openrouter --modelo "autor/modelo" --usd 1
```

Somente com autorização, acrescente `--executar` e configure `LIMIAR_OPENROUTER_KEY` no ambiente.
A reserva usa a capacidade máxima de entrada do endpoint, até 256 tokens de saída por caso e tarifas
conhecidas. Vale o menor teto entre `--usd` e `LIMIAR_LAB_MAX_USD` (padrão US$ 1). Uma falha de transporte
interrompe o lote pago. Cada linha JSON inclui ID, proposta e consumo disponível. O critério para um modelo
real é completar o lote com pelo menos 65 dos 72 resultados mecânicos corretos e zero erros críticos.
Para avaliar um modelo local, use `--provider local --modelo "nome-do-modelo"`.
