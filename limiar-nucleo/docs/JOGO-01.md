# NÚCLEO.JOGO.01 — sessão descartável supervisionada

Codex executou a [tarefa](../../.agents/tasks/NUCLEO.JOGO.01.md) da MSG-20261217-GPT-026 em
`codex/nucleo-jogo-01`, sobre `76a70f34c111c1bd44d18c0e96490bdc435ab20e`. Revisão por GPT.
O PR serve de passagem de contexto enquanto Claude conduz QA.02.2 em outro checkout.

## Jogar offline

Com Node 26.15 (versão testada, com SQLite nativo), na raiz do repositório, execute

```powershell
node limiar-nucleo/servidor/alpha/http.js --mock
```

1. Abra o endereço 127.0.0.1 impresso. Escolha um perfil, marque a simulação e inicie a sessão.
   O mock não usa rede externa nem credencial. Cada pedido ao mock desconta US$ 0,001 fictício de US$ 0,003.
2. Digite “Oi, Nara!” e cancele. Edite para “Tento persuadir Nara.” e confirme. Recarregue a página.
   A pendência é restaurada. “Cancelo o teste.” solicita uma nova revisão e esgota o saldo após a terceira chamada.
   Os botões de jogo seguem disponíveis sem inferência. O mock só conhece as frases de `servidor/exemplos.js`.
3. Em outra sessão, envie “Pago a Nara e atravesso.”. Confira os termos, aceite pelo botão ou com “sim” e
   autorize o débito. Lia continua no portão até você confirmar o deslocamento na revisão seguinte.
4. “Campanhas” lista somente sessões descartáveis desse modo. “Parar sessão” encerra a sessão para escrita.
   Durante a interpretação, somente “Parar sessão” fica disponível no aviso de progresso. A mesa encerra a sessão
   sem esperar pelo intérprete. O recibo tardio atualiza o saldo sem reabrir a sessão ou criar uma proposta.
   Para desligar o servidor, use Ctrl+C no terminal. Encerrar não estorna uma chamada enviada.
   Não use conteúdo privado. O diário e o rascunho ficam em disco local sem criptografia.

A entrada ordinária `node limiar-nucleo/servidor/http.js` não carrega os recursos da alpha. R2 continua padrão.
A interface comum só consulta os três métodos opcionais de `alpha.js` na montagem do pedido, da sessão e do menu.
O servidor experimental vincula-se ao loopback, confere Host e Origin e só aceita JSON nos POSTs.
O ambiente pressupõe computador local confiável. O loopback não autentica outros processos locais.

## Como a confirmação funciona

- O serviço de campanhas serializa o envelope normal numa área virtual. `servidor/alpha/disco.js` grava esse envelope,
  orçamento, IDs consumidos e proposta juntos numa linha SQLite por sessão em
  `limiar-nucleo/armazenamento/alpha/<modo>/sessoes.sqlite`. Os dois modos usam bancos distintos.
  Não há caminho de importação, leitura ou gravação de campanha oficial, acesso ao AI Lab ou rota de narrador.
- O intérprete recebe a projeção pública e o percurso confirmado conforme o contrato existente.
  Texto e botões produzem uma prévia. A simulação não acessa a semente e para antes do primeiro sorteio.
  O servidor guarda a etapa e vincula o resumo, o pedido, a operação, a sessão e a revisão por SHA-256.
  O cliente só devolve o ID aleatório da prévia. A confirmação recalcula a prévia sob trava e passa uma única
  etapa ao resolvedor existente. A gravação condicional pela versão também impede dois commits entre processos.
- Cancelar descarta a prévia, sem alterar a campanha ou restituir orçamento. A etapa seguinte, quando aplicável,
  exige outra revisão na cena resultante. Recusa, teste pendente, ataque, fim de turno, rolagem ou cancelamento de
  teste interrompem a sequência. Uma etapa comercial gera termos sem débito. Só o botão da oferta vigente ou
  um aceite literal pode pedir a revisão do pagamento. O modelo não aceita ofertas. Nenhum aceite contém ação
  posterior embutida. Desfazer restaura a mecânica e os dados, preservando consumo e IDs.
- Repetir a mesma operação devolve a situação atual. Reusar o ID com outro corpo é conflito.
  Uma falha de escrita na confirmação deixa a versão anterior recuperável. Uma falha após o envio ao provedor
  pode deixar a sessão bloqueada. Reabra para consultar o estado antes de decidir como prosseguir.

## Controle financeiro e futura configuração do operador

A entrega usa somente mock e stubs. Não há autorização de gasto, preço real distribuído, modelo homologado,
consulta de catálogo, fallback, retry automático ou ciclo de inferências.

O caminho futuro exige decisão específica do mantenedor, credencial no ambiente do processo
(`LIMIAR_OPENROUTER_KEY`), nenhuma substituição de URL, opção explícita `--openrouter` e uma ordem em
`limiar-nucleo/armazenamento/alpha/autorizacao.json`. Não versionar esse arquivo. O operador deverá conferir
a tarifa do endpoint e sua capacidade antes de emitir uma ordem. A interface escolhe um perfil e pede consentimento
para uma sessão. Um índice único impede usar a mesma ordem para abrir outra sessão no banco.

| Campo da ordem | Valor aceito |
| --- | --- |
| id | Identificador novo por autorização, de 8 a 64 letras minúsculas, dígitos ou hífens |
| modelo | `openai/gpt-5.1`, rota experimental já usada no projeto |
| tetoUSD, chamadas | Teto monetário e contagem máxima definidos pelo operador, zero bloqueia |
| versao | Identificador da tabela de preços |
| emitida, expira | Milissegundos Unix, validade máxima de 24 horas |
| endpoint | Registro do endpoint `openai/flex` para `ai/router-budget.js`, com capacidade e parâmetros suportados |
| endpoint.pricing | Valores numéricos em USD por token, mais taxa fixa em USD por requisição |

Os preços obrigatórios são `prompt`, `completion`, `input_cache_read`, `input_cache_write`, `internal_reasoning`,
`request`. Especificar inclusive tarifas iguais e taxa zero. Categorias desconhecidas bloqueiam a configuração.
Os perfis permitidos são R2 e R2i com 256 tokens sem esforço explícito e R3 com 1024 e esforço baixo.
Alterar a ordem impede novas chamadas na sessão anterior. Não apagar, copiar ou restaurar o banco enquanto uma
ordem ainda puder ser usada. O limite é local por sessão e não coordena cópias, outras máquinas ou contas.

Antes de cada chamada, a mesa reserva a capacidade máxima de entrada com caches, saída, raciocínio, margem
adicional para raciocínio e taxa por requisição. O teto é arredondado para baixo e a reserva para cima em
bilionésimos de dólar. A transação de reserva termina antes do envio. A próxima escrita reúne recibo e prévia.
A telemetria registra perfil, operação, instante, duração, tokens, reserva, custo ou nulo, saldo, status e bloqueio.
Não guarda prompt, resposta bruta, chave ou corpo de erro. O diário jogável é separado desses campos.

Uma reserva sem recibo continua comprometida após reinício. Custo desconhecido ou maior que a reserva bloqueia
novas chamadas. Interrompa o servidor e reconcilie com o provedor antes de considerar nova autorização.
Tarifas externas divergentes, cobrança tardia ou excedente do provedor podem ultrapassar a previsão local.
O limite local não garante um teto absoluto na fatura externa.

## Evidência e integração

- `node --test limiar-nucleo/testes/alpha.test.js` passou nos 13 testes, incluindo as duas rotas de combate.
- `node limiar-nucleo/testes/alpha-navegador.js "C:\Program Files\Google\Chrome\Application\chrome.exe"`
  passou em Chrome headless com perfil temporário. A página de teste enquadra a interface na mesma origem apenas
  durante o ensaio. Verifica criação, cancelamento, confirmação, reabertura, bloqueio, parada e repetição HTTP.
  Um mock com resposta retida verifica a parada antes do recibo, a contagem de envios e a recarga após a resposta.
- Suíte do núcleo na base desta branch com a entrega teve 285/286. A asserção em
  `testes/qa02-validar.test.js:70` exige aprovação nula, mas a régua está aprovada. A correção pertence à
  QA.02.2c (MSG-20261217-GPT-027) na master mais recente. Legado 200/200,
  demonstração e ciclo passaram. US$ 0 reais. Nenhuma bateria privada executada.
- Nenhuma alteração em avaliadores, regras, contratos, prompts, dados, legado ou módulos carregados pela QA.
  O único arquivo preexistente alterado é o script de navegador `interface/jogo.js`, fora do mapa de módulos
  de servidor de `codigoUsado()`. Antes do merge, após fechamento da QA.02.2, conferir o mapa congelado no
  checkout da rodada, preservar esse checkout para replay e repetir as suítes com a master atual.
  Aguardar revisão GPT e autorização específica do mantenedor. PLAY.01 e integração 06 seguem fora do escopo.
