# Passagem de contexto

Só a passagem vigente. Passagens até 20/12/2026 em [ARQUIVO-HANDOFF-2026-12.md](ARQUIVO-HANDOFF-2026-12.md).
COORD.01 foi integrada no PR #43; o texto dela está no Git.
Formato: tarefa / dono / base / checkpoint / alterações / testes e resultados / limitações / próximo passo.

## Bloco A · 21/12/2026

- A1 integrada no PR #44 (merge `6d1ff04`) após o [parecer da Têmis](https://github.com/lucasmartinsf/Limiar/pull/44#pullrequestreview-6437894431).
  Antes do merge, Cronos testou a combinação com a master: núcleo 395/395, demonstração, ciclo e legado 200/200.
- A2 integrada no PR #46 (merge `151b5a9`) após o [parecer da Têmis](https://github.com/lucasmartinsf/Limiar/pull/46#pullrequestreview-6438298333).
  Combinação com a master testada antes: núcleo 403/403, demonstração, ciclo e legado 200/200.
- A3 integrada: especificação no PR #48 (merge `bf74bd4`) e implementação no PR #49 (merge `75d2747`) após o
  [parecer da Têmis](https://github.com/lucasmartinsf/Limiar/pull/49#pullrequestreview-6438573446). Conferido em `9bb2399`
  (base = master): núcleo 414/414, demonstração, ciclo e legado 200/200. Observar no 2º playtest o contador `diretas`.
- A4 integrada: especificação no PR #50 (merge `ee70179`, sem mudar a aventura para não quebrar o hash das campanhas)
  e implementação no PR #51 (merge `ae88ecd`) após o [parecer da Têmis](https://github.com/lucasmartinsf/Limiar/pull/51#pullrequestreview-6438795584).
  Conferido em `f33ff4d` (base = master): núcleo 421/421, demonstração, ciclo e legado 200/200.
- A5 integrada: especificação nos PRs #52 e #54, testes no PR #53 (merge `5fe0edd`), 12 guardas e nenhuma correção.
  Combinação de `2f221b4` com a master `8189727` testada: núcleo 433/433, demonstração, ciclo e legado 200/200.
  Pedido composto numa revisão e Desfazer composto num clique ficam para depois do 2º playtest.
- Limitações: os dois ensaios do EQUIPE (perfil de Cronos no Claude Code local e perfis Codex) seguem sem execução.
- Auditoria interina do Bloco A (23/12, COORD-008): Claude em conversa separada, alvo `5fe0edd`, sem P0/P1;
  [parecer](https://github.com/lucasmartinsf/Limiar/pull/53#issuecomment-7976019836). Rodou núcleo 433/433, legado 200/200,
  360 sequências aleatórias e 12 mutações, só com mock. Não é validação independente do Codex.
- A6 integrada: especificação no PR #57 (merge `a60df95`) e implementação no PR #58 (merge `a34ea31`) após o
  [parecer da Têmis](https://github.com/lucasmartinsf/Limiar/pull/58#pullrequestreview-6477850743). Conferido em `4eafac1`
  (base = master): núcleo 443/443, demonstração, ciclo e legado 200/200. Observar no 2º playtest a oferta do pátio para
  "Vou até Bram" e a linha "Entendido como: ir até Bram" numa despedida.
- A7 integrada: especificação no PR #59 (merge `e1f4aab`) e implementação no PR #61 (merge `4826b7a`) após o
  [parecer da Têmis](https://github.com/lucasmartinsf/Limiar/pull/61#pullrequestreview-6478759612). Combinação testada:
  núcleo 453/453, demonstração, ciclo e legado 200/200. A leitura fica em `s.leituras`, só na sessão local.
- Preparação do 2º playtest: ficha da Mnemosine no PR #60 (merge `aed24e0`) e
  [ensaio da Têmis](https://github.com/lucasmartinsf/Limiar/pull/61#issuecomment-7992073864) em `4826b7a`, com OpenRouter
  falso: sem P0/P1. Não conferidos: PowerShell e navegador no Windows, preço real e compreensão do Luna.
- Próximo passo: código congelado; 2º playtest de Lucas em 27/12, teto US$ 1,00. Depois, Cronos preenche a
  [ficha](tasks/PLAYTEST.02-FICHA.md) e pede a Lucas a cópia da sessão; a Atena confere os três pontos indicados e o
  que a A6 mudou em `procurar` e `semEfeito`.

## Auditoria geral e roadmap · 24/12/2026

- Alvo `a8af193`, sem alterar código do jogo e sem inferência paga. Núcleo 458/458, legado 200/200, demonstração e ciclo ok.
- Testes de navegador: `alpha-ux01`, `alpha-relatorio` e `alpha-fix01` falham na master. Passam em `bf74bd4` e falham em
  `75d2747`, o merge da A3. Eles esperam cartão numa pergunta sem efeito e não conhecem `respostasSemCartao`. Com as
  frases e os campos atualizados numa cópia, os três passam: não é defeito do jogo. Correção é o item B0 do ROADMAP.
- Argumento a Nara: a instrução do R3 manda descartar o motivo da fala, e o motor trata qualquer `detalhe` em `persuadir`
  como condição e não abre o teste. Por isso B6 muda o contrato. Já em `perguntar`, o assunto chega ao motor (B4).
- 2º playtest feito em 24/12: valeu a regra 1. Causas conferidas em `nucleo/jogada.js`, para quem pegar B1: `preparar` exige o
  nome do adversário na frase mesmo com o ID certo (`citado`) e pergunta sem olhar o alcance; `resolver` só deixa pendência
  para sim ou não e nunca em combate, então responder com o nome do adversário chega como pedido novo; `mover` só aceita vizinho; `condicionada`
  recusa qualquer `detalhe` em ação, inclusive o modo de agir. O R3 já manda não enviar o modo; o Luna enviou assim mesmo.
  No servidor não dá para distinguir modo de condição, então esse caso se resolve em B2, com campo próprio.
- Próximo passo: Lucas escolhe a ordem depois de B1; B0 e B1 podem começar com especificação no próprio PR.
