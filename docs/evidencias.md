# Evidências de teste

Os testes são automatizados e foram executados de verdade. São três conjuntos, mais a conferência manual da carga, que vem primeiro porque é dela que saem os valores esperados.

| Conjunto | O que faz | Comando | Última execução |
|---|---|---|---|
| Regras | Testa as regras do case sem navegador, contra a carga da planilha | `npm test` | 186 de 186 |
| Interface | Abre a aplicação no Edge e usa as telas como uma pessoa usaria | `npm run test:interface` | 117 de 117 |
| Quebras | Quebra uma regra por vez numa cópia do código e confere se algum teste acusa | `npm run test:quebras` | 51 de 51 acusadas |

A saída completa da última execução (07/12/2026) está em [evidencias/testes-automatizados.txt](evidencias/testes-automatizados.txt). As capturas de tela da pasta `evidencias/` são tiradas pelos próprios testes de interface, no momento em que a verificação passa. Nenhuma foi montada à mão.

## A carga, pedido a pedido

Os valores esperados vêm da planilha, não do código. A conta abaixo foi feita pedido a pedido, lendo as abas Solicitacoes e Eventos, e os testes comparam o que a aplicação mostra com ela. Data de referência: 01/12/2026 (`Configuracao!B1`). Todos os pedidos foram abertos em 23/11/2026.

| Pedido | Prazo | Eventos na planilha | Evento que vale | Etapa em 01/12 | Aberta | Em atraso |
|---|---|---|---|---|---|---|
| SOL-001 | 29/11 | EVT-001 Recebida (25/11 09:00); EVT-015 Em análise (29/11 10:00) | EVT-015, o mais recente | Em análise | sim | sim, 2 dias |
| SOL-002 | 30/11 | EVT-002 Em análise (25/11); EVT-013 Concluída (30/11, cancelado) | EVT-002: o EVT-013 está cancelado | Em análise | sim | sim, 1 dia |
| SOL-003 | 01/12 | EVT-003 Aguardando documentos (25/11) | EVT-003 | Aguardando documentos | sim | não: prazo igual à referência |
| SOL-004 | 02/12 | EVT-004 Concluída (25/11), gravado como `" sol-004 "` | EVT-004 | Concluída | não | não |
| SOL-005 | 03/12 | EVT-005 Recebida (25/11); EVT-014 Concluída (03/12 10:00) | EVT-005: o EVT-014 é posterior à referência | Recebida | sim | não |
| SOL-006 | 04/12 | EVT-006 Em análise (25/11) | EVT-006 | Em análise | sim | não |
| SOL-007 | 28/11 | EVT-007 Aguardando documentos (25/11) | EVT-007 | Aguardando documentos | sim | sim, 3 dias |
| SOL-008 | 29/11 | EVT-008 Concluída (25/11) | EVT-008 | Concluída | não | não: concluída não atrasa |
| SOL-009 | 30/11 | EVT-009 Recebida (25/11) | EVT-009 | Recebida | sim | sim, 1 dia |
| SOL-010 | 01/12 | EVT-010 Em análise (25/11) | EVT-010 | Em análise | sim | não: prazo igual à referência |
| SOL-011 | 02/12 | EVT-011 Aguardando documentos (25/11) | EVT-011 | Aguardando documentos | sim | não |
| SOL-012 | 03/12 | EVT-012 Concluída (25/11) | EVT-012 | Concluída | não | não |

Somando as colunas: 12 pedidos, **9 abertos**, **3 aguardando documentos** (SOL-003, 007 e 011) e **4 em atraso** (SOL-001, 002, 007 e 009). Por etapa: 2 recebidas, 4 em análise, 3 aguardando documentos, 3 concluídas. Dos 4 atrasados, 3 estão com Riscos e 1 (SOL-007) espera documento do Comercial.

O que a planilha traz de armadilha, e onde cada uma aparece na tabela:

- A aba Solicitacoes tem 14 linhas para 12 pedidos. As linhas 14 e 15 repetem SOL-002 e SOL-008, com o mesmo conteúdo.
- A linha 4 de Solicitacoes traz a empresa como `" emp-003 "` e a linha 5 de Eventos traz o pedido como `" sol-004 "`. Sem tirar os espaços e igualar a caixa, a SOL-003 fica sem empresa e a SOL-004 fica Recebida em vez de Concluída.
- O EVT-015 é a última linha da aba Eventos, mas é de 29/11. Quem lê na ordem das linhas acerta por acaso; quem ordena por `evento_id` também. O que define é a data.
- SOL-003 e SOL-010 vencem no próprio dia da referência. Não são atraso.

Com a data de referência avançando (o controle de simulação da aplicação), a mesma conta dá:

| Referência | Abertas | Aguardando documentos | Em atraso | O que mudou |
|---|---|---|---|---|
| 01/12/2026 | 9 | 3 | 4 | Data da base |
| 02/12/2026 | 9 | 3 | 6 | SOL-003 e SOL-010 passam do prazo |
| 03/12/2026 | 8 | 3 | 7 | O EVT-014 passa a valer e conclui a SOL-005; a SOL-011 passa do prazo |
| 05/12/2026 | 8 | 3 | 8 | A SOL-006 passa do prazo |

## Cenários

Os doze primeiros são os seis grupos que o case pede. Do 27 ao 49 são as funções que vieram depois: previsão, conversa com anexos, visão por analista, quadro, documentos na abertura, o que um gerente vê do pedido de outro, valor e garantia, parecer ao concluir, central de notificações, corrigir e cancelar, SLA, entrada com login, fotos na conversa e som de aviso. Os outros cobrem regras da seção 4 que não estavam na lista e o uso das telas. Onde a evidência é um teste, o nome entre aspas é o que aparece na saída dos testes.

| # | Cenário | Resultado esperado | Resultado observado | Evidência |
|---|---|---|---|---|
| 1 | **Cadastro:** enviar o formulário em branco | Não grava e diz o que falta | "Corrija 4 campos", com as quatro mensagens no resumo e junto de cada campo. O foco vai para o resumo, e cada item dele leva ao campo. Nada no armazenamento, e a Gestão continua com 12 pedidos | [01](evidencias/01-cadastro-campos-obrigatorios.png) |
| 2 | **Cadastro:** pedido válido (EMP-004, Revisão de limite, prioridade alta, prazo 10/12/2026) | Identificador único, etapa Recebida, abertura na data de referência, visível nas três telas | Recebeu SOL-013, "Recebida", "Aberta em 01/12/2026 por COM-01". Entrou em "Minhas solicitações" e na fila de Riscos. A Gestão passou a 13 pedidos e 10 abertos. O pedido seguinte recebeu SOL-014 | [02](evidencias/02-cadastro-confirmacao.png) |
| 3 | **Pendência sem motivo:** mover a SOL-001 para Aguardando documentos sem escrever nada | Bloqueia, explica e não registra | "Diga o que falta. Sem o motivo, o Comercial não sabe o que enviar." O foco vai para o campo. A etapa continua Em análise, nada é gravado e os indicadores seguem 9, 3 e 4 | [03](evidencias/03-pendencia-sem-motivo.png) |
| 4 | **Pendência com motivo:** a mesma mudança, com "Balanço e DRE de 2025", perfil RIS-02 | Entra no histórico com data e perfil. Quem abriu o pedido vê o que falta | "SOL-001 passou para Aguardando documentos. Registrado como EVT-016." A linha nova do histórico traz 01/12/2026, RIS-02, o motivo e a marca "etapa atual". Na tela do COM-02 o cartão diz "Parado esperando você desde hoje. Falta: Balanço e DRE de 2025". A Gestão passou a 9, 4 e 4, com o atraso em "2 com Riscos · 2 com o Comercial" | [04](evidencias/04-pendencia-registrada-com-historico.png), [05](evidencias/05-comercial-ve-o-que-falta.png) |
| 5 | **Persistência:** criar um pedido, registrar a pendência e recarregar a página | Tudo continua como estava | A SOL-013 voltou em Aguardando documentos, com o motivo. A Gestão mostra 10, 4 e 4. No armazenamento do navegador há só a SOL-013 e o EVT-016: a carga não é copiada para lá | [12](evidencias/12-persistencia-depois-de-recarregar.png) |
| 6 | **Indicadores:** abrir a Gestão na data da base | 9 abertas, 3 aguardando documentos, 4 em atraso (tabela acima) | 9, 3 e 4, "de 12 solicitações", "3 com Riscos · 1 com o Comercial". Por etapa: 2, 4, 3 e 3 | [06](evidencias/06-gestao-indicadores-da-carga.png) |
| 7 | **Indicadores:** clicar em cada número | A lista mostra exatamente os pedidos que o número conta | Em atraso: SOL-007, 001, 009 e 002. Aguardando documentos: SOL-007, 003 e 011. Abertas: 9 linhas. "Limpar filtro" volta para as 12 | [07](evidencias/07-gestao-filtro-em-atraso.png) |
| 8 | **Indicadores:** concluir a SOL-007, que estava atrasada e aguardando documentos | Sai das três contas na hora | A Gestão passou a 8, 2 e 3 | teste "concluir tira o pedido de abertas…" |
| 9 | **Duplicidade:** as linhas 14 e 15 da planilha | 12 pedidos, cada um uma vez | 12 linhas na tabela, SOL-002 e SOL-008 uma vez cada. Em "Sobre os dados": "14 linhas viraram 12 pedidos", com as linhas apontadas | [08](evidencias/08-duplicidade-e-chaves-tratadas.png) |
| 10 | **Identificadores:** `" emp-003 "` e `" sol-004 "` | A SOL-003 encontra a empresa; o EVT-004 conclui a SOL-004 | "Empresa Ficticia 03" na linha da SOL-003. SOL-004 Concluída. As duas correções aparecem em "Sobre os dados" | [08](evidencias/08-duplicidade-e-chaves-tratadas.png) |
| 11 | **Evento cancelado:** EVT-013 na SOL-002 | A etapa continua Em análise | Em análise. O EVT-013 continua no histórico, riscado, com "Cancelado: não altera a etapa", e a marca "etapa atual" fica no EVT-002 | [09](evidencias/09-evento-cancelado.png) |
| 12 | **Evento futuro:** EVT-014 (03/12) na SOL-005 | Recebida em 01/12. Concluída a partir de 03/12 | Recebida, com o evento na lista, sem risco, marcado "Posterior à data de referência: ainda não vale". Simulando 03/12: Concluída, o EVT-014 ganha a marca "etapa atual" e a Gestão mostra 8, 3 e 7. Voltando para 01/12: 9, 3 e 4 | [10](evidencias/10-evento-futuro-na-data-da-base.png), [11](evidencias/11-evento-futuro-simulando-03-12.png) |
| 13 | **Prazo igual à referência:** SOL-003 e SOL-010 | Não é atraso | "vence hoje" nas duas. Nenhuma aparece no filtro Em atraso | [06](evidencias/06-gestao-indicadores-da-carga.png) |
| 14 | **Pedido novo com prazo que já passou** (30/11/2026) | É aceito e entra em atraso: a regra vale para pedidos novos | SOL-013 criada, com "já em atraso" e "1 dia de atraso" na confirmação. A Gestão passou a 10, 3 e 5, e a lista Em atraso ficou SOL-007, 001, 009, 013 e 002 | [15](evidencias/15-pedido-novo-ja-em-atraso.png) |
| 15 | **Evento fora de ordem:** EVT-015, última linha da planilha, com data de 29/11 | SOL-001 Em análise | Em análise, com o EVT-015 no topo do histórico e a marca "etapa atual" | teste "último evento vigente define a etapa…" |
| 16 | **Vale a data:** mover a SOL-005 para Em análise em 01/12 e simular 03/12, quando o EVT-014 (Concluída) passa a valer | O evento de 03/12 é o mais recente, mesmo tendo sido criado antes | Em 01/12, Em análise. Em 03/12, Concluída, com o histórico EVT-005, EVT-016 e EVT-014. No mesmo dia, o evento da aplicação vem depois dos da carga | testes "vale a data: o EVT-014…" e "no mesmo dia, o evento criado na aplicação…" |
| 17 | **Mudança de etapa:** reabrir a SOL-004, que estava Concluída | Aceita e registra | "SOL-004 passou para Em análise". Histórico com 3 linhas. A Gestão passou a 10, 3 e 4 | teste "qualquer mudança de etapa é aceita…" |
| 18 | **Duas abas:** Gestão aberta numa aba, pedido criado em outra | A Gestão atualiza sem recarregar | 10 abertas e 13 linhas, sem recarregar | teste "outra aba aberta vê a mudança…" |
| 19 | **Restaurar a carga:** criar um pedido e restaurar em "Sobre os dados" | Apaga só o que nasceu na aplicação, depois de confirmar | A confirmação começa no botão que não apaga. Depois de "Sim, apagar": "Carga inicial restaurada." na própria janela, armazenamento vazio, Gestão de volta a 12 pedidos e 9, 3 e 4. Durante a simulação de data o botão não aparece | testes "restaurar a carga inicial…" e "durante a simulação de data…" |
| 20 | **Navegador que não deixa gravar** | Avisa e continua funcionando | Alerta "Este navegador não está deixando gravar". O pedido é criado e vale até fechar a página. O alerta não é repetido a cada mudança de tela | teste "com a gravação bloqueada…" |
| 21 | **Texto digitado com HTML** (`<img onerror=…>`, `<b>`) na descrição, no motivo e na busca | Aparece como texto | Nenhum elemento foi criado na confirmação, na ficha, no histórico, no cartão do Comercial nem na janela de consulta | teste "o que a pessoa digita aparece como texto…" |
| 22 | **Fila de Riscos:** abrir a tela como RIS-01 e depois como RIS-02 | Mostra os pedidos do analista do perfil, do prazo mais curto para o mais longo | RIS-01: SOL-001, 002, 010 e 006. RIS-02: SOL-007, 009, 003, 011 e 005, incluindo os que esperam o Comercial. A busca acha por código ou empresa, sem acento e sem diferenciar maiúsculas | teste "a fila abre com os pedidos do analista do perfil…" |
| 23 | **Teclado:** abrir pedido, registrar pendência e conferir na Gestão sem usar o mouse | A jornada inteira funciona, com o foco sempre visível | SOL-013 criada, pendência registrada, Gestão em 10, 4 e 4. Contorno de foco de 2 px | [13](evidencias/13-foco-visivel-no-teclado.png) |
| 24 | **Tela estreita:** 320 px de largura, o equivalente a 400% de zoom | A página não rola para os lados | Nenhuma das três telas passou de 320 px, nem com o espaçamento de texto do critério 1.4.12 | [14](evidencias/14-gestao-em-320px.png) |
| 25 | **Acessibilidade:** axe-core em 21 estados (telas, erros, avisos, confirmação, conversa, quadro, as janelas, simulação), uma vez em cada tema | Nenhuma violação das regras WCAG 2.2 A e AA | Nenhuma violação, no claro e no escuro | testes "axe-core não encontra violação… (tema claro)" e "(tema escuro)" |
| 26 | **Tema:** abrir num sistema em modo escuro, trocar pelo botão e recarregar | Abre no tema do sistema; a escolha vale mais que o sistema e sobrevive a recarregar | Abriu escuro, com "Tema escuro" ligado. Trocado para escuro num sistema claro, continuou escuro depois de recarregar. Uma preferência gravada com valor estranho foi ignorada. No escuro, a Gestão mostra os mesmos 9, 3 e 4 | [16](evidencias/16-gestao-tema-escuro.png), [17](evidencias/17-cadastro-tema-escuro.png) |
| 27 | **Previsão no cadastro:** prioridade alta e prazo 05/12/2026 | Antes de enviar, diz com quem o pedido vai cair e quando deve ter resposta | "Previsão de resposta: 07/12/2026, em 6 dias. Vai para RIS-02, que tem 2 pedidos na frente." Com a conta (3 × 2 dias) e o aviso de que o prazo desejado é antes da previsão. Com prazo 10/12 o aviso some, e o foco continua no campo de data | [18](evidencias/18-cadastro-com-previsao.png) |
| 28 | **Pendência com anexo e volta pela conversa:** RIS-01 move a SOL-001 para Aguardando documentos com `dre-com-erros.pdf`; COM-02 baixa o arquivo e responde | O Comercial vê e baixa o arquivo. Sem anexo não devolve; com anexo, o pedido volta sozinho para Em análise, com o mesmo analista | "Registrado como EVT-016, com 1 anexo." O download sai com o nome original. Sem anexo: "Anexe o documento que faltava antes de devolver para análise.", com o texto digitado preservado. Com `dre-corrigida.pdf`: "Documentos enviados. SOL-001 voltou para Em análise com RIS-01.", EVT-017 no nome de COM-02 (Comercial). Restaurar a carga apaga também os arquivos | [19](evidencias/19-comercial-devolve-com-documento.png), [20](evidencias/20-riscos-recebe-o-documento.png) |
| 29 | **Conversa sem mudar etapa e anexo inválido** | Mensagem não mexe na etapa; arquivo acima de 1 MB é recusado | A SOL-002 continua Em análise e o cartão de COM-03 mostra "1 mensagem". "grande.pdf passa de 1 MB. Reduza o arquivo ou divida em partes." e nada é gravado. A Gestão lê a conversa, mas não escreve | testes "Riscos e Comercial conversam…" e "arquivo acima de 1 MB…" |
| 30 | **Gestão por analista** | A carga de cada analista, e a tabela filtrada por ele | RIS-01: 4 na fila, 0 esperando o Comercial, 2 em atraso, 3 concluídas. RIS-02: 2, 3, 2 e 0. Clicar em RIS-02 deixa SOL-007, 009, 003, 011 e 005. O pedido novo vai para quem tem menos pedidos com Riscos | [21](evidencias/21-gestao-por-analista.png) |
| 31 | **Quadro de Riscos:** quatro colunas, arrastar e mover pelo teclado | Colunas pela ordem da fila. Soltar registra; Aguardando documentos pede o motivo antes | Recebida 2, Em análise 4, Aguardando documentos 3, Concluída 3. SOL-009 solta em Em análise: "Registrado como EVT-016." SOL-002 solta em Aguardando documentos: abre a janela, recusa sem motivo, registra com motivo e devolve o foco ao cartão. O botão Mover faz o mesmo só com teclado. Na simulação, sem arrastar e sem Mover. Clicar no cartão abre o pedido numa janela, com mudança de etapa e conversa, e o quadro continua atrás | [22](evidencias/22-riscos-quadro.png) |
| 32 | **Documentos na abertura:** escolher o tipo, anexar `balanco-2025.pdf` e enviar | O formulário diz o que o tipo costuma pedir; o arquivo vai com o pedido | A lista muda com o tipo (Crédito novo pede contrato social; Renovação, não). Trocar a empresa depois não apaga o arquivo. A confirmação diz "1 documento enviado: balanco-2025.pdf", e em Riscos a conversa da SOL-013 começa com "Documentos enviados na abertura.". Um `.xlsx` é recusado pelo nome e nada é gravado | [23](evidencias/23-cadastro-com-documentos.png) |
| 34 | **Valor, garantia e 5 Cs:** abrir pedido com R$ 2.000.000,00 e duas garantias, depois olhar a ficha e a Gestão | Riscos recebe o que precisa para Capacidade e Colateral | O valor vira dinheiro ao sair do campo; "Sem garantia" desmarca as outras. Aparece na confirmação, na ficha e na coluna Valor da Gestão. Pedido da planilha mostra "Não informado". Os documentos e os motivos de pendência vêm agrupados em Caráter, Capacidade, Capital, Colateral e Condições | testes do bloco "Valor da operação e garantia proposta" |
| 35 | **Parecer ao concluir e reabertura:** Riscos conclui a SOL-001 com o parecer em PDF e um resumo; COM-02 anexa documentos novos | Concluir é entregar o parecer, sem aprovar nem negar; o Comercial pode reabrir | Não há opção de aprovado ou negado. Sem resumo e sem anexo o envio é recusado, cada erro no seu campo. Registrado, a ficha mostra o parecer com o nome do anexo, e a conversa traz o PDF. COM-02 lê o parecer no cartão e tem "Reabrir com documentos"; ao enviar, o pedido volta para Em análise com o mesmo analista. Concluído da planilha, sem parecer, não tem o botão | [35](evidencias/35-parecer-da-analise.png) |
| 36 | **Central de notificações:** Riscos pede documentos da SOL-001; COM-02 abre as notificações | O Comercial sabe o que Riscos fez sem abrir pedido por pedido | O botão mostra "1" não lida; a janela traz "RIS-01 pediu documentos de SOL-001" com o texto. Marcar como lida zera o número e continua assim depois de recarregar. Cada perfil tem os seus avisos | [36](evidencias/36-central-de-notificacoes.png) |
| 37 | **Corrigir o pedido:** COM-01 abre a janela de correção do pedido novo, muda valor, garantia, prioridade e prazo e dá o motivo | Cada campo mudado vira um evento com o de antes e o de depois | A janela vem preenchida; sem motivo o envio é recusado. O pedido muda nas três telas e o histórico mostra "→ passou para". A etapa não muda |
| 38 | **Cancelar o pedido:** COM-01 cancela o pedido novo, informando o motivo | O pedido sai da fila e dos abertos, mas continua na lista e no histórico | Sem motivo o envio é recusado. Riscos vê o aviso de cancelamento e não tem formulário de etapa. Os indicadores abertos caem em 1 |
| 39 | **Pedido cancelado, visto por Riscos:** ficha, conversa encerrada e histórico | O cancelamento aparece como evento, com quem fez e por quê | Selo "Cancelada", "Pedido cancelado por COM-01 (Comercial)" e o evento EVT-016 no histórico |
| 40 | **SLA de resposta por analista:** Gestão, painel abaixo de "Por analista" | Cada analista com o seu tempo, só com o pedido na mão dele | RIS-01: 3 respondidas em 2 dias, 4 em andamento (3 além da meta), SOL-002 há 8 dias. RIS-02: 3 respondidas, 2 em andamento. Pedir documento fecha a contagem e os dias com o Comercial não entram |
| 41 | **Quadro, arrastar para Concluída:** SOL-006 solta na coluna Concluída | Concluir pede o parecer, também no quadro | Abre a janela com Concluída marcada, o resumo e o anexo do parecer marcados como obrigatórios e o foco no resumo. Sem os dois é recusado e nada é gravado; com resumo e anexo, o pedido vai para a coluna, sem resultado gravado no evento, e o foco volta ao cartão |
| 42 | **Entrada com erro:** abrir sem sessão, enviar em branco e depois com a senha errada | Nada da aplicação aparece sem sessão; o erro não diz se foi o e-mail ou a senha | Só a entrada aparece, com o foco no e-mail. Em branco: "Informe o e-mail." e "Informe a senha.". Senha errada: "E-mail ou senha não conferem.", o e-mail continua no campo e a senha é apagada. Nenhuma sessão gravada | [42](evidencias/42-entrada-com-erro.png) |
| 43 | **Usuário conectado:** entrar com `teste@teste.com.br`, trocar de área, recarregar e sair | Cada tela tem a conta num botão redondo; o menu mostra quem está conectado e é dele que se sai | O botão fica à esquerda das notificações. Aberto, o menu mostra "teste@teste.com.br", Perfil GES-01 e Área Gestão; depois RIS-01 · Riscos e COM-02 · Comercial, conforme a área e o perfil. Esc ou clique fora fecha, e com Esc o foco volta ao botão. Recarregar não pede login de novo. "Sair" apaga a sessão e devolve o foco ao e-mail | [43](evidencias/43-usuario-conectado.png) |
| 44 | **Conta de área:** entrar com `riscos2@teste.com.br` pedindo a tela da Gestão | Fica presa em Riscos, no próprio perfil | Abre Riscos sem a lista de perfis e sem o texto de perfil na tela, com só o link de Riscos no topo; o menu da conta diz Perfil RIS-02, Área Riscos. Digitar o endereço do Comercial volta para Riscos | Teste "cada conta de área entra só na sua tela" |
| 45 | **Três abas, três contas:** `comercial1`, `riscos2` e `gestao1` abertos ao mesmo tempo | O que uma área faz aparece nas outras sem recarregar | O Comercial abre a SOL-013, que entra na fila de RIS-02, e a Gestão soma um aberto. Riscos pede documento, e o cartão do Comercial passa a "sua vez" e a Gestão soma um aguardando | [44](evidencias/44-tres-abas-comercial-ve-a-pendencia.png) |
| 46 | **Senha fora do código:** ler os scripts servidos ao navegador | Nem a senha nem os e-mails aparecem escritos | Os scripts não contêm `teste@teste`; as contas são achadas por hash PBKDF2-SHA256 | Testes "a senha não está no código servido ao navegador" e "nem o e-mail nem a senha estão escritos no código" |
| 47 | **Conversa em balões:** RIS-01 escreve na SOL-001; COM-02 responde | Cada mensagem com a foto de quem escreveu; a própria pessoa à direita | Para COM-02, a resposta dele fica à direita, em vermelho claro, e a de RIS-01 à esquerda, cada uma com a sua foto padrão. A foto tem texto alternativo vazio, porque o nome já está escrito ao lado. Os cinco perfis com conta têm fotos diferentes, todas carregando em 256 × 256; o COM-03 fica com a ilustração | [45](evidencias/45-conversa-com-fotos.png) |
| 48 | **Trocar a foto:** `riscos1` escolhe uma imagem pelo menu da conta; depois um PDF; depois volta para a foto padrão | A foto vale para o perfil, em todas as abas | A imagem vira um JPEG de 128 × 128 no botão da conta, e "Foto atualizada." é anunciado. Na aba do Comercial, a mensagem de RIS-01 passa a mostrar a foto nova. O PDF é recusado com "Escolha uma imagem PNG, JPG ou WebP.". Voltar para a foto padrão devolve a foto de antes e o foco a "Trocar foto" | Teste "a pessoa troca a própria foto pelo menu da conta" |
| 49 | **Som de notificação:** `riscos1` pede documentos da SOL-001 com a aba de `comercial2` aberta | A outra aba avisa com som; dá para desligar | A aba do Comercial toca o aviso, e a de Riscos, que fez a mudança, não. Com "Som de notificação" desmarcado, a mensagem seguinte não toca nada, e a escolha fica guardada | Teste "quando outra área faz algo, as outras abas tocam um som" |
| 33 | **Pedido de outro gerente:** COM-01 escolhe a Empresa Ficticia 01, que tem dois pedidos do COM-02 | Vê a situação, não o conteúdo | "SOL-001 · Em análise · aberto por COM-02 · analista RIS-01", sem botão para abrir. Como COM-02, os mesmos pedidos abrem com descrição, conversa e documentos | teste "ao escolher a empresa, o formulário mostra a situação…" |

## Os testes acusam quando a regra quebra?

Teste que passa não prova muito se continuar passando com a regra errada. O comando `npm run test:quebras` copia o código para uma pasta temporária, troca um trecho por vez e roda os testes de regra contra a cópia. Cada troca tem de deixar pelo menos um teste vermelho. Os arquivos do projeto não são alterados.

| Regra quebrada de propósito | Como | Testes que acusaram |
|---|---|---|
| Prazo igual à referência não é atraso | `<` virou `<=` | 13 |
| Aberto é toda etapa diferente de Concluída | Todo pedido conta como aberto | 19 |
| Evento cancelado não altera a etapa | Cancelado passa a valer | 19 |
| Evento posterior à referência não altera a etapa | Posterior passa a valer | 18 |
| Evento do próprio dia da referência vale | `>` virou `>=` | 29 |
| No empate de data e hora da carga vale o maior `evento_id` | Desempate removido | 2 |
| Identificadores são normalizados | Normalização removida | 18 |
| Linha repetida não conta duas vezes | Repetida entra na lista | 15 |
| Aguardando documentos exige motivo | Motivo deixa de ser exigido | 2 |
| Pedido novo abre na data de referência | Data fixa no lugar | 1 |
| Evento novo recebe a data de referência | Data fixa no lugar | 2 |
| Vale a data: evento futuro da carga passa à frente de evento antigo da aplicação | Eventos da aplicação sempre por último | 1 |
| No mesmo dia, o evento da aplicação vem depois dos da carga | Dentro do dia passa a valer a hora | 1 |
| Pedido novo vai para o analista com menos pedidos com Riscos | Vai para o que tem mais | 7 |
| Pedido esperando o Comercial não pesa na distribuição | Passa a contar todos os abertos | 8 |
| Previsão conta só a fila do mesmo analista | Conta a fila de todos | 4 |
| Devolver para análise exige anexo | Anexo deixa de ser exigido | 2 |
| O documento do Comercial devolve o pedido para quem pediu | Volta sempre para RIS-01 | 1 |
| Pedido novo sem valor não abre | Validação removida | 1 |
| Valor ilegível não abre o pedido | Validação removida | 2 |
| Valor acima de R$ 10 bilhões pede conferência | Limite removido | 2 |
| "Sem garantia" não combina com outra garantia | Combinação aceita | 1 |
| Pedido novo precisa de garantia ou "Sem garantia" | Lista vazia aceita | 3 |
| Concluir exige o parecer anexado | Validação removida | 1 |
| Concluir exige o resumo do parecer | Validação removida | 1 |
| Concluído sem parecer não pode ser reaberto | Todo concluído passa a poder | 1 |
| Aviso que veio da carga nasce lido | Tudo da carga nasce não lido | 1 |
| Documento da abertura passa pela regra dos anexos | Validação removida | 1 |
| Documento da abertura entra na conversa do pedido novo | Mensagem não é criada | 1 |
| Pedido novo segue as mesmas regras da carga, atraso inclusive | Pedidos novos ficam fora da conta | 20 |
| Identificador novo vem do maior número já usado | Passa a contar os registros | 1 |
| Número de evento descartado na carga não é reaproveitado | Passa a olhar só os eventos aproveitados | 1 |
| Hipótese: na fila, prioridade só desempata prazo igual | Desempate removido | 1 |
| Cancelar exige o motivo | Validação removida | 1 |
| Corrigir exige o motivo | Validação removida | 1 |
| Corrigir sem mudar nada é recusado | Validação removida | 1 |
| Só quem abriu o pedido corrige ou cancela | Dono do pedido deixa de ser conferido | 1 |
| Pedido concluído não se cancela nem se corrige | Validação removida | 1 |
| Pedido cancelado não recebe mudança de etapa | Validação removida | 1 |
| Pedido cancelado não recebe mensagem | Validação removida | 1 |
| Pedido cancelado não conta como concluído para o analista | Conta todo pedido fechado | 1 |
| Cancelada não é uma das quatro etapas dos indicadores | Passa a ser contada | 1 |
| Correção e cancelamento não mudam a etapa | Passam a mudar | 1 |
| Correção do Comercial não vira aviso para ele mesmo | Passa a avisar | 1 |
| Prazo só é conferido se foi ele que mudou na correção | Sempre conferido | 2 |
| Corrigir valor num pedido da planilha, sem valor, não é obrigatório | Passa a ser obrigatório | 2 |
| O tempo esperando o Comercial não conta no SLA | Aguardando documentos passa a contar | 4 |
| No SLA, 3 dias ainda está dentro da meta | `<=` virou `<` | 1 |
| Repasse para outro analista não é resposta | Todo fim de passagem vira resposta | 2 |
| Cada analista conta só as passagens dele no SLA | Conta as de todos | 3 |
| Cancelamento fecha a passagem na data do cancelamento | Passagem segue aberta | 1 |

## Para repetir

```
npm test                  regras e armazenamento, só precisa do Node
npm install               uma vez, para os testes de interface
npm run test:interface    precisa do Edge ou do Chrome instalado
npm run test:quebras
```

Executado com Node 24 e Edge 158, no Windows 11. Os testes de interface só rodaram em navegador Chromium; Firefox e Safari ficaram de fora. Um dos testes de regra confere se `js/carga.js` é exatamente o que o conversor gera a partir da planilha; ele precisa de Python e é pulado quando não encontra.
