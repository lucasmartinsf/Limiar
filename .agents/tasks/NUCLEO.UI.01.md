# NÚCLEO.UI.01 — Preparação da interface para o primeiro playtest

Executor: Claude Code. Atribuição autorizada pelo mantenedor. Revisor: GPT.
Base: master `0289609`, R2 integrada, 06.P integrada em `f1270e0` sem ligação ao gameplay.
Baseline reportado: 120 testes do núcleo, 200 do legado e 72/72 referências Mock.

## Objetivo e escopo

Melhorar a experiência da fatia jogável atual com um ajuste pequeno de usabilidade, responsividade e acabamento visual. Preservar a identidade existente (fantasia medieval, tons escuros e detalhes dourados); inspirar-se na hierarquia visual de BG3 e na organização de Foundry, sem copiar assets ou reconstruir esses produtos. O objetivo é jogar com conforto, não criar um design system.

Leia AGENTS.md, limiar-nucleo/AGENTS.md e .agents/README.md, STATUS e HANDOFF. Confirme o HEAD e preserve trabalho local. Trabalhe em branch e publique PR. Examine `limiar-nucleo/interface/index.html`, `tema.css`, `jogo.js` e o contrato público atual em `servidor/http.js`. Renderize a interface atual antes de modificá-la; as oportunidades abaixo são de revisão estática.

## 1. Diário, entrada e composição visual

- Diferencie mensagens do jogador, resposta oficial do jogo e resultados mecânicos (rolagens, sucesso, falha, pendência, confirmação, esclarecimento). Use os resultados públicos existentes, inclusive quando não houver etapas; não inferir fatos do texto nem classificar toda fala como sucesso. Preserve textos integrais e ordem.
- Melhore contraste, tipografia, espaçamento, alinhamento e legibilidade de mensagens longas. Jogador à direita, resposta à esquerda quando apropriado. Mantenha o diário como foco principal, com comandos contextuais próximos.
- Revise o scroll: ao acrescentar resposta, acompanhe o fim quando o jogador estiver próximo dele ou acabou de enviar ação; não arraste quem está lendo mensagens antigas em atualizações sem nova interação. Ao trocar campanha, trate o histórico como novo. Preserve acesso ao fim do diário e foco de teclado.
- Melhore o uso da altura da viewport, em especial o diário atualmente com 205px em telas estreitas. Reduza a ocupação do banner durante a sessão se útil; preserve a tela inicial e os controles essenciais. Evite scroll horizontal e controles cortados. Não adicione abas, navegação ou telas inteiramente novas sem necessidade.

## 2. Combate e estado do personagem

- Destaque rodada, turno ativo, adversários derrotados, distância, alcance e disponibilidade de ação, bônus e movimento, usando exclusivamente a projeção pública atual. Diferencie comandos disponíveis dos bloqueados; não inventar PV de inimigo, probabilidade de acerto, CA, nova regra ou nova ação.
- Barra de PV com valores textuais acessíveis, fôlego atual/máximo e melhor organização do saldo, relógio e hospedagem. Cor não pode ser o único indicador. Preserve semântica das regras atuais (ataque encerra turno, etc.).
- Organize inventário, quantidades, equipamento e uso. Preserve itens e slots existentes, sem drag/drop, transferência, novo equipamento ou criação de personagem.
- Apresente preço e total da compra conforme quantidade selecionada e unidades por oferta; distinguir preço por compra de unidades entregues. Para diária, quantidade fixa 1. Validação visual de inteiro positivo e total seguro, sem alterar preço, limite ou elegibilidade calculados no servidor. Saldo insuficiente deve ser claro; servidor continua autoridade. Não invente confirmação comercial persistente nem altere compras via texto.

## 3. Processamento, erros e acessibilidade

- Feedback visível para toda requisição em andamento (não só interpretação). Revisar `carregar`, `enviar`, menu e retomar: impedir ações concorrentes, troca de campanha, criação, Desfazer e reenvio enquanto ocupado. Não depender apenas de elementos dentro de main (Campanhas está no header). Não modificar semântica de operações ou API.
- Em erro técnico, manter texto original e identidade da tentativa para repetição idêntica na mesma revisão. Em conflito de revisão, atualizar estado conforme comportamento existente, exigir nova decisão e não reenviar automaticamente. Não limpar rascunho indevidamente. Em sucesso, só limpar o texto correspondente. Não realizar retry automático ou chamada adicional de IA.
- Estados de erro e carregamento anunciáveis, foco visível, navegação por teclado, rótulos acessíveis e controles adequados ao toque. Usar HTML/CSS/JS nativos; respeitar prefers-reduced-motion se houver transições. Renderizar texto via textContent ou equivalente seguro; nenhuma inserção de HTML de resposta do modelo.
- Não expor dados privados, registros internos ou campos não fornecidos publicamente. Não ligar o narrador 06.P, nem antecipar UI que dependa de sua integração.

## 4. Verificação e aceitação

Use o servidor atual, MockProvider e campanhas temporárias. Faça validação em Chromium com o ambiente de teste já disponível, sem instalar dependências no projeto. Registre o que foi realmente executado.

- Comparar antes/depois em viewport desktop 1440x900, notebook 1366x768 e celular 390x844 (ou equivalentes explicitamente informados). Incluir imagens da sessão de exploração e combate, idealmente no PR por anexos de evidência sanitizada, sem versionar capturas grandes, saves ou dados privados. Se não houver forma de anexar imagens, informar limitação e disponibilizar evidência mínima por meio existente.
- Confirmar ausência de overflow horizontal, texto/controles cortados e problemas de contraste evidentes. Verificar uso por teclado e toque em viewport móvel, diário longo, scroll/foco e retorno ao menu.
- Fluxo real da interface: criar/retomar campanha, conversar, pedir/rolar/cancelar teste, atravessar passagem, aceitar missão, comprar com quantidade e custo corretos, inventário, combate com ações/bônus/movimento, recompensa, reabertura e Desfazer. Não modificar dados da aventura.
- Exercitar erro técnico e conflito de revisão com resposta simulada ou cenário temporário, preservação de rascunho e identidade de operação, tentativa duplicada e clique no menu durante requisição lenta. Inspecionar número de requisições e estado confirmado, não só aparência. Não introduzir automação de teste que dependa de credenciais.
- Rodar suítes do núcleo e legado, demonstração e ciclo. Preservar benchmark/corpus/expectativas R2; se rodar benchmark, somente Mock. Reportar erros de console e limitações; distinguir verificação manual de testes automatizados.

## 5. Limites e publicação

Alterações de implementação restritas aos arquivos da interface do núcleo; testes pertinentes e documentação curta de entrega podem ser adicionados. Não alterar engine, HTTP/API, persistência, dados da aventura, legado, intérprete, benchmark, orçamento ou narrador. Sem frameworks, bibliotecas externas, fontes remotas, assets protegidos, novas mecânicas, sistema de design complexo, inferências pagas ou acesso ao PC. Se encontrar problema que exija mudança fora da interface, registrar achado separado, sem corrigir unilateralmente.

Priorizar melhorias de maior impacto dentro desse escopo; evitar refatoração generalizada. Registrar o que melhorou, exemplos de antes/depois, teste de regressão ou procedimento verificável para cada correção funcional, decisões e limitações. Atualizar STATUS/HANDOFF/INBOX na branch, checkpoint, push e PR para revisão GPT; não fazer merge. Não iniciar 05.V nem 06 completa.

Checkpoint sugerido: NÚCLEO.UI.01: acabamento e usabilidade da fatia jogável.
