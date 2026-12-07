// Testes de interface. Abrem a aplicação de verdade num navegador que já está
// instalado (Edge ou Chrome, nada é baixado) e usam a tela como uma pessoa usaria.
// O arquivo é aberto direto do disco (file://), sem servidor.
// Cada teste começa com o navegador limpo: só a carga da planilha, nada gravado.
// As capturas de tela vão para docs/evidencias/.
//
//   npm install               uma vez (playwright-core e axe-core, usados só aqui)
//   npm run test:interface

const { describe, test, before, after, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright-core');

const RAIZ = path.join(__dirname, '..');
const APP = pathToFileURL(path.join(RAIZ, 'index.html')).href;
const EVIDENCIAS = path.join(RAIZ, 'docs', 'evidencias');
const AXE = require.resolve('axe-core/axe.min.js');
const JANELA = { viewport: { width: 1280, height: 860 }, locale: 'pt-BR' };

let navegador;
let contexto;
let errosDaPagina;

before(async () => {
  fs.mkdirSync(EVIDENCIAS, { recursive: true });
  for (const canal of ['msedge', 'chrome']) {
    try {
      navegador = await chromium.launch({ channel: canal });
      return;
    } catch (erro) {
      // Esse navegador não está instalado: tenta o próximo.
    }
  }
  throw new Error('Os testes de interface precisam do Edge ou do Chrome instalado.');
});

after(async () => {
  if (navegador) await navegador.close();
});

beforeEach(async () => {
  errosDaPagina = [];
  contexto = await navegador.newContext(JANELA);
});

afterEach(async () => {
  await contexto.close();
  assert.deepEqual(errosDaPagina, [], 'a página não pode gerar erro de JavaScript');
});

// ---------- Apoio ----------

// Quase todo teste começa já conectado: a sessão é posta na aba antes de a página carregar.
// Os testes da entrada abrem sem ela.
async function abrir(rota = '#/comercial', emContexto = contexto, { conectado = true } = {}) {
  const page = await emContexto.newPage();
  page.setDefaultTimeout(5000);
  page.on('pageerror', (erro) => errosDaPagina.push(erro.message));
  if (conectado) {
    // true: a conta que vê as três áreas. Um objeto: a sessão de uma conta de área só.
    const sessao = conectado === true ? { email: 'teste@teste.com.br', area: null, perfil: null } : conectado;
    await page.addInitScript((s) => sessionStorage.setItem('workbench-credito:sessao',
      JSON.stringify(Object.assign({ desde: '2026-12-01T09:00:00.000Z' }, s))), sessao);
  }
  await page.goto(APP + rota);
  return page;
}

// Trocar de tela pelo endereço, sem recarregar a página.
const irPara = (page, rota) => page.goto(APP + rota);

// A captura pega a página inteira; com diálogo aberto, só o que está na janela.
// Antes de capturar a página inteira a rolagem volta ao topo: a fila de Riscos acompanha
// a rolagem, e fotografada com a página rolada ela apareceria deslocada.
async function captura(page, nome, paginaInteira = true) {
  if (paginaInteira) await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: path.join(EVIDENCIAS, nome + '.png'), fullPage: paginaInteira });
}
const texto = async (alvo) => (await alvo.innerText()).replace(/\s+/g, ' ').trim();
const focoEm = (page) => page.evaluate(() => document.activeElement.id);
// Trocar de tela é um evento do navegador (hashchange) que chega um instante depois do clique.
// Depois de navegar, o teste espera o foco chegar; se não chegar em 5 s, falha.
const focoChegaEm = (page, id) => page.waitForFunction((esperado) => document.activeElement.id === esperado, id);
const gravado = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('workbench-credito:registros')));
const janelaAberta = (page) => page.locator('#dialogo').evaluate((janela) => janela.open);

async function indicadores(page) {
  const numero = async (id) => Number(await page.locator('#indicador-' + id + ' .indicador__valor').innerText());
  return {
    abertas: await numero('ABERTAS'),
    aguardandoDocumentos: await numero('AGUARDANDO_DOCUMENTOS'),
    emAtraso: await numero('EM_ATRASO'),
  };
}

const codigosDaTabela = (page) => page.locator('section[aria-labelledby="titulo-lista"] tbody th').allInnerTexts();
const codigosDaFila = (page) => page.locator('.fila .item .codigo').allInnerTexts();
const textosDe = (alvo) => alvo.allInnerTexts().then((lista) => lista.map((t) => t.replace(/\s+/g, ' ').trim()));

const PEDIDO = {
  empresa: 'EMP-004',
  tipo: 'Revisão de limite',
  valor: '2.000.000,00',
  garantias: ['Aval ou fiança dos sócios'],
  descricao: 'Capital de giro, 12 meses.',
  prioridade: 'Alta',
  prazo: '2026-12-10',
};

async function enviarPedido(page, pedido = PEDIDO) {
  await page.getByLabel('Empresa', { exact: true }).selectOption(pedido.empresa);
  await page.getByRole('radio', { name: pedido.tipo }).check();
  await page.getByLabel('Valor da operação').fill(pedido.valor);
  for (const garantia of pedido.garantias) await page.getByRole('checkbox', { name: garantia }).check();
  await page.getByLabel('Descrição do crédito').fill(pedido.descricao);
  await page.getByRole('radio', { name: pedido.prioridade }).check();
  await page.getByLabel('Prazo desejado').fill(pedido.prazo);
  await page.getByRole('button', { name: 'Enviar solicitação' }).click();
}

async function mudarEtapa(page, id, etapa, motivo) {
  await irPara(page, '#/riscos/' + id);
  await page.getByRole('radio', { name: etapa }).check();
  // Concluir exige o parecer anexado e o resumo; quem só quer o pedido concluído recebe estes.
  if (etapa === 'Concluída') await page.getByLabel(/^Parecer de crédito/).setInputFiles(arquivo('parecer.pdf'));
  if (motivo || etapa === 'Concluída') await page.locator('#mudanca-motivo').fill(motivo || 'Análise concluída.');
  await page.getByRole('button', { name: 'Registrar mudança' }).click();
}

async function simular(page, dia) {
  await page.locator('#relogio').click();
  await page.getByLabel('Simular outro dia').fill(dia);
  await page.getByRole('button', { name: 'Simular', exact: true }).click();
}

// O que o leitor de tela recebe como "inválido", lido da árvore de acessibilidade do navegador.
async function anunciadosComoInvalidos(page) {
  const cdp = await page.context().newCDPSession(page);
  const { nodes } = await cdp.send('Accessibility.getFullAXTree');
  await cdp.detach();
  return nodes
    .filter((no) => !no.ignored && (no.properties || []).some((p) => p.name === 'invalid' && p.value.value !== 'false'))
    .map((no) => (no.name ? no.name.value : no.role.value));
}

// ---------- Entrada pelo Comercial ----------

describe('Entrada pelo Comercial', () => {
  test('formulário vazio não é enviado: um resumo diz o que falta, cada campo repete a mensagem e nada é gravado', async () => {
    const page = await abrir();
    await page.getByRole('button', { name: 'Enviar solicitação' }).click();

    const mensagens = [
      'Escolha a empresa.',
      'Escolha o tipo de solicitação.',
      'Informe o valor da operação.',
      'Escolha a garantia proposta, ou "Sem garantia".',
      'Descreva o crédito solicitado.',
      'Informe o prazo desejado.',
    ];
    assert.equal(await focoEm(page), 'resumo-de-erros', 'o foco vai para o resumo dos erros');
    assert.equal(await texto(page.locator('#titulo-dos-erros')), 'Corrija 6 campos');
    assert.deepEqual(await page.locator('#resumo-de-erros li').allInnerTexts(), mensagens);
    assert.deepEqual(await page.locator('#form-pedido .erro').allInnerTexts(), mensagens);
    assert.equal(await page.locator('#pedido-empresa').getAttribute('aria-invalid'), 'true');
    assert.equal(await gravado(page), null, 'nada foi gravado');
    await captura(page, '01-cadastro-campos-obrigatorios');

    // Cada item do resumo leva ao campo que precisa de correção.
    await page.getByRole('button', { name: 'Descreva o crédito solicitado.' }).click();
    assert.equal(await focoEm(page), 'pedido-descricao');

    await irPara(page, '#/gestao');
    assert.equal((await codigosDaTabela(page)).length, 12, 'nenhum pedido novo apareceu');
  });

  test('faltando um campo só, o formulário diz qual e mantém o que já foi preenchido', async () => {
    const page = await abrir();
    await enviarPedido(page, { ...PEDIDO, descricao: '   ' });

    assert.equal(await texto(page.locator('#titulo-dos-erros')), 'Corrija 1 campo');
    assert.deepEqual(await page.locator('#form-pedido .erro').allInnerTexts(), ['Descreva o crédito solicitado.']);
    assert.equal(await page.locator('#pedido-empresa').inputValue(), 'EMP-004');
    assert.equal(await page.locator('#pedido-prazo').inputValue(), '2026-12-10');
    assert.equal(await page.getByRole('radio', { name: 'Revisão de limite' }).isChecked(), true);
    assert.equal(await page.getByRole('radio', { name: 'Alta' }).isChecked(), true);
  });

  test('pedido válido recebe um código único, nasce Recebida na data da base e aparece nas três telas', async () => {
    const page = await abrir();
    await enviarPedido(page);

    const confirmacao = await texto(page.locator('.confirmacao'));
    assert.match(confirmacao, /Solicitação enviada/);
    assert.match(confirmacao, /SOL-013/);
    assert.match(confirmacao, /Recebida/);
    assert.match(confirmacao, /Aberta em 01\/12\/2026 por COM-01/);
    assert.doesNotMatch(confirmacao, /atraso/, 'prazo no futuro: não nasce em atraso');
    assert.equal(await focoEm(page), 'titulo-pedido', 'o foco vai para a confirmação');
    assert.match(await texto(page.locator('.cartoes')), /SOL-013/, 'entra em "Minhas solicitações"');
    await captura(page, '02-cadastro-confirmacao');

    await irPara(page, '#/riscos');
    assert.ok(!(await codigosDaFila(page)).includes('SOL-013'), 'não vai para RIS-01, que tem 4 pedidos com Riscos');
    await page.getByLabel('Perfil simulado').selectOption('RIS-02');
    assert.ok((await codigosDaFila(page)).includes('SOL-013'), 'cai sozinho na fila de RIS-02, que tinha 2');

    await irPara(page, '#/gestao');
    assert.equal((await codigosDaTabela(page)).length, 13);
    assert.deepEqual(await indicadores(page), { abertas: 10, aguardandoDocumentos: 3, emAtraso: 4 });

    // O segundo pedido não repete o código do primeiro.
    await irPara(page, '#/comercial');
    await page.getByRole('button', { name: 'Abrir outra solicitação' }).click();
    await enviarPedido(page, { ...PEDIDO, empresa: 'EMP-006', tipo: 'Crédito novo' });
    assert.match(await texto(page.locator('.confirmacao')), /SOL-014/);
  });

  test('o tipo explica só a opção escolhida, numa linha', async () => {
    const page = await abrir();
    assert.deepEqual(await textosDe(page.locator('#form-pedido fieldset').first().locator('.opcao')), ['Crédito novo', 'Revisão de limite', 'Renovação']);
    assert.equal(await texto(page.locator('#dica-tipo')), '', 'antes de escolher, nada de texto');
    await page.getByRole('radio', { name: 'Revisão de limite' }).check();
    assert.equal(await texto(page.locator('#dica-tipo')), 'Mudar valor, prazo ou garantia do limite atual.');
    await page.getByRole('radio', { name: 'Renovação' }).check();
    assert.equal(await texto(page.locator('#dica-tipo')), 'Análise periódica, com documentos novos.');
    assert.equal(await page.getByRole('group', { name: 'Tipo' }).getAttribute('aria-describedby'), 'dica-tipo');
    assert.equal(await focoEm(page), 'tipo-ATUALIZACAO', 'só a linha muda: o foco fica na opção');
  });

  test('o formulário não repete instruções: sem dicas de prioridade e prazo, e o único campo opcional diz que é', async () => {
    const page = await abrir();
    assert.doesNotMatch(await texto(page.locator('#form-pedido')), /Todos os campos|Desempata|Dia em que você precisa|Confira antes|Conta:/);
    assert.equal(await page.locator('#form-pedido .marca-campo').count(), 1);
    assert.match(await texto(page.locator('label[for="pedido-anexos"]')), /\(opcional\)/);
  });

  test('o pedido sai com o perfil comercial que está escolhido', async () => {
    const page = await abrir();
    await page.getByLabel('Perfil simulado').selectOption('COM-03');
    await enviarPedido(page);

    assert.match(await texto(page.locator('.confirmacao')), /Aberta em 01\/12\/2026 por COM-03/);
    assert.equal((await gravado(page)).solicitacoes[0].comercial_id, 'COM-03');
  });

  test('pedido novo com prazo que já passou é aceito e entra em atraso na hora', async () => {
    const page = await abrir();
    await enviarPedido(page, { ...PEDIDO, prazo: '2026-11-30' });

    const confirmacao = await texto(page.locator('.confirmacao'));
    assert.match(confirmacao, /SOL-013/);
    assert.match(confirmacao, /já em atraso/);
    assert.match(confirmacao, /30\/11\/2026 1 dia de atraso/);

    await irPara(page, '#/gestao');
    assert.deepEqual(await indicadores(page), { abertas: 10, aguardandoDocumentos: 3, emAtraso: 5 });
    await page.locator('#indicador-EM_ATRASO').click();
    // Mesmo prazo de SOL-009 e SOL-002 (30/11): a prioridade alta desempata, depois o código.
    assert.deepEqual(await codigosDaTabela(page), ['SOL-007', 'SOL-001', 'SOL-009', 'SOL-013', 'SOL-002']);
    await captura(page, '15-pedido-novo-ja-em-atraso');
  });

  test('ao escolher a empresa, o formulário mostra a situação dos pedidos dela, inclusive os de outro gerente', async () => {
    const page = await abrir();
    await page.getByLabel('Empresa', { exact: true }).selectOption('EMP-001');
    const dica = await texto(page.locator('#dica-empresa'));
    assert.match(dica, /2 pedidos em aberto/);
    assert.match(dica, /SOL-001 · Em análise · aberto por COM-02 · analista RIS-01/);
    assert.match(dica, /SOL-007 · Aguardando documentos · aberto por COM-02 · analista RIS-02/);
    assert.match(await texto(page.locator('#anuncio')), /2 pedidos em aberto/, 'o leitor de tela é avisado');
    assert.equal(await page.locator('#pedido-empresa').inputValue(), 'EMP-001');
    // Pedido de outro gerente mostra só a situação: descrição, conversa e documentos são de quem abriu.
    assert.equal(await page.locator('#dica-empresa button').count(), 0);

    await page.getByLabel('Perfil simulado').selectOption('COM-02');
    assert.equal(await page.locator('#dica-empresa button').count(), 2, 'os próprios pedidos abrem');
  });

  test('o que a pessoa digita aparece como texto, nunca como HTML', async () => {
    const page = await abrir();
    const digitado = '<img src=x onerror="document.title=\'invadido\'"> <b>negrito</b> & "aspas"';
    const nadaVirouElemento = async (onde) =>
      assert.equal(await page.locator('#tela img:not(.foto), #tela b, #dialogo img:not(.foto), #dialogo b').count(), 0, onde);

    await enviarPedido(page, { ...PEDIDO, descricao: digitado });
    assert.match(await texto(page.locator('.confirmacao')), /<b>negrito<\/b> & "aspas"/, 'aparece do jeito que foi digitado');
    await nadaVirouElemento('confirmação do pedido');

    await mudarEtapa(page, 'SOL-013', 'Aguardando documentos', digitado);
    await page.getByLabel('Buscar por código ou empresa').fill('<b>busca</b>');
    await nadaVirouElemento('Riscos: ficha, pendência, histórico e busca');

    await irPara(page, '#/comercial');
    await nadaVirouElemento('Comercial: cartão com a pendência');
    await page.getByRole('button', { name: 'Ver histórico e conversa de SOL-013' }).click();
    await nadaVirouElemento('janela de consulta');
    assert.doesNotMatch(await page.title(), /invadido/);
  });

  test('o rascunho do formulário sobrevive a recarregar a página', async () => {
    const page = await abrir();
    await page.getByLabel('Empresa', { exact: true }).selectOption('EMP-002');
    await page.getByLabel('Descrição do crédito').fill('Texto ainda não enviado');
    await page.reload();

    assert.equal(await page.locator('#pedido-empresa').inputValue(), 'EMP-002');
    assert.equal(await page.locator('#pedido-descricao').inputValue(), 'Texto ainda não enviado');
  });
});

// ---------- Andamento por Riscos ----------

describe('Andamento por Riscos', () => {
  test('a fila abre com os pedidos do analista do perfil, do prazo mais curto para o mais longo', async () => {
    const page = await abrir('#/riscos');
    assert.deepEqual(await codigosDaFila(page), ['SOL-001', 'SOL-002', 'SOL-010', 'SOL-006']);
    assert.match(await texto(page.locator('#titulo-detalhe')), /SOL-001/, 'o primeiro da fila já vem aberto');
    assert.deepEqual(await textosDe(page.locator('.filtro')),
      ['Meus 4', 'Com Riscos 6', 'Recebida 2', 'Em análise 4', 'Aguardando documentos 3', 'Concluída 3', 'Todas 12']);
    assert.equal(await page.locator('#filtro-MEUS').getAttribute('aria-pressed'), 'true');

    // RIS-02 também vê o que está esperando o Comercial: é dele e pode cobrar.
    await page.getByLabel('Perfil simulado').selectOption('RIS-02');
    assert.deepEqual(await codigosDaFila(page), ['SOL-007', 'SOL-009', 'SOL-003', 'SOL-011', 'SOL-005']);
  });

  test('clicar de novo no filtro ligado volta para a fila do analista', async () => {
    const page = await abrir('#/riscos');
    await page.locator('#filtro-TODAS').click();
    assert.equal((await codigosDaFila(page)).length, 12);
    await page.locator('#filtro-TODAS').click();
    assert.equal((await codigosDaFila(page)).length, 4);
    assert.equal(await page.locator('#filtro-MEUS').getAttribute('aria-pressed'), 'true');
    assert.equal(await focoEm(page), 'filtro-TODAS', 'o foco fica no botão em que a pessoa clicou');
  });

  test('a busca acha o pedido pelo código ou pelo nome da empresa, sem tirar o cursor do campo', async () => {
    const page = await abrir('#/riscos');
    await page.locator('#filtro-COM_RISCOS').click();
    await page.getByLabel('Buscar por código ou empresa').fill('ficticia 05');
    assert.deepEqual(await codigosDaFila(page), ['SOL-005']);
    assert.equal(await focoEm(page), 'busca');
    // O aviso espera a pessoa parar de digitar, para o leitor de tela não falar a cada letra.
    assert.doesNotMatch(await texto(page.locator('#anuncio')), /busca por/, 'durante a digitação, nada é anunciado');
    await page.waitForFunction(() => document.getElementById('anuncio').textContent === 'Mostrando 1 de 12 · Com Riscos · busca por "ficticia 05"');

    await page.getByLabel('Buscar por código ou empresa').fill('sol-006');
    assert.deepEqual(await codigosDaFila(page), ['SOL-006']);
    assert.match(await texto(page.locator('#titulo-detalhe')), /SOL-001/, 'buscar não troca o pedido que está aberto ao lado');
    await page.getByLabel('Perfil simulado').selectOption('RIS-02'); // redesenha a tela inteira
    assert.match(await texto(page.locator('#titulo-detalhe')), /SOL-001/, 'nem quando a tela é redesenhada');
    assert.deepEqual(await codigosDaFila(page), ['SOL-006'], 'e a busca continua valendo');
  });

  test('buscar e trocar de tela logo em seguida não gera erro', async () => {
    const page = await abrir('#/riscos');
    await page.getByLabel('Buscar por código ou empresa').fill('ficticia');
    await irPara(page, '#/comercial'); // antes de o aviso da busca sair, 600 ms depois
    await page.waitForTimeout(800);
    // O erro, se houver, é acusado pela verificação comum ao fim de cada teste.
  });

  test('a busca ignora acentos e maiúsculas', async () => {
    const page = await abrir('#/riscos');
    await page.getByLabel('Buscar por código ou empresa').fill('FICTÍCIA 06');
    assert.deepEqual(await codigosDaFila(page), ['SOL-006'], 'a planilha traz "Ficticia", sem acento');
  });

  // Teclado de celular e ditado escrevem "compondo" a palavra. Se o campo for
  // recriado no meio da composição, o texto sai embaralhado.
  test('a busca aceita texto escrito por composição, como no teclado do celular', async () => {
    const page = await abrir('#/riscos');
    await page.locator('#filtro-COM_RISCOS').click();
    await page.locator('#busca').focus();
    const cdp = await page.context().newCDPSession(page);
    for (const parcial of ['s', 'so', 'sol']) {
      await cdp.send('Input.imeSetComposition', { text: parcial, selectionStart: parcial.length, selectionEnd: parcial.length });
    }
    await cdp.send('Input.insertText', { text: 'sol-009' });

    assert.equal(await page.locator('#busca').inputValue(), 'sol-009');
    assert.deepEqual(await codigosDaFila(page), ['SOL-009']);
  });

  test('quando o pedido procurado está fora do filtro, a busca oferece procurar em todas', async () => {
    const page = await abrir('#/riscos');
    await page.locator('#filtro-COM_RISCOS').click();
    await page.getByLabel('Buscar por código ou empresa').fill('sol-011');
    assert.equal(await texto(page.locator('#recorte')), 'Mostrando 0 de 12 · Com Riscos · busca por "sol-011"');
    assert.match(await texto(page.locator('.painel--fila .vazio')), /Nenhuma solicitação nesse filtro com "sol-011"/);

    await page.getByRole('button', { name: 'Buscar em todas' }).click();
    assert.deepEqual(await codigosDaFila(page), ['SOL-011']);
    assert.equal(await page.locator('#busca').inputValue(), 'sol-011', 'a busca continua no campo');
    assert.equal(await focoEm(page), 'filtro-TODAS', 'o botão sumiu: o foco vai para o filtro que ficou ligado');
  });

  test('busca sem resultado diz o que aconteceu e oferece limpar', async () => {
    const page = await abrir('#/riscos');
    await page.locator('#filtro-COM_RISCOS').click();
    await page.getByLabel('Buscar por código ou empresa').fill('zzz');
    assert.equal(await texto(page.locator('#recorte')), 'Mostrando 0 de 12 · Com Riscos · busca por "zzz"');

    await page.getByRole('button', { name: 'Limpar a busca' }).click();
    assert.equal((await codigosDaFila(page)).length, 6);
    assert.equal(await page.locator('#busca').inputValue(), '');
    assert.equal(await focoEm(page), 'busca');
  });

  test('a fila tem rolagem própria e fica onde estava quando um pedido é aberto', async () => {
    const page = await abrir('#/riscos');
    await page.setViewportSize({ width: 1280, height: 520 });
    await page.locator('#filtro-TODAS').click();
    const painel = page.locator('#painel-da-fila');
    const rolagem = () => painel.evaluate((el) => el.scrollTop);
    await painel.evaluate((el) => { el.scrollTop = 150; });
    assert.equal(await rolagem(), 150, 'com 12 pedidos a fila não cabe em 520 px de altura e rola por dentro');

    // SOL-009 está à vista com a fila nessa posição e também com ela no topo.
    await page.locator('#item-SOL-009').click();
    await focoChegaEm(page, 'titulo-detalhe');
    assert.match(await texto(page.locator('#titulo-detalhe')), /SOL-009/);
    assert.equal(await rolagem(), 150, 'a fila ficou onde estava');
  });

  test('a ficha separa com quem está o pedido de há quanto tempo ele está na etapa', async () => {
    const page = await abrir('#/riscos/SOL-001');
    assert.match(await texto(page.locator('.ficha')), /Com quem está Riscos Na etapa há 2 dias/);

    await irPara(page, '#/riscos/SOL-007');
    assert.match(await texto(page.locator('.ficha')), /Com quem está Comercial · COM-02 Na etapa há 6 dias/);
    assert.match(await texto(page.locator('.pendencia')), /Pendência registrada por RIS-02 em 25\/11\/2026/);
    assert.match(await texto(page.locator('#form-mudanca')), /Quando o Comercial enviar pela conversa, o pedido volta sozinho para Em análise/);

    await irPara(page, '#/riscos/SOL-004');
    assert.match(await texto(page.locator('.ficha')), /Com quem está Ninguém Na etapa desde 25\/11\/2026/);
  });

  test('mover para Aguardando documentos sem motivo é bloqueado e nada é registrado', async () => {
    const page = await abrir();
    await mudarEtapa(page, 'SOL-001', 'Aguardando documentos');

    assert.equal(await texto(page.locator('#erro-motivo')), 'Diga o que falta. Sem o motivo, o Comercial não sabe o que enviar.');
    assert.equal(await focoEm(page), 'mudanca-motivo');
    assert.match(await texto(page.locator('.detalhe__topo')), /Em análise/, 'a etapa não mudou');
    assert.equal(await gravado(page), null, 'nada foi gravado');
    await captura(page, '03-pendencia-sem-motivo');

    await irPara(page, '#/gestao');
    assert.deepEqual(await indicadores(page), { abertas: 9, aguardandoDocumentos: 3, emAtraso: 4 });
  });

  test('o erro de um pedido não aparece no formulário de outro', async () => {
    const page = await abrir();
    await mudarEtapa(page, 'SOL-001', 'Aguardando documentos');
    assert.equal(await page.locator('#erro-motivo').count(), 1, 'SOL-001 foi recusada por falta de motivo');

    await irPara(page, '#/riscos/SOL-002');
    await page.locator('#mudanca-motivo').fill('Cliente pediu urgência');
    await page.locator('#filtro-EM_ANALISE').click(); // qualquer coisa que redesenhe a tela
    assert.match(await texto(page.locator('#titulo-detalhe')), /SOL-002/);
    assert.equal(await page.locator('#erro-motivo').count(), 0, 'SOL-002 não herda o erro da SOL-001');
    assert.equal(await page.locator('#mudanca-motivo').inputValue(), 'Cliente pediu urgência', 'e o que foi digitado continua lá');
  });

  test('o atalho de motivo frequente escreve no campo e deixa o cursor no fim do texto', async () => {
    const page = await abrir('#/riscos/SOL-001');
    await page.getByRole('radio', { name: 'Aguardando documentos' }).check();
    await page.getByRole('button', { name: 'Balancete recente' }).click();
    await page.getByRole('button', { name: 'Documentos da garantia' }).click();

    const campo = page.locator('#mudanca-motivo');
    assert.equal(await campo.inputValue(), 'Balancete recente; Documentos da garantia');
    assert.equal(await focoEm(page), 'mudanca-motivo');
    assert.equal(await campo.evaluate((el) => el.selectionStart), 'Balancete recente; Documentos da garantia'.length);
  });

  test('com motivo, a mudança entra no histórico com data e perfil, e o Comercial vê o que falta', async () => {
    const page = await abrir('#/riscos');
    await page.getByLabel('Perfil simulado').selectOption('RIS-02');
    await mudarEtapa(page, 'SOL-001', 'Aguardando documentos', 'Balanço e DRE de 2025');

    assert.equal(await texto(page.locator('#feito')), 'SOL-001 passou para Aguardando documentos. Registrado como EVT-016.');
    assert.equal(await focoEm(page), 'feito');
    const maisRecente = await texto(page.locator('.historico li').first());
    assert.match(maisRecente, /01\/12\/2026/);
    assert.match(maisRecente, /Aguardando documentos/);
    assert.match(maisRecente, /etapa atual/);
    assert.match(maisRecente, /Balanço e DRE de 2025/);
    assert.match(maisRecente, /RIS-02/);
    assert.match(maisRecente, /EVT-016/);
    await captura(page, '04-pendencia-registrada-com-historico');

    // SOL-001 é do COM-02: é ele quem precisa ver a pendência.
    await irPara(page, '#/comercial');
    await page.getByLabel('Perfil simulado').selectOption('COM-02');
    const cartao = await texto(page.locator('.cartao', { hasText: 'SOL-001' }));
    assert.match(cartao, /Parado esperando você desde hoje/);
    assert.match(cartao, /Falta: Balanço e DRE de 2025/);
    assert.match(cartao, /RIS-02 registrou a pendência em 01\/12\/2026/);
    assert.match(cartao, /Envie o documento pela conversa do pedido/);
    await captura(page, '05-comercial-ve-o-que-falta');

    await irPara(page, '#/gestao');
    assert.deepEqual(await indicadores(page), { abertas: 9, aguardandoDocumentos: 4, emAtraso: 4 });
    assert.match(await texto(page.locator('#indicador-EM_ATRASO')), /2 com Riscos · 2 com o Comercial/);
  });

  test('concluir tira o pedido de abertas, de aguardando documentos e de em atraso', async () => {
    const page = await abrir();
    await mudarEtapa(page, 'SOL-007', 'Concluída');
    await irPara(page, '#/gestao');
    assert.deepEqual(await indicadores(page), { abertas: 8, aguardandoDocumentos: 2, emAtraso: 3 });
  });

  test('qualquer mudança de etapa é aceita se for registrada, inclusive reabrir uma concluída', async () => {
    const page = await abrir();
    await mudarEtapa(page, 'SOL-004', 'Em análise');

    assert.match(await texto(page.locator('#feito')), /SOL-004 passou para Em análise/);
    assert.equal(await page.locator('.historico li').count(), 3, 'abertura, EVT-004 da carga e o evento novo');
    await irPara(page, '#/gestao');
    assert.deepEqual(await indicadores(page), { abertas: 10, aguardandoDocumentos: 3, emAtraso: 4 });
  });
});

// ---------- Previsão, conversa com anexos e fila por analista ----------

// Arquivo feito na hora, sem nada real dentro. Playwright entrega ao campo como se a pessoa escolhesse.
const arquivo = (nome, bytes = 2048, mimeType = 'application/pdf') => ({ name: nome, mimeType, buffer: Buffer.alloc(bytes, 65) });

describe('Previsão, conversa e analistas', () => {
  test('o formulário mostra a previsão de resposta e avisa quando o prazo desejado é antes dela', async () => {
    const page = await abrir();
    await page.getByRole('radio', { name: 'Alta' }).check();
    await page.getByLabel('Prazo desejado').fill('2026-12-05');
    const previsao = page.locator('#previsao-do-pedido');
    assert.match(await texto(previsao), /Resposta prevista: 07\/12\/2026 \(em 6 dias\) · RIS-02, 2 pedidos na frente/);
    assert.match(await texto(previsao), /Depois do prazo desejado/);

    await page.getByLabel('Prazo desejado').fill('2026-12-10');
    assert.doesNotMatch(await texto(previsao), /Depois do prazo/, 'com prazo depois da previsão, não há aviso');
    // O aviso de prazo vencido só aparece quando acontece.
    await page.getByLabel('Prazo desejado').fill('2026-11-30');
    assert.match(await texto(previsao), /O prazo já passou: o pedido nasce em atraso\./);
    await page.getByLabel('Prazo desejado').fill('2026-12-10');
    assert.equal(await focoEm(page), 'pedido-prazo', 'só a previsão é refeita: o foco continua no campo de data');
    await captura(page, '18-cadastro-com-previsao');
  });

  test('a ficha mostra o analista e a previsão de cada pedido', async () => {
    const page = await abrir('#/riscos/SOL-002');
    assert.match(await texto(page.locator('.ficha')), /Analista responsável RIS-01 Previsão de resposta 05\/12\/2026 1 pedido na frente · depois do prazo desejado/);
    await irPara(page, '#/riscos/SOL-007');
    assert.match(await texto(page.locator('.ficha')), /Previsão de resposta Depende do envio dos documentos/);
  });

  test('Riscos anexa o erro na pendência, o Comercial baixa, responde com o documento e o pedido volta sozinho para Em análise', async () => {
    const page = await abrir('#/riscos/SOL-001');
    await page.getByRole('radio', { name: 'Aguardando documentos' }).check();
    await page.locator('#mudanca-motivo').fill('DRE de 2025 não fecha com o balanço');
    await page.getByLabel('Anexar o que você achou').setInputFiles(arquivo('dre-com-erros.pdf'));
    await page.getByRole('button', { name: 'Registrar mudança' }).click();
    await focoChegaEm(page, 'feito');
    assert.equal(await texto(page.locator('#feito')), 'SOL-001 passou para Aguardando documentos. Registrado como EVT-016, com 1 anexo.');
    assert.match(await texto(page.locator('.pendencia')), /dre-com-erros\.pdf/, 'o anexo aparece junto do que falta');
    assert.match(await texto(page.locator('.mensagens')), /RIS-01 Riscos · 01\/12\/2026 pediu documentos DRE de 2025 não fecha com o balanço/);

    // O Comercial vê o arquivo no cartão e consegue baixar.
    await irPara(page, '#/comercial');
    await page.getByLabel('Perfil simulado').selectOption('COM-02');
    const cartao = page.locator('.cartao', { hasText: 'SOL-001' });
    const [download] = await Promise.all([page.waitForEvent('download'), cartao.getByRole('button', { name: /dre-com-erros\.pdf/ }).click()]);
    assert.equal(download.suggestedFilename(), 'dre-com-erros.pdf');

    // Responde pela conversa: sem anexo, não dá para devolver.
    await page.locator('#responder-SOL-001').click();
    await focoChegaEm(page, 'conversa-texto');
    await page.locator('#conversa-texto').fill('Segue a DRE corrigida');
    await page.getByRole('button', { name: 'Enviar documentos e devolver para análise' }).click();
    await focoChegaEm(page, 'conversa-anexos');
    assert.equal(await texto(page.locator('#erro-conversa-anexos')), 'Anexe o documento que faltava antes de devolver para análise.');
    assert.equal(await page.locator('#conversa-texto').inputValue(), 'Segue a DRE corrigida', 'o texto digitado continua lá');

    await page.getByLabel(/^Anexos/).setInputFiles(arquivo('dre-corrigida.pdf'));
    await page.getByRole('button', { name: 'Enviar documentos e devolver para análise' }).click();
    await focoChegaEm(page, 'feito-conversa');
    assert.equal(await texto(page.locator('#feito-conversa')), 'Documentos enviados. SOL-001 voltou para Em análise com RIS-01.');
    assert.match(await texto(page.locator('#dialogo .detalhe__topo')), /Em análise/);
    assert.match(await texto(page.locator('#dialogo .historico li').first()), /COM-02 \(Comercial\) · EVT-017/);
    await captura(page, '19-comercial-devolve-com-documento');
    await page.keyboard.press('Escape');

    // Riscos recebe de volta, com o documento na conversa.
    await irPara(page, '#/riscos/SOL-001');
    assert.match(await texto(page.locator('.detalhe__topo')), /Em análise/);
    assert.match(await texto(page.locator('.mensagens li').first()), /COM-02 Comercial · 01\/12\/2026 devolveu para análise Segue a DRE corrigida dre-corrigida\.pdf/);
    await captura(page, '20-riscos-recebe-o-documento');

    // Restaurar a carga apaga também os arquivos.
    assert.ok(await page.evaluate(() => localStorage.getItem('workbench-credito:anexos')));
    await page.getByRole('button', { name: 'Sobre os dados' }).click();
    await page.getByRole('button', { name: 'Restaurar a carga inicial' }).click();
    await page.getByRole('button', { name: 'Sim, apagar' }).click();
    assert.equal(await page.evaluate(() => localStorage.getItem('workbench-credito:anexos')), null);
  });

  test('arquivo acima de 1 MB é recusado pelo nome e nada é registrado', async () => {
    const page = await abrir('#/riscos/SOL-002');
    await page.locator('#conversa-texto').fill('Segue a planilha');
    await page.getByLabel(/^Anexos/).setInputFiles(arquivo('grande.pdf', 1024 * 1024 + 1));
    await page.getByRole('button', { name: 'Enviar mensagem' }).click();
    await focoChegaEm(page, 'conversa-anexos');
    assert.equal(await texto(page.locator('#erro-conversa-anexos')), 'grande.pdf passa de 1 MB. Reduza o arquivo ou divida em partes.');
    assert.equal(await gravado(page), null, 'nada foi gravado');
  });

  test('Riscos e Comercial conversam sem mudar a etapa', async () => {
    const page = await abrir('#/riscos/SOL-002');
    await page.locator('#conversa-texto').fill('O faturamento de outubro veio zerado. Confere?');
    await page.getByRole('button', { name: 'Enviar mensagem' }).click();
    await focoChegaEm(page, 'feito-conversa');
    assert.match(await texto(page.locator('.detalhe__topo')), /Em análise/, 'a etapa não muda');

    await irPara(page, '#/comercial');
    await page.getByLabel('Perfil simulado').selectOption('COM-03');
    assert.match(await texto(page.locator('.cartao', { hasText: 'SOL-002' })), /1 mensagem/);
    await page.getByRole('button', { name: 'Ver histórico e conversa de SOL-002' }).click();
    assert.match(await texto(page.locator('#dialogo .mensagens')), /O faturamento de outubro veio zerado/);
    assert.equal(await page.locator('#devolver').count(), 0, 'sem pendência, não há o que devolver');
  });

  test('a Gestão mostra cada analista e filtra a tabela por ele', async () => {
    const page = await abrir('#/gestao');
    assert.match(await texto(page.locator('#analista-RIS-01')), /RIS-01 4 na fila 0 esperando o Comercial 2 em atraso 3 concluídas/);
    assert.match(await texto(page.locator('#analista-RIS-02')), /RIS-02 2 na fila 3 esperando o Comercial 2 em atraso 0 concluídas/);

    await page.locator('#analista-RIS-02').click();
    assert.deepEqual(await codigosDaTabela(page), ['SOL-007', 'SOL-009', 'SOL-003', 'SOL-011', 'SOL-005']);
    assert.equal(await texto(page.locator('#recorte')), 'Mostrando 5 de 12 · Analista RIS-02');
    assert.equal(await page.locator('#analista-RIS-02').getAttribute('aria-pressed'), 'true');
    await captura(page, '21-gestao-por-analista');

    // A Gestão lê a conversa, mas não escreve.
    await page.getByRole('button', { name: 'SOL-007' }).click();
    assert.equal(await page.locator('#form-conversa').count(), 0);
  });
});

describe('SLA de resposta dos analistas', () => {
  const linhaDe = async (page, analista) => texto(page.locator('.painel--sla tbody tr', { has: page.getByRole('rowheader', { name: analista }) }));

  test('a Gestão mostra o SLA de cada analista, contando só o tempo na mão dele', async () => {
    const page = await abrir('#/gestao');
    assert.match(await texto(page.locator('.painel--sla .apagado')), /Meta: até 3 dias\. Só conta o tempo na mão do analista/);
    // RIS-01: 3 concluídas em 2 dias; 4 em andamento, 3 além da meta; SOL-002 está há 8 dias com ele.
    assert.equal(await linhaDe(page, 'RIS-01'), 'RIS-01 3 2 dias 3 de 3 4 (3 além da meta) SOL-002, 8 dias');
    // RIS-02: 3 pedidos que ele devolveu ao Comercial, em 2 dias cada. Os dias esperando documento não entram.
    assert.equal(await linhaDe(page, 'RIS-02'), 'RIS-02 3 2 dias 3 de 3 2 (2 além da meta) SOL-005, 8 dias');
    await page.locator('.painel--sla').screenshot({ path: path.join(EVIDENCIAS, '40-sla-por-analista.png') });
  });

  test('pedir documento fecha a contagem do analista e o tempo parado com o Comercial não conta', async () => {
    const page = await abrir('#/riscos/SOL-002');
    await mudarEtapa(page, 'SOL-002', 'Aguardando documentos', 'Balancete de outubro');
    await irPara(page, '#/gestao');
    // SOL-002 saiu da mão de RIS-01 em 01/12: 8 dias desde a abertura. Agora há 4 respondidas e 3 em andamento.
    assert.equal(await linhaDe(page, 'RIS-01'), 'RIS-01 4 3,5 dias 3 de 4 3 (2 além da meta) SOL-006, 8 dias');
    // Uma semana depois o pedido segue parado com o Comercial e nada muda para RIS-01.
    await simular(page, '2026-12-08');
    assert.match(await linhaDe(page, 'RIS-01'), /^RIS-01 4 3,5 dias 3 de 4 /);
  });
});

describe('Ajustes da revisão', () => {
  test('endereço com pedido que não existe diz isso, em vez de mostrar outro pedido', async () => {
    const page = await abrir('#/riscos/SOL-999');
    assert.equal(await texto(page.locator('#titulo-detalhe')), 'SOL-999 não encontrada');
    assert.match(await texto(page.locator('#painel-detalhe')), /Voltar para a fila/);
  });

  test('o atalho de motivo não repete o que já está escrito', async () => {
    const page = await abrir('#/riscos/SOL-001');
    await page.getByRole('radio', { name: 'Aguardando documentos' }).check();
    await page.getByRole('button', { name: 'Balancete recente' }).click();
    await page.getByRole('button', { name: 'Balancete recente' }).click();
    assert.equal(await page.locator('#mudanca-motivo').inputValue(), 'Balancete recente');
  });

  test('o Comercial vê no topo quantos pedidos esperam por ele e chega ao primeiro com um clique', async () => {
    const page = await abrir();
    await page.getByLabel('Perfil simulado').selectOption('COM-02');
    assert.equal(await texto(page.locator('#esperando-voce')), '1 pedido esperando você Ir para o pedido');
    await page.getByRole('button', { name: 'Ir para o pedido' }).click();
    assert.equal(await focoEm(page), 'responder-SOL-007');
    await page.getByLabel('Perfil simulado').selectOption('COM-01');
    assert.equal(await page.locator('#esperando-voce').count(), 1, 'COM-01 tem a SOL-003 esperando');
  });

  test('a janela de consulta tem Fechar no topo, ao alcance no celular', async () => {
    const page = await abrir('#/gestao');
    await page.getByRole('button', { name: 'SOL-002' }).click();
    await page.locator('#fechar-dialogo-topo').click();
    assert.equal(await janelaAberta(page), false);
    assert.equal(await focoEm(page), 'ver-SOL-002');
  });

  test('os outros pedidos da empresa levam ao pedido', async () => {
    const page = await abrir('#/riscos/SOL-001');
    await page.locator('.ficha').getByRole('link', { name: 'SOL-007' }).click();
    await focoChegaEm(page, 'titulo-detalhe');
    assert.match(await texto(page.locator('#titulo-detalhe')), /SOL-007/);
  });

  test('texto com quebra de linha aparece com as quebras', async () => {
    const page = await abrir('#/riscos/SOL-001');
    await page.getByRole('radio', { name: 'Aguardando documentos' }).check();
    await page.locator('#mudanca-motivo').fill('1. Balanço 2025\n2. DRE');
    await page.getByRole('button', { name: 'Registrar mudança' }).click();
    await focoChegaEm(page, 'feito');
    assert.equal(await page.locator('.pendencia p').first().evaluate((el) => el.innerText), 'Falta: 1. Balanço 2025\n2. DRE');
  });

  test('a tabela da Gestão só vira parada de Tab quando precisa rolar', async () => {
    const page = await abrir('#/gestao');
    assert.equal(await page.locator('section[aria-labelledby="titulo-lista"] .rolagem').getAttribute('tabindex'), null, 'em 1280 px ela cabe');
    await page.setViewportSize({ width: 375, height: 700 });
    await irPara(page, '#/comercial');
    await irPara(page, '#/gestao');
    assert.equal(await page.locator('section[aria-labelledby="titulo-lista"] .rolagem').getAttribute('tabindex'), '0', 'estreita, ela rola e o teclado precisa chegar nela');
  });

  test('com muitos pedidos em aberto, o aviso da empresa mostra três e diz quantos faltam', async () => {
    const page = await abrir();
    for (let n = 0; n < 3; n++) {
      await enviarPedido(page, { ...PEDIDO, empresa: 'EMP-001' });
      await page.getByRole('button', { name: 'Abrir outra solicitação' }).click();
    }
    await page.getByLabel('Empresa', { exact: true }).selectOption('EMP-001');
    assert.match(await texto(page.locator('#dica-empresa')), /5 pedidos em aberto: SOL-001 .* SOL-007 .* SOL-013 .* E mais 2\./);
    assert.equal(await page.locator('#dica-empresa li').count(), 3);
    assert.equal(await page.locator('#dica-empresa button').count(), 1, 'só a SOL-013 é deste perfil');
  });
});

describe('Parecer ao concluir, reabertura e notificações', () => {
  async function concluir(page, parecer = 'Endividamento acima do limite da política.') {
    await irPara(page, '#/riscos/SOL-001');
    await page.getByRole('radio', { name: 'Concluída' }).check();
    await page.locator('#mudanca-motivo').fill(parecer);
    await page.getByLabel(/^Parecer de crédito/).setInputFiles(arquivo('parecer-credito.pdf'));
    await page.getByRole('button', { name: 'Registrar mudança' }).click();
  }
  const cartaoDe = (page, codigo) => page.locator('.cartao', { has: page.locator('.codigo', { hasText: codigo }) });
  const comoCom02 = async (page) => {
    await irPara(page, '#/comercial');
    await page.getByLabel('Perfil simulado').selectOption('COM-02');
  };

  test('concluir pede o parecer anexado e o resumo, sem aprovar nem negar', async () => {
    const page = await abrir('#/riscos/SOL-001');
    await page.getByRole('radio', { name: 'Concluída' }).check();
    assert.equal(await page.getByRole('radio', { name: /Aprovado|Negado/ }).count(), 0, 'Riscos não aprova nem nega');
    assert.equal(await page.getByLabel(/^Parecer de crédito \(obrigatório\)/).count(), 1);
    await page.getByRole('button', { name: 'Registrar mudança' }).click();
    assert.deepEqual(await page.locator('#form-mudanca .erro').allInnerTexts(), [
      'Resuma o parecer: o que foi analisado e o que Riscos recomenda.',
      'Anexe o parecer. É ele que segue para quem tem a alçada de decidir.',
    ]);

    await page.locator('#mudanca-motivo').fill('Endividamento acima do limite da política.');
    await page.getByLabel(/^Parecer de crédito/).setInputFiles(arquivo('parecer-credito.pdf'));
    await page.getByRole('button', { name: 'Registrar mudança' }).click();
    await page.locator('#feito').waitFor();
    const ficha = await texto(page.locator('.ficha'));
    assert.doesNotMatch(ficha, /Resultado|Aprovado|Negado/);
    assert.match(ficha, /Parecer de RIS-01 Endividamento acima do limite da política\. \(anexo: parecer-credito\.pdf, na conversa\)/);
    assert.match(await texto(page.locator('.mensagens li').first()), /registrou o parecer.*parecer-credito\.pdf/);
    await captura(page, '35-parecer-da-analise');
  });

  test('o Comercial lê o parecer e reabre o pedido com documentos novos', async () => {
    const page = await abrir('#/riscos/SOL-001');
    await concluir(page);
    await comoCom02(page);
    const antes = await texto(cartaoDe(page, 'SOL-001'));
    assert.match(antes, /O parecer segue para a alçada de decisão\./);
    assert.match(antes, /Parecer de RIS-01: Endividamento acima do limite da política\./);
    await cartaoDe(page, 'SOL-001').getByRole('button', { name: /^Reabrir com documentos/ }).click();
    await page.getByLabel(/^Anexos/).setInputFiles(arquivo('balanco-novo.pdf'));
    await page.getByRole('button', { name: 'Enviar documentos e reabrir a análise' }).click();
    await page.locator('#feito-conversa').waitFor();
    await page.keyboard.press('Escape');
    const depois = await texto(cartaoDe(page, 'SOL-001'));
    assert.match(depois, /Em análise/);
    assert.doesNotMatch(depois, /Parecer de RIS-01/);
    await irPara(page, '#/riscos/SOL-001');
    assert.match(await texto(page.locator('.historico')), /Pedido reaberto pelo Comercial: balanco-novo\.pdf/);
  });

  test('pedido concluído na planilha, sem parecer, não tem botão de reabrir', async () => {
    const page = await abrir('#/comercial');
    await comoCom02(page);
    const cartao = cartaoDe(page, 'SOL-004');
    assert.match(await texto(cartao), /Análise concluída/);
    assert.equal(await cartao.getByRole('button', { name: /^Reabrir/ }).count(), 0);
  });

  test('o que espera o Comercial vem primeiro e em destaque', async () => {
    const page = await abrir('#/comercial');
    const primeiro = page.locator('.cartoes > li').first();
    assert.match(await texto(primeiro), /SOL-003/);
    assert.match(await texto(primeiro), /Sua vez/);
    assert.equal(await page.locator('.cartao--sua-vez').count(), 1);
  });

  test('a central de notificações mostra o que Riscos fez, conta o que é novo e guarda o que foi lido', async () => {
    const page = await abrir('#/riscos/SOL-001');
    await mudarEtapa(page, 'SOL-001', 'Aguardando documentos', 'Falta o balanço de 2025');
    await comoCom02(page);
    const botao = page.locator('#abrir-notificacoes');
    assert.match(await texto(botao), /Notificações.*1 não lida/);
    await botao.click();
    assert.equal(await texto(page.locator('#titulo-dialogo')), 'Notificações de COM-02');
    assert.match(await texto(page.locator('.aviso--novo')), /RIS-01 pediu documentos de SOL-001 Novo Falta o balanço de 2025/);
    await captura(page, '36-central-de-notificacoes');
    await page.getByRole('button', { name: 'Marcar todas como lidas' }).click();
    assert.equal(await page.locator('.aviso--novo').count(), 0);
    await page.keyboard.press('Escape');
    assert.equal(await texto(page.locator('#abrir-notificacoes')), 'Notificações');
    await page.reload();
    assert.equal(await texto(page.locator('#abrir-notificacoes')), 'Notificações', 'o que foi lido continua lido');
  });

  test('abrir o pedido pelo aviso marca só aquele aviso como lido', async () => {
    const page = await abrir('#/riscos/SOL-001');
    await mudarEtapa(page, 'SOL-001', 'Aguardando documentos', 'Falta o balanço');
    await comoCom02(page);
    await page.locator('#abrir-notificacoes').click();
    await page.getByRole('button', { name: /^Abrir SOL-001/ }).first().click();
    assert.match(await texto(page.locator('#titulo-dialogo')), /SOL-001/);
    await page.keyboard.press('Escape');
    assert.equal(await texto(page.locator('#abrir-notificacoes')), 'Notificações');
  });

  test('cada perfil tem os seus avisos', async () => {
    const page = await abrir('#/riscos/SOL-001');
    await mudarEtapa(page, 'SOL-001', 'Aguardando documentos', 'Falta o balanço');
    await irPara(page, '#/comercial');
    await page.getByLabel('Perfil simulado').selectOption('COM-03');
    assert.equal(await texto(page.locator('#abrir-notificacoes')), 'Notificações');
  });
});

describe('Entrada com e-mail e senha', () => {
  test('sem sessão só aparece a entrada; e-mail ou senha errados não dizem qual dos dois errou', async () => {
    const page = await abrir('#/gestao', contexto, { conectado: false });
    assert.equal(await page.locator('#entrada').isVisible(), true);
    assert.equal(await page.locator('.topo').isVisible(), false, 'o cabeçalho e as telas ficam escondidos');
    assert.equal(await page.locator('#tela').isVisible(), false);
    assert.equal(await focoEm(page), 'entrada-email');

    await page.getByRole('button', { name: 'Entrar' }).click();
    assert.equal(await texto(page.locator('#erro-email')), 'Informe o e-mail.');
    assert.equal(await texto(page.locator('#erro-senha')), 'Informe a senha.');

    await page.getByLabel('E-mail').fill('teste@teste.com.br');
    await page.getByLabel('Senha').fill('errada');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await page.locator('#erro-acesso').waitFor();
    assert.equal(await texto(page.locator('#erro-acesso')), 'E-mail ou senha não conferem.');
    assert.equal(await page.getByLabel('E-mail').inputValue(), 'teste@teste.com.br', 'o e-mail digitado continua lá');
    assert.equal(await page.getByLabel('Senha').inputValue(), '', 'a senha não');
    assert.equal(await page.evaluate(() => sessionStorage.getItem('workbench-credito:sessao')), null);
    await captura(page, '42-entrada-com-erro');
  });

  test('com o login de teste entra na tela pedida, mostra quem está conectado em cada área e sai', async () => {
    const page = await abrir('#/gestao', contexto, { conectado: false });
    await page.getByLabel('E-mail').fill('Teste@Teste.com.br');
    await page.getByLabel('Senha').fill('teste');
    await page.keyboard.press('Enter');
    await focoChegaEm(page, 'titulo-da-tela');
    assert.equal(await texto(page.locator('#titulo-da-tela')), 'Gestão');
    assert.equal(await texto(page.locator('#anuncio')), 'Conectado como teste@teste.com.br.');
    // A conta fica num botão redondo no cabeçalho da tela; o menu abre com o perfil, a área e Sair.
    assert.equal(await page.locator('.topo #sair').count(), 0, 'o topo não tem mais o bloco do usuário');
    const conta = page.getByRole('button', { name: 'Conta de teste@teste.com.br' });
    assert.equal(await conta.getAttribute('aria-expanded'), 'false');
    await conta.click();
    assert.equal(await conta.getAttribute('aria-expanded'), 'true');
    assert.equal(await texto(page.locator('#menu-conta')), 'teste@teste.com.br Perfil GES-01 Área Gestão Trocar foto Som de notificação Sair');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#menu-conta').count(), 0, 'Esc fecha o menu');
    assert.equal(await focoEm(page), 'conta', 'e o foco volta ao botão');

    await irPara(page, '#/riscos');
    await page.locator('#conta').click();
    assert.match(await texto(page.locator('#menu-conta')), /Perfil RIS-01 Área Riscos/);
    await page.locator('#titulo-da-tela').click();
    assert.equal(await page.locator('#menu-conta').count(), 0, 'clicar fora fecha o menu');
    await irPara(page, '#/comercial');
    await page.getByLabel('Perfil simulado').selectOption('COM-02');
    const ordem = await page.locator('.cabecalho__direita > *').evaluateAll((els) => els.map((e) => e.id || e.className));
    assert.deepEqual(ordem.slice(0, 2), ['conta', 'abrir-notificacoes'], 'a conta fica à esquerda das notificações');
    await page.locator('#conta').click();
    assert.match(await texto(page.locator('#menu-conta')), /Perfil COM-02 Área Comercial/);
    const cab = await page.locator('.cabecalho').boundingBox();
    const menu = await page.locator('#menu-conta').boundingBox();
    await page.screenshot({ path: path.join(EVIDENCIAS, '43-usuario-conectado.png'),
      clip: { x: cab.x, y: cab.y, width: cab.width, height: menu.y + menu.height + 16 - cab.y } });
    await page.keyboard.press('Escape');

    // Recarregar mantém a sessão da aba.
    await page.reload();
    assert.equal(await page.locator('#entrada').isVisible(), false);

    await page.locator('#conta').click();
    await page.getByRole('button', { name: 'Sair' }).click();
    assert.equal(await page.locator('#entrada').isVisible(), true);
    assert.equal(await focoEm(page), 'entrada-email');
    assert.equal(await page.evaluate(() => sessionStorage.getItem('workbench-credito:sessao')), null);
  });

  test('cada conta de área entra só na sua tela, com o próprio perfil e sem lista para trocar', async () => {
    const page = await abrir('#/gestao', contexto, { conectado: false });
    await page.getByLabel('E-mail').fill('riscos2@teste.com.br');
    await page.getByLabel('Senha').fill('teste');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await focoChegaEm(page, 'titulo-da-tela');
    assert.equal(await texto(page.locator('#titulo-da-tela')), 'Riscos', 'pediu Gestão, mas a conta é de Riscos');
    assert.equal(page.url().endsWith('#/riscos'), true);
    assert.deepEqual(await page.locator('.areas a:visible').allInnerTexts(), ['Riscos']);
    assert.equal(await page.locator('#perfil-riscos').count(), 0, 'conta de área não mostra nem troca o perfil');
    assert.equal(await page.getByText('Perfil simulado').count(), 0);
    await page.locator('#conta').click();
    assert.equal(await texto(page.locator('#menu-conta')), 'riscos2@teste.com.br Perfil RIS-02 Área Riscos Trocar foto Som de notificação Sair');

    await irPara(page, '#/comercial');
    assert.equal(await texto(page.locator('#titulo-da-tela')), 'Riscos', 'o endereço de outra área volta para a dela');
  });

  test('três abas, três contas: o que o Comercial e Riscos fazem aparece nas outras abas na hora', async () => {
    const comercial = await abrir('#/comercial', contexto, { conectado: { email: 'comercial1@teste.com.br', area: 'comercial', perfil: 'COM-01' } });
    const riscos = await abrir('#/riscos', contexto, { conectado: { email: 'riscos2@teste.com.br', area: 'riscos', perfil: 'RIS-02' } });
    const gestao = await abrir('#/gestao', contexto, { conectado: { email: 'gestao1@teste.com.br', area: 'gestao', perfil: 'GES-01' } });
    const antes = await indicadores(gestao);

    // O Comercial abre o pedido; a distribuição manda para RIS-02, que tem menos pedidos com Riscos.
    await enviarPedido(comercial);
    assert.equal(await comercial.locator('#ver-na-fila').count(), 0, 'sem atalho para a tela de Riscos');
    await riscos.locator('#item-SOL-013').waitFor();
    await gestao.waitForFunction((n) => Number(document.querySelector('#indicador-ABERTAS .indicador__valor').textContent) === n, antes.abertas + 1);

    // Riscos pede documento; o Comercial vê que é a vez dele, sem recarregar.
    await mudarEtapa(riscos, 'SOL-013', 'Aguardando documentos', 'Balancete de outubro');
    await comercial.locator('.cartao--sua-vez', { hasText: 'SOL-013' }).waitFor();
    await gestao.waitForFunction((n) => Number(document.querySelector('#indicador-AGUARDANDO_DOCUMENTOS .indicador__valor').textContent) === n,
      antes.aguardandoDocumentos + 1);
    await comercial.bringToFront();
    await captura(comercial, '44-tres-abas-comercial-ve-a-pendencia');
  });

  test('a senha não está no código servido ao navegador', async () => {
    const page = await abrir('#/comercial', contexto, { conectado: false });
    const codigo = await page.evaluate(async () => (await Promise.all(
      [...document.scripts].filter((s) => s.src).map((s) => fetch(s.src).then((r) => r.text()).catch(() => '')))).join('\n'));
    // file:// não deixa ler os scripts com fetch; nesse caso confere o objeto carregado.
    const alvo = codigo || await page.evaluate(() => Object.values(Acesso).map(String).join('\n'));
    assert.equal(alvo.includes('teste@teste'), false);
  });
});

describe('Conversa com fotos e som', () => {
  // PNG de 2 x 2 pixels, vermelho: basta para o navegador ler e redimensionar.
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEElEQVR4nGN4w8AARAwQCgAdjgOxs4tyUgAAAABJRU5ErkJggg==', 'base64');
  const fotoDe = (local) => local.evaluate((img) => img.getAttribute('src'));

  // Conta os sons tocados: cada toque liga osciladores do Web Audio.
  const contarSons = (page) => page.addInitScript(() => {
    window.__sons = 0;
    const iniciar = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (...args) { window.__sons += 1; return iniciar.apply(this, args); };
  });

  test('cada mensagem vem num balão com a foto de quem escreveu; a minha fica à direita', async () => {
    const page = await abrir('#/riscos/SOL-001');
    await page.locator('#conversa-texto').fill('O faturamento de outubro veio zerado. Confere?');
    await page.getByRole('button', { name: 'Enviar mensagem' }).click();
    await focoChegaEm(page, 'feito-conversa');

    const minha = page.locator('.mensagens li').first();
    assert.equal(await minha.getAttribute('class'), 'mensagem mensagem--minha');
    assert.equal(await fotoDe(minha.locator('img.foto')), 'assets/perfis/ris-01.jpg', 'sem foto escolhida, vale a foto padrão do perfil');
    assert.equal(await minha.locator('img.foto').getAttribute('alt'), '', 'o nome já está escrito ao lado');

    // Para o Comercial, a mesma mensagem é do outro lado da conversa.
    await irPara(page, '#/comercial');
    await page.getByLabel('Perfil simulado').selectOption('COM-02');
    await page.locator('#ver-SOL-001').click();
    const dele = page.locator('.mensagens li').first();
    assert.equal(await dele.getAttribute('class'), 'mensagem');

    // Cada perfil com conta tem a sua foto padrão, e todas carregam; perfil sem conta fica com a ilustração.
    const fotos = await page.evaluate(() => ['COM-01', 'COM-02', 'RIS-01', 'RIS-02', 'GES-01'].map((p) => Fotos.padrao(p)));
    assert.equal(new Set(fotos).size, 5);
    const carregadas = await page.evaluate((srcs) => Promise.all(srcs.map((src) => {
      const img = new Image();
      img.src = src;
      return img.decode().then(() => img.naturalWidth, () => 0);
    })), fotos);
    assert.deepEqual(carregadas, [256, 256, 256, 256, 256]);
    assert.match(await page.evaluate(() => Fotos.padrao('COM-03')), /^data:image\/svg\+xml/);
    // A resposta do Comercial fica à direita para ele, e a de Riscos à esquerda.
    await page.locator('#conversa-texto').fill('Confiro e mando ainda hoje.');
    await page.getByRole('button', { name: 'Enviar mensagem' }).click();
    await focoChegaEm(page, 'feito-conversa');
    assert.deepEqual(await page.locator('.mensagens li').evaluateAll((els) => els.map((e) => e.className)), ['mensagem mensagem--minha', 'mensagem']);
    const conversa = page.locator('#dialogo .conversa');
    await conversa.scrollIntoViewIfNeeded();
    await page.waitForTimeout(400); // a janela entra com uma animação curta
    await conversa.screenshot({ path: path.join(EVIDENCIAS, '45-conversa-com-fotos.png') });
  });

  test('a pessoa troca a própria foto pelo menu da conta, e ela aparece nas outras abas', async () => {
    const riscos = await abrir('#/riscos', contexto, { conectado: { email: 'riscos1@teste.com.br', area: 'riscos', perfil: 'RIS-01' } });
    const comercial = await abrir('#/comercial', contexto, { conectado: { email: 'comercial2@teste.com.br', area: 'comercial', perfil: 'COM-02' } });

    await riscos.locator('#conta').click();
    const ilustracao = await fotoDe(riscos.locator('#conta img'));
    const [escolha] = await Promise.all([riscos.waitForEvent('filechooser'), riscos.getByRole('button', { name: 'Trocar foto' }).click()]);
    await escolha.setFiles({ name: 'eu.png', mimeType: 'image/png', buffer: PNG });
    await riscos.waitForFunction(() => document.querySelector('#conta img').getAttribute('src').startsWith('data:image/jpeg'));
    assert.equal(await texto(riscos.locator('#anuncio')), 'Foto atualizada.');
    assert.notEqual(await fotoDe(riscos.locator('#conta img')), ilustracao);

    // A foto vale para o perfil: o Comercial vê a foto nova nas mensagens de RIS-01.
    await riscos.keyboard.press('Escape');
    await irPara(riscos, '#/riscos/SOL-001');
    await riscos.locator('#conversa-texto').fill('Pode mandar o balancete?');
    await riscos.getByRole('button', { name: 'Enviar mensagem' }).click();
    await comercial.locator('#ver-SOL-001').click();
    await comercial.waitForFunction(() => document.querySelector('.mensagens li img.foto').getAttribute('src').startsWith('data:image/jpeg'));

    // Arquivo que não é imagem é recusado; voltar à ilustração desfaz a troca.
    await riscos.locator('#conta').click();
    const [outra] = await Promise.all([riscos.waitForEvent('filechooser'), riscos.getByRole('button', { name: 'Trocar foto' }).click()]);
    await outra.setFiles({ name: 'contrato.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(100, 65) });
    await riscos.locator('#erro-foto').waitFor();
    assert.equal(await texto(riscos.locator('#erro-foto')), 'Escolha uma imagem PNG, JPG ou WebP.');
    await riscos.getByRole('button', { name: 'Voltar para a foto padrão' }).click();
    assert.equal(await fotoDe(riscos.locator('#conta img')), ilustracao);
    await focoChegaEm(riscos, 'escolher-foto');
  });

  test('quando outra área faz algo, as outras abas tocam um som; dá para desligar', async () => {
    const riscos = await abrir('#/riscos', contexto, { conectado: { email: 'riscos1@teste.com.br', area: 'riscos', perfil: 'RIS-01' } });
    const comercial = await abrir('#/comercial', contexto, { conectado: { email: 'comercial2@teste.com.br', area: 'comercial', perfil: 'COM-02' } });
    await contarSons(comercial);
    await comercial.reload();
    await comercial.locator('#titulo-da-tela').click(); // o navegador só deixa tocar som depois de um gesto na aba

    await mudarEtapa(riscos, 'SOL-001', 'Aguardando documentos', 'Balancete de outubro');
    await comercial.waitForFunction(() => window.__sons > 0);
    assert.equal(await riscos.evaluate(() => window.__sons), undefined, 'quem fez não ouve o próprio som');

    await comercial.locator('#conta').click();
    await comercial.getByLabel('Som de notificação').uncheck();
    const antes = await comercial.evaluate(() => window.__sons);
    await riscos.locator('#conversa-texto').fill('Pode ser em PDF.');
    await riscos.getByRole('button', { name: 'Enviar mensagem' }).click();
    await comercial.locator('.cartao', { hasText: 'SOL-001' }).waitFor();
    await comercial.waitForTimeout(300);
    assert.equal(await comercial.evaluate(() => window.__sons), antes, 'com o som desligado, nada toca');
    assert.equal(await riscos.evaluate(() => JSON.parse(localStorage.getItem('workbench-credito:preferencias')).som), false,
      'a escolha fica guardada');
  });
});

describe('Corrigir e cancelar o pedido', () => {
  const cartaoDe = (page, codigo) => page.locator('.cartao', { has: page.locator('.codigo', { hasText: codigo }) });
  const comNovoPedido = async () => {
    const page = await abrir();
    await enviarPedido(page);
    return page;
  };

  test('a janela de correção vem preenchida, exige o motivo e fecha com Esc devolvendo o foco ao botão', async () => {
    const page = await comNovoPedido();
    await page.locator('#corrigir-SOL-013').click();
    assert.equal(await janelaAberta(page), true);
    assert.equal(await page.locator('#corrigir-valor').inputValue(), '2.000.000,00');
    assert.equal(await page.locator('#corrigir-garantias-AVAL').isChecked(), true);
    assert.equal(await page.locator('#corrigir-prioridade-ALTA').isChecked(), true);
    assert.equal(await page.locator('#corrigir-prazo').inputValue(), '2026-12-10');

    await page.getByRole('button', { name: 'Registrar correção' }).click();
    assert.deepEqual(await page.locator('#form-correcao .erro').allInnerTexts(), [
      'Diga o que está corrigindo e por quê. Riscos lê esse texto.',
    ]);
    await page.locator('#corrigir-motivo').fill('Só para ver.');
    await page.getByRole('button', { name: 'Registrar correção' }).click();
    assert.match(await texto(page.locator('#resumo-de-erros')), /Nada foi alterado\. Mude ao menos um campo\./);
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('workbench-credito:registros')).eventos.length), 0);

    await page.keyboard.press('Escape');
    assert.equal(await janelaAberta(page), false);
    assert.equal(await focoEm(page), 'corrigir-SOL-013');
  });

  test('corrigir grava um evento com o de antes e o de depois, e o pedido muda nas três telas', async () => {
    const page = await comNovoPedido();
    await page.locator('#corrigir-SOL-013').click();
    await page.locator('#corrigir-valor').fill('2500000');
    await page.locator('#corrigir-valor').blur();
    assert.equal(await page.locator('#corrigir-valor').inputValue(), '2.500.000,00');
    await page.locator('#corrigir-garantias-IMOVEL').check();
    await page.locator('#corrigir-prioridade-NORMAL').check();
    await page.locator('#corrigir-prazo').fill('2026-12-20');
    await page.locator('#corrigir-motivo').fill('Valor e garantia digitados errado na abertura.');
    await captura(page, '37-correcao-do-pedido');
    await page.getByRole('button', { name: 'Registrar correção' }).click();

    assert.equal(await janelaAberta(page), false);
    assert.equal(await texto(page.locator('#anuncio')), 'SOL-013 corrigido: 4 campos mudaram. Registrado como EVT-016.');
    const cartao = await texto(cartaoDe(page, 'SOL-013'));
    assert.match(cartao, /R\$\s2\.500\.000,00/);
    assert.match(cartao, /prioridade normal/);
    assert.match(cartao, /corrigido 1 vez/);

    const eventos = (await gravado(page)).eventos;
    assert.equal(eventos.length, 1);
    assert.equal(eventos[0].acao, 'CORRECAO');
    assert.equal(eventos[0].comercial_id, 'COM-01');
    assert.deepEqual(eventos[0].correcao.valor, { de: 2000000, para: 2500000 });

    await irPara(page, '#/riscos/SOL-013');
    const ficha = await texto(page.locator('.ficha'));
    assert.match(ficha, /Valor da operação R\$\s2\.500\.000,00/);
    assert.match(ficha, /Garantia proposta Aval ou fiança dos sócios, Imóvel/);
    assert.match(ficha, /Prioridade Normal/);
    assert.match(ficha, /Correções 1 vez/);
    const historico = await texto(page.locator('.historico'));
    assert.match(historico, /Correção Valor e garantia digitados errado na abertura\./);
    assert.match(historico, /Valor da operação: R\$\s2\.000\.000,00 → passou para R\$\s2\.500\.000,00/);
    assert.match(historico, /Prazo desejado: 10\/12\/2026 → passou para 20\/12\/2026/);
    assert.match(historico, /COM-01 \(Comercial\) · EVT-016/);
    assert.equal(await page.locator('#form-mudanca').count(), 1, 'a etapa continua a mesma e o formulário de etapa segue disponível');
  });

  test('cancelar exige o motivo, tira o pedido da fila e dos abertos, e ele continua na lista e no histórico', async () => {
    const page = await comNovoPedido();
    await irPara(page, '#/gestao');
    const antes = await indicadores(page);
    await irPara(page, '#/comercial');
    await page.locator('#cancelar-SOL-013').click();
    await page.getByRole('button', { name: 'Cancelar SOL-013' }).click();
    assert.equal(await texto(page.locator('#form-cancelamento .erro')), 'Diga por que está cancelando. Riscos e a Gestão leem esse texto.');
    assert.equal(await focoEm(page), 'cancelar-motivo');
    await page.locator('#cancelar-motivo').fill('Aberto na empresa errada.');
    await captura(page, '38-cancelar-pedido');
    await page.getByRole('button', { name: 'Cancelar SOL-013' }).click();

    assert.equal(await janelaAberta(page), false);
    assert.equal(await texto(page.locator('#anuncio')), 'SOL-013 cancelado. Registrado como EVT-016.');
    const cartao = cartaoDe(page, 'SOL-013');
    assert.match(await texto(cartao), /Cancelado por COM-01 em 01\/12\/2026\. Aberto na empresa errada\./);
    assert.equal(await cartao.getByRole('button', { name: /^Corrigir/ }).count(), 0);
    assert.equal(await cartao.getByRole('button', { name: /^Cancelar pedido/ }).count(), 0);
    assert.equal(await focoEm(page), 'ver-SOL-013');

    await irPara(page, '#/gestao');
    const depois = await indicadores(page);
    assert.equal(depois.abertas, antes.abertas - 1);
    assert.ok((await codigosDaTabela(page)).includes('SOL-013'), 'o pedido continua na lista');
    await irPara(page, '#/riscos/SOL-013');
    assert.match(await texto(page.locator('.cancelamento')), /Pedido cancelado por COM-01 \(Comercial\) em 01\/12\/2026\. Aberto na empresa errada\./);
    assert.equal(await page.locator('#form-mudanca').count(), 0, 'Riscos não muda a etapa de pedido cancelado');
    assert.match(await texto(page.locator('.conversa')), /conversa está encerrada/);
    assert.match(await texto(page.locator('.historico')), /Cancelamento etapa atual Aberto na empresa errada\./);
    await captura(page, '39-pedido-cancelado');

    await page.reload();
    assert.match(await texto(page.locator('.cancelamento')), /Pedido cancelado/);
  });

  test('pedido concluído não oferece corrigir nem cancelar', async () => {
    const page = await abrir('#/riscos/SOL-001');
    await mudarEtapa(page, 'SOL-001', 'Concluída');
    await irPara(page, '#/comercial');
    await page.getByLabel('Perfil simulado').selectOption('COM-02');
    const cartao = cartaoDe(page, 'SOL-001');
    assert.equal(await cartao.getByRole('button', { name: /^Corrigir/ }).count(), 0);
    assert.equal(await cartao.getByRole('button', { name: /^Cancelar pedido/ }).count(), 0);
  });

  test('na simulação de data não se corrige nem se cancela', async () => {
    const page = await comNovoPedido();
    await simular(page, '2026-12-03');
    assert.equal(await page.locator('#corrigir-SOL-013').count(), 0);
    assert.equal(await page.locator('#cancelar-SOL-013').count(), 0);
  });
});

describe('Valor da operação e garantia proposta', () => {
  test('o valor digitado só com números vira dinheiro ao sair do campo', async () => {
    const page = await abrir();
    const valor = page.getByLabel('Valor da operação');
    await valor.fill('1500000');
    await valor.blur();
    assert.equal(await valor.inputValue(), '1.500.000,00');
    await page.reload();
    assert.equal(await page.getByLabel('Valor da operação').inputValue(), '1.500.000,00', 'fica no rascunho');
  });

  test('"Sem garantia" desmarca as garantias, e marcar uma garantia desmarca "Sem garantia"', async () => {
    const page = await abrir();
    const aval = page.getByRole('checkbox', { name: 'Aval ou fiança dos sócios' });
    const imovel = page.getByRole('checkbox', { name: 'Imóvel' });
    const sem = page.getByRole('checkbox', { name: 'Sem garantia' });
    await aval.check();
    await imovel.check();
    await sem.check();
    assert.deepEqual([await aval.isChecked(), await imovel.isChecked()], [false, false]);
    await imovel.check();
    assert.equal(await sem.isChecked(), false);
  });

  test('valor e garantia aparecem na confirmação, na ficha de Riscos, no quadro e na Gestão', async () => {
    const page = await abrir();
    await enviarPedido(page, { ...PEDIDO, garantias: ['Aval ou fiança dos sócios', 'Recebíveis de cartão'] });
    await focoChegaEm(page, 'titulo-pedido');
    const confirmacao = await texto(page.locator('.confirmacao'));
    assert.match(confirmacao, /Valor da operação R\$\s2\.000\.000,00/);
    assert.match(confirmacao, /Garantia proposta Aval ou fiança dos sócios, Recebíveis de cartão/);

    await irPara(page, '#/riscos/SOL-013');
    assert.match(await texto(page.locator('.ficha')), /R\$\s2\.000\.000,00/);

    await irPara(page, '#/gestao');
    const linha = page.locator('tbody tr', { has: page.locator('th', { hasText: 'SOL-013' }) });
    assert.match(await texto(linha), /R\$\s2\.000\.000,00/);
  });

  test('pedido da planilha, que não traz valor nem garantia, diz "Não informado"', async () => {
    const page = await abrir('#/riscos/SOL-001');
    const ficha = await texto(page.locator('.ficha'));
    assert.match(ficha, /Valor da operação Não informado/);
    assert.match(ficha, /Garantia proposta Não informada/);
  });

  test('os motivos frequentes de pendência vêm agrupados pelos 5 Cs', async () => {
    const page = await abrir('#/riscos/SOL-001');
    await page.getByRole('radio', { name: 'Aguardando documentos' }).check();
    for (const c of ['Caráter', 'Capacidade', 'Capital', 'Colateral', 'Condições']) {
      assert.equal(await page.getByRole('group', { name: c, exact: true }).count(), 1, c);
    }
    await page.getByRole('group', { name: 'Caráter', exact: true }).getByRole('button', { name: 'Autorização de consulta ao SCR' }).click();
    assert.equal(await page.locator('#mudanca-motivo').inputValue(), 'Autorização de consulta ao SCR');
  });
});

describe('Documentos na abertura', () => {
  test('o formulário diz os documentos de cada tipo, e o que vai junto entra na conversa do pedido', async () => {
    const page = await abrir();
    const docs = page.locator('#documentos-necessarios');
    assert.equal(await texto(docs), '', 'sem tipo, sem lista');
    await page.getByRole('radio', { name: 'Crédito novo' }).check();
    assert.match(await texto(docs), /Contrato social e última alteração/);
    assert.match(await texto(docs), /Caráter .*Autorização de consulta ao SCR/, 'agrupados pelos 5 Cs');
    await page.getByRole('radio', { name: 'Renovação' }).check();
    assert.match(await texto(docs), /Balanço e DRE do último exercício/);
    assert.doesNotMatch(await texto(docs), /Contrato social/);

    // O arquivo escolhido não se perde ao trocar a empresa depois.
    await page.getByLabel(/^Documentos/).setInputFiles(arquivo('balanco-2025.pdf'));
    await page.getByLabel('Empresa', { exact: true }).selectOption('EMP-004');
    await page.getByLabel('Valor da operação').fill(PEDIDO.valor);
    await page.getByRole('checkbox', { name: 'Sem garantia' }).check();
    await page.getByLabel('Descrição do crédito').fill(PEDIDO.descricao);
    await page.getByLabel('Prazo desejado').fill(PEDIDO.prazo);
    await page.getByRole('button', { name: 'Enviar solicitação' }).click();
    await focoChegaEm(page, 'titulo-pedido');
    assert.match(await texto(page.locator('.confirmacao')), /1 documento enviado: balanco-2025\.pdf/);
    await captura(page, '23-cadastro-com-documentos');

    await irPara(page, '#/riscos/SOL-013');
    assert.match(await texto(page.locator('.mensagens li').first()), /COM-01 Comercial · 01\/12\/2026 Documentos enviados na abertura\. balanco-2025\.pdf/);
  });

  test('documento em formato não aceito é recusado e nada é gravado', async () => {
    const page = await abrir();
    await page.getByLabel(/^Documentos/).setInputFiles(arquivo('planilha.xlsx', 100, 'application/vnd.ms-excel'));
    await enviarPedido(page);
    await focoChegaEm(page, 'resumo-de-erros');
    assert.equal(await texto(page.locator('#erro-pedido-anexos')), 'planilha.xlsx não foi aceito. Envie PDF, PNG ou JPG.');
    assert.equal(await gravado(page), null);
  });
});

describe('Quadro de Riscos', () => {
  const coluna = (page, etapa) => page.locator('#coluna-' + etapa);
  const codigosDa = (page, etapa) => coluna(page, etapa).locator('.cartao-quadro .codigo').allInnerTexts();

  test('o quadro mostra as quatro etapas, cada coluna pela ordem de prazo', async () => {
    const page = await abrir('#/riscos');
    await page.getByRole('button', { name: 'Quadro' }).click();
    assert.equal(await page.getByRole('button', { name: 'Quadro' }).getAttribute('aria-pressed'), 'true');
    assert.deepEqual(await textosDe(page.locator('.coluna h2')),
      ['Recebida 2', 'Em análise 4', 'Aguardando documentos 3', 'Concluída 3']);
    assert.deepEqual(await codigosDa(page, 'EM_ANALISE'), ['SOL-001', 'SOL-002', 'SOL-010', 'SOL-006']);
    assert.deepEqual(await codigosDa(page, 'AGUARDANDO_DOCUMENTOS'), ['SOL-007', 'SOL-003', 'SOL-011']);
    await captura(page, '22-riscos-quadro');

    // "Meus" recorta o quadro para o analista do perfil, com as concluídas dele.
    await page.locator('#quadro-meus').click();
    assert.deepEqual(await textosDe(page.locator('.coluna h2')),
      ['Recebida 0', 'Em análise 4', 'Aguardando documentos 0', 'Concluída 3']);

    // A escolha da vista sobrevive a recarregar.
    await page.reload();
    assert.equal(await page.locator('.coluna').count(), 4);
  });

  test('arrastar um cartão para outra coluna registra a mudança na hora', async () => {
    const page = await abrir('#/riscos');
    await page.getByRole('button', { name: 'Quadro' }).click();
    await page.locator('#cartao-SOL-009').dragTo(coluna(page, 'EM_ANALISE'));
    assert.ok((await codigosDa(page, 'EM_ANALISE')).includes('SOL-009'));
    assert.equal(await texto(page.locator('#anuncio')), 'SOL-009 passou para Em análise. Registrado como EVT-016.');
    const eventos = (await gravado(page)).eventos;
    assert.deepEqual([eventos[0].etapa, eventos[0].riscos_id], ['EM_ANALISE', 'RIS-01']);
  });

  test('arrastar para Aguardando documentos pede o motivo antes de registrar', async () => {
    const page = await abrir('#/riscos');
    await page.getByRole('button', { name: 'Quadro' }).click();
    await page.locator('#cartao-SOL-002').dragTo(coluna(page, 'AGUARDANDO_DOCUMENTOS'));
    assert.equal(await janelaAberta(page), true);
    await focoChegaEm(page, 'mudanca-motivo');
    assert.equal(await page.getByRole('radio', { name: 'Aguardando documentos' }).isChecked(), true);

    await page.getByRole('button', { name: 'Registrar mudança' }).click();
    assert.equal(await texto(page.locator('#erro-motivo')), 'Diga o que falta. Sem o motivo, o Comercial não sabe o que enviar.');
    assert.equal(await gravado(page), null, 'nada foi gravado');

    await page.locator('#mudanca-motivo').fill('Faturamento dos últimos 12 meses');
    await page.getByRole('button', { name: 'Registrar mudança' }).click();
    assert.equal(await janelaAberta(page), false);
    assert.ok((await codigosDa(page, 'AGUARDANDO_DOCUMENTOS')).includes('SOL-002'));
    assert.equal(await focoEm(page), 'mover-SOL-002', 'o foco volta para o cartão, já na coluna nova');
  });

  test('arrastar para Concluída abre a janela com o parecer para anexar e resumir', async () => {
    const page = await abrir('#/riscos');
    await page.getByRole('button', { name: 'Quadro' }).click();
    await page.locator('#cartao-SOL-006').dragTo(coluna(page, 'CONCLUIDA'));
    assert.equal(await janelaAberta(page), true, 'concluir pede o parecer: não registra direto');
    assert.equal(await page.getByRole('radio', { name: 'Concluída' }).isChecked(), true);
    assert.match(await texto(page.locator('label[for="mudanca-motivo"]')), /Resumo do parecer \(obrigatório\)/);
    assert.match(await texto(page.locator('label[for="mudanca-anexos"]')), /Parecer de crédito \(obrigatório\)/);
    await focoChegaEm(page, 'mudanca-motivo');
    assert.equal(await gravado(page), null, 'nada foi gravado ainda');

    await page.getByRole('button', { name: 'Registrar mudança' }).click();
    assert.equal(await texto(page.locator('#erro-motivo')), 'Resuma o parecer: o que foi analisado e o que Riscos recomenda.');
    assert.equal(await texto(page.locator('#erro-mudanca-anexos')), 'Anexe o parecer. É ele que segue para quem tem a alçada de decidir.');
    assert.equal(await gravado(page), null);

    await page.locator('#mudanca-motivo').fill('Capacidade de pagamento ok, garantia abaixo do pedido. Recomendo com reforço de garantia.');
    await page.getByLabel(/^Parecer de crédito/).setInputFiles(arquivo('parecer-sol-006.pdf'));
    await captura(page, '41-quadro-concluir-pede-parecer');
    await page.getByRole('button', { name: 'Registrar mudança' }).click();
    // O anexo é lido antes de gravar: a janela fecha logo depois.
    await page.waitForFunction(() => !document.querySelector('#dialogo').open);
    assert.ok((await codigosDa(page, 'CONCLUIDA')).includes('SOL-006'));
    const evento = (await gravado(page)).eventos[0];
    assert.deepEqual([evento.etapa, evento.decisao], ['CONCLUIDA', undefined]);
    assert.equal(await focoEm(page), 'mover-SOL-006');
  });

  test('sem arrastar: o botão Mover faz o mesmo pelo teclado', async () => {
    const page = await abrir('#/riscos');
    await page.getByRole('button', { name: 'Quadro' }).click();
    await page.locator('#mover-SOL-006').focus();
    await page.keyboard.press('Enter');
    assert.equal(await janelaAberta(page), true);
    assert.equal(await texto(page.locator('#titulo-dialogo')), 'Mover SOL-006');
    await page.getByRole('radio', { name: 'Concluída' }).check();
    await page.locator('#mudanca-motivo').fill('Análise concluída.');
    await page.getByLabel(/^Parecer de crédito/).setInputFiles(arquivo('parecer.pdf'));
    await page.getByRole('button', { name: 'Registrar mudança' }).click();
    await page.waitForFunction(() => !document.querySelector('#dialogo').open);
    assert.ok((await codigosDa(page, 'CONCLUIDA')).includes('SOL-006'));
    assert.equal(await focoEm(page), 'mover-SOL-006');
  });

  test('clicar no cartão abre o pedido ali mesmo, sem sair do quadro', async () => {
    const page = await abrir('#/riscos');
    await page.getByRole('button', { name: 'Quadro' }).click();
    await page.locator('#abrir-SOL-005').click();
    assert.equal(await janelaAberta(page), true);
    await focoChegaEm(page, 'titulo-dialogo');
    assert.match(await texto(page.locator('#titulo-dialogo')), /SOL-005/);
    assert.equal(await page.locator('#dialogo #form-conversa').count(), 1, 'a conversa também está na janela');

    // Muda a etapa sem fechar a janela; o quadro de trás já mostra a mudança.
    await page.getByRole('radio', { name: 'Em análise' }).check();
    await page.getByRole('button', { name: 'Registrar mudança' }).click();
    await focoChegaEm(page, 'feito');
    assert.equal(await texto(page.locator('#feito')), 'SOL-005 passou para Em análise. Registrado como EVT-016.');
    assert.equal(await janelaAberta(page), true);

    await page.keyboard.press('Escape');
    assert.ok((await codigosDa(page, 'EM_ANALISE')).includes('SOL-005'));
    assert.equal(await focoEm(page), 'abrir-SOL-005', 'o foco volta para o cartão');
    assert.equal(await page.getByRole('button', { name: 'Quadro' }).getAttribute('aria-pressed'), 'true');
  });

  test('na simulação de data o quadro é só leitura', async () => {
    const page = await abrir('#/riscos');
    await page.getByRole('button', { name: 'Quadro' }).click();
    await simular(page, '2026-12-03');
    assert.equal(await page.locator('.cartao-quadro [data-acao="mover"]').count(), 0);
    assert.equal(await page.locator('.cartao-quadro[draggable="true"]').count(), 0);
  });
});

// ---------- Gestão ----------

describe('Gestão', () => {
  test('indicadores da carga em 01/12/2026: 9 abertas, 3 aguardando documentos, 4 em atraso', async () => {
    const page = await abrir('#/gestao');
    assert.deepEqual(await indicadores(page), { abertas: 9, aguardandoDocumentos: 3, emAtraso: 4 });
    assert.match(await texto(page.locator('#indicador-ABERTAS')), /de 12 solicitações/);
    assert.match(await texto(page.locator('#indicador-EM_ATRASO')), /3 com Riscos · 1 com o Comercial/);
    assert.deepEqual(await textosDe(page.locator('.filtro')),
      ['Todas 12', 'Recebida 2', 'Em análise 4', 'Aguardando documentos 3', 'Concluída 3']);
    assert.deepEqual(await textosDe(page.locator('section[aria-labelledby="titulo-lista"] thead th')),
      ['Solicitação', 'Empresa', 'Etapa', 'Com quem está', 'Analista', 'Na etapa', 'Prazo desejado', 'Tipo', 'Valor', 'Prioridade']);
    await captura(page, '06-gestao-indicadores-da-carga');
  });

  test('cada indicador filtra a tabela para exatamente os pedidos que ele conta', async () => {
    const page = await abrir('#/gestao');

    await page.locator('#indicador-EM_ATRASO').click();
    assert.deepEqual(await codigosDaTabela(page), ['SOL-007', 'SOL-001', 'SOL-009', 'SOL-002']);
    assert.equal(await texto(page.locator('#recorte')), 'Mostrando 4 de 12 · Em atraso');
    assert.equal(await focoEm(page), 'indicador-EM_ATRASO', 'o foco continua no indicador');
    assert.equal(await texto(page.locator('#anuncio')), 'Mostrando 4 de 12 · Em atraso', 'o leitor de tela é avisado');
    await captura(page, '07-gestao-filtro-em-atraso');

    await page.locator('#indicador-AGUARDANDO_DOCUMENTOS').click();
    assert.deepEqual(await codigosDaTabela(page), ['SOL-007', 'SOL-003', 'SOL-011']);

    await page.locator('#indicador-ABERTAS').click();
    assert.equal((await codigosDaTabela(page)).length, 9);

    await page.getByRole('button', { name: 'Limpar filtro' }).click();
    assert.equal((await codigosDaTabela(page)).length, 12);
    assert.equal(await focoEm(page), 'filtro-TODAS', 'o botão sumiu: o foco vai para o filtro que ficou ligado');
  });

  test('clicar de novo no indicador ligado volta para a lista completa', async () => {
    const page = await abrir('#/gestao');
    await page.locator('#indicador-EM_ATRASO').click();
    await page.locator('#indicador-EM_ATRASO').click();
    assert.equal((await codigosDaTabela(page)).length, 12);
    assert.equal(await page.locator('#indicador-EM_ATRASO').getAttribute('aria-pressed'), 'false');
    assert.equal(await focoEm(page), 'indicador-EM_ATRASO');
  });

  test('filtro por etapa mostra só os pedidos daquela etapa', async () => {
    const page = await abrir('#/gestao');
    await page.locator('#filtro-CONCLUIDA').click();
    assert.deepEqual(await codigosDaTabela(page), ['SOL-004', 'SOL-008', 'SOL-012']);
    await page.locator('#filtro-RECEBIDA').click();
    assert.deepEqual(await codigosDaTabela(page), ['SOL-009', 'SOL-005']);
    assert.equal(await page.locator('#filtro-RECEBIDA').getAttribute('aria-pressed'), 'true');
  });

  test('prazo igual à data de referência não é atraso: SOL-003 e SOL-010 vencem hoje', async () => {
    const page = await abrir('#/gestao');
    assert.match(await texto(page.locator('tbody tr', { hasText: 'SOL-003' })), /01\/12\/2026 vence hoje/);
    assert.match(await texto(page.locator('tbody tr', { hasText: 'SOL-010' })), /01\/12\/2026 vence hoje/);
    await page.locator('#indicador-EM_ATRASO').click();
    const atrasadas = await codigosDaTabela(page);
    assert.ok(!atrasadas.includes('SOL-003') && !atrasadas.includes('SOL-010'));
  });

  test('o detalhe aberto pela gestão é só consulta e leva para Riscos', async () => {
    const page = await abrir('#/gestao');
    await page.getByRole('button', { name: 'SOL-002' }).click();
    assert.equal(await page.locator('#dialogo #form-mudanca').count(), 0);
    await page.getByRole('link', { name: 'Abrir em Riscos' }).click();
    assert.match(page.url(), /#\/riscos\/SOL-002$/);
    await focoChegaEm(page, 'titulo-detalhe');
  });
});

// ---------- Tratamento da carga ----------

describe('Tratamento da carga', () => {
  test('linha repetida não conta duas vezes: 14 linhas da planilha, 12 pedidos', async () => {
    const page = await abrir('#/gestao');
    const codigos = await codigosDaTabela(page);
    assert.equal(codigos.length, 12);
    assert.equal(codigos.filter((c) => c === 'SOL-002').length, 1);
    assert.equal(codigos.filter((c) => c === 'SOL-008').length, 1);

    await page.getByRole('button', { name: 'Sobre os dados' }).click();
    const relatorio = await texto(page.locator('#dialogo'));
    assert.match(relatorio, /14 linhas viraram 12 pedidos/);
    assert.match(relatorio, /linha 14 \(SOL-002\) e linha 15 \(SOL-008\)/);
    assert.match(relatorio, /" emp-003 " virou EMP-003/);
    assert.match(relatorio, /" sol-004 " virou SOL-004/);
    await captura(page, '08-duplicidade-e-chaves-tratadas', false);
  });

  test('identificador com espaço e caixa diferente é relacionado: SOL-003 acha a empresa e SOL-004 acha o evento', async () => {
    const page = await abrir('#/gestao');
    assert.match(await texto(page.locator('tbody tr', { hasText: 'SOL-003' })), /Empresa Ficticia 03/);
    assert.match(await texto(page.locator('tbody tr', { hasText: 'SOL-004' })), /Concluída/);
  });

  test('evento cancelado não altera a etapa: SOL-002 continua Em análise e o histórico mostra por quê', async () => {
    const page = await abrir('#/riscos/SOL-002');
    assert.match(await texto(page.locator('.detalhe__topo')), /Em análise/);
    const cancelado = await texto(page.locator('.historico li.nao-vale'));
    assert.match(cancelado, /EVT-013/);
    assert.match(cancelado, /Concluída/);
    assert.match(cancelado, /Cancelado: não altera a etapa/);
    assert.match(await texto(page.locator('.historico li', { hasText: 'EVT-002' })), /etapa atual/);
    await captura(page, '09-evento-cancelado');
  });

  test('evento futuro não altera a etapa na data da base e passa a valer quando a data chega', async () => {
    const page = await abrir('#/riscos/SOL-005');
    const futuro = page.locator('.historico li', { hasText: 'EVT-014' });
    assert.match(await texto(page.locator('.detalhe__topo')), /Recebida/);
    assert.match(await texto(futuro), /Posterior à data de referência: ainda não vale/);
    assert.doesNotMatch(await texto(futuro), /etapa atual/);
    assert.equal(await page.locator('.historico li.nao-vale').count(), 0, 'evento futuro não é riscado: ele ainda vai valer');
    await captura(page, '10-evento-futuro-na-data-da-base');

    await simular(page, '2026-12-03');
    assert.match(await texto(page.locator('.detalhe__topo')), /Concluída/);
    assert.match(await texto(futuro), /etapa atual/);
    assert.equal(await page.locator('#form-mudanca').count(), 0, 'simulação é só leitura');
    await captura(page, '11-evento-futuro-simulando-03-12');

    await irPara(page, '#/gestao');
    assert.deepEqual(await indicadores(page), { abertas: 8, aguardandoDocumentos: 3, emAtraso: 7 });
    await irPara(page, '#/comercial');
    assert.equal(await page.locator('#form-pedido').count(), 0, 'simulação é só leitura');

    await page.getByRole('button', { name: 'Voltar para 01/12/2026' }).first().click();
    await irPara(page, '#/gestao');
    assert.deepEqual(await indicadores(page), { abertas: 9, aguardandoDocumentos: 3, emAtraso: 4 });
  });

  test('vale a data: o EVT-014 (03/12) passa à frente do evento registrado na aplicação em 01/12, e o histórico marca qual define a etapa', async () => {
    const page = await abrir();
    await mudarEtapa(page, 'SOL-005', 'Em análise');
    assert.match(await texto(page.locator('.detalhe__topo')), /Em análise/, 'em 01/12 vale o evento novo');
    await simular(page, '2026-12-03');

    assert.match(await texto(page.locator('.detalhe__topo')), /Concluída/);
    const linhas = await textosDe(page.locator('.historico li'));
    assert.match(linhas[0], /EVT-014/);
    assert.match(linhas[0], /etapa atual/);
    assert.match(linhas[1], /EVT-016/);
    assert.equal(linhas.filter((linha) => linha.includes('etapa atual')).length, 1, 'só um evento define a etapa');
  });

  test('a simulação só anda para frente: dia anterior à base é recusado e o campo mantém o que foi digitado', async () => {
    const page = await abrir('#/gestao');
    await simular(page, '2026-11-20');

    assert.equal(await texto(page.locator('#erro-data')), 'Escolha um dia a partir de 01/12/2026. A simulação só anda para frente.');
    assert.equal(await page.locator('#data-simulada').inputValue(), '2026-11-20');
    assert.equal(await focoEm(page), 'data-simulada');
    assert.match(await texto(page.locator('#relogio')), /Referência 01\/12\/2026/, 'a data não mudou');
  });

  test('último evento vigente define a etapa: SOL-001 está Em análise pelo EVT-015', async () => {
    const page = await abrir('#/riscos/SOL-001');
    assert.match(await texto(page.locator('.detalhe__topo')), /Em análise/);
    assert.match(await texto(page.locator('.historico li').first()), /EVT-015/);
    assert.match(await texto(page.locator('.historico li').first()), /etapa atual/);
  });
});

// ---------- Persistência ----------

describe('Persistência', () => {
  test('o que foi criado continua lá depois de recarregar a página', async () => {
    const page = await abrir();
    await enviarPedido(page);
    await mudarEtapa(page, 'SOL-013', 'Aguardando documentos', 'Contrato social e última alteração');
    await page.reload();

    assert.match(await texto(page.locator('.detalhe__topo')), /SOL-013/);
    assert.match(await texto(page.locator('.detalhe__topo')), /Aguardando documentos/);
    assert.match(await texto(page.locator('.pendencia')), /Contrato social e última alteração/);
    await irPara(page, '#/gestao');
    assert.deepEqual(await indicadores(page), { abertas: 10, aguardandoDocumentos: 4, emAtraso: 4 });
    await captura(page, '12-persistencia-depois-de-recarregar');

    // No navegador fica só o que nasceu na aplicação; a carga não é copiada.
    const registros = await gravado(page);
    assert.deepEqual(registros.solicitacoes.map((s) => s.solicitacao_id), ['SOL-013']);
    assert.deepEqual(registros.eventos.map((e) => e.evento_id), ['EVT-016']);
  });

  test('restaurar a carga inicial apaga só o que foi criado na aplicação e confirma na própria janela', async () => {
    const page = await abrir();
    await enviarPedido(page);
    await page.getByRole('button', { name: 'Sobre os dados' }).click();
    assert.match(await texto(page.locator('#dialogo')), /O que foi criado na aplicação: 1 pedido\./);
    await page.getByRole('button', { name: 'Restaurar a carga inicial' }).click();
    assert.equal(await focoEm(page), 'restaurar-nao', 'a confirmação começa no botão que não apaga');
    await page.getByRole('button', { name: 'Sim, apagar' }).click();

    assert.equal(await janelaAberta(page), true, 'a janela continua aberta para mostrar o resultado');
    assert.equal(await texto(page.locator('#feito-dialogo')), 'Carga inicial restaurada.');
    assert.equal(await focoEm(page), 'feito-dialogo');
    assert.match(await texto(page.locator('#dialogo')), /Nada foi criado na aplicação ainda/);
    assert.equal(await gravado(page), null);

    await irPara(page, '#/gestao');
    assert.equal((await codigosDaTabela(page)).length, 12);
    assert.deepEqual(await indicadores(page), { abertas: 9, aguardandoDocumentos: 3, emAtraso: 4 });
  });

  test('durante a simulação de data não dá para restaurar a carga: é só leitura', async () => {
    const page = await abrir();
    await enviarPedido(page);
    await simular(page, '2026-12-03');
    await page.getByRole('button', { name: 'Sobre os dados' }).click();

    assert.equal(await page.getByRole('button', { name: 'Restaurar a carga inicial' }).count(), 0);
    assert.match(await texto(page.locator('#dialogo')), /Para restaurar a carga inicial, volte para a data da base/);
    assert.equal((await gravado(page)).solicitacoes.length, 1, 'o pedido criado continua gravado');
  });

  test('outra aba aberta vê a mudança sem precisar recarregar', async () => {
    const gestao = await abrir('#/gestao');
    const comercial = await abrir('#/comercial');
    await enviarPedido(comercial);

    await gestao.waitForFunction(() => document.querySelector('#indicador-ABERTAS .indicador__valor').textContent === '10');
    assert.equal((await codigosDaTabela(gestao)).length, 13);
  });

  test('com a gravação bloqueada pelo navegador, a aplicação avisa uma vez e segue funcionando em memória', async () => {
    await contexto.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', { get() { throw new Error('acesso bloqueado'); } });
    });
    const page = await abrir();
    const alerta = page.locator('[role="alert"]');
    assert.match(await texto(alerta), /Este navegador não está deixando gravar/);
    await alerta.evaluate((el) => { el.dataset.primeiro = 'sim'; });

    await enviarPedido(page);
    assert.match(await texto(page.locator('.confirmacao')), /SOL-013/);
    await simular(page, '2026-12-03');
    assert.match(await texto(page.locator('.faixa--simulacao')), /Simulando o dia 03\/12\/2026/);
    assert.equal(await alerta.getAttribute('data-primeiro'), 'sim', 'o alerta não foi inserido de novo: o leitor de tela não repete');
  });
});

// ---------- Acessibilidade (WCAG 2.2, níveis A e AA) ----------

describe('Tema', () => {
  const temaDaPagina = (page) => page.evaluate(() => document.documentElement.dataset.tema || null);
  const botaoLigado = (page) => page.locator('#trocar-tema').getAttribute('aria-pressed');

  async function emContexto(esquema, fazer) {
    const outro = await navegador.newContext({ ...JANELA, colorScheme: esquema });
    try {
      await fazer(await abrir('#/comercial', outro));
    } finally {
      await outro.close();
    }
  }

  test('o tema começa como o do sistema', async () => {
    await emContexto('dark', async (page) => {
      assert.equal(await botaoLigado(page), 'true', 'sistema escuro: o botão "Tema escuro" aparece ligado');
      assert.equal(await temaDaPagina(page), null, 'sem escolha, a página segue o sistema');
    });
    await emContexto('light', async (page) => {
      assert.equal(await botaoLigado(page), 'false');
      assert.equal(await temaDaPagina(page), null);
    });
  });

  test('o botão troca o tema e a escolha sobrevive a recarregar', async () => {
    await emContexto('light', async (page) => {
      await page.getByRole('button', { name: 'Tema escuro' }).click();
      assert.equal(await temaDaPagina(page), 'escuro');
      assert.equal(await botaoLigado(page), 'true');

      await page.reload();
      assert.equal(await temaDaPagina(page), 'escuro', 'a escolha vale mais que o tema do sistema');

      // Voltar ao tema do sistema apaga a escolha: a página volta a seguir o sistema.
      await page.getByRole('button', { name: 'Tema escuro' }).click();
      assert.equal(await temaDaPagina(page), null);
      assert.equal(await botaoLigado(page), 'false');
    });
  });

  test('a escolha de tema vale para as outras abas e não é desfeita por elas', async () => {
    const abaA = await abrir();
    const abaB = await abrir();
    await abaA.getByRole('button', { name: 'Tema escuro' }).click();
    await abaB.waitForFunction(() => document.documentElement.dataset.tema === 'escuro');

    // A outra aba grava as preferências dela (o rascunho) sem apagar o tema escolhido aqui.
    await abaB.getByLabel('Descrição do crédito').fill('abc');
    await abaA.reload();
    assert.equal(await temaDaPagina(abaA), 'escuro');
  });

  test('o nome do botão de tema não inclui o desenho do ícone', async () => {
    const page = await abrir();
    const arvore = await page.locator('#trocar-tema').ariaSnapshot();
    assert.match(arvore, /button "Tema escuro"/);
  });

  test('preferência de tema com valor estranho é ignorada', async () => {
    const page = await abrir();
    await page.evaluate(() => localStorage.setItem('workbench-credito:preferencias', '{"tema":"azul"}'));
    await page.reload();
    assert.equal(await temaDaPagina(page), null);
  });
});

describe('Acessibilidade', () => {
  // O que a WCAG 1.4.12 pede que a pessoa possa aplicar sem perder conteúdo.
  const ESPACAMENTO_DE_TEXTO = '* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; } p { margin-bottom: 2em !important; }';

  async function violacoes(page) {
    await page.addScriptTag({ path: AXE });
    return page.evaluate(async () => {
      // O contraste é medido com a tela parada: no meio de um fade o texto ainda está transparente.
      await Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {})));
      const resultado = await window.axe.run(document, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] },
        preload: false,
      });
      return resultado.violations.map((v) => v.id + ': ' + v.nodes.map((n) => n.target.join(' ')).join(' | '));
    });
  }

  // A mesma jornada, com o axe conferindo cada estado. Roda uma vez em cada tema.
  async function percorrerComAxe(page) {
    const conferir = async (estado) => assert.deepEqual(await violacoes(page), [], estado);

    await conferir('Comercial');
    await page.getByRole('button', { name: 'Enviar solicitação' }).click();
    await conferir('Comercial com erros de validação');
    await page.getByLabel('Empresa', { exact: true }).selectOption('EMP-001');
    await page.getByRole('radio', { name: 'Crédito novo' }).check();
    await conferir('Comercial com o aviso de pedidos em aberto e a lista de documentos');
    await enviarPedido(page, { ...PEDIDO, prazo: '2026-11-30' });
    await conferir('Comercial com a confirmação de um pedido que nasceu em atraso');

    await irPara(page, '#/riscos');
    await conferir('Riscos');
    await page.getByLabel('Buscar por código ou empresa').fill('sol-011');
    await conferir('Riscos com busca sem resultado');
    await mudarEtapa(page, 'SOL-001', 'Aguardando documentos');
    await conferir('Riscos com erro de pendência sem motivo');
    await page.locator('#mudanca-motivo').fill('Balancete recente');
    await page.getByRole('button', { name: 'Registrar mudança' }).click();
    await conferir('Riscos depois de registrar');
    await page.getByLabel(/^Anexos/).setInputFiles({ name: 'grande.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(1024 * 1024 + 1) });
    await page.getByRole('button', { name: 'Enviar mensagem' }).click();
    await conferir('Riscos com erro de anexo na conversa');
    await page.getByRole('button', { name: 'Quadro' }).click();
    await conferir('Riscos no quadro');
    await page.locator('#mover-SOL-006').click();
    await conferir('Diálogo de mover pelo quadro');
    await page.keyboard.press('Escape');
    await page.locator('#abrir-SOL-006').click();
    await conferir('Pedido aberto pelo quadro');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Fila' }).click();

    await irPara(page, '#/comercial');
    await page.getByLabel('Perfil simulado').selectOption('COM-02');
    await conferir('Comercial com pendência no cartão em destaque');
    await page.locator('#abrir-notificacoes').click();
    await conferir('Central de notificações');
    await page.keyboard.press('Escape');
    await page.locator('#responder-SOL-001').click();
    await conferir('Comercial enviando documentos pela conversa');
    await page.keyboard.press('Escape');
    await page.locator('#corrigir-SOL-001').click();
    await conferir('Janela de correção');
    await page.getByRole('button', { name: 'Registrar correção' }).click();
    await conferir('Janela de correção com erros');
    await page.keyboard.press('Escape');
    await page.locator('#cancelar-SOL-001').click();
    await conferir('Janela de cancelamento');
    await page.getByRole('button', { name: 'Cancelar SOL-001' }).click();
    await conferir('Janela de cancelamento com erro');
    await page.keyboard.press('Escape');

    await irPara(page, '#/gestao');
    await conferir('Gestão');
    await page.locator('#indicador-EM_ATRASO').click();
    await conferir('Gestão filtrada');
    await page.getByRole('button', { name: 'SOL-002' }).click();
    await conferir('Diálogo de consulta');
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: 'Sobre os dados' }).click();
    await conferir('Diálogo Sobre os dados');
    await page.getByRole('button', { name: 'Restaurar a carga inicial' }).click();
    await conferir('Diálogo Sobre os dados pedindo confirmação');
    await page.keyboard.press('Escape');

    await page.locator('#conta').click();
    await conferir('Menu da conta aberto');
    await page.keyboard.press('Escape');

    await page.locator('#relogio').click();
    await conferir('Diálogo Data de referência');
    await page.getByLabel('Simular outro dia').fill('2026-12-03');
    await page.getByRole('button', { name: 'Simular', exact: true }).click();
    await conferir('Gestão em simulação');
  }

  test('axe-core não encontra violação em nenhuma tela, estado de erro ou diálogo (tema claro)', async () => {
    await percorrerComAxe(await abrir());
  });

  test('axe-core não encontra violação na tela de entrada, vazia e com erro, nos dois temas', async () => {
    const escuro = await navegador.newContext({ ...JANELA, colorScheme: 'dark' });
    try {
      for (const ctx of [contexto, escuro]) {
        const page = await abrir('#/comercial', ctx, { conectado: false });
        assert.deepEqual(await violacoes(page), [], 'entrada vazia');
        await page.getByRole('button', { name: 'Entrar' }).click();
        assert.deepEqual(await violacoes(page), [], 'entrada com campos faltando');
        await page.getByLabel('E-mail').fill('teste@teste.com.br');
        await page.getByLabel('Senha').fill('errada');
        await page.getByRole('button', { name: 'Entrar' }).click();
        await page.locator('#erro-acesso').waitFor();
        assert.deepEqual(await violacoes(page), [], 'entrada com acesso negado');
      }
    } finally {
      await escuro.close();
    }
  });

  test('axe-core não encontra violação em nenhuma tela, estado de erro ou diálogo (tema escuro)', async () => {
    const escuro = await navegador.newContext({ ...JANELA, colorScheme: 'dark' });
    try {
      await percorrerComAxe(await abrir('#/comercial', escuro));
    } finally {
      await escuro.close();
    }
  });

  // Evidências do tema escuro, num navegador limpo: a Gestão como abre e o cadastro sendo preenchido.
  test('o tema escuro mostra os números da carga e o cadastro preenchido', async () => {
    const escuro = await navegador.newContext({ ...JANELA, colorScheme: 'dark' });
    try {
      const gestao = await abrir('#/gestao', escuro);
      assert.deepEqual(await indicadores(gestao), { abertas: 9, aguardandoDocumentos: 3, emAtraso: 4 });
      await captura(gestao, '16-gestao-tema-escuro');
      const cadastro = await abrir('#/comercial', escuro);
      await cadastro.getByLabel('Empresa', { exact: true }).selectOption(PEDIDO.empresa);
      await cadastro.getByRole('radio', { name: PEDIDO.tipo }).check();
      await cadastro.getByLabel('Descrição do crédito').fill(PEDIDO.descricao);
      await captura(cadastro, '17-cadastro-tema-escuro');
    } finally {
      await escuro.close();
    }
  });

  test('o tema escuro troca mesmo as cores', async () => {
    const page = await abrir();
    await page.getByRole('button', { name: 'Tema escuro' }).click();
    assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(0, 0, 0)');
  });

  test('a fonte é a Geist, carregada do próprio projeto', async () => {
    const page = await abrir();
    const carregada = await page.evaluate(async () => {
      await document.fonts.ready;
      return document.fonts.check('16px Geist') && [...document.fonts].some((f) => f.family.replace(/"/g, '') === 'Geist' && f.status === 'loaded');
    });
    assert.ok(carregada, 'a Geist não foi carregada');
  });

  // O axe não mede o contraste com o mouse em cima. Este é o par mais apertado da tela:
  // o link da tabela dentro da linha realçada.
  for (const tema of ['claro', 'escuro']) test('com o mouse em cima, o link da tabela mantém contraste de pelo menos 4,5:1 (tema ' + tema + ')', async () => {
    const page = await abrir('#/gestao');
    if (tema === 'escuro') await page.getByRole('button', { name: 'Tema escuro' }).click();
    await page.locator('#ver-SOL-001').hover();
    const contraste = await page.evaluate(() => {
      // Luminância relativa e razão de contraste, como define a WCAG.
      const luminancia = (cor) => {
        const [r, g, b] = cor.match(/[\d.]+/g).slice(0, 3).map((valor) => {
          const c = Number(valor) / 255;
          return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const link = document.getElementById('ver-SOL-001');
      const texto = luminancia(getComputedStyle(link).color);
      const fundo = luminancia(getComputedStyle(link.closest('tr')).backgroundColor);
      return (Math.max(texto, fundo) + 0.05) / (Math.min(texto, fundo) + 0.05);
    });
    assert.ok(contraste >= 4.5, 'o contraste ficou em ' + contraste.toFixed(2) + ':1');
  });

  test('campo obrigatório vazio só é anunciado como inválido depois de um envio recusado', async () => {
    const page = await abrir();
    assert.deepEqual(await anunciadosComoInvalidos(page), [], 'formulário de pedido antes de qualquer envio');

    await page.getByRole('button', { name: 'Enviar solicitação' }).click();
    const depoisDaRecusa = await anunciadosComoInvalidos(page);
    for (const campo of ['Empresa', 'Crédito novo', 'Descrição do crédito', 'Prazo desejado']) {
      assert.ok(depoisDaRecusa.includes(campo), campo + ' passa a ser anunciado como inválido');
    }
    assert.ok(!depoisDaRecusa.includes('Normal'), 'a prioridade já vem preenchida: não tem erro');

    await irPara(page, '#/riscos/SOL-001');
    assert.deepEqual(await anunciadosComoInvalidos(page), [], 'formulário de andamento antes de qualquer envio');
    await page.locator('#relogio').click();
    assert.deepEqual(await anunciadosComoInvalidos(page), [], 'janela da data de referência');
  });

  test('a jornada inteira funciona só com o teclado', async () => {
    const page = await abrir();
    const tecla = (nome) => page.keyboard.press(nome);
    const tabAte = async (id) => {
      for (let i = 0; i < 80; i++) {
        await tecla('Tab');
        if (await focoEm(page) === id) return;
      }
      assert.fail('a tecla Tab não chegou em #' + id);
    };

    // Comercial abre o pedido.
    await tabAte('pedido-empresa');
    // A lista abre com a seta, as setas andam pelas empresas e o Enter escolhe.
    await tecla('ArrowDown');
    for (let i = 0; i < 4; i++) await tecla('ArrowDown');
    await tecla('Enter');
    assert.equal(await page.locator('#pedido-empresa').inputValue(), 'EMP-004');
    await tabAte('tipo-NOVA_ANALISE');
    await tecla('ArrowRight');
    await tabAte('pedido-valor');
    await page.keyboard.type('500000');
    await tabAte('garantias-AVAL');
    await tecla('Space');
    await tabAte('pedido-descricao');
    await page.keyboard.type('Capital de giro, 12 meses.');
    await tabAte('pedido-prazo');
    await page.keyboard.type('10122026');
    assert.equal(await page.locator('#pedido-prazo').inputValue(), '2026-12-10');
    await tabAte('enviar-pedido');
    await tecla('Enter');
    assert.equal(await focoEm(page), 'titulo-pedido');
    assert.match(await texto(page.locator('.confirmacao')), /SOL-013/);
    assert.match(await texto(page.locator('.confirmacao')), /Revisão/i);

    // Daqui vai para a fila de Riscos e registra a pendência.
    await tabAte('ver-na-fila');
    await tecla('Enter');
    await focoChegaEm(page, 'titulo-detalhe');
    await tabAte('etapa-EM_ANALISE');
    await tecla('ArrowRight');
    assert.equal(await focoEm(page), 'etapa-AGUARDANDO_DOCUMENTOS', 'o foco acompanha a opção escolhida');
    await tabAte('mudanca-motivo');
    await page.keyboard.type('Balancete recente');
    await tabAte('registrar');
    await tecla('Enter');
    assert.equal(await focoEm(page), 'feito');
    assert.match(await texto(page.locator('#feito')), /SOL-013 passou para Aguardando documentos/);

    // E confere na Gestão.
    await tabAte('area-gestao');
    const contorno = await page.evaluate(() => {
      const estilo = getComputedStyle(document.activeElement);
      return estilo.outlineStyle + ' ' + estilo.outlineWidth;
    });
    assert.equal(contorno, 'solid 2px', 'quem navega pelo teclado vê onde o foco está');
    await page.locator('.topo').screenshot({ path: path.join(EVIDENCIAS, '13-foco-visivel-no-teclado.png') });
    await tecla('Enter');
    await focoChegaEm(page, 'titulo-da-tela');
    assert.deepEqual(await indicadores(page), { abertas: 10, aguardandoDocumentos: 4, emAtraso: 4 });
  });

  test('"Ir para o conteúdo" leva o foco ao conteúdo sem trocar de tela', async () => {
    const page = await abrir('#/gestao');
    await page.keyboard.press('Tab');
    assert.equal(await texto(page.locator(':focus')), 'Ir para o conteúdo');
    await page.keyboard.press('Enter');
    assert.equal(await focoEm(page), 'tela');
    assert.equal(await texto(page.locator('h1')), 'Gestão');
  });

  test('o foco não se perde quando a tela é redesenhada', async () => {
    const page = await abrir('#/riscos');
    await page.locator('#filtro-AGUARDANDO_DOCUMENTOS').focus();
    await page.keyboard.press('Enter');
    assert.equal(await focoEm(page), 'filtro-AGUARDANDO_DOCUMENTOS');
    assert.deepEqual(await codigosDaFila(page), ['SOL-007', 'SOL-003', 'SOL-011']);
    assert.match(await texto(page.locator('#anuncio')), /Mostrando 3 de 12/);

    // Fechar um diálogo devolve o foco para quem abriu.
    await irPara(page, '#/gestao');
    await page.getByRole('button', { name: 'SOL-009' }).click();
    assert.equal(await focoEm(page), 'titulo-dialogo');
    await page.keyboard.press('Escape');
    assert.equal(await focoEm(page), 'ver-SOL-009');
  });

  test('voltar no navegador leva o foco para o título do pedido que ficou na tela', async () => {
    const page = await abrir('#/riscos');
    await page.locator('#item-SOL-002').click();
    await focoChegaEm(page, 'titulo-detalhe');
    await page.locator('#etapa-CONCLUIDA').focus();

    await page.goBack();
    await page.waitForFunction(() => document.getElementById('titulo-detalhe').textContent.includes('SOL-001'));
    await focoChegaEm(page, 'titulo-detalhe');
  });

  test('clicar fora fecha a janela, mas arrastar de dentro para fora (selecionando um texto) não fecha', async () => {
    const page = await abrir('#/gestao');
    await page.locator('#relogio').click();
    const caixa = await page.locator('#dialogo').boundingBox();
    const dentro = [caixa.x + 60, caixa.y + 60];
    const fora = [caixa.x - 40, caixa.y + 60];

    await page.mouse.move(...dentro);
    await page.mouse.down();
    await page.mouse.move(...fora);
    await page.mouse.up();
    assert.equal(await janelaAberta(page), true, 'continua aberta depois de arrastar');

    await page.mouse.click(...fora);
    assert.equal(await janelaAberta(page), false, 'clique no fundo fecha');
    assert.equal(await focoEm(page), 'relogio', 'e o foco volta para quem abriu');
  });

  test('em 320 px de largura (zoom de 400%) a página não rola para os lados', async () => {
    const page = await abrir();
    await page.setViewportSize({ width: 320, height: 640 });
    for (const rota of ['#/comercial', '#/riscos', '#/gestao']) {
      await irPara(page, rota);
      const largura = await page.evaluate(() => document.documentElement.scrollWidth);
      assert.ok(largura <= 320, rota + ' ficou com ' + largura + ' px de largura');
    }
    await captura(page, '14-gestao-em-320px');
  });

  test('em tela estreita, o que vem antes no Tab também aparece antes na tela', async () => {
    const page = await abrir();
    await page.setViewportSize({ width: 320, height: 640 });
    const topoDe = async (id) => (await page.locator('#' + id).boundingBox()).y;
    assert.ok(await topoDe('area-gestao') < await topoDe('relogio'), 'o menu das áreas vem antes do botão da data, no Tab e na tela');
  });

  test('com o espaçamento de texto da WCAG 1.4.12 em 320 px, nada é cortado nem rola para os lados', async () => {
    const page = await abrir();
    await page.setViewportSize({ width: 320, height: 640 });
    await page.addStyleTag({ content: ESPACAMENTO_DE_TEXTO });

    // O nome da empresa escolhida cabe inteiro na caixa de seleção.
    await page.getByLabel('Empresa', { exact: true }).selectOption('EMP-001');
    const sobra = await page.locator('#pedido-empresa').evaluate((caixa) => {
      const estilo = getComputedStyle(caixa);
      const medida = document.createElement('span');
      medida.textContent = caixa.selectedOptions[0].textContent;
      medida.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap;font:' + estilo.font +
        ';letter-spacing:' + estilo.letterSpacing + ';word-spacing:' + estilo.wordSpacing;
      document.body.appendChild(medida);
      const largura = medida.getBoundingClientRect().width;
      medida.remove();
      return caixa.clientWidth - parseFloat(estilo.paddingLeft) - parseFloat(estilo.paddingRight) - largura;
    });
    assert.ok(sobra >= 20, 'depois do texto sobram ' + Math.round(sobra) + ' px na caixa, e a seta ocupa uns 20');

    for (const rota of ['#/comercial', '#/riscos', '#/gestao']) {
      await irPara(page, rota);
      const largura = await page.evaluate(() => document.documentElement.scrollWidth);
      assert.ok(largura <= 320, rota + ' ficou com ' + largura + ' px de largura');
    }

    await page.getByRole('button', { name: 'Sobre os dados' }).click();
    const janela = await page.locator('#dialogo').evaluate((el) => ({ conteudo: el.scrollWidth, caixa: el.clientWidth }));
    assert.ok(janela.conteudo <= janela.caixa, '"Sobre os dados" ficou com ' + janela.conteudo + ' px de conteúdo em ' + janela.caixa + ' px');
  });

  // No modo de alto contraste do Windows o navegador troca as cores da página pelas do sistema.
  test('no alto contraste do sistema, o que está selecionado não se confunde com o que tem foco', async () => {
    const altoContraste = await navegador.newContext({ ...JANELA, forcedColors: 'active' });
    try {
      const page = await abrir('#/riscos', altoContraste);
      const estilo = (id, propriedade) => page.locator('#' + id).evaluate((el, p) => getComputedStyle(el)[p], propriedade);

      assert.equal(await estilo('filtro-MEUS', 'outlineStyle'), 'none', 'filtro ligado e sem foco não tem contorno de foco');
      assert.notEqual(await estilo('filtro-MEUS', 'borderTopColor'), await estilo('filtro-TODAS', 'borderTopColor'), 'o filtro ligado se distingue pela borda');
      // O pedido aberto perde o fundo aqui: ganha borda, e só ele.
      const fundoDe = (seletor) => page.locator(seletor).evaluate((el) => getComputedStyle(el).backgroundColor);
      assert.equal(await estilo('item-SOL-001', 'borderTopStyle'), 'solid', 'o pedido aberto tem borda');
      assert.equal(await estilo('item-SOL-002', 'borderTopStyle'), 'none', 'os outros pedidos da fila não têm');
      assert.notEqual(await estilo('area-riscos', 'borderBottomColor'), await fundoDe('.topo'), 'a área atual tem barra no menu');
      assert.equal(await estilo('area-gestao', 'borderBottomColor'), await fundoDe('.topo'), 'as outras áreas não têm');
      // Essa barra da cor do fundo não pode avançar sobre a linha que fecha o topo.
      const fimDe = (seletor) => page.locator(seletor).evaluate((el) => el.getBoundingClientRect().bottom);
      assert.ok(await fimDe('#area-gestao') <= await fimDe('.topo') - 1, 'o menu não cobre a linha de baixo do topo');

      await page.locator('#filtro-MEUS').focus();
      assert.equal(await estilo('filtro-MEUS', 'outlineStyle'), 'solid', 'com foco, o contorno aparece');
    } finally {
      await altoContraste.close();
    }
  });
});
