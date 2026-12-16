# Interface do primeiro playtest (NÚCLEO.UI.01)

A UI.01 alterou apenas `interface/index.html`, `interface/jogo.js` e `interface/tema.css`. Engine, HTTP, API, persistência, aventura, intérprete, benchmark e narrador ficaram inalterados. Para isso, a interface usa somente a projeção pública de `servidor/http.js`. Não há framework, biblioteca, fonte remota nem asset externo.

## O que mudou

- **Diário.** A fala de Lia aparece à direita e a resposta oficial à esquerda, com o texto integral e na ordem original. O selo de resultado vem do campo público `resultado`, inclusive quando não há etapas. Pedidos compostos listam suas etapas. Um teste traz face, bônus, total e o resultado. O rótulo genérico "Narrador" foi removido.
- **Altura.** Durante a sessão, o banner fica compacto e o diário ocupa a altura restante da janela. A coluna de comandos rola por conta própria. A tela inicial não mudou.
- **Rolagem.** O diário acompanha o fim quando o jogador age ou já estava perto do fim. Uma atualização sem nova jogada, como a recarga após um conflito, mantém a posição de leitura. Quando a resposta é maior que a área visível, o diário mostra o início dela. Ao trocar de campanha, a leitura começa pelo fim. O botão "Ir para o fim do diário" aparece quando há conteúdo abaixo e leva ao fim real, inclusive dentro de uma resposta longa.
- **Coluna lateral.** Contém, nesta ordem: interações, saídas, missão, comércio e estado de Lia (relógio, fôlego, hospedagem e inventário). Uma saída bloqueada fica desabilitada e tem o motivo associado por `aria-describedby`.
- **Combate.**
  - O painel mostra a rodada, o turno ativo (marcado com `aria-current`) e cada adversário. Para cada adversário aparece a distância e se está ao alcance ou fora dele; derrotados aparecem riscados e com a etiqueta "Derrotado".
  - Ação, bônus e movimento aparecem com o texto "disponível", "usado(a)" ou a quantidade de pés.
  - Comandos bloqueados aparecem desabilitados com o motivo, que vem dos campos públicos: alcance, ação, bônus e PV.
  - Não há PV de inimigo, CA, probabilidade nem regra nova.
- **Estado de Lia.** O cabeçalho mostra uma barra de PV decorativa ao lado do valor textual. Abaixo de 1/3 dos PV, a cor da barra e do valor muda, mas o número continua visível.
- **Inventário.** Mostra quantidades e slots em uso. O botão de uso tem rótulo acessível ("Usar Tônico").
- **Comércio.**
  - Cada oferta mostra o preço por compra (ou por diária) e as unidades de cada lote.
  - O total é calculado conforme a quantidade, com as unidades entregues.
  - A quantidade precisa ser um inteiro positivo, com total seguro. Uma quantidade inválida não gera requisição.
  - Saldo insuficiente aparece como aviso, sem bloquear o envio: o servidor continua decidindo preço, limite e elegibilidade.
  - A diária tem quantidade fixa 1.
- **Requisições.**
  - Toda requisição mostra um aviso de progresso e uma barra sob o cabeçalho. A página principal fica inerte e o botão Campanhas é desabilitado.
  - Um erro técnico mantém o rascunho e a operação. O botão "Tentar de novo" repete o pedido idêntico na mesma revisão.
  - Um conflito de revisão atualiza o estado e pede nova decisão, sem reenviar e sem oferecer repetição. Se a recarga também falhar, o aviso diz que o estado está desatualizado e oferece "Recarregar campanha", que faz só um GET. Até essa leitura dar certo, os comandos, o envio e o Desfazer ficam bloqueados; o rascunho e o menu continuam acessíveis.
  - Em caso de sucesso, só o texto confirmado é apagado. Ao voltar ao menu, o campo só é limpo depois que a lista de campanhas chega.
  - Não há nova tentativa automática.
- **Acessibilidade.**
  - Erros são anunciados (`role="alert"`) perto do campo de texto, depois que a região deixa de ser inerte.
  - A resposta nova vai para uma região viva separada. O diário (`role="log"`) não reanuncia todo o histórico.
  - Depois de uma ação, o foco volta ao mesmo comando ou ao primeiro comando disponível.
  - O foco fica visível em botões, campos e no resumo do inventário.
  - Os controles têm pelo menos 42 px de altura (44 px no celular). Com `prefers-reduced-motion`, a animação de progresso e a rolagem suave ficam desligadas.
  - Todo texto do servidor é inserido por `textContent`.

## Proposta comercial (05.R3.A)

- Quando a projeção traz `proposta`, a última resposta do diário ganha um cartão com as etapas numeradas, o botão Confirmar com o total e o aviso de que qualquer outra ação descarta a proposta. O selo do resultado passou de "Confirme a compra" para "Proposta", porque também cobre o suborno.
- O botão envia `{ "tipo": "confirmar", "proposta": id }` para `/acao`, com a revisão exibida e sem intérprete. O segundo clique de um clique duplo é ignorado, e a página fica inerte durante a requisição.
- `proposta_vencida` tem o mesmo tratamento de um conflito de revisão: recarrega o estado, avisa e não oferece repetição. Sem conexão para recarregar, o botão Confirmar fica bloqueado junto com os demais comandos.
- O cartão some quando a proposta deixa de estar aberta. O texto da proposta continua no diário.

## Verificação

Comandos executados:

- `node --test limiar-nucleo/testes/*.test.js` (120/120)
- `node limiar-nucleo/testes/demonstracao.js`
- `node limiar-nucleo/testes/ciclo.js`
- `node --test tests/*.test.js` (200/200)

A interface foi verificada no Chromium com o servidor atual, MockProvider e campanhas em diretório temporário. O roteiro usa o Playwright do ambiente e fica fora do repositório, porque o projeto não tem dependências externas. Ele está anexado ao PR da UI.01. Para repetir à mão com `node limiar-nucleo/servidor/http.js`:

1. Crie uma campanha, converse por texto, persuada Nara, cancele o teste e depois role. Se a passagem continuar bloqueada, pague o suborno e atravesse para o pátio.
2. No pátio, digite 2, 0, 1,5 e 99 na quantidade do tônico e confira o total, a validação e o aviso de saldo. Compre 1.
3. Na estalagem, fale com Bram e aceite a missão. Examine o pátio, entre na toca e lute usando aproximar, atacar, fôlego e encerrar turno.
4. Entregue a missão, use o tônico, desfaça a última ação, recarregue a página e volte ao menu.
5. Com o diário rolado para o topo, aja em outra aba e depois tente agir nesta. O conflito deve recarregar o estado sem mover a leitura. Repita com o servidor parado logo após a ação na outra aba: o aviso deve pedir a recarga e bloquear os comandos até "Recarregar campanha" funcionar.
6. Com a rede limitada no DevTools, confira o aviso de progresso e o botão Campanhas desabilitado. Com a rede desligada, confira o rascunho mantido e "Tentar de novo".

## Limitações e achados fora do escopo

- O histórico público só traz estruturados o resultado, as etapas e o teste de persuasão. As rolagens de ataque, iniciativa e dano existem apenas no texto. Por isso a interface não as transforma em selos, já que isso exigiria interpretar o texto. Expor rolagens públicas no histórico seria uma mudança de projeção, a ser decidida em tarefa própria.
- O selo mostra o `resultado` público sem reclassificá-lo pelo texto. O resolvedor de combate marca `falha` quando o ataque de Lia erra ou quando ela é derrotada. Ataques automáticos dos lobos, acertando ou errando, não alteram o resultado da operação. Por isso `sucesso` aparece como "Realizada", e os detalhes do turno ficam no texto oficial.
- `servidor/http.js` lê os arquivos da interface ao iniciar, então é preciso reiniciar o servidor para ver uma alteração. No Mock, o placeholder vem da troca do texto "O que Lia faz?", que foi mantido.
- O motivo de um comando bloqueado é deduzido dos campos públicos. Quando nenhum campo explica o bloqueio, aparece "Indisponível".

## Correções da revisão do PR 3

| Achado | Correção | Regressão no Chromium (falha em `2c6ec29`, passa agora) |
|---|---|---|
| UI.01-01 | "Ir para o fim do diário" usa um salto próprio até `scrollHeight - clientHeight`, com rolagem suave só sem `prefers-reduced-motion`. Uma nova resposta longa continua abrindo pelo início. | Com a última resposta (simulada) maior que a área de leitura, o atalho leva a distância do fim a 0 px e some. Uma nova resposta longa abre no início dela. |
| UI.01-02 | Se o GET depois de um 409 falhar, o aviso diz que o estado está desatualizado e oferece só "Recarregar campanha" (GET). Comandos, envio e Desfazer ficam bloqueados até a leitura funcionar. A operação recusada não é reutilizada. | POST 409 seguido de GET falho mostra o aviso, nenhuma requisição sai dos comandos ou do Enter, e Campanhas continua acessível. A recarga exibe a revisão atual com 1 POST no total, o rascunho é mantido e a ação seguinte usa a revisão nova com outra operação. |

