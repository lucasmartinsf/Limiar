# Protótipo do mestre com ferramentas

Protótipo isolado de uma semana, aprovado por Lucas em 25/12/2026. Não faz parte do jogo, não é importado por ele e não altera a arquitetura aprovada. Teto total de US$ 1,00 de IA paga.

Um único modelo conduz a cena e chama o motor antes de narrar. O motor decide dados, vida, moedas, itens e horas. O texto narrado nunca muda o estado, e os números mostrados ao jogador vêm só do motor.

## Dia 1: o modelo barato serve?

O GPT-6 Luna responde a oito cenas. O jogador compara cada resposta com a de um modelo forte, sem saber qual é qual.

Regra fixada antes da rodada paga (`regra` em `dia1.js`): o teste para se o modelo barato perder 7 ou mais das 8 cenas, ou se for marcado como "estragaria a partida" em 3 ou mais. Com oito cenas de uma resposta cada, só aparecem diferenças grandes. Memória e ritmo ficam para a versão mínima.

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
