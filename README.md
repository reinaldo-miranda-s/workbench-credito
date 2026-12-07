# Workbench de Crédito Atacado

Case do Risk Transformation Office. A aplicação liga três momentos de um pedido de crédito: o Comercial abre, Riscos acompanha e a Gestão enxerga. Os dados são fictícios. O front roda sozinho no navegador; o mesmo repositório já traz o banco e o backend da próxima etapa.

**Aplicação:** [reinaldo-miranda-s.github.io/workbench-credito](https://reinaldo-miranda-s.github.io/workbench-credito/) · [Fluxos em detalhe](docs/fluxos.md) · [Evidências de teste](docs/evidencias.md) · [Decisões e uso de IA](docs/decisoes.md) · [Acessibilidade](docs/acessibilidade.md) · [Referências e revisão das telas](docs/benchmark.md)

## Como executar

Use o link acima ou abra o `index.html`: não há instalação nem build. Contas de acesso, todas com a senha `teste` (só de demonstração, guardadas apenas em hash):

| Conta | O que acessa |
|---|---|
| `teste@teste.com.br` | As três áreas, escolhendo o perfil |
| `comercial1@teste.com.br` | Só o Comercial, perfil COM-01 |
| `comercial2@teste.com.br` | Só o Comercial, perfil COM-02 |
| `riscos1@teste.com.br` | Só Riscos, perfil RIS-01 |
| `riscos2@teste.com.br` | Só Riscos, perfil RIS-02 |
| `gestao1@teste.com.br` | Só a Gestão |

Os testes rodam com o Node 24:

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
- **Ordem dos eventos:** vale a data (na carga, com hora); o maior `evento_id` só desempata. O evento criado na aplicação vem depois dos da carga do mesmo dia.
- **Aguardando documentos** é a vez do Comercial; por isso o atraso aparece dividido. Quando ele anexa o que faltava, o pedido volta sozinho para Em análise, com o mesmo analista.
- **Distribuição e previsão:** o pedido vai ao analista com menos pedidos com Riscos; a previsão é (pedidos na frente + 1) × o tempo médio dos concluídos. **SLA:** 3 dias, hipótese minha.
- **Documentos por tipo** (os 5 Cs do crédito) são hipótese (pergunta 4): aviso, não exigência. **Valor e garantia** são campos meus. **Prazo vencido** é aceito, e o pedido nasce em atraso.

## Fluxos e o pensamento de cada um

O passo a passo de cada tela, com o que é pedido e gravado, está em [docs/fluxos.md](docs/fluxos.md).

- **Entrada.** Cada área tem a sua conta e só vê a sua tela, como seria no banco; a conta de teste deixa quem avalia ver os três lados sem trocar de login.
- **Comercial: abrir completo e saber de quem é a vez.** O problema nasce no pedido incompleto: a abertura já lista os documentos que o tipo costuma pedir e mostra a previsão de resposta. Quando Riscos pede algo, o pedido sobe como "Sua vez", e enviar o documento o devolve sozinho para a análise. Corrigir e cancelar viram eventos, para o histórico não mentir.
- **Riscos: analisar sem precisar cobrar.** Fila por prazo ou quadro. Cada etapa pede o que exige: pendência sem motivo não sai (o Comercial precisa saber o que mandar), e concluir pede o parecer anexado, com um resumo: Riscos não aprova nem nega, entrega o parecer para quem tem a alçada.
- **Conversa: aproximar as áreas.** Comercial e Riscos falam dentro do pedido, em balões com a foto de cada um, e o que uma área faz aparece na hora nas telas das outras (abra três abas com três contas), com um som de aviso. O que hoje se perde em mensagem e planilha fica no pedido, com histórico.
- **Gestão: separar análise de espera.** O atraso aparece dividido entre Riscos e Comercial. O SLA de cada analista mede só o tempo com o pedido na mão dele: esperar documento não pune ninguém.

## Arquitetura, banco e segurança

HTML, CSS e JavaScript sem framework nem build (React com Vite, para três telas, só traria dependências). As regras ficam em `js/dominio.js`, separadas das telas; etapa, atraso e indicadores são calculados dos eventos, nunca gravados. WCAG 2.2 AA nos dois temas.

O repositório é único para front, backend e banco, já endereçado para um PostgreSQL. `db/migrations` cria o esquema e a carga (conferidos num PostgreSQL 16, com eventos imutáveis) e `backend/` é a API planejada em Go. Os dados circulam só cifrados: HTTPS (TLS 1.2+, HSTS) até o servidor, conexão cifrada até o banco e anexos gravados com AES-256-GCM. O backend é a próxima etapa: está escrito, mas não foi compilado nem testado aqui ([backend/README.md](backend/README.md)).

## Limitações e o que mudaria

- Sem o servidor, cada navegador tem a sua base, o login é conferido no próprio navegador (demonstração, não proteção) e duas abas gravando juntas podem perder um registro.
- Anexos de até 1 MB no `localStorage`; atraso e SLA em dias corridos; testes só em Chromium, sem leitor de tela.
- **Em ambiente corporativo**, além do backend: SSO, empresas do sistema de origem, guarda dos anexos, sigilo bancário, dias úteis e aviso por e-mail.

## Tempo gasto

| Qui 03/12 | Sex 04/12 | Sáb 05/12 | Dom 06/12 | Total |
|---|---|---|---|---|
| 0h30 | 0h30 | 1h45 | 1h45 | 4h30 |
