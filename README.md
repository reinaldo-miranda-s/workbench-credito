# Workbench de Crédito Atacado

Case do Risk Transformation Office. A aplicação liga três momentos de um pedido de crédito: o Comercial abre, Riscos acompanha e a Gestão enxerga. Os dados são fictícios, não há servidor nem login.

**Aplicação:** [reinaldo-miranda-s.github.io/workbench-credito](https://reinaldo-miranda-s.github.io/workbench-credito/) · [Evidências de teste](docs/evidencias.md) · [Decisões e uso de IA](docs/decisoes.md) · [Acessibilidade](docs/acessibilidade.md) · [Referências e revisão das telas](docs/benchmark.md)

## Como executar

Use o link acima ou abra o `index.html` no navegador: não há instalação nem build. Os testes rodam com o Node (testado no 24):

```
npm test                  regras do case, sem instalar nada
npm install               uma vez, só para os testes de interface
npm run test:interface    a aplicação aberta no Edge ou no Chrome
npm run test:quebras      quebra cada regra e confere se os testes acusam
```

## O problema

O pedido chega a Riscos por mensagem e planilha, quase sempre incompleto. O analista interrompe a análise para cobrar o que falta, e a gestão vê uma fila só, sem separar o que está sendo analisado do que está parado esperando documento. O case não é sobre aprovar crédito. É sobre saber, a qualquer momento, com quem está cada pedido e por quê.

## Perguntas de descoberta

1. Quando o Comercial manda o documento que faltava, quem devolve o pedido para a análise?
2. O prazo desejado é compromisso de Riscos? O tempo esperando documento conta contra quem?
3. Dois eventos do mesmo pedido no mesmo dia: vale o horário ou o maior `evento_id`?
4. Existe uma lista de documentos por tipo de solicitação? A entrada cobraria o que hoje vira pendência.
5. Quem pode reabrir um pedido concluído ou corrigir um pedido já enviado?

## Hipóteses

- **Data de referência:** a aba Leia_me aponta para `Configuracao!B1`, que vale 01/12/2026. As datas da planilha são fórmulas sobre essa célula e foram convertidas em datas fixas.
- **Ordem dos eventos:** vale a data com hora; o maior `evento_id` decide só no empate exato. "Até a referência" compara só o dia. Na carga nenhum pedido tem dois eventos no mesmo dia, então a outra leitura dá o mesmo resultado.
- **Linha repetida:** fica a primeira. Conteúdo diferente seria avisado em "Sobre os dados".
- **Aguardando documentos** quer dizer que a vez é do Comercial; por isso o atraso aparece dividido.
- **Prazo que já passou** é aceito: a regra de atraso vale para pedidos novos, então o pedido nasce em atraso e a tela avisa. Mover o pedido para a etapa em que ele já está não gera evento.

## Fluxo

- **Comercial** escolhe a empresa (o formulário avisa se ela já tem pedido em aberto), o tipo, a prioridade e o prazo, e descreve o crédito. Recebe o código e acompanha em "Minhas solicitações", onde a pendência aparece com as palavras de Riscos.
- **Riscos** abre no que está com Riscos, por ordem de prazo, com o pedido ao lado. Para mover a Aguardando documentos, o motivo é obrigatório. O histórico, com data e perfil, marca o evento que define a etapa e mantém os que não valeram, com a razão.
- **Gestão** vê três números: abertas, aguardando documentos e em atraso. Cada número filtra a lista que ele conta, e o atraso vem separado entre Riscos e Comercial.

## Arquitetura e armazenamento

| Arquivo | Papel |
|---|---|
| `js/carga.js` | Cópia fiel da planilha, gerada por `ferramentas/converter_base.py` |
| `js/dominio.js` | As regras do case: recebem carga, registros e data e devolvem etapa, atraso e indicadores |
| `js/armazenamento.js` | Lê e grava no navegador o que foi criado na aplicação |
| `js/telas.js` | O que aparece: recebe a situação pronta e devolve o HTML |
| `js/app.js` | O que acontece: cliques, formulários, foco e troca de tela |

Etapa, atraso e indicadores não são gravados. São calculados a cada vez, a partir dos eventos e da data de referência, e é isso que faz as três telas mostrarem sempre a mesma coisa. No `localStorage` fica só o que nasceu na aplicação. A carga não é copiada para lá. A planilha fica em `dados/`, sem os metadados de autoria do arquivo e com o hash conferido por teste.

## Escolhas

- **HTML, CSS e JavaScript sem framework e sem build.** Abre com dois cliques, publica em qualquer hospedagem de arquivos, e o código que se lê é o que roda. Descartei React com Vite: para três telas traria build e dependências sem resolver nada que o problema pede.
- **Planilha convertida uma vez, por script.** Ler o `.xlsx` no navegador pediria biblioteca externa.
- **WCAG 2.2, níveis A e AA, como requisito das telas.** O que foi e o que não foi verificado está em documento próprio.
- **Tema claro e escuro, fonte Geist.** Abre no tema do sistema e troca no topo. A acessibilidade é testada nos dois.

## Limitações e o que ficou de fora

- Não há servidor: cada navegador tem a sua base, o perfil é só uma escolha na tela, e duas abas gravando no mesmo instante podem perder um registro.
- O Comercial não anexa documento nem avisa que enviou. A volta para a análise depende de Riscos.
- Nada é editado depois de gravado: para corrigir o motivo de uma pendência, é sair da etapa e voltar.
- A simulação de data só anda para frente e é só leitura. O atraso conta dias corridos.
- Os testes de interface rodam só em navegador Chromium, e não testei com leitor de tela.

## Em ambiente corporativo

Sem supor que ferramentas o banco usa, o que mudaria: identidade e permissão por perfil; base central com trilha de auditoria e controle de edição simultânea; cadastro de empresas vindo do sistema de origem; anexos com regra de guarda; cuidado com dados pessoais e sigilo bancário; prazo em dias úteis e por etapa; aviso a quem precisa agir; cópia de segurança; teste de acessibilidade com quem usa tecnologia assistiva.

## Tempo gasto

_[preencher antes de enviar]_
