# Acessibilidade

As telas foram construídas com a WCAG 2.2, níveis A e AA, como requisito. Este documento diz o que foi feito e como cada ponto foi verificado. Não é uma declaração de conformidade: isso pede auditoria com leitor de tela e com pessoas que usam tecnologia assistiva, e essa parte não foi feita.

## Como foi verificado

| Meio | O que cobre |
|---|---|
| axe-core, dentro dos testes de interface | 24 estados: a tela de entrada (vazia e com erro), o menu da conta aberto (com foto, troca e som), as três telas, formulário com erros, aviso de pedidos em aberto com a lista de documentos, confirmação de pedido, busca sem resultado, pendência sem motivo, mudança registrada, erro de anexo na conversa, o quadro, a janela de mover, o pedido aberto pelo quadro, a pendência no cartão do Comercial, o envio de documentos, lista filtrada, as três janelas (consulta, dados e data), o pedido de confirmação antes de apagar e a simulação de data. Regras WCAG 2.0, 2.1 e 2.2, níveis A e AA, mais as de boa prática. Nenhuma violação |
| Teste só com teclado | Abre um pedido, registra uma pendência e confere na Gestão sem usar o mouse, verificando onde o foco está a cada passo |
| Árvore de acessibilidade do navegador | O que o leitor de tela recebe como "inválido", antes e depois de um envio recusado |
| Teste em 320 px | As três telas não rolam para os lados, e a ordem do Tab é a ordem da tela |
| Espaçamento de texto | Com o espaçamento do critério 1.4.12 aplicado em 320 px: as três telas, a caixa de empresa com um nome escolhido e a janela "Sobre os dados". Nada cortado, nenhuma rolagem lateral |
| Contraste medido | Cada par de cor de texto e fundo, pela fórmula da WCAG, incluindo estados que o axe não vê (linha com o mouse em cima, item selecionado) |
| Alvos medidos | Altura e largura de tudo o que é clicável, em 17 estados e três larguras (1280, 768 e 320 px) |
| Cores forçadas | O alto contraste do sistema, emulado no Edge com paleta clara e escura: cores calculadas pelo navegador, conferidas por teste, e capturas da janela |
| Auditoria separada | Uma instância da IA, sem acesso à conversa em que o código foi escrito, procurou falhas com prova. Achou uma falha de critério (2.4.3), dois riscos (4.1.2 e 1.4.12) e cinco pontos de boa prática. Todos foram corrigidos, e os de comportamento têm teste |

Uma ferramenta automática encontra só uma parte dos problemas. O que depende de ouvir a tela num leitor de tela está na lista de limites, no fim.

## O que as telas fazem, por critério

| Critério | Na aplicação |
|---|---|
| 1.3.1 Informações e relações | Um `h1` por tela, `h2` por painel. Campos com `label`; grupos de opção em `fieldset` com `legend`. Tabela com título, cabeçalhos de coluna e a solicitação como cabeçalho de linha |
| 1.3.2 Sequência com significado | A ordem do HTML é a ordem visual, também em tela estreita: os painéis empilham na mesma ordem e o menu das áreas vem antes do botão da data, no Tab e na tela |
| 1.4.1 Uso de cor | A etapa vem sempre com o nome e uma marca de formato próprio (vazia, meia, pausada, cheia). Atraso é texto ("2 dias de atraso"), não só vermelho. Filtro ligado ganha um visto. Erro tem mensagem e contorno vermelho no campo. Evento cancelado é riscado e traz o porquê escrito |
| 1.4.3 Contraste | Medido nos dois temas. Texto principal entre 12,6:1 e 19,3:1, conforme o fundo. Texto de apoio entre 5,1:1 e 8,2:1. Vermelho de atraso e de erro entre 4,8:1 e 7,5:1. Links entre 4,6:1 e 7,0:1. Botão azul com texto branco, 4,7:1 (5,9:1 com o mouse em cima). O par mais apertado é o link azul sobre o cinza dos campos e botões no tema escuro, com 4,6:1. O mínimo exigido é 4,5:1 |
| 1.4.4 Redimensionar texto | Tamanhos em `rem`: o texto acompanha a fonte configurada no navegador |
| 1.4.10 Refluxo | Em 320 px (o equivalente a 400% de zoom) tudo vira uma coluna. A tabela da Gestão rola dentro da própria moldura, que recebe foco e responde às setas |
| 1.4.11 Contraste não textual | Contorno de foco entre 4,0:1 e 7,0:1. Marcas de etapa a partir de 4,4:1 contra o fundo da etiqueta. O mínimo é 3:1. Campos e botões não têm contorno: são preenchidos de cinza, com 1,2:1 contra o cartão, e se reconhecem pelo rótulo visível acima de cada um e pelo formato. É o ponto mais discutível das telas (ver Limites). Com erro, todo campo ganha contorno vermelho de 2 px: texto, data, lista, grupo de opções e o botão de arquivo |
| 1.4.12 Espaçamento de texto | Nenhuma caixa tem altura fixa: com mais espaço entre letras, palavras e linhas, o conteúdo cresce para baixo. A caixa de empresa mostra só o nome, para caber em 320 px |
| 1.4.13 Conteúdo ao passar o mouse ou focar | Não há dica flutuante: nada aparece só com o mouse em cima |
| 2.1.1 Teclado e 2.1.2 Sem armadilha | Tudo é link, botão ou campo nativo do navegador. As janelas usam `<dialog>`: o foco fica dentro, Esc fecha |
| 2.3.3 Animação a partir de interações (AAA, além do pedido) | O movimento é curto e só marca o que mudou: janela e lista que abrem, tela que troca, botão que afunda no clique. Com "reduzir movimento" ligado no sistema, nada se mexe. O axe mede o contraste depois que a animação termina |
| 1.4.1 Pedido cancelado e correção | O selo "Cancelada" tem o nome e uma marca em X, que nenhuma etapa tem. A correção no histórico mostra o campo, o valor de antes e o de depois em texto, e lê "passou para" no lugar da seta |
| 1.4.1 Resultado da análise | Aprovado, aprovado com ressalvas e negado vêm com o nome e uma marca de formato (✓, !, ✕), além da cor |
| 4.1.3 Mensagens de status (notificações) | O botão de notificações diz no nome quantas não lidas há, e "Marcar todas como lidas" avisa o leitor de tela |
| 2.4.1 Ignorar blocos | "Ir para o conteúdo" é o primeiro item da página |
| 2.4.2 Título da página | O título muda com a tela: "Riscos · Workbench de Crédito Atacado" |
| 2.4.3 Ordem do foco | Trocar de tela leva o foco ao título da tela. Abrir um pedido, ou voltar a ele pelo botão Voltar do navegador, leva ao título do pedido. Envio recusado leva ao resumo dos erros; mudança registrada, à mensagem que confirma. Fechar uma janela devolve o foco a quem abriu. Filtrar não tira o foco do filtro, e quando o botão clicado some da tela ("Limpar filtro", "Buscar em todas") o foco vai para o filtro que ficou ligado |
| 2.4.4 Finalidade do link | O link de cada cartão é lido como "Ver histórico de SOL-001", não só "Ver histórico" |
| 2.4.6 Cabeçalhos e rótulos | Os rótulos dizem o que o campo pede, e a dica diz por quê |
| 2.4.7 Foco visível | Contorno de 2 px em tudo o que recebe foco |
| 2.4.11 Foco não encoberto | Nada fixo passa por cima do conteúdo. Em tela larga a fila de Riscos fica presa na própria coluna, ao lado do pedido |
| 2.5.7 Movimentos de arrastar | No quadro de Riscos o cartão pode ser arrastado para outra coluna, mas cada cartão tem o botão "Mover", que abre a mesma escolha de etapa numa janela. O teste do quadro faz a mudança só pelo teclado |
| 2.5.8 Tamanho do alvo | Botões, filtros, opções e campos têm 24 px ou mais. Cinco links de texto ficam entre 18,7 e 21 px de altura (o código do pedido na tabela e no aviso da empresa, "Ver histórico", "Limpar filtro" e o nome no cartão do quadro, com 19,7 px) e passam pela exceção de espaçamento: um círculo de 24 px no centro de cada um não encosta em outro alvo. A menor folga medida foi de 5 px |
| 3.1.1 Idioma | `lang="pt-BR"` |
| 3.2.2 Em entrada | Escolher uma opção não muda de tela nem move o foco. O que muda é o conteúdo abaixo: a lista filtrada, o aviso da empresa ou o campo de motivo, que passa a obrigatório |
| 3.3.1 e 3.3.3 Erros | Cada erro diz o que falta e como corrigir, em texto, junto do campo e num resumo no topo com atalho para cada campo. O que foi digitado continua no formulário |
| 3.3.2 Rótulos e instruções | No cadastro, o único campo opcional (Documentos) diz isso no rótulo, e os obrigatórios têm `required`. As instruções aparecem quando importam: a linha do tipo depois da escolha, o aviso de prazo vencido quando a data é digitada. No andamento, o campo de motivo diz se é obrigatório ou opcional |
| 3.3.4 Prevenção de erro | Apagar o que foi criado pede confirmação, e o foco começa no botão que não apaga. Cancelar um pedido pede o motivo, e o botão diz qual pedido cancela ("Cancelar SOL-013"); a saída é "Manter o pedido" |
| 3.3.7 Entrada redundante | A empresa é escolhida, não digitada. O rascunho do pedido sobrevive a recarregar a página |
| 4.1.2 Nome, função, valor | Filtros, indicadores, analistas da Gestão, a escolha entre Fila e Quadro e o botão "Tema escuro" informam se estão ligados (`aria-pressed`). O botão "Mover" diz no nome qual pedido move. A tela e o pedido atuais são marcados (`aria-current`). Todo campo diz se está inválido, com `aria-invalid` escrito como "true" ou "false": sem o atributo, o navegador anunciava como inválido o campo obrigatório ainda vazio. O erro fica ligado ao campo por `aria-describedby` |
| 4.1.3 Mensagens de status | Filtrar, buscar, escolher a empresa, soltar um cartão no quadro e simular outra data são anunciados numa região de status, sem mover o foco. A busca espera a pessoa parar de digitar. A previsão de resposta do formulário é uma região que se anuncia sozinha quando o prazo muda. Problema para gravar no navegador aparece como alerta, inserido uma vez só, para o leitor de tela não repetir |

## Limites

- **Som de aviso.** O som de notificação dura menos de meio segundo, então não é áudio que precise de pausa (1.4.2). Ele nunca é o único aviso: a mesma mudança aparece na tela e na central de notificações, e o som pode ser desligado no menu da conta.
- **Sem leitor de tela.** NVDA, JAWS e VoiceOver não foram usados. O que é anunciado foi conferido pela árvore de acessibilidade do navegador, que mostra o que o leitor recebe, não o que ele fala.
- **Só Chromium.** Os testes rodam no Edge. O campo de data e a janela `<dialog>` são nativos e mudam de comportamento entre navegadores; Firefox e Safari não foram testados.
- **Lista e calendário dependem do navegador.** A lista de opções no desenho da aplicação usa `appearance: base-select`, que hoje só o Edge e o Chrome têm; no Firefox e no Safari aparece a lista nativa, com o mesmo comportamento. Nela, a seta para baixo abre a lista em vez de trocar a opção direto. O calendário do campo de data é sempre o do navegador: só o ícone é da aplicação.
- **Alto contraste só por emulação.** As cores forçadas foram emuladas no Edge, com paleta clara e escura. Um tema de contraste real do Windows não foi ligado. Nesse modo somem as marcas de etapa, feitas de cor de fundo; fica o nome da etapa. O que está selecionado vira borda na cor de destaque do sistema, e o contorno fica só para o foco.
- **Digitação por composição só emulada.** A busca foi testada com a composição de texto que o teclado do celular usa, emulada pelo navegador, não em aparelho.
- **Campos sem contorno.** Foi escolha de desenho, para a linha minimalista: o campo é um bloco cinza, sem a borda de 3:1 que o critério 1.4.11 pede quando a borda é o que identifica o componente. Aqui quem identifica é o rótulo visível e o formato, mas um auditor pode ler o critério de forma mais estrita. Voltar com a borda é trocar uma cor no CSS. No alto contraste do sistema a borda reaparece.
- **Tema escuro conferido pelo axe e pela conta de contraste,** nas mesmas telas e estados do tema claro. As capturas de evidência são do tema claro, mais duas do escuro.
- **Sem teste com usuários.** Nenhuma pessoa com deficiência usou a aplicação, e a auditoria foi feita por IA, não por especialista.
