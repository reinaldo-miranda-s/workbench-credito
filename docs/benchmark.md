# Referências e revisão das telas

Antes de fechar as telas, comparei cada peça com o que sistemas de design públicos e ferramentas de fila de atendimento recomendam. A pesquisa foi feita com apoio de IA; só entrou aqui o que foi aberto e conferido na página de origem. A coluna da direita diz o que fiz com cada recomendação, inclusive quando não segui. No fim está a revisão adversarial feita com as telas prontas.

## Jornada de crédito para empresas

| Fonte | O que mostra | O que levei para o case |
|---|---|---|
| [BNDES, etapas do financiamento](https://www.bndes.gov.br/wps/portal/site/home/financiamento/guia/etapas) | Habilitação, solicitação, análise, contratação e acompanhamento. Na solicitação, a equipe confere se o material está completo antes de analisar. | O case cobre o trecho entre solicitação e análise. A entrada pede o mínimo para Riscos começar e não aceita campo vazio. |
| [Serasa Experian, esteira de crédito](https://www.serasaexperian.com.br/conteudos/credito/analise-de-credito-em-uma-esteira-de-credito-automatizada) | A esteira começa por coleta de dados e envio de documentos, e só depois chega à decisão. | Documento faltando é o ponto em que o pedido para. Por isso a pendência tem motivo obrigatório e fica visível para quem precisa agir. |
| [Bectran, acordo entre vendas e crédito](https://www.bectran.com/post/sales-credit-sla-onboarding-friction) | O prazo da análise só deveria correr com a documentação completa. | A coluna "Com quem está" e a divisão do atraso entre Riscos e Comercial. |

## Entrada pelo Comercial

| Peça | Referência | Recomendação | O que fiz |
|---|---|---|---|
| Erros do formulário | GOV.UK [resumo de erros](https://design-system.service.gov.uk/components/error-summary/) e [mensagem de erro](https://design-system.service.gov.uk/components/error-message/); W3C [tutorial de formulários](https://www.w3.org/WAI/tutorials/forms/notifications/) | Listar os erros no topo, com atalho para cada campo, levar o foco para a lista e repetir a mensagem junto do campo. | Adotei no pedido. No andamento só um campo pode faltar, então o foco vai direto para ele. |
| Ordem dentro do campo | GOV.UK [validação](https://design-system.service.gov.uk/patterns/validation/); NN/g [mensagens de erro](https://www.nngroup.com/articles/error-message-guidelines/); Atlassian [formulários](https://atlassian.design/components/form/usage) | Rótulo, dica, erro e campo, nessa ordem. Validar no envio. Não desabilitar o botão. Dizer como corrigir. | Adotei. |
| Data | GOV.UK [campo de data](https://design-system.service.gov.uk/components/date-input/) | Três campos (dia, mês, ano) para datas que a pessoa sabe de cor. | Não adotei. Prazo se escolhe olhando o calendário; usei o campo de data do navegador. |
| Confirmação | GOV.UK [páginas de confirmação](https://design-system.service.gov.uk/patterns/confirmation-pages/) | Dizer o que acontece depois do envio. | Adotei: o código, a etapa e "daqui em diante é com Riscos". |

## Andamento por Riscos

| Peça | Referência | Recomendação | O que fiz |
|---|---|---|---|
| Fila e detalhe | NN/g [tabelas de dados](https://www.nngroup.com/articles/data-tables/) | Editar num painel ao lado mantém a lista à vista; a janela modal cobre os registros vizinhos. | Painel ao lado em Riscos, onde se trabalha. Janela modal só para consulta, na Gestão e no Comercial. |
| Etapas em linha (passo 1, 2, 3) | USWDS [indicador de passos](https://designsystem.digital.gov/components/step-indicator/); Salesforce [Path](https://v1.lightningdesignsystem.com/components/path/) | Serve para processo linear. | Não desenhei. O case permite qualquer mudança de etapa, inclusive voltar. |
| De quem é a vez | Zendesk [status do chamado](https://support.zendesk.com/hc/en-us/articles/8263915942938-About-the-ticket-lifecycle-and-ticket-statuses); Jira Service Management [condições de SLA](https://support.atlassian.com/jira-service-management-cloud/docs/set-up-sla-conditions/) | "Pendente" quer dizer esperando o solicitante, e o relógio de quem atende para. Quando o solicitante responde, o chamado volta sozinho. | Adotei a leitura de "de quem é a vez". A volta automática ficou de fora na primeira versão e entrou depois, restrita: só com anexo, só de Aguardando documentos, e o evento fica no nome do analista que pediu. |
| Histórico | NN/g [acompanhamento de status](https://www.nngroup.com/articles/status-tracker-progress-update/); MOJ [linha do tempo](https://design-patterns.service.justice.gov.uk/components/timeline/) | Mais recente em cima, com data e autor. | Adotei. O evento que não vale continua na lista com o porquê escrito: o cancelado, riscado; o futuro, sem risco, porque ainda vai valer. Uma marca "etapa atual" aponta o evento que define a etapa. |
| Lista vazia | Carbon [estados vazios](https://carbondesignsystem.com/patterns/empty-states-pattern/); Atlassian [estado vazio](https://atlassian.design/components/empty-state/usage) | Dizer por que está vazio e oferecer a saída. | Adotei. A fila vazia diz por quê e, quando há busca, oferece "Buscar em todas" e "Limpar a busca". |

## Gestão

| Peça | Referência | Recomendação | O que fiz |
|---|---|---|---|
| Indicadores | NN/g [painéis](https://www.nngroup.com/articles/dashboards-preattentive/) | Número grande quando a pergunta é "quantos"; gráfico só quando há forma para ler. | Três números, sem gráfico. Cada número filtra a lista que ele conta. |
| Etiqueta de etapa | Carbon [indicador de status](https://carbondesignsystem.com/patterns/status-indicator-pattern/); GOV.UK [etiqueta](https://design-system.service.gov.uk/components/tag/); Atlassian [lozenge](https://atlassian.design/components/lozenge/usage) | Nunca só cor: texto mais forma ou ícone. Etiqueta não é botão. | Cada etapa tem nome, cor e uma marca de formato próprio. Etiqueta é pílula pequena, sem relevo; filtro é pílula preenchida que, ligado, inverte as cores e ganha um visto. |
| Filtros | Carbon [filtros](https://carbondesignsystem.com/patterns/filtering/); W3C APG [botão](https://www.w3.org/WAI/ARIA/apg/patterns/button/) e [grupo de rádio](https://www.w3.org/WAI/ARIA/apg/patterns/radio/) | Sempre dar como limpar. Escolha única pede grupo de rádio. | Adotei o "Limpar filtro". Não usei rádio: na Gestão o mesmo filtro é ligado por dois grupos (indicadores e etapas), e um deles ficaria sem nada marcado. Usei botões de liga e desliga: clicar de novo no que está ligado volta para o padrão. |
| Tabela | NN/g [tabelas de dados](https://www.nngroup.com/articles/data-tables/); W3C APG [tabela](https://www.w3.org/WAI/ARIA/apg/patterns/table/) | Primeira coluna identifica o registro. Ordenação por coluna. | O código do pedido abre a linha. Não fiz ordenação por coluna: a ordem é uma só, a da fila (prazo mais próximo primeiro). |
| Aviso de simulação | GOV.UK [faixa de notificação](https://design-system.service.gov.uk/components/notification-banner/) | Faixa no topo pode passar despercebida. | O "só leitura" aparece também no lugar do formulário bloqueado. |
| Janela modal | W3C APG [diálogo modal](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/) | Foco entra na janela, fica preso nela e volta para quem abriu. Esc fecha. | Adotei, com o elemento `<dialog>` do navegador. |

## Linha visual

| Peça | Referência | Recomendação | O que fiz |
|---|---|---|---|
| Linguagem geral | [Loja da Apple no Brasil](https://www.apple.com/br/store) | Fundo cinza bem claro, cartões brancos de canto arredondado, botões em pílula, um único azul para ação, títulos grandes. | Adotei a linguagem, não a marca. A fonte da Apple só pode ser usada nos aparelhos dela; usei a Geist, de licença livre e guardada no projeto. |
| Tema escuro | A mesma loja, nas páginas de produtos Pro | Fundo preto, cartões grafite, cor só onde há informação. | Virou o segundo tema. Abre conforme o sistema e troca no topo. |
| Contraste | WCAG 2.2, critério 1.4.3 | Texto com pelo menos 4,5:1. | Não copiei dois tons da loja: o cinza de texto de apoio (#86868b) e o azul mais claro do botão com o mouse em cima não passam. Usei um cinza mais escuro e escureci o botão no hover em vez de clarear. |
| Campos | Formulários da mesma loja | Campo preenchido de cinza, sem contorno. | Adotei, com ressalva registrada em [acessibilidade](acessibilidade.md#limites): o campo se identifica pelo rótulo, não pela borda. Com erro, ganha contorno vermelho. |

## Revisão adversarial das telas

Com as telas prontas e as referências aplicadas, pedi uma revisão adversarial. Uma instância separada da IA, sem acesso à conversa em que a aplicação foi construída, usou as três telas no navegador (em 1280, 1366 × 650, 768 e 320 px) com a tarefa de achar o que confunde, atrasa ou engana quem usa. Voltou com dez defeitos, do pior para o menor. Oito viraram correção, inteira ou em parte, e dois ficaram como estão.

| | O que a revisão achou | O que foi feito |
|---|---|---|
| 1 | Na ficha, "Com quem está: Riscos, há 2 dias" enganava: os dois dias eram da última etapa, e o pedido estava com Riscos havia oito. | Dois campos, "Com quem está" e "Na etapa". O mesmo na tabela da Gestão. |
| 2 | O cartão "Parado esperando você" era um beco sem saída: não dizia o que fazer nem como o pedido volta a andar. | O cartão diz a quem enviar e que o pedido anda quando Riscos registrar que recebeu. Em Riscos, o formulário lembra de mover para Em análise quando o documento chegar. Depois, o Comercial passou a responder pela conversa do pedido, com anexo, e o pedido volta sozinho para a análise. |
| 3 | A fila de Riscos abria num pedido que estava com o Comercial. | O filtro padrão passou a ser "Com Riscos" (Recebida e Em análise). Com a distribuição por analista, virou "Meus". |
| 4 | Não dá para atualizar o motivo de uma pendência sem sair da etapa e voltar. | Não mudou. O porquê está em [decisoes.md](decisoes.md). |
| 5 | A busca escondia o que estava fora do filtro, e a saída oferecida apagava o texto digitado. | A fila vazia oferece "Buscar em todas", que mantém o texto, e "Limpar a busca". |
| 6 | Abrir um pedido do fim da fila jogava a página para o topo, e o pedido ao lado trocava enquanto se digitava na busca. | A fila ganhou rolagem própria e fica onde estava. O pedido exibido só muda quando outro é aberto. |
| 7 | A dica da prioridade dizia que ela ordena a fila, e ela só desempata prazos iguais. | "Desempata pedidos com o mesmo prazo. Não muda o prazo." Depois, para o formulário ter menos texto, a dica saiu: a previsão de resposta mostra o efeito da prioridade na hora. |
| 8 | Depois de corrigir um campo, a mensagem de erro continuava na tela. | Não mudou: a validação acontece no envio, e as mensagens valem até o próximo. |
| 9 | O histórico não mostrava qual evento define a etapa quando a ordem das datas engana, e riscava cancelado e futuro do mesmo jeito. | Uma marca "etapa atual" aponta o evento que vale. O cancelado é riscado; o futuro não. |
| 10 | Em telas menores: prazo fora da área visível da tabela em 768 px, lista longe dos indicadores em 320 px, botões de envio abaixo da primeira tela em notebook. | Em parte. As colunas foram reordenadas (etapa, com quem está e prazo logo depois da empresa) e os indicadores ficaram compactos em tela estreita. Em 1366 × 650 o botão de enviar continua abaixo da primeira tela, e em 320 px a lista filtrada também. |

A mesma revisão apontou frases ambíguas ou com cara de texto gerado, e elas foram reescritas. "Faltam corrigir 4 campos" virou "Corrija 4 campos", e a confirmação de uma mudança passou a dizer "SOL-004 passou para Em análise", no lugar de "agora está em Em análise".
