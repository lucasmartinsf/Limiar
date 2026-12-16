# Diagnóstico local de sessão (NÚCLEO.QA.01)

`servidor/diagnostico.js` gera, depois de um playtest, um relatório para GPT ou Claude analisarem falhas de
interpretação, resultados mecânicos, operações revertidas e problemas técnicos sem receber o save bruto.
É um comando local e somente leitura. Não há rota HTTP, painel, telemetria persistente, replay, chamada de
modelo ou transmissão pela rede.

## Uso

Na raiz do repositório:

```
node limiar-nucleo/servidor/diagnostico.js listar
node limiar-nucleo/servidor/diagnostico.js exportar <id> [--registros ARQUIVO [--registros-exclusivos]] [--markdown]
     [--texto] [--nome NOME]
```

- `listar` mostra os IDs das campanhas em `limiar-nucleo/armazenamento/`. `--armazenamento DIR` troca a pasta.
- `exportar` grava `armazenamento/diagnosticos/diagnostico-<data>.json` (e `.md` com `--markdown`). A pasta já é
  ignorada pelo Git. O comando nunca sobrescreve um arquivo: um nome repetido falha sem alterar nada.
- `--registros` aceita o console do servidor salvo pelo mantenedor. UTF-8 e o UTF-16 do Windows PowerShell 5.1
  são aceitos. Nada é gravado automaticamente. Sem `--registros-exclusivos`, o arquivo só gera contagens anônimas.
- `--registros-exclusivos` declara que o arquivo contém apenas registros da campanha exportada. Só então as
  métricas são atribuídas, como hipótese do mantenedor, não verificação. Captura recomendada no PowerShell:
  com o servidor parado, inicie-o num arquivo novo,
  `node limiar-nucleo/servidor/http.js | Tee-Object -FilePath limiar-nucleo/armazenamento/registros-<sessao>.log`,
  jogue somente a campanha selecionada (sem criar ou abrir outra) e encerre o servidor antes de exportar.
  Um arquivo misto, reaproveitado ou com outra campanha não é seguro nesse modo.
- `--texto` inclui os textos livres; veja Privacidade.

Para compartilhar, abra o arquivo gerado, revise e anexe manualmente à conversa. A saída do terminal mostra
um resumo das contagens e o caminho do arquivo.

## Leitura

A campanha é lida por `arquivos.ler` (integridade SHA-256) e validada por `criarServico().carregar`, o mesmo
caminho do servidor: formato, revisão, aventura, invariantes do estado e dos snapshots. Nada é salvo, migrado
ou reparado. ID inválido, campanha inexistente, arquivo corrompido ou alterado e aventura incompatível
encerram com mensagem curta, sem conteúdo do arquivo, caminho ou stack trace. A exportação não chama o
intérprete nem altera bytes, revisão ou idempotência.

## Formato `diagnostico-qa01.2`

A versão 2 acrescenta `comercial` e `aceita` (05.R3.A). Os demais campos são os da versão 1.

- Cabeçalho: `formato`, `versao`, `privacidade` (modo e aviso), `campanha` (referência `C1`, formato do save,
  revisão, ID e hash da aventura) e `limitacoes`.
- `resumo`: operações por tipo (`criar`, `botao`, `texto`, `desfazer`) e por situação (`vigente`, `revertida`,
  `oculta`), interações visíveis e ocultas, resultados por categoria, ações com e sem efeito público, com rolagem,
  etapas propostas, executadas e não executadas, e um resumo das métricas. Visíveis coincidem com o chat público.
- `linhaDoTempo`: uma entrada por registro do diário, na ordem da revisão confirmada. IDs locais `O001…`
  substituem os IDs reais de campanha e operação; o mapa não é exportado. Cada entrada separa:
  - `solicitado`: o comando do botão, ou só `{ tipo: 'texto' }` para texto livre;
  - `proposta`: contrato e passos do intérprete por campos conhecidos;
  - `resultado` e `etapas`: o que foi efetivamente resolvido; `naoExecutadas` conta passos propostos não executados;
  - `efeitos`: eventos públicos confirmados, `rolagem`, `teste` e `termos` públicos;
  - `comercial`: os comandos que o aceite da proposta exibida executaria (`cobrancas`, `depois`) e o `total`;
  - `aceita`: o ID local da operação cuja proposta foi aceita, por botão ou pela lista fechada;
  - `snapshotNaConfirmacao`: a confirmação teve eventos ou rolagens e criou um snapshot naquele momento. Não indica
    que a operação ainda possa ser desfeita (o histórico guarda 30 snapshots e operações revertidas continuam listadas);
  - `desfaz` (alvo e ocultas), `revertidaPor` e `ocultadaPor`.
- `estadoFinal`: relógio, local, PV, moedas, fôlego, inventário, missões conhecidas, pendência, combate e Desfazer.
- `narrador`: indisponível. O 06.P não está integrado ao gameplay.
- `metricas`: linhas do arquivo (total, vazias, não reconhecidas, malformadas, válidas) e `atribuicao`
  (`nao_atribuida` por padrão, `escopo_declarado` com a opção). Correlação e agregado só no escopo declarado.

O Markdown é gerado a partir do mesmo objeto, sem dados adicionais.

Exemplo sintético (MockProvider, persuasão composta interrompida pela pendência, escopo declarado):

```json
{ "id": "O002", "revisao": 2, "tipo": "acao", "origem": "texto", "situacao": "vigente",
  "solicitado": { "tipo": "texto" },
  "proposta": { "contrato": "nucleo-05r2", "excedente": false,
    "passos": [{ "tipo": "persuadir" }, { "tipo": "mover", "destino": "patio", "referencia": null }] },
  "resultado": "pendencia", "etapas": [{ "tipo": "persuadir", "resultado": "pendencia" }], "naoExecutadas": 1,
  "efeitos": [{ "tipo": "pendencia", "aberta": true }], "rolagem": false, "snapshotNaConfirmacao": true,
  "metricas": { "registros": 1, "sucessos": 1, "falhas": 0, "ambigua": false, "status": { "OK": 1 }, "...": "..." } }
```

## Métricas do intérprete

O observador do gateway imprime uma linha JSON por chamada: operação, provedor, modelo, status, ms, tokens,
`usd`, `estimativa` e, com reserva, `financeiro`. A linha não traz o ID da campanha, e o ID de operação só é
único dentro de uma campanha: outra campanha pode ter usado o mesmo.

- Padrão (`nao_atribuida`): o arquivo não comprova a campanha de origem. O relatório traz só as contagens de
  linhas e de possíveis correspondências (registros e operações de texto com ID igual), sem provedor, modelo,
  status, latência, tokens ou custo, por operação ou agregados.
- Escopo declarado (`escopo_declarado`): as regras abaixo valem sob a hipótese do mantenedor, registrada no
  relatório e avisada no terminal. Correlação apenas pelo ID de operação, gravado no diário, de um texto que foi ao
  intérprete. Nunca por ordem ou horário.
- Linha de operação ausente do diário (`foraDoDiario`) ou de botão, criação, Desfazer ou aceite da lista fechada
  (`operacaoSemInterprete`) é contada como não correlacionável, sem nenhum conteúdo. Isso inclui falhas técnicas sem commit desta campanha:
  sem a operação no diário, não há como distingui-las de outras campanhas.
- Por operação: registros, distintos, duplicatas idênticas (`tentativas` de mínimo a máximo), sucessos e falhas.
  Falhas com o mesmo ID de uma entrada confirmada são tentativas técnicas dessa entrada (a interface repete o ID).
- Mais de uma resposta `OK` para a mesma operação é **ambígua** (reinterpretação após falha de gravação ou
  mesmo ID em outra campanha) e fica fora do agregado.
- Custos ficam separados: `efetivo` (`usd`; mock = 0), `estimado` (`estimativa`) e `reservado` (`financeiro.reserva`).
  Nunca são somados entre si. Sem nenhum valor conhecido a soma é `null`; `ausentes` conta os registros sem valor.
- O agregado soma registros distintos das operações não ambíguas e não representa o consumo completo da sessão.
- Campos do registro são copiados por allowlist. Modelo com caminho ou caracteres fora do padrão vira `[omitido]`.
- Botões e aceites da lista fechada não chamam IA (`nao_aplicavel`), mesmo que o arquivo traga uma linha com o ID
  deles. Outra entrada de texto sem linha correspondente é `sem_registro`.
- `textoTotal`, na cobertura, conta só os textos que foram ao intérprete. `operacoes.porTipo.texto` conta todos,
  inclusive os aceites digitados.

## Privacidade

Por padrão (`estruturado`) o relatório não contém texto livre do jogador, do modelo ou de NPCs, nem referências
textuais da proposta (`"[texto]"` indica que havia uma). Nunca contém semente, contador de rolagens, faces não
exibidas, flags, direitos internos, atitudes e posições de NPCs, estado de encontros, PV, dano, CA ou CDs,
snapshots, prompts, linhas brutas do registro, mensagens de erro, caminhos locais, IDs reais ou dados de outros saves.

Os IDs de conteúdo só aparecem quando pertencem à aventura e já foram revelados nesta campanha: conhecidos no
estado final (`referencias.conhecidas`), campos de eventos públicos (mover e descobrir de Lia, inventário,
equipamento, missão, aproximação, alvo de dano e inimigos do combate iniciado) ou termos exibidos. Eventos privados,
como `moverNpc`, nunca revelam IDs. Os demais viram `[omitido]`.

Resultados aceitos: `sucesso`, `falha`, `interacao`, `informacao`, `pendencia`, `esclarecimento`, `confirmacao`
e `naoSuportada` (contratos R1 e R2). Outro valor vira `[omitido]`.

`--texto` acrescenta, por entrada, o pedido digitado (ou o rótulo do botão), o texto exibido e as referências
textuais da proposta. O arquivo recebe o aviso: o texto livre pode conter dados pessoais ou segredos digitados e
nada é anonimizado automaticamente. Prompts e erros brutos continuam fora.

## Lacunas para etapas futuras

Não são registrados hoje e não foram inventados: ID da campanha nos registros do intérprete, erros HTTP,
respostas servidas pelo cache de propostas, tempo de sessão, latência de botões e da gravação, e qualquer prosa
do narrador. Obter esses dados exige mudar o observador, a persistência ou o fluxo, fora do escopo da QA.01.
