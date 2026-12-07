# Fluxos da aplicação

Cada fluxo abaixo diz quem faz, o que a tela pede, o que é gravado e onde o efeito aparece. Nada é apagado nem sobrescrito: toda ação vira um evento novo, e etapa, atraso e SLA são recalculados a partir do histórico e da data de referência.

## 1. Entrada e contas

1. A aplicação abre na tela de entrada. A pessoa informa e-mail e senha.
2. O e-mail é normalizado (sem espaços, minúsculo) e conferido: vazio, sem @ ou sem domínio dá erro no próprio campo.
3. A senha é transformada em hash PBKDF2-SHA256 (210.000 iterações) junto com o e-mail. A conta é achada pelo hash: nem a senha nem os e-mails ficam escritos no código.
4. Errou o e-mail ou a senha, a mensagem é a mesma ("E-mail ou senha não conferem"), para não dizer qual dos dois falhou.
5. Deu certo: a sessão (e-mail, área, perfil e hora de entrada) fica na aba. No cabeçalho de cada tela, à esquerda das notificações, um botão redondo com a foto do perfil abre o menu da conta: e-mail, perfil, área, "Trocar foto", a chave "Som de notificação" e o botão "Sair", que encerra a sessão e volta para a entrada. Esc ou um clique fora fecha o menu.

**Foto do perfil.** Cada perfil com conta começa com uma foto padrão (`assets/perfis`); um perfil sem conta, como o COM-03 da planilha, fica com uma ilustração desenhada no código. "Trocar foto" aceita PNG, JPG ou WebP de até 5 MB: a imagem é recortada no centro, reduzida para 128 × 128 e passa a aparecer no botão da conta e nas mensagens daquele perfil, em todas as abas. "Voltar para a foto padrão" desfaz a troca.

**Som de notificação.** Quando outra aba registra algo novo (pedido, mudança de etapa ou mensagem), as outras abas abertas tocam um aviso curto, de dois toques. Quem fez não ouve. O navegador só deixa tocar som numa aba depois de um clique ou tecla nela, e o som pode ser desligado no menu da conta; a escolha fica guardada.

| Conta | Área | Perfil | O que vê |
|---|---|---|---|
| `teste@teste.com.br` | todas | escolhe na tela | Comercial, Riscos e Gestão, trocando pelo topo |
| `comercial1@teste.com.br` | Comercial | COM-01 | Só a tela do Comercial, presa no próprio perfil |
| `comercial2@teste.com.br` | Comercial | COM-02 | Idem |
| `riscos1@teste.com.br` | Riscos | RIS-01 | Só a tela de Riscos |
| `riscos2@teste.com.br` | Riscos | RIS-02 | Idem |
| `gestao1@teste.com.br` | Gestão | GES-01 | Só a tela da Gestão |

A senha de todas é `teste`. São contas de demonstração, sem nenhum dado real.

Uma conta de área não vê os links das outras áreas nem o perfil na tela (ele está no menu da conta), e um endereço digitado à mão para outra área volta para a dela.

## 2. Três áreas ao mesmo tempo

Cada aba do navegador tem a sua sessão. Dá para abrir três abas, entrar como `comercial1`, `riscos1` e `gestao1`, e ver o pedido andar: o que uma aba grava aparece nas outras na hora, sem recarregar (o navegador avisa as abas quando os dados mudam). A conta `teste` faz o mesmo numa aba só, trocando de área.

## 3. Comercial

**Abrir um pedido.** Em "Novo pedido": empresa, tipo de solicitação, descrição, prioridade, prazo desejado, valor e garantia proposta. Ao escolher o tipo, a tela lista os documentos que ele costuma pedir, agrupados pelos 5 Cs do crédito. Faltar documento é aviso, não bloqueio. Os anexos aceitam PDF, PNG ou JPG de até 1 MB. Erros aparecem num resumo no topo do formulário, com link para cada campo.

Ao gravar:
- o pedido nasce Recebida, distribuído ao analista com menos pedidos com Riscos;
- a tela mostra a previsão de resposta: (pedidos na frente + 1) × o tempo médio dos pedidos concluídos;
- o pedido aparece na fila de Riscos e nos indicadores da Gestão.

**Acompanhar.** A lista mostra os pedidos do perfil com etapa, analista, prazo e atraso, e "Ver" abre o detalhe com o histórico. Os outros pedidos da mesma empresa aparecem também; os de outro gerente, só com etapa e analista.

**Responder a uma pendência.** Quando Riscos pede documentos, o pedido fica Aguardando documentos e mostra o texto e os anexos de Riscos. "Enviar documentos" pede ao menos um anexo e devolve o pedido sozinho para Em análise, com o mesmo analista. O tempo esperando conta para o Comercial, não para Riscos.

**Reabrir.** Concluído com parecer, o Comercial pode reabrir anexando documentos, por exemplo quando a alçada pede complemento. O pedido volta para a análise, com o mesmo analista.

**Corrigir.** Só quem abriu, e só com o pedido aberto. A janela traz os campos atuais e pede o motivo. Grava um evento de correção com o valor de antes e o de depois.

**Cancelar.** Mesma regra, com motivo obrigatório. O pedido sai das filas e dos indicadores de abertos, e o histórico guarda quem cancelou e por quê.

**Notificações.** O sino junta o que Riscos fez nos pedidos do perfil (pendência, conclusão, mensagem). Abrir uma notificação leva ao pedido; "Marcar como lidas" zera o contador.

## 4. Riscos

**Fila.** Abre nos pedidos do analista do perfil, ordenados pelo prazo, com busca e filtro por etapa. Cada linha mostra a etapa, o prazo e o atraso.

**Quadro.** Quatro colunas: Recebida, Em análise, Aguardando documentos e Concluída. O cartão se move arrastando ou pelo botão "Mover" (teclado e leitor de tela). Algumas mudanças têm campos obrigatórios, e a janela abre já pedindo o que falta:
- **Para Aguardando documentos:** o motivo, ou seja, o que falta. Há atalhos com os motivos mais usados, e dá para anexar o documento com o erro encontrado.
- **Para Concluída:** o parecer de crédito anexado e um resumo dele para o Comercial. Riscos não aprova nem nega: o parecer segue para quem tem a alçada de decidir.
- **Pedido cancelado** não muda de etapa, e soltar o cartão na própria coluna não faz nada.

**Conversa.** Cada pedido tem um canal com o Comercial, com anexos, em balões: a foto de quem escreveu fica ao lado, o que a própria pessoa escreveu fica à direita e o da outra área, à esquerda. A mensagem não muda a etapa.

**Histórico.** Marca o evento que define a etapa atual e mantém os que não valeram (fora de ordem, repetidos ou de pedido cancelado), cada um com a razão.

## 5. Gestão

**Indicadores.** Abertas, Aguardando documentos e Em atraso. Clicar num número filtra a lista para os pedidos que ele conta. O atraso aparece dividido: parte na mão de Riscos, parte esperando o Comercial.

**Por analista.** Para cada um: quantos pedidos estão na fila, quantos esperam o Comercial, quantos estão em atraso e quantos foram concluídos. Clicar num analista filtra a lista para os pedidos dele. O painel também mostra o tempo médio da abertura à conclusão.

**SLA de resposta.** A meta é 3 dias corridos (hipótese minha). Conta só o tempo em que o pedido está na mão do analista, em Recebida ou Em análise. O relógio para quando ele responde, isto é, conclui ou pede documentos. Se o pedido passa para outro analista, o trecho fecha sem contar como resposta, e o novo dono começa do zero. Cancelamento também fecha sem contar. Por analista, a tabela mostra:
- respondidos e quantos dentro do SLA;
- tempo médio;
- pedidos em andamento e quantos já estouraram;
- o mais antigo.

## 6. Data de referência

O "hoje" da aplicação é 01/12/2026, a data da planilha. No topo, "Referência" abre a simulação: escolher um dia à frente recalcula etapas, atrasos e SLA para aquele dia, só para leitura. Durante a simulação nada é gravado, e uma faixa avisa e oferece voltar.

## 7. Sobre os dados

No rodapé, "Sobre os dados" mostra o que a carga tratou (linha repetida, chave normalizada, evento sem pedido) e o que foi criado neste navegador. "Restaurar a carga inicial" apaga só o que foi criado aqui, depois de confirmar.

## 8. Do navegador para o banco

Hoje tudo fica no `localStorage` do navegador, e a sessão no `sessionStorage` da aba. A estrutura já está pronta para um servidor:

1. **Banco:** `db/migrations` cria o esquema no PostgreSQL (usuários, sessões, empresas, pedidos, eventos, mensagens e anexos) e carrega a mesma base da planilha. Eventos, mensagens e anexos não aceitam alteração nem exclusão; as regras principais se repetem em CHECK.
2. **Servidor:** `backend/` é a API em Go. Ela confere a senha, cria a sessão em cookie seguro, aplica quem pode registrar o quê e grava os eventos.
3. **Transporte:** navegador e servidor falam só HTTPS (TLS 1.2 ou mais novo, com HSTS), e o servidor fala com o banco por conexão cifrada. Os anexos são cifrados (AES-256-GCM) antes de chegar ao banco.
4. **Front:** o mesmo HTML, servido pelo mesmo binário. Muda só a camada de armazenamento: em vez do `localStorage`, ela chama a API.
