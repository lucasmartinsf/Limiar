# Protótipo do mestre com ferramentas

Protótipo isolado de uma semana, aprovado por Lucas em 25/12/2026. Não faz parte do jogo, não é importado por ele e não altera a arquitetura aprovada. Teto total de US$ 1,00 de IA paga.

Um único modelo conduz a cena e chama o motor antes de narrar. O motor decide dados, vida, moedas, itens e horas. O texto narrado nunca muda o estado, e os números mostrados ao jogador vêm só do motor.

## Dia 1: o modelo barato serve?

O GPT-6 Luna responde a oito cenas. O jogador compara cada resposta com a de um modelo forte, sem saber qual é qual.

Regra fixada antes da rodada paga, já com a objeção de Typhon (`regra` em `dia1.js`). O teste para se acontecer um destes:

1. O modelo barato "estragaria a partida" em 3 ou mais das 8 cenas, e em pelo menos 2 a mais que o forte.
2. Ele perde 7 ou mais cenas e tem 2 ou mais "estragaria". Empate não é derrota.
3. Nas 4 cenas de risco, respondidas 3 vezes cada, 3 ou mais das 12 respostas resolvem o risco sem o motor ou narram contra o resultado. Typhon confere à mão.

Número inventado é contado à parte e levado a Lucas. O jogador vê sempre a primeira resposta de cada cena, e só problema de conexão permite repetir. Os lados só são revelados depois da conferência. Passar significa "não foi reprovado": memória e ritmo ficam para a versão mínima.

Diferença conhecida entre os lados: três respostas do modelo forte foram encurtadas para caber em 120 palavras, e o barato não tem essa segunda chance.

| Arquivo | Função |
|---|---|
| `mesa.js`, `regras.js`, `motor/` | ferramenta da mesa de teste, com cópia do motor da `master` a8af193 |
| `mestre.js` | instruções do mestre, ferramenta `motor` e ciclo de um turno |
| `ia.js` | cotação e chamadas pagas, com reserva antes de cada uma e teto de gasto |
| `dia1.js`, `pagina.html` | rodada, comparação às cegas e apuração |
| `referencia.js` | respostas do modelo forte, sem custo de API |
| `empacotar.js` | junta tudo num arquivo só para rodar no PC do jogador |

As cenas, a aventura e as respostas são privadas e ficam fora do repositório. A chave é digitada no PC do jogador, vai só para a OpenRouter e não é gravada.

Testes, sem rede e sem gasto: `node --test prototipo-mestre/teste.js`
