# Workbench de Crédito Atacado

Case do Risk Transformation Office. A aplicação liga três momentos de um pedido de crédito: o Comercial abre, Riscos acompanha e a Gestão enxerga. Os dados são fictícios, não há servidor nem login.

**Aplicação:** [reinaldo-miranda-s.github.io/workbench-credito](https://reinaldo-miranda-s.github.io/workbench-credito/) · [Evidências de teste](docs/evidencias.md) · [Decisões e uso de IA](docs/decisoes.md) · [Acessibilidade](docs/acessibilidade.md) · [Referências e revisão das telas](docs/benchmark.md)

## Como executar

Use o link acima ou abra o `index.html`: não há instalação nem build. Os testes rodam com o Node 24:

```
npm test                  regras do case, sem instalar nada
npm install               uma vez, só para os testes de interface
npm run test:interface    a aplicação aberta no Edge ou no Chrome
npm run test:quebras      quebra cada regra e confere se os testes acusam
```

## O problema

O pedido chega a Riscos por mensagem e planilha, quase sempre incompleto. O analista larga a análise para cobrar o que falta, e a gestão não separa análise de espera por documento. O case não é sobre aprovar crédito: é sobre saber, a qualquer momento, com quem está cada pedido e por quê.

## Perguntas de descoberta

1. Quando o Comercial manda o documento que faltava, o pedido pode voltar sozinho para a análise?
2. O prazo desejado é compromisso de Riscos? O tempo esperando documento conta contra quem?
3. Dois eventos do mesmo pedido no mesmo dia: vale o horário ou o maior `evento_id`?
4. Existe uma lista de documentos por tipo de solicitação? A entrada cobraria o que hoje vira pendência.
5. Quem pode reabrir um pedido concluído ou corrigir um pedido já enviado?

## Hipóteses

- **Data de referência:** a aba Leia_me aponta para `Configuracao!B1` (01/12/2026). As datas da planilha são fórmulas sobre ela e viraram fixas. **Linha repetida:** fica a primeira.
- **Ordem dos eventos:** vale a data. Na carga, data com hora, e o maior `evento_id` só no empate exato. O evento criado na aplicação tem só o dia: no mesmo dia vem depois dos da carga, e entre eles vale a ordem de registro.
- **Aguardando documentos** é a vez do Comercial; por isso o atraso aparece dividido. Quando ele anexa o que faltava, o pedido volta sozinho para Em análise, com o mesmo analista.
- **Distribuição e previsão:** o pedido novo vai para o analista com menos pedidos com Riscos. A previsão é (pedidos na frente + 1) × o tempo médio dos concluídos da base. **SLA:** meta de 3 dias (minha), só com o pedido na mão do analista.
- **Documentos por tipo**, agrupados pelos 5 Cs do crédito, são hipótese (pergunta 4): na abertura, aviso e não exigência. **Valor e garantia** são campos meus; na carga ficam "Não informado". **Prazo que já passou** é aceito, e o pedido nasce em atraso.

## Fluxo

- **Comercial** abre o pedido com valor e garantia proposta e pode anexar os documentos que o tipo costuma pedir. Vê os outros pedidos da empresa (os de outro gerente, só etapa e analista) e a previsão de resposta. A pendência traz o texto e os anexos de Riscos, e "Enviar documentos" devolve o pedido para a análise. Pode corrigir ou cancelar o pedido aberto: cada um é um evento no histórico, com o de antes e o de depois. Uma central de notificações junta o que Riscos fez nos pedidos dele.
- **Riscos** abre na fila do analista do perfil, por prazo, ou no quadro de quatro colunas (arrastar ou Mover). Aguardando documentos pede motivo e aceita anexar o erro encontrado. Concluir pede resultado (aprovado, com ressalvas ou negado) e parecer; com ressalvas ou negado, o Comercial reabre anexando documentos. Cada pedido tem conversa com anexos. O histórico marca o evento que define a etapa e mantém os que não valeram, com a razão.
- **Gestão** vê abertas, aguardando documentos e em atraso, cada número filtrando a lista que conta, a carga e o SLA de cada analista.

## Arquitetura e armazenamento

| Arquivo | Papel |
|---|---|
| `js/carga.js` | Cópia fiel da planilha, gerada por `ferramentas/converter_base.py` |
| `js/dominio.js` | As regras do case: calculam etapa, atraso e indicadores |
| `js/armazenamento.js` | Lê e grava no navegador o que foi criado na aplicação |
| `js/telas.js` | O que aparece: recebe a situação pronta e devolve o HTML |
| `js/app.js` | O que acontece: cliques, formulários, foco e troca de tela |

Etapa, atraso e indicadores não são gravados: são calculados dos eventos e da data de referência.

## Escolhas

- **HTML, CSS e JavaScript sem framework e sem build.** Abre com dois cliques e publica em qualquer hospedagem. Descartei React com Vite: para três telas, só traria build e dependências.
- **WCAG 2.2, A e AA, nos temas claro e escuro.** O que foi e o que não foi verificado está em documento próprio.

## Limitações e o que ficou de fora

- Não há servidor: cada navegador tem a sua base, o perfil é só uma escolha na tela, e duas abas gravando juntas podem perder um registro.
- Os anexos ficam no navegador: PDF, PNG ou JPG de até 1 MB, e o total é o espaço do `localStorage`.
- Nada é apagado nem sobrescrito: corrigir e cancelar são eventos novos, e só o Comercial que abriu o pedido os faz, com o pedido aberto. A simulação de data só avança e é só leitura. Atraso e SLA contam dias corridos.
- Os testes de interface rodam só em Chromium, e não testei com leitor de tela.

## Em ambiente corporativo

O que mudaria: identidade e permissão por perfil; base central com auditoria e edição simultânea; empresas vindas do sistema de origem; anexos em repositório com regra de guarda; sigilo bancário; prazo em dias úteis; aviso por e-mail (hoje só a central de notificações); teste com tecnologia assistiva.

## Tempo gasto

| Qui 03/12 | Sex 04/12 | Sáb 05/12 | Dom 06/12 | Total |
|---|---|---|---|---|
| 0h30 | 0h30 | 1h45 | 1h45 | 4h30 |
