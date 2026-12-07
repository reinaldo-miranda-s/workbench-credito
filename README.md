# Workbench de Crédito Atacado

Case do Risk Transformation Office. A aplicação liga três momentos de um pedido de crédito: o Comercial abre, Riscos acompanha e a Gestão enxerga. Os dados são fictícios. O front roda sozinho no navegador; o mesmo repositório já traz o banco e o backend da próxima etapa.

**Aplicação:** [reinaldo-miranda-s.github.io/workbench-credito](https://reinaldo-miranda-s.github.io/workbench-credito/) · [Fluxos em detalhe](docs/fluxos.md) · [Evidências de teste](docs/evidencias.md) · [Decisões e uso de IA](docs/decisoes.md) · [Acessibilidade](docs/acessibilidade.md) · [Referências e revisão das telas](docs/benchmark.md)

## Como executar

Use o link acima ou abra o `index.html`: não há instalação nem build. Entre com `teste@teste.com.br` (vê as três áreas) ou com uma conta de área, presa na própria tela: `comercial1`, `comercial2`, `riscos1`, `riscos2` e `gestao1`, todas `@teste.com.br`. A senha é `teste`: contas só de demonstração, guardadas apenas em hash. Três abas com três contas mostram o pedido andando entre as áreas. Os testes rodam com o Node 24:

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
- **Documentos por tipo**, agrupados pelos 5 Cs do crédito, são hipótese (pergunta 4): na abertura, aviso e não exigência. **Valor e garantia** são campos meus. **Prazo vencido** é aceito, e o pedido nasce em atraso.

## Fluxo

O passo a passo de cada tela está em [docs/fluxos.md](docs/fluxos.md).

- **Comercial** abre o pedido (com os documentos que o tipo costuma pedir), vê a previsão de resposta, responde à pendência anexando o que falta, corrige ou cancela o próprio pedido aberto e acompanha tudo numa central de notificações.
- **Riscos** trabalha na fila ou no quadro de quatro colunas. Pedir documentos exige o motivo; concluir exige resultado e parecer. Cada pedido tem conversa com anexos e histórico com a razão de cada evento.
- **Gestão** vê abertas, aguardando documentos e em atraso (cada número filtra a lista), a carga e o SLA de cada analista.

## Arquitetura

HTML, CSS e JavaScript sem framework e sem build: abre com dois cliques e publica em qualquer lugar. Descartei React com Vite: para três telas, só traria build e dependências. `js/carga.js` é a planilha convertida por `ferramentas/converter_base.py`; `dominio.js` tem as regras do case; `armazenamento.js` grava no navegador o que foi criado; `telas.js` monta o HTML; `app.js` cuida de cliques, formulários e foco; `acesso.js` confere a entrada. Etapa, atraso e indicadores não são gravados, e sim calculados dos eventos. As telas seguem a WCAG 2.2, A e AA, nos temas claro e escuro.

## Banco, backend e segurança

O projeto é um repositório único para front, backend e banco, e já está endereçado para ser hospedado num PostgreSQL. O backend é a próxima etapa: está escrito, mas não foi compilado nem testado aqui ([backend/README.md](backend/README.md)).

- **`db/migrations`:** esquema e carga inicial prontos para aplicar, conferidos num PostgreSQL 16. Eventos, mensagens e anexos não aceitam alteração nem exclusão, e as regras principais se repetem em CHECK.
- **`backend/`:** a API planejada em Go, que serve também o front no mesmo endereço. Confere a senha por hash, guarda a sessão em cookie seguro e aplica quem pode registrar o quê.
- **Tráfego seguro:** os dados circulam só cifrados. Navegador e servidor falam HTTPS (TLS 1.2+, HSTS), servidor e banco usam conexão cifrada, e os anexos são gravados com AES-256-GCM. Nenhum segredo fica no repositório.

## Limitações e o que mudaria

- Sem o servidor, cada navegador tem a sua base, o login é conferido no próprio navegador (demonstração, não proteção) e duas abas gravando juntas podem perder um registro.
- Os anexos (PDF, PNG ou JPG de até 1 MB) dividem o espaço do `localStorage`. A simulação de data só avança e é só leitura. Atraso e SLA contam dias corridos.
- Os testes de interface rodam só em Chromium, e não testei com leitor de tela.
- **Em ambiente corporativo**, além do backend: SSO, empresas vindas do sistema de origem, regra de guarda dos anexos, sigilo bancário, prazo em dias úteis, aviso por e-mail e teste com tecnologia assistiva.

## Tempo gasto

| Qui 03/12 | Sex 04/12 | Sáb 05/12 | Dom 06/12 | Total |
|---|---|---|---|---|
| 0h30 | 0h30 | 1h45 | 1h45 | 4h30 |
