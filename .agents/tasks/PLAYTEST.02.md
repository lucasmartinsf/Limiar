# PLAYTEST.02 — Preparação do 2º playtest

Sessão real de Lucas em 27/12/2026, GPT-6 Luna, teto de US$ 1,00. Aprovação de Lucas (23/12): "Fazer as quatro".
Roteiro: [2º playtest](https://claude.ai/artifact/He8uny9byaB8aRV9fPfC8u). Nenhuma das duas partes altera código, chama
modelo pago ou lê campanha privada.

## Parte 1 · Mnemosine · ficha de avaliação

Prazo: integrada até 25/12. Entrega: `.agents/tasks/PLAYTEST.02-FICHA.md`, até 100 linhas, em PR próprio, revisão da Têmis.

- Separar cinco dimensões, cada uma com o que observar, onde está a evidência e o que conta como falha: compreensão da
  intenção, correção mecânica, qualidade da resposta, consistência e experiência de quem joga.
- Classificar cada erro pela origem (modelo, regra do motor, texto da mesa, interface) e pela gravidade. Mudança não
  pedida, consumo ou cobrança indevidos são graves mesmo com Desfazer.
- Comparar com o 1º playtest só no que há registro (40 chamadas, US$ 0,0026, casos "Vou até Bram", "Sim" e cerveja). Dizer
  o que não é comparável; não inventar linha de base.
- No máximo seis perguntas simples para Lucas responder depois de jogar, sem induzir a resposta.
- Critérios, escritos antes da sessão, para recomendar uma de quatro saídas: narrador é o próximo passo, corrigir a
  interação antes, dar conteúdo às conversas antes do narrador (acrescentada em 23/12, aprovada por Lucas), ou evidência
  insuficiente. São recomendação: a decisão é de Lucas.
- Funcionar com e sem a [A7](ALPHA.A7.md). Não especificar nem implementar o narrador.

## Parte 2 · Têmis · ensaio geral

Quando: 26/12, sobre a SHA congelada que Cronos informar. Só leitura; parecer como comentário no PR indicado por Cronos.

- Seguir o roteiro inteiro no navegador, da abertura do servidor ao resumo da sessão, em janela de desktop, com o
  OpenRouter falso de `limiar-nucleo/testes/alpha-int01-demo.js`, diretório temporário e chave fictícia.
- Conferir cada comando do roteiro como está escrito, a ordem com teto 1.00 e catálogo sintético, "Sim", despedida, cerveja,
  cancelar, Desfazer, recarregar a página, uma falha recuperável e "Parar".
- Relatar o que o roteiro promete e a tela não mostra, com gravidade e captura. Não corrigir nada.
- Limite conhecido: o ensaio não prova que o Luna entende as frases, nem testa a consulta real de preços.

## Congelamento

Código congelado no fim de 25/12 (horário de Lucas). Depois disso, só entra correção de P0 ou P1 achado no ensaio, com nova
revisão da Têmis. Se ela não ficar pronta, Cronos avisa Lucas e recomenda jogar assim ou adiar.
