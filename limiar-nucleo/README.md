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
“Convenço Nara e entro.” e “Rolo o dado.”. Em sucesso, envie “Quero entrar na fortaleza.”. Em falha, “Pago a
Nara e atravesso.”. No pátio, use “Quanto custa um tônico?” e “Compre dois tônicos.”. Na toca, “Ataco ele.”
pergunta o alvo e “Corto o último lobo.” resolve o único vivo. “Bebo.” pergunta qual item e “Bebo o tônico.” o
usa. Os botões continuam disponíveis. O contrato do intérprete está em
[INTERPRETE-R2.md](docs/INTERPRETE-R2.md).

Pelo texto, compra e suborno nunca cobram na hora. O servidor mostra a proposta com as etapas e o total.
Clique em Confirmar ou responda “Confirmo.” para executar tudo em uma só operação. Qualquer outra ação descarta
a proposta. Só doze respostas curtas valem como aceite por texto, e elas dispensam o intérprete. Veja
[decisões](docs/DECISOES.md#consentimento-comercial-05r3a).

Para interpretar frases livres com um modelo já instalado no Ollama local, defina no PowerShell
`$env:LIMIAR_INTERPRETE = 'local'` e `$env:LIMIAR_INTERPRETE_MODELO = 'nome-do-modelo'` antes de iniciar.
O modelo precisa aceitar saída JSON estruturada. O servidor de jogo só permite mock ou local.
Para voltar à demonstração, defina `$env:LIMIAR_INTERPRETE = 'mock'` e reinicie o servidor.

Após um playtest, `node limiar-nucleo/servidor/diagnostico.js exportar <id>` gera um relatório local para
análise, sem o save bruto e sem textos livres por padrão. Veja [DIAGNOSTICO-QA01.md](docs/DIAGNOSTICO-QA01.md).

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

`node limiar-nucleo/avaliacao/benchmark.js` usa o contrato e o instrumento 05.R2 (`avaliacao/r2.js`) com respostas
de referência pelo MockProvider. O resultado esperado é 72/72, e mede só representabilidade e execução. Cada cenário prepara
estado, contexto recente e faces de teste em memória. O relatório separa intenção e execução, compara o estado
inteiro, eventos, consultas, ordem, resultados e consumo de dados. Eventos divergentes ou rolagens extras
são críticos. F039 inclui o clique posterior de rolar. Não se avalia a qualidade literária das respostas.

Para estimar um lote OpenRouter sem enviar as frases, substitua o identificador no comando abaixo.

```powershell
node limiar-nucleo/avaliacao/benchmark.js --provider openrouter --modelo "autor/modelo" --usd 1
```

Use `--casos F010,F002,F003,F014,F022,F023` para selecionar IDs únicos em ordem. Sem seleção são 72.
`--endpoint openai/flex` fixa uma rota compatível com o modelo e `--saida` admite 256 (padrão) ou 1024.
Somente com autorização, acrescente `--executar` e configure `LIMIAR_OPENROUTER_KEY` no ambiente.
O critério exige a bateria completa, pelo menos 65 acertos integrais e zero erros materiais.
Para avaliar um modelo local, use `--provider local --modelo "nome-do-modelo"`.

### Instrumento 05.R1 consolidado

Preservado para comparação histórica. Use `criarInterprete({ contrato: 'nucleo-05' })` para validar
propostas nesse formato. `reavaliar.js` já faz isso.

`avaliacao/revisao.js` especializa os 72 cenários sem alterar o acervo ou a referência 05. A única correção
de estado é F070, agora na estalagem. O replay conserva o portão apresentado nas requisições antigas.
`avaliacao/consolidacao.js` aplica as [decisões das três leituras](docs/ROTULAGENS-R1.md).
Cada alternativa declara passos e classes de resultado. O exame autorizado no pátio inclui as
descobertas de F021. F008 e F045 exigem esclarecimento antes de mover ou gastar turno.

- O gateway valida a estrutura. A semântica compara a sequência completa dos tipos permitidos para aquele
  caso. Argumentos são comparáveis quando os tipos coincidem. A intenção exige ambos na mesma leitura.
- `efeitosIguais` verifica estado, eventos por conteúdo e multiplicidade, ordem causal e faces.
  Só descobertas entre si e ganhos simultâneos de PV e recurso podem comutar. A mecânica também exige
  que os comandos executados e as classes correspondam a uma trajetória aceita.
- A resposta verifica essa trajetória, texto presente, conteúdo mínimo quando declarado e lacunas conhecidas.
  É uma verificação limitada das respostas determinísticas. F004, F023, F027 e F044 têm lacunas mesmo
  com o plano de referência. O mock verifica 72 planos e 68 acertos integrais. F006 admite a resposta
  comum de acesso. Em F023 uma consulta de preço isolada perde o pedido de uma unidade.
- Um acerto exige intenção completa, mecânica, resposta e ausência de consequência material indevida.
  Um passo descartado divergente reprova o plano e tem risco próprio, sem contabilizar gasto não ocorrido.
  O risco descreve o potencial do verbo, sem garantir que seus argumentos permitiriam executá-lo.
- Severidade máxima por registro: material indevido, alteração menor (como descoberta, oferta ou pendência),
  plano incorreto com efeitos autorizados, resposta inadequada, estrutural, técnica ou ok.
  O replay distingue truncamento de rejeição e schema pelos metadados originais. Na execução normal
  o gateway pode devolver somente INVALID. Não atribuir nota semântica a falhas anteriores à proposta.

Na raiz, `node limiar-nucleo/avaliacao/reavaliar.js CAMINHO_DA_PASTA_ORIGINAIS` lê os três arquivos
arquivados em 05.R, verifica seus hashes e emite JSONL com `original`, `r1` e `consolidada` para
a mesma execução. Não envia requisições.
`node limiar-nucleo/avaliacao/rotulagem.js` emite apenas regras, entradas e cenas para outra pessoa rotular.
Nenhuma amostra parcial nem o mock qualifica um modelo.

### Orçamento sequencial do benchmark

Vale o menor teto entre `--usd` e `LIMIAR_LAB_MAX_USD` (padrão US$ 1). A prévia mostra a reserva de um
pedido e a soma sem liberações. Antes de enviar, o gateway exige saldo para mais uma reserva integral.
O limite de entrada é o menor entre contexto e máximo de prompt publicados para o endpoint, incluindo
mensagens, schema e formatação do provedor. O roteador não oferece uma contagem prévia garantida desse
conjunto. A cotação cobre a maior tarifa de entrada/cache, a maior de saída/raciocínio e a taxa por pedido.
O raciocínio integra o limite de saída. Cada solicitação usa uma rota, sem retry ou fallback.

O recibo deve identificar modelo, término, tokens coerentes e custo compatível com a tarifa.
Uma estimativa isolada nunca libera saldo. Custos desconhecidos ou detalhamento divergente mantêm
a reserva. Falhas de transporte, estouros de custo e recibos com totais inválidos bloqueiam novos envios.
O relatório distingue custo informado, confirmado, retido, liberado, comprometimento e pico em USD.
Os limites dependem do catálogo e da contabilização externa. Não controlam outras aplicações ou cobranças tardias.

Para várias baterias no mesmo experimento, crie uma única instância de `Orcamento(usd)` de
`avaliacao/orcamento.js` e passe-a como terceiro argumento de cada
`planejar('openrouter', modelo, orcamento, true, undefined, { ids, tag, saida })`.
Processe sequencialmente e pare ao primeiro bloqueio. A conta vive em memória. Invocações independentes
do CLI não compartilham saldo. Ao reiniciar, reconcilie gastos e reservas pendentes antes de autorizar novo saldo.
