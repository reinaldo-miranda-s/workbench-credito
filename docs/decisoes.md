# Registro de decisões

Duas decisões que definem a solução, uma alternativa técnica que ficou de fora e como a IA foi usada. O raciocínio está aqui; o passo a passo, não.

## UX: mostrar de quem é a vez

**O problema.** A gestão não consegue separar o que está sendo analisado do que está parado esperando informação. As quatro etapas do case já trazem essa diferença, mas uma lista com a coluna "etapa" não responde à pergunta que os três perfis fazem: quem precisa agir agora?

**A decisão.** Todo pedido aberto mostra com quem ele está. Em Recebida e Em análise, com Riscos. Em Aguardando documentos, com o Comercial, pelo perfil de quem abriu. Cada tela usa isso de um jeito:

- **Riscos** abre a fila no filtro "Meus": os pedidos do analista do perfil, por ordem de prazo. O que espera documento sai da frente dele e continua a um clique. Para mover um pedido a Aguardando documentos o motivo é obrigatório, o formulário diz quem vai ler o texto e aceita anexar o erro encontrado.
- **Comercial** lê esse texto inteiro no cartão do pedido, como "Falta: ...", com os anexos de Riscos, sem resumo nem código de motivo. Responde pela conversa do pedido, anexando o documento, e o pedido volta para a análise. Na abertura já pode mandar o que o tipo costuma pedir. Do pedido de outro gerente para a mesma empresa vê só a situação (etapa, quem abriu e o analista), para não abrir em dobro; descrição, conversa e documentos ficam com quem abriu, porque sigilo de cliente não é assunto de quem não atende aquele pedido.
- **Gestão** tem a coluna "Com quem está", o número de atrasos dividido (tantos com Riscos, tantos com o Comercial) e a carga de cada analista. Atraso que espera documento não é o mesmo problema que atraso na mesa do analista.

"Com quem está" e "há quantos dias na etapa" são campos separados. Na primeira versão eram um só, e a revisão das telas mostrou que ele enganava: a SOL-001 aparecia como "Riscos, há 2 dias", mas estava com Riscos havia oito. Os dois dias eram só da última etapa.

**O que pesei.** Um quadro de quatro colunas mostra a etapa, mas não a ordem de urgência, e com mais de uma dúzia de pedidos por coluna vira rolagem. Uma linha de etapas numeradas (1, 2, 3, 4) sugere caminho único, e o case permite qualquer mudança, inclusive voltar. A fila ordenada por prazo ficou como a vista principal. O quadro entrou depois, como segunda vista: cada coluna segue a ordem da fila, o cartão mostra o analista e a previsão, e mover pede as mesmas regras do formulário. Arrastar tem um botão "Mover" como alternativa, para quem usa teclado.

Das ferramentas de fila de atendimento (Zendesk, Jira Service Management) veio a leitura de "pendente" como "esperando quem pediu". Na primeira versão a outra metade do padrão ficou de fora: nelas o chamado volta sozinho para o atendente quando o solicitante responde. Entrou depois, de forma restrita. O Comercial só devolve um pedido que está aguardando documentos, e só com anexo. O evento fica no nome do analista que pediu (`riscos_id`) e marca quem enviou (`comercial_id`). Assim todo evento continua tendo um analista, como na base.

**O que essa decisão não resolve.** Os anexos ficam no navegador, sem regra de guarda. A distribuição olha só a quantidade de pedidos, não a complexidade. E a previsão é uma média simples, que com poucos pedidos concluídos oscila muito. A lista de documentos por tipo é hipótese minha, não vem do case.

## Arquitetura: nada calculado é gravado

**A decisão.** O navegador guarda só fatos: os pedidos e os eventos criados na aplicação. Etapa atual, atraso, dias na etapa, com quem está o pedido e indicadores são calculados a cada vez que a tela é desenhada, por uma única função (`situacaoDasSolicitacoes`, em `dominio.js`), a partir da carga, dos registros e da data de referência. A carga da planilha nunca é copiada para o armazenamento.

**Por quê.** O case pede que os números da Gestão reflitam a mesma base e as alterações das outras telas. Se a etapa fosse um campo gravado no pedido, a mesma informação moraria em dois lugares (o campo e o histórico de eventos) e alguma hora eles discordariam. Calculando sempre do histórico, não há o que sincronizar. De quebra:

- o controle de data só troca um argumento da função, e a simulação mostra o evento futuro passando a valer sem código extra;
- evento cancelado e evento futuro continuam no histórico, visíveis, com a razão de não valerem;
- "Restaurar a carga inicial" é apagar uma chave do armazenamento.

**A mesma ideia nas telas.** `telas.js` recebe a situação pronta e devolve HTML. `app.js` trata o que a pessoa faz, grava e manda desenhar de novo a tela inteira. Não existe estado escondido no DOM, e é isso que deixa o código explicável em poucos minutos.

**O custo.** Tudo é recalculado e redesenhado a cada ação. Com 12 pedidos isso não se mede; com milhares, a conta iria para o servidor e a tela pediria só a página que mostra. Redesenhar tudo também apaga o foco do teclado e a rolagem da fila, que precisam ser devolvidos a cada desenho: por isso todo controle tem `id`. E há uma exceção assumida: na busca da fila só a lista é refeita a cada letra, porque recriar o campo no meio da digitação embaralha o texto escrito por composição, como no teclado do celular.

## Alternativa técnica descartada: React com Vite

Seria a escolha natural numa aplicação que fosse crescer. Para este case pesou contra:

- pede instalação e build para rodar, e o case pede que outra pessoa consiga executar seguindo as instruções;
- o código publicado não é o código que se lê no repositório;
- traz dezenas de dependências para um problema de três telas e uma dúzia de regras.

O que se perde: componentes reutilizáveis, atualização parcial da tela e as ferramentas do ecossistema. Para compensar, as regras ficam em funções sem tela (`dominio.js`), que passariam para qualquer framework sem mudar uma linha, com os mesmos testes.

Também ficou de fora ler o `.xlsx` no navegador: pediria uma biblioteca externa só para a carga inicial. Um script converte a planilha uma vez, só lendo o arquivo, que fica em `dados/`. Dois testes vigiam isso: um compara o hash da planilha, o outro refaz a conversão e compara com `js/carga.js`.

A planilha em `dados/` não é, byte a byte, a que veio com o case. O arquivo original trazia nos metadados o nome de quem o criou e o endereço interno de onde foi salvo, e isso não tinha por que ir para um repositório público. A cópia publicada saiu sem autor, caminho de origem, rótulo de classificação e nome do esquema de cores. As abas, as tabelas e os estilos são os mesmos, parte por parte.

## Os 5 Cs na entrada

Os documentos que o formulário sugere e os atalhos de pendência seguem os 5 Cs do crédito (caráter, capacidade, capital, colateral e condições), porque é assim que Riscos pensa. A aplicação não analisa nenhum deles: só garante que o material chegue. Acrescentei valor da operação e garantia proposta, que a planilha não tem; nos pedidos da carga ficam como "Não informado".

## Concluir é entregar o parecer

Riscos não aprova nem recusa crédito: analisa e emite um parecer, e quem decide é a alçada. Por isso concluir pede o parecer anexado (obrigatório) e um resumo dele, que o Comercial lê no cartão e na conversa. Não existe campo de aprovado ou negado. Concluído com parecer pode ser reaberto pelo Comercial anexando documentos novos, por exemplo quando a alçada pede complemento: o pedido volta para Em análise com o mesmo analista, e o parecer antigo fica no histórico. Os concluídos da planilha não têm parecer e, por isso, não reabrem. Reabrir é hipótese minha (pergunta 5).

## Notificações sem servidor

A central de notificações é calculada do histórico, como a etapa: não grava aviso nenhum. Só o que já foi lido fica guardado, por perfil. O que veio da planilha nasce lido, para não encher a primeira tela. É o que o e-mail faria; o envio de verdade precisa de servidor.

## Corrigir e cancelar sem apagar nada

Faltava o resto do ciclo: um pedido aberto com o valor errado só podia ficar errado, e um aberto por engano ficava na fila de Riscos. Corrigir e cancelar entraram como eventos, do mesmo jeito que a mudança de etapa. O pedido gravado nunca é alterado: a correção guarda só os campos que mudaram, com o "de" e o "para", e a ficha mostra o pedido com as correções aplicadas, na ordem em que foram feitas. O cancelamento tira o pedido da fila e dos números de abertos, mas ele continua na lista e no histórico, com o motivo. Nenhum dos dois mexe na etapa nem no "há quantos dias".

Só o Comercial que abriu o pedido faz, e só com ele aberto; o motivo é obrigatório nos dois. Empresa e tipo não se corrigem, porque trocar um deles é outro pedido: cancela e abre de novo. Pedido cancelado não volta nem recebe mensagem, e não conta como concluído na média de tempo nem na carga do analista. Não confundir com o evento "cancelado" da planilha, que é o próprio registro sem efeito. É hipótese minha (pergunta 5).

## Cores e logo do Santander

Troquei o azul de ação pelo vermelho da marca (`#EC0000` no botão principal, com texto branco a 4,6:1; `#CC0000` e `#FF6B6B` nos links e no foco, claro e escuro). Os contrastes foram conferidos de novo e o axe passa nos dois temas. O vermelho da marca agora lembra o de "em atraso", por isso atraso nunca vai só na cor: leva o texto e uma marca de formato.

O logo (`assets/santander.svg`) é o arquivo público do Wikimedia Commons, só o traçado, sem metadados do editor. É marca registrada do banco, usada aqui apenas porque o case é para ele.

## SLA de resposta por analista

Na Gestão, cada analista tem o seu SLA, e só conta o tempo em que o pedido está na mão dele. O pedido esperando documento está na mão do Comercial: esses dias não entram para ninguém. Isso me obrigou a contar por passagem: cada trecho seguido em que o pedido fica com um analista (Recebida e Em análise juntas). Pedir documento ou concluir encerra a passagem e é a resposta; quando o Comercial devolve, abre outra.

Duas escolhas minhas. A meta de 3 dias corridos é hipótese, o case não define SLA. E repasse para outro analista não é resposta: o analista que recebeu começa do zero, e quem repassou não ganha uma resposta de graça. Pedido cancelado também não vira resposta. Nada disso é gravado: a passagem sai do histórico, como o resto.

## O quadro pede o que a etapa exige

No quadro, soltar o cartão numa coluna registrava a etapa na hora. Isso funcionava para Recebida e Em análise, que não pedem nada, e Aguardando documentos já abria uma janela pedindo o motivo. Concluída não: soltar lá dava só um aviso de erro, e a pessoa não tinha onde anexar o parecer. Agora toda etapa com campo obrigatório abre a mesma janela do botão Mover, com a etapa já marcada, os campos obrigatórios à mostra e o foco no primeiro. Se uma regra nova passar a exigir algo, a janela abre com o erro, em vez de só avisar.

## Entrada com login, contas por área e o backend planejado

Pedi que cada tela mostrasse quem está conectado, com login e senha, e que cada área tivesse a sua conta, presa na própria tela. Sem servidor, a senha teria de ser conferida no navegador, e eu não queria a senha nem a lista de e-mails escrita no código. A saída foi guardar só o hash PBKDF2-SHA256 de "e-mail + senha", com 210.000 iterações: a conta é achada pelo hash. Quem lê o código vê seis hashes e nenhum e-mail. Isso continua sendo demonstração, não proteção. Quem abre o navegador pode mexer na sessão, e por isso o README diz que, em produção, quem confere é o servidor.

A sessão fica no armazenamento da aba (`sessionStorage`), não no do navegador. Assim dá para ter três abas com três contas ao mesmo tempo, e os dados continuam no `localStorage`, que avisa as outras abas quando muda. Foi o que deixou a demonstração das três áreas em paralelo sem nenhum servidor.

Para não ficar só na promessa, deixei pronto o caminho para o banco. As migrations do PostgreSQL foram aplicadas e conferidas num banco de verdade: carga, gatilhos que recusam alterar evento e CHECKs. O backend em Go eu escrevi como plano executável, mas não compilei, porque não tinha o Go instalado. Prefiro dizer isso a dizer que funciona. O que ele já resolve no desenho:
- HTTPS obrigatório;
- cookie de sessão que o JavaScript não lê;
- só o hash do token no banco;
- anexos cifrados com AES-256-GCM;
- consulta parametrizada;
- banco só por conexão cifrada.

As contas e a senha `teste` aparecem no README porque são de demonstração e foram pedidas assim. Não são credenciais de nada real.

## Fotos dos perfis e som de aviso

Pedi que a conversa tivesse cara de conversa: balões, com a foto de quem escreveu ao lado. Cada perfil com conta ganhou uma foto padrão, escolhida por mim só para a demonstração: são rostos de exemplo, sem relação com o banco nem com ninguém do case. Recortei cada uma num quadrado de 256 × 256 em volta do rosto, com 10 a 17 KB. O COM-03, que aparece na planilha mas não tem conta, fica com uma ilustração desenhada no código. Quem quiser troca pela sua no menu da conta; a foto escolhida é reduzida para 128 × 128 antes de gravar, para não disputar o pouco espaço do navegador com os anexos.

O som de aviso também é gerado pelo navegador, sem arquivo de áudio. Ele toca só nas outras abas, quando alguém registra algo, e nunca na aba de quem fez. É curto e pode ser desligado. Ficou de fora filtrar o som pelo que interessa a cada perfil (por exemplo, só os pedidos do próprio gerente): hoje qualquer registro novo de outra aba avisa.

## Uso de IA

Usei um assistente de programação com IA do começo ao fim. Ele escreveu a maior parte do código, dos testes e dos rascunhos destes documentos. O que dei a ele foi direção: código simples de explicar, WCAG como requisito das telas, pesquisa de referências antes de fechar o desenho, pelo menos três revisões do código e uma revisão adversarial das telas.

As revisões foram feitas por instâncias separadas da IA, que não viam a conversa em que o código foi escrito. Cada uma tinha um papel: regras do case, simplicidade do código, acessibilidade (WCAG 2.2) e uso das telas. Revisão de IA sobre código de IA não vale como prova. Por isso as correções de comportamento que saíram delas vieram com teste, e para 28 delas foi conferido que o teste falha quando a correção é desfeita (terceiro exemplo, abaixo).

Quatro momentos em que a sugestão não passou direto:

**1. Ajustada: a primeira versão das telas.** A IA entregou a interface com uma camada própria de ligação entre campos e estado (atributos `data-liga` e atualização parcial do DOM). Funcionava, mas não dava para explicar em uma conversa de vinte minutos. Pedi código simples de explicar e a interface foi refeita: formulário nativo do navegador, um objeto de estado e a tela redesenhada inteira a cada mudança. Como foi conferido: os testes de interface foram reescritos antes do código novo, rodaram com 24 de 29 falhando e só passaram com a reescrita.

**2. Rejeitada depois de entrar: duas validações que o case não pede.** A IA pôs no cadastro duas regras por conta própria: recusar prazo anterior à abertura e exigir um tamanho mínimo na descrição. Pareciam cuidado e eram regra inventada. O case diz que o atraso "vale para pedidos da carga e pedidos novos", então um pedido novo pode nascer atrasado, e do cadastro só pede "validar campos essenciais". A revisão de regras apontou a primeira com a frase do case ao lado, e as duas saíram. Hoje o prazo que já passou é aceito e a tela avisa duas vezes: logo que a data é digitada, no quadro da previsão, e na confirmação, que diz que o pedido nasceu em atraso. Como foi conferido: teste de regra, teste de interface e a evidência 15.

**3. Aceita depois de conferir: as regras de etapa e atraso.** A função que decide etapa, atraso e indicadores veio da IA. Antes de aceitar, os valores esperados foram tirados direto da planilha, pedido a pedido ([tabela em evidencias.md](evidencias.md#a-carga-pedido-a-pedido)), e os testes comparam o código com esses valores, não com o que o próprio código devolve. Depois, um script quebra 24 regras de propósito, uma por vez, e confere se algum teste fica vermelho: todas são acusadas (`npm run test:quebras`). A mesma prova foi feita uma vez para a interface, com um script descartável que desfaz 28 correções. Na primeira rodada quatro passaram sem nenhum teste acusar, e três testes (rolagem da fila, busca e alto contraste) foram reescritos. No fim, as 28 foram acusadas.

**4. Corrigida por mim: Riscos não decide.** A primeira versão da conclusão, feita com a IA, pedia um resultado (aprovado, aprovado com ressalvas ou negado). Parecia natural e estava errado: o time de Riscos não aprova nem recusa crédito, ele emite um parecer, e a decisão é da alçada. Tirei o resultado da tela, do evento e do banco, e concluir passou a exigir o parecer anexado. Como foi conferido: testes de regra e de interface reescritos para o novo comportamento, e as quebras "Concluir exige o parecer anexado" e "Concluído sem parecer não pode ser reaberto".

Onde a IA ajudou mais: volume de testes, casos de borda, medição de contraste e de navegação por teclado, e achar defeito em tela que parecia pronta. Onde foi preciso segurar: a tendência a acrescentar camadas, validações e funções que o case não pede.

## O que as revisões apontaram e ficou como está

Nem tudo o que foi apontado virou correção. O que ficou, e por quê:

- **Duas abas gravando no mesmo instante podem perder um registro**, e as duas confirmam o mesmo código. A aplicação lê de novo antes de gravar, o que estreita a janela mas não a fecha. Fechar de verdade pede base central com controle de edição simultânea.
- **O motivo de uma pendência não pode ser atualizado sem sair da etapa e voltar.** A revisão das telas sugeriu uma ação nova, "continua aguardando, atualizar o que falta". Não entrou: o case fala em mudança entre etapas, e a aplicação recusa mover o pedido para a etapa em que ele já está (é hipótese do README), para o histórico não ganhar evento que não muda nada.
- **As mensagens de erro ficam na tela até o próximo envio**, em vez de sumirem campo a campo. A validação acontece no envio, de uma vez. Apagar a mensagem enquanto a pessoa corrige pediria validar campo a campo, com mais código e mais estado de tela.
- **Depois de restaurar a carga, os códigos recomeçam.** Um pedido novo volta a ser SOL-013, e outra aba que tinha acabado de enviar a SOL-013 antiga passa a mostrar, na confirmação, os dados do pedido novo.
- **Revisão de limite e Renovação são pedidos novos, não ações sobre um pedido aberto.** Cheguei a considerar que o cadastro abrisse sempre como crédito novo, com revisão e renovação pedidas de dentro de um pedido ativo. Não fiz assim: o case pede "informar tipo" na entrada, e na planilha a revisão é um pedido próprio (a Empresa Ficticia 01 tem duas, SOL-001 e SOL-007). O que mudou foi o nome. "Nova análise, Revisão e Atualização" virou "Crédito novo, Revisão de limite e Renovação", com uma linha que explica o tipo escolhido. Os códigos da planilha continuam os mesmos.
- **Em notebook de tela baixa (1366 × 650) o botão de enviar fica abaixo da primeira tela** e a Gestão mostra três linhas. Em 320 px, a lista filtrada por um indicador começa abaixo da primeira tela.
