// Regras do case, testadas sem navegador.
// Os valores esperados foram calculados à mão a partir da planilha
// (a tabela está em docs/evidencias.md), não pelo código que está sendo testado.
// Rodar: npm test

const { describe, test } = require('node:test');
const assert = require('node:assert/strict');

const CARGA_BRUTA = require('../js/carga.js');
const D = require('../js/dominio.js');

const REF = '2026-12-01';
const carga = D.prepararCarga(CARGA_BRUTA);

const semRegistros = () => ({ solicitacoes: [], eventos: [] });
const situacao = (registros = semRegistros(), referencia = REF) =>
  D.situacaoDasSolicitacoes(carga, registros, referencia);
const pedido = (id, registros, referencia) =>
  situacao(registros, referencia).find((s) => s.solicitacao_id === id);
const indicadores = (registros, referencia) => D.calcularIndicadores(situacao(registros, referencia));
const contexto = (registros, referencia = REF) => ({ carga, registros, dataReferencia: referencia });

// Carga mínima para os casos que a planilha não traz (empate de data, pedido sem evento etc.).
function cargaDeTeste(solicitacoes, eventos = []) {
  return D.prepararCarga({
    data_referencia: REF,
    empresas: [{ linha: 2, empresa_id: 'EMP-001', nome_fantasia: 'Empresa Ficticia 01', segmento: 'Servicos' }],
    solicitacoes: solicitacoes.map((s, i) => ({
      linha: i + 2, empresa_id: 'EMP-001', tipo: 'Revisao', descricao: 'Pedido de teste', prioridade: 'Normal',
      data_abertura: '2026-11-23', prazo_desejado: '2026-12-10', comercial_id: 'COM-01', ...s,
    })),
    eventos: eventos.map((e, i) => ({
      linha: i + 2, motivo: '', situacao_evento: 'Vigente', riscos_id: 'RIS-01', ...e,
    })),
  });
}
const etapaEm = (cargaPreparada, id, referencia = REF) =>
  D.situacaoDasSolicitacoes(cargaPreparada, semRegistros(), referencia).find((s) => s.solicitacao_id === id).etapa;

const pedidoValido = {
  empresa_id: 'EMP-001', tipo: 'REVISAO', descricao: 'Revisão do limite de capital de giro',
  prioridade: 'ALTA', prazo_desejado: '2026-12-05', comercial_id: 'COM-02',
  valor: '1.500.000,00', garantias: ['AVAL', 'RECEBIVEIS_CARTAO'],
};

// Faz o papel do armazenamento: guarda o que as funções devolvem.
function abrir(registros, campos = pedidoValido, referencia = REF) {
  const resultado = D.abrirSolicitacao(campos, contexto(registros, referencia));
  if (resultado.solicitacao) registros.solicitacoes.push(resultado.solicitacao);
  return resultado;
}
function mudar(registros, dados, referencia = REF) {
  // Concluir exige resultado e parecer; os testes que só querem o pedido concluído usam estes.
  const parecer = dados.etapa === 'CONCLUIDA' ? { decisao: 'APROVADO', motivo: 'Análise concluída.' } : {};
  const resultado = D.registrarEtapa({ motivo: '', riscos_id: 'RIS-01', ...parecer, ...dados }, contexto(registros, referencia));
  if (resultado.evento) registros.eventos.push(resultado.evento);
  return resultado;
}

describe('Tratamento da carga', () => {
  test('a data de referência é a da aba Configuracao: 01/12/2026', () => {
    assert.equal(carga.dataReferencia, '2026-12-01');
  });

  test('linha repetida com o mesmo solicitacao_id não vira outro pedido: 14 linhas, 12 pedidos', () => {
    assert.equal(CARGA_BRUTA.solicitacoes.length, 14);
    assert.deepEqual(carga.solicitacoes.map((s) => s.solicitacao_id), [
      'SOL-001', 'SOL-002', 'SOL-003', 'SOL-004', 'SOL-005', 'SOL-006',
      'SOL-007', 'SOL-008', 'SOL-009', 'SOL-010', 'SOL-011', 'SOL-012',
    ]);
  });

  test('as linhas repetidas ficam anotadas no relatório de tratamento', () => {
    assert.deepEqual(carga.tratamentos.repetidas, [
      { solicitacao_id: 'SOL-002', linha: 14, identica: true },
      { solicitacao_id: 'SOL-008', linha: 15, identica: true },
    ]);
  });

  test('repetição com conteúdo diferente mantém a primeira linha e avisa que diverge', () => {
    const c = cargaDeTeste([
      { solicitacao_id: 'SOL-050', prazo_desejado: '2026-12-10' },
      { solicitacao_id: ' sol-050', prazo_desejado: '2026-12-20' },
    ]);
    assert.equal(c.solicitacoes.length, 1);
    assert.equal(c.solicitacoes[0].prazo_desejado, '2026-12-10');
    assert.deepEqual(c.tratamentos.repetidas, [{ solicitacao_id: 'SOL-050', linha: 3, identica: false }]);
  });

  test('empresa_id com espaços e minúsculas (" emp-003 ") encontra a empresa', () => {
    assert.equal(pedido('SOL-003').empresa.nome_fantasia, 'Empresa Ficticia 03');
  });

  test('evento com solicitacao_id " sol-004 " é ligado à SOL-004, que fica Concluída', () => {
    const sol004 = pedido('SOL-004');
    assert.equal(sol004.etapa, 'CONCLUIDA');
    assert.deepEqual(sol004.historico.map((e) => e.evento_id), ['EVT-004']);
  });

  test('as chaves corrigidas ficam anotadas com o valor original', () => {
    assert.deepEqual(carga.tratamentos.chavesNormalizadas, [
      { aba: 'Solicitacoes', linha: 4, campo: 'empresa_id', de: ' emp-003 ', para: 'EMP-003' },
      { aba: 'Eventos', linha: 5, campo: 'solicitacao_id', de: ' sol-004 ', para: 'SOL-004' },
    ]);
  });

  test('pedidos distintos da mesma empresa continuam separados', () => {
    const daEmpresa01 = situacao().filter((s) => s.empresa_id === 'EMP-001').map((s) => s.solicitacao_id);
    assert.deepEqual(daEmpresa01, ['SOL-001', 'SOL-007']);
  });

  test('evento de pedido que não existe é ignorado e anotado', () => {
    const c = cargaDeTeste(
      [{ solicitacao_id: 'SOL-050' }],
      [{ evento_id: 'EVT-900', solicitacao_id: 'SOL-999', data_evento: '2026-11-25T09:00', etapa: 'Concluida' }],
    );
    assert.equal(etapaEm(c, 'SOL-050'), 'RECEBIDA');
    assert.deepEqual(c.tratamentos.eventosSemPedido, [{ evento_id: 'EVT-900', linha: 2, solicitacao_id: 'SOL-999' }]);
  });

  test('pedido de empresa que não está no cadastro continua na lista e é anotado', () => {
    const c = cargaDeTeste([{ solicitacao_id: 'SOL-050', empresa_id: 'EMP-999' }]);
    assert.equal(D.situacaoDasSolicitacoes(c, semRegistros(), REF)[0].empresa, null);
    assert.deepEqual(c.tratamentos.solicitacoesSemEmpresa, [{ solicitacao_id: 'SOL-050', linha: 2, empresa_id: 'EMP-999' }]);
  });

  test('a carga preparada leva o nome do arquivo de origem, para a tela poder mostrar', () => {
    assert.equal(carga.origem, 'Case_Recrutamento_DATABASE.xlsx');
  });

  test('os perfis simulados são os que aparecem na base', () => {
    assert.deepEqual(carga.perfis, {
      comercial: ['COM-01', 'COM-02', 'COM-03'],
      riscos: ['RIS-01', 'RIS-02'],
    });
  });
});

describe('Etapa atual', () => {
  test('etapa de cada pedido da carga em 01/12/2026', () => {
    const etapas = Object.fromEntries(situacao().map((s) => [s.solicitacao_id, s.etapa]));
    assert.deepEqual(etapas, {
      'SOL-001': 'EM_ANALISE',
      'SOL-002': 'EM_ANALISE',
      'SOL-003': 'AGUARDANDO_DOCUMENTOS',
      'SOL-004': 'CONCLUIDA',
      'SOL-005': 'RECEBIDA',
      'SOL-006': 'EM_ANALISE',
      'SOL-007': 'AGUARDANDO_DOCUMENTOS',
      'SOL-008': 'CONCLUIDA',
      'SOL-009': 'RECEBIDA',
      'SOL-010': 'EM_ANALISE',
      'SOL-011': 'AGUARDANDO_DOCUMENTOS',
      'SOL-012': 'CONCLUIDA',
    });
  });

  test('evento cancelado não altera a etapa: SOL-002 segue Em análise', () => {
    const sol002 = pedido('SOL-002');
    const evt013 = sol002.historico.find((e) => e.evento_id === 'EVT-013');
    assert.equal(sol002.etapa, 'EM_ANALISE');
    assert.equal(evt013.aplicado, false);
    assert.equal(evt013.porque, 'CANCELADO');
  });

  test('evento posterior à referência não altera a etapa: SOL-005 segue Recebida', () => {
    const sol005 = pedido('SOL-005');
    const evt014 = sol005.historico.find((e) => e.evento_id === 'EVT-014');
    assert.equal(sol005.etapa, 'RECEBIDA');
    assert.equal(evt014.aplicado, false);
    assert.equal(evt014.porque, 'POSTERIOR');
  });

  test('o evento futuro passa a valer no dia dele (03/12), não antes', () => {
    assert.equal(pedido('SOL-005', semRegistros(), '2026-12-02').etapa, 'RECEBIDA');
    assert.equal(pedido('SOL-005', semRegistros(), '2026-12-03').etapa, 'CONCLUIDA');
  });

  test('sem evento válido a etapa é Recebida', () => {
    const c = cargaDeTeste(
      [{ solicitacao_id: 'SOL-050' }, { solicitacao_id: 'SOL-051' }],
      [{ evento_id: 'EVT-900', solicitacao_id: 'SOL-051', data_evento: '2026-11-25T09:00', etapa: 'Concluida', situacao_evento: 'Cancelado' }],
    );
    assert.equal(etapaEm(c, 'SOL-050'), 'RECEBIDA');
    assert.equal(etapaEm(c, 'SOL-051'), 'RECEBIDA');
  });

  test('empate na data: vale o maior evento_id, não a ordem das linhas', () => {
    const c = cargaDeTeste(
      [{ solicitacao_id: 'SOL-050' }],
      [
        { evento_id: 'EVT-021', solicitacao_id: 'SOL-050', data_evento: '2026-11-25T09:00', etapa: 'Em analise' },
        { evento_id: 'EVT-020', solicitacao_id: 'SOL-050', data_evento: '2026-11-25T09:00', etapa: 'Concluida' },
      ],
    );
    assert.equal(etapaEm(c, 'SOL-050'), 'EM_ANALISE');
  });

  test('o maior evento_id é pelo número: EVT-10 vence EVT-9', () => {
    const c = cargaDeTeste(
      [{ solicitacao_id: 'SOL-050' }],
      [
        { evento_id: 'EVT-10', solicitacao_id: 'SOL-050', data_evento: '2026-11-25T09:00', etapa: 'Em analise' },
        { evento_id: 'EVT-9', solicitacao_id: 'SOL-050', data_evento: '2026-11-25T09:00', etapa: 'Concluida' },
      ],
    );
    assert.equal(etapaEm(c, 'SOL-050'), 'EM_ANALISE');
  });

  test('no mesmo dia vale o horário mais tarde, mesmo com evento_id menor', () => {
    const c = cargaDeTeste(
      [{ solicitacao_id: 'SOL-050' }],
      [
        { evento_id: 'EVT-031', solicitacao_id: 'SOL-050', data_evento: '2026-11-25T09:00', etapa: 'Concluida' },
        { evento_id: 'EVT-030', solicitacao_id: 'SOL-050', data_evento: '2026-11-25T15:00', etapa: 'Em analise' },
      ],
    );
    assert.equal(etapaEm(c, 'SOL-050'), 'EM_ANALISE');
  });

  test('evento no próprio dia da referência vale, qualquer que seja a hora', () => {
    const c = cargaDeTeste(
      [{ solicitacao_id: 'SOL-050' }],
      [{ evento_id: 'EVT-900', solicitacao_id: 'SOL-050', data_evento: '2026-12-01T18:30', etapa: 'Em analise' }],
    );
    assert.equal(etapaEm(c, 'SOL-050'), 'EM_ANALISE');
  });

  test('evento com etapa fora da lista não é aplicado', () => {
    const c = cargaDeTeste(
      [{ solicitacao_id: 'SOL-050' }],
      [{ evento_id: 'EVT-900', solicitacao_id: 'SOL-050', data_evento: '2026-11-25T09:00', etapa: 'Aprovada' }],
    );
    const sol = D.situacaoDasSolicitacoes(c, semRegistros(), REF)[0];
    assert.equal(sol.etapa, 'RECEBIDA');
    assert.equal(sol.historico[0].porque, 'ETAPA_DESCONHECIDA');
  });
});

describe('Indicadores', () => {
  test('carga em 01/12/2026: 12 pedidos, 9 abertos, 3 aguardando documentos, 4 em atraso', () => {
    const i = indicadores();
    assert.deepEqual(
      { total: i.total, abertas: i.abertas, aguardandoDocumentos: i.aguardandoDocumentos, emAtraso: i.emAtraso },
      { total: 12, abertas: 9, aguardandoDocumentos: 3, emAtraso: 4 },
    );
  });

  test('contagem por etapa: 2 recebidas, 4 em análise, 3 aguardando documentos, 3 concluídas', () => {
    assert.deepEqual(indicadores().porEtapa, {
      RECEBIDA: 2, EM_ANALISE: 4, AGUARDANDO_DOCUMENTOS: 3, CONCLUIDA: 3,
    });
  });

  test('os atrasados são SOL-001, SOL-002, SOL-007 e SOL-009', () => {
    const atrasados = situacao().filter((s) => s.atrasada).map((s) => s.solicitacao_id);
    assert.deepEqual(atrasados, ['SOL-001', 'SOL-002', 'SOL-007', 'SOL-009']);
  });

  test('prazo igual à referência não é atraso; no dia seguinte passa a ser', () => {
    for (const id of ['SOL-003', 'SOL-010']) {
      assert.equal(pedido(id).atrasada, false, `${id} em 01/12`);
      assert.equal(pedido(id, semRegistros(), '2026-12-02').atrasada, true, `${id} em 02/12`);
    }
  });

  test('pedido concluído com prazo vencido não conta como atraso (SOL-008)', () => {
    const sol008 = pedido('SOL-008');
    assert.equal(sol008.prazo_desejado, '2026-11-29');
    assert.equal(sol008.atrasada, false);
  });

  test('prioridade não entra na conta do atraso', () => {
    const c = cargaDeTeste([
      { solicitacao_id: 'SOL-050', prioridade: 'Alta', prazo_desejado: '2026-12-01' },
      { solicitacao_id: 'SOL-051', prioridade: 'Normal', prazo_desejado: '2026-12-01' },
      { solicitacao_id: 'SOL-052', prioridade: 'Alta', prazo_desejado: '2026-11-30' },
      { solicitacao_id: 'SOL-053', prioridade: 'Normal', prazo_desejado: '2026-11-30' },
    ]);
    const atrasos = D.situacaoDasSolicitacoes(c, semRegistros(), REF).map((s) => s.atrasada);
    assert.deepEqual(atrasos, [false, false, true, true]);
  });

  test('dias de atraso contam do prazo até a referência', () => {
    assert.equal(pedido('SOL-007').diasDeAtraso, 3);
    assert.equal(pedido('SOL-001').diasDeAtraso, 2);
    assert.equal(pedido('SOL-003').diasDeAtraso, 0);
  });

  test('indicadores quando a data de referência avança', () => {
    const esperado = [
      ['2026-12-02', { abertas: 9, aguardandoDocumentos: 3, emAtraso: 6 }],
      ['2026-12-03', { abertas: 8, aguardandoDocumentos: 3, emAtraso: 7 }],
      ['2026-12-05', { abertas: 8, aguardandoDocumentos: 3, emAtraso: 8 }],
    ];
    for (const [referencia, numeros] of esperado) {
      const i = indicadores(semRegistros(), referencia);
      assert.deepEqual(
        { abertas: i.abertas, aguardandoDocumentos: i.aguardandoDocumentos, emAtraso: i.emAtraso },
        numeros,
        referencia,
      );
    }
  });

  test('dos 4 atrasados, 3 estão com Riscos e 1 espera o Comercial', () => {
    assert.deepEqual(indicadores().atrasoPorResponsavel, { RISCOS: 3, COMERCIAL: 1 });
  });

  test('tempo na etapa atual conta da entrada na etapa (ou da abertura) até a referência', () => {
    assert.deepEqual([pedido('SOL-007').desde, pedido('SOL-007').diasNaEtapa], ['2026-11-25', 6]);
    assert.deepEqual([pedido('SOL-001').desde, pedido('SOL-001').diasNaEtapa], ['2026-11-29', 2]);
    // SOL-009 está Recebida desde que abriu; o evento "Recebida" de 25/11 não reinicia a contagem.
    assert.deepEqual([pedido('SOL-009').desde, pedido('SOL-009').diasNaEtapa], ['2026-11-23', 8]);
  });

  test('pendência atual mostra o motivo, quem pediu e com quem está', () => {
    const sol007 = pedido('SOL-007');
    assert.deepEqual(sol007.pendencia, { motivo: 'Documento complementar', riscos_id: 'RIS-02', desde: '2026-11-25' });
    assert.equal(sol007.comQuem, 'COMERCIAL');
    assert.equal(pedido('SOL-001').pendencia, null);
    assert.equal(pedido('SOL-001').comQuem, 'RISCOS');
    assert.equal(pedido('SOL-004').comQuem, null);
  });

  test('fila: abertas por prazo, prioridade desempata, concluídas no fim', () => {
    assert.deepEqual(D.ordenarFila(situacao()).map((s) => s.solicitacao_id), [
      'SOL-007', 'SOL-001', 'SOL-009', 'SOL-002', 'SOL-003', 'SOL-010',
      'SOL-011', 'SOL-005', 'SOL-006', 'SOL-004', 'SOL-008', 'SOL-012',
    ]);
  });
});

describe('Novo pedido', () => {
  test('recebe o próximo identificador, a data de referência e começa em Recebida', () => {
    const registros = semRegistros();
    const { solicitacao } = abrir(registros);
    assert.deepEqual(solicitacao, {
      solicitacao_id: 'SOL-013', empresa_id: 'EMP-001', tipo: 'REVISAO',
      descricao: 'Revisão do limite de capital de giro', valor: 1500000, garantias: ['AVAL', 'RECEBIVEIS_CARTAO'], prioridade: 'ALTA',
      data_abertura: '2026-12-01', prazo_desejado: '2026-12-05', comercial_id: 'COM-02', riscos_id: 'RIS-02',
    });
    assert.equal(pedido('SOL-013', registros).etapa, 'RECEBIDA');
  });

  test('aparece nos indicadores na hora: 13 pedidos, 10 abertos', () => {
    const registros = semRegistros();
    abrir(registros);
    const i = indicadores(registros);
    assert.deepEqual([i.total, i.abertas, i.emAtraso], [13, 10, 4]);
  });

  test('dois pedidos seguidos não repetem identificador', () => {
    const registros = semRegistros();
    const ids = [abrir(registros), abrir(registros)].map((r) => r.solicitacao.solicitacao_id);
    assert.deepEqual(ids, ['SOL-013', 'SOL-014']);
  });

  test('pedido em branco é recusado e aponta cada campo que falta', () => {
    const registros = semRegistros();
    const resultado = abrir(registros, { comercial_id: 'COM-02' });
    assert.deepEqual(Object.keys(resultado.erros).sort(), ['descricao', 'empresa_id', 'garantias', 'prazo_desejado', 'prioridade', 'tipo', 'valor']);
    assert.equal(resultado.solicitacao, undefined);
    assert.equal(registros.solicitacoes.length, 0);
  });

  const invalidos = [
    ['empresa que não está no cadastro', { empresa_id: 'EMP-999' }, 'empresa_id'],
    ['tipo fora da lista', { tipo: 'EMPRESTIMO' }, 'tipo'],
    ['descrição só com espaços', { descricao: '     ' }, 'descricao'],
    ['prioridade fora da lista', { prioridade: 'URGENTE' }, 'prioridade'],
    ['prazo com data que não existe', { prazo_desejado: '2026-02-30' }, 'prazo_desejado'],
    ['sem perfil comercial', { comercial_id: '' }, 'comercial_id'],
  ];
  for (const [caso, alteracao, campo] of invalidos) {
    test(`recusa ${caso}`, () => {
      const resultado = abrir(semRegistros(), { ...pedidoValido, ...alteracao });
      assert.deepEqual(Object.keys(resultado.erros), [campo]);
    });
  }

  test('descrição curta é aceita: o case pede o campo preenchido, não um tamanho', () => {
    const { solicitacao } = abrir(semRegistros(), { ...pedidoValido, descricao: 'Giro' });
    assert.equal(solicitacao.descricao, 'Giro');
  });

  test('prazo que já passou é aceito e o pedido nasce em atraso: a regra vale para pedido novo', () => {
    const registros = semRegistros();
    const { solicitacao } = abrir(registros, { ...pedidoValido, prazo_desejado: '2026-11-30' });
    const novo = pedido(solicitacao.solicitacao_id, registros);
    assert.deepEqual([novo.atrasada, novo.diasDeAtraso], [true, 1]);
    assert.equal(indicadores(registros).emAtraso, 5);
  });

  test('prazo com ano digitado errado é recusado: aceita de um ano antes a cinco anos depois da abertura', () => {
    for (const prazo of ['1900-01-01', '0202-12-05', '2025-11-30', '2031-12-02']) {
      const r = abrir(semRegistros(), { ...pedidoValido, prazo_desejado: prazo });
      assert.equal(r.erros && r.erros.prazo_desejado, 'Confira o ano: o prazo vai de 01/12/2025 a 01/12/2031.', prazo);
    }
    for (const prazo of ['2025-12-01', '2031-12-01']) assert.ok(abrir(semRegistros(), { ...pedidoValido, prazo_desejado: prazo }).solicitacao, prazo);
  });

  test('o próximo identificador vem do maior número já usado, não da quantidade de registros', () => {
    // A numeração tem buracos, e o EVT-090 é de um pedido que não existe: é descartado, mas o número continua ocupado.
    const comBuracos = cargaDeTeste(
      [{ solicitacao_id: 'SOL-003' }, { solicitacao_id: 'SOL-020' }],
      [
        { evento_id: 'EVT-040', solicitacao_id: 'SOL-003', data_evento: '2026-11-25T09:00', etapa: 'Em analise' },
        { evento_id: 'EVT-090', solicitacao_id: 'SOL-999', data_evento: '2026-11-26T09:00', etapa: 'Concluida' },
      ],
    );
    const ctx = { carga: comBuracos, registros: semRegistros(), dataReferencia: REF };
    assert.equal(D.abrirSolicitacao(pedidoValido, ctx).solicitacao.solicitacao_id, 'SOL-021');
    assert.equal(D.registrarEtapa({ solicitacao_id: 'SOL-003', etapa: 'CONCLUIDA', decisao: 'APROVADO', motivo: 'Ok.', riscos_id: 'RIS-01' }, ctx).evento.evento_id, 'EVT-091');
  });

  test('prazo no próprio dia da abertura é aceito e não nasce atrasado', () => {
    const registros = semRegistros();
    const { solicitacao } = abrir(registros, { ...pedidoValido, prazo_desejado: '2026-12-01' });
    assert.equal(pedido(solicitacao.solicitacao_id, registros).atrasada, false);
  });

  test('pedido novo entra em atraso quando a referência passa do prazo', () => {
    const registros = semRegistros();
    abrir(registros, { ...pedidoValido, prazo_desejado: '2026-12-02' });
    assert.equal(pedido('SOL-013', registros, '2026-12-02').atrasada, false);
    assert.equal(pedido('SOL-013', registros, '2026-12-03').atrasada, true);
  });

  test('descrição é gravada sem espaços nas pontas', () => {
    const { solicitacao } = abrir(semRegistros(), { ...pedidoValido, descricao: '  Revisão do limite rotativo  ' });
    assert.equal(solicitacao.descricao, 'Revisão do limite rotativo');
  });
});

describe('Mudança de etapa', () => {
  test('gera evento com a data de referência e o perfil, e a etapa muda', () => {
    const registros = semRegistros();
    const { evento } = mudar(registros, { solicitacao_id: 'SOL-009', etapa: 'EM_ANALISE', riscos_id: 'RIS-02' });
    assert.deepEqual(evento, {
      evento_id: 'EVT-016', solicitacao_id: 'SOL-009', data_evento: '2026-12-01',
      etapa: 'EM_ANALISE', motivo: '', situacao_evento: 'VIGENTE', riscos_id: 'RIS-02',
    });
    const sol009 = pedido('SOL-009', registros);
    assert.equal(sol009.etapa, 'EM_ANALISE');
    assert.deepEqual(sol009.historico.map((e) => e.evento_id), ['EVT-009', 'EVT-016']);
  });

  for (const motivo of ['', '   ']) {
    test(`entrar em Aguardando documentos com motivo "${motivo}" é recusado`, () => {
      const registros = semRegistros();
      const resultado = mudar(registros, { solicitacao_id: 'SOL-001', etapa: 'AGUARDANDO_DOCUMENTOS', motivo });
      assert.deepEqual(Object.keys(resultado.erros), ['motivo']);
      assert.equal(registros.eventos.length, 0);
      assert.equal(pedido('SOL-001', registros).etapa, 'EM_ANALISE');
    });
  }

  test('com motivo, a pendência aparece e o indicador sobe para 4', () => {
    const registros = semRegistros();
    mudar(registros, { solicitacao_id: 'SOL-001', etapa: 'AGUARDANDO_DOCUMENTOS', motivo: ' Balanço de 2025 não enviado ', riscos_id: 'RIS-01' });
    const sol001 = pedido('SOL-001', registros);
    assert.equal(sol001.etapa, 'AGUARDANDO_DOCUMENTOS');
    assert.deepEqual(sol001.pendencia, { motivo: 'Balanço de 2025 não enviado', riscos_id: 'RIS-01', desde: '2026-12-01' });
    assert.equal(sol001.comQuem, 'COMERCIAL');
    assert.equal(indicadores(registros).aguardandoDocumentos, 4);
  });

  test('as outras etapas aceitam mudança sem motivo', () => {
    const registros = semRegistros();
    assert.ok(mudar(registros, { solicitacao_id: 'SOL-009', etapa: 'EM_ANALISE' }).evento);
    assert.ok(mudar(registros, { solicitacao_id: 'SOL-009', etapa: 'CONCLUIDA' }).evento);
    assert.ok(mudar(registros, { solicitacao_id: 'SOL-009', etapa: 'RECEBIDA' }).evento);
  });

  test('mudar para a etapa em que o pedido já está é recusado', () => {
    const resultado = mudar(semRegistros(), { solicitacao_id: 'SOL-001', etapa: 'EM_ANALISE' });
    assert.deepEqual(Object.keys(resultado.erros), ['etapa']);
  });

  test('etapa fora da lista é recusada', () => {
    const resultado = mudar(semRegistros(), { solicitacao_id: 'SOL-001', etapa: 'APROVADA' });
    assert.deepEqual(Object.keys(resultado.erros), ['etapa']);
  });

  test('pedido inexistente e mudança sem perfil são recusados', () => {
    assert.deepEqual(Object.keys(mudar(semRegistros(), { solicitacao_id: 'SOL-999', etapa: 'EM_ANALISE' }).erros), ['solicitacao_id']);
    assert.deepEqual(Object.keys(mudar(semRegistros(), { solicitacao_id: 'SOL-009', etapa: 'EM_ANALISE', riscos_id: '' }).erros), ['riscos_id']);
  });

  test('concluir tira o pedido dos abertos e do atraso', () => {
    const registros = semRegistros();
    mudar(registros, { solicitacao_id: 'SOL-001', etapa: 'CONCLUIDA' });
    const i = indicadores(registros);
    assert.deepEqual([i.abertas, i.emAtraso], [8, 3]);
  });

  test('pedido concluído pode ser reaberto e volta a contar', () => {
    const registros = semRegistros();
    mudar(registros, { solicitacao_id: 'SOL-008', etapa: 'EM_ANALISE' });
    const i = indicadores(registros);
    // SOL-008 tem prazo em 29/11: reaberta, volta como aberta e atrasada.
    assert.deepEqual([i.abertas, i.emAtraso], [10, 5]);
  });

  test('entre eventos novos vale a ordem de criação, mesmo todos com a mesma data', () => {
    const registros = semRegistros();
    mudar(registros, { solicitacao_id: 'SOL-009', etapa: 'EM_ANALISE' });
    mudar(registros, { solicitacao_id: 'SOL-009', etapa: 'AGUARDANDO_DOCUMENTOS', motivo: 'Faturamento dos últimos 12 meses' });
    mudar(registros, { solicitacao_id: 'SOL-009', etapa: 'EM_ANALISE' });
    const sol009 = pedido('SOL-009', registros);
    assert.equal(sol009.etapa, 'EM_ANALISE');
    assert.deepEqual(sol009.historico.map((e) => e.evento_id), ['EVT-009', 'EVT-016', 'EVT-017', 'EVT-018']);
  });

  test('vale a data: o EVT-014 (03/12) passa à frente do evento criado na aplicação em 01/12 quando chega o dia dele', () => {
    const registros = semRegistros();
    mudar(registros, { solicitacao_id: 'SOL-005', etapa: 'EM_ANALISE' });
    assert.equal(pedido('SOL-005', registros).etapa, 'EM_ANALISE');
    const em03 = pedido('SOL-005', registros, '2026-12-03');
    assert.equal(em03.etapa, 'CONCLUIDA');
    assert.deepEqual(em03.historico.map((e) => e.evento_id), ['EVT-005', 'EVT-016', 'EVT-014']);
  });

  test('no mesmo dia, o evento criado na aplicação vem depois dos da carga, qualquer que seja a hora deles', () => {
    const c = cargaDeTeste([{ solicitacao_id: 'SOL-001' }], [
      { evento_id: 'EVT-001', solicitacao_id: 'SOL-001', data_evento: '2026-12-01T18:00', etapa: 'Concluida' },
    ]);
    const registros = { solicitacoes: [], eventos: [] };
    const r = D.registrarEtapa({ solicitacao_id: 'SOL-001', etapa: 'EM_ANALISE', motivo: '', riscos_id: 'RIS-01' },
      { carga: c, registros, dataReferencia: REF });
    registros.eventos.push(r.evento);
    assert.equal(D.situacaoDasSolicitacoes(c, registros, REF)[0].etapa, 'EM_ANALISE');
  });

  test('pedido criado na aplicação também muda de etapa', () => {
    const registros = semRegistros();
    abrir(registros);
    mudar(registros, { solicitacao_id: 'SOL-013', etapa: 'AGUARDANDO_DOCUMENTOS', motivo: 'Contrato social atualizado' });
    assert.equal(pedido('SOL-013', registros).etapa, 'AGUARDANDO_DOCUMENTOS');
    assert.equal(indicadores(registros).aguardandoDocumentos, 4);
  });
});

describe('Datas', () => {
  test('diferença em dias corridos, sem depender de fuso', () => {
    assert.equal(D.diasEntre('2026-11-28', '2026-12-01'), 3);
    assert.equal(D.diasEntre('2026-12-01', '2026-12-01'), 0);
    assert.equal(D.diasEntre('2026-12-30', '2027-01-02'), 3);
    assert.equal(D.diasEntre('2026-12-03', '2026-12-01'), -2);
  });

  test('data aparece como dia/mês/ano, sem voltar um dia por causa do fuso', () => {
    assert.equal(D.formatarData('2026-12-01'), '01/12/2026');
    assert.equal(D.formatarData('2026-11-25T09:00'), '25/11/2026 09:00');
  });
});

// ---------- Responsável, previsão e conversa ----------
// Contas feitas à mão sobre a carga em 01/12/2026:
// - responsável é quem registrou o último evento que vale. RIS-01 tem SOL-001, SOL-002,
//   SOL-006 e SOL-010 com Riscos; RIS-02 tem SOL-005 e SOL-009 com Riscos e SOL-003,
//   SOL-007 e SOL-011 esperando o Comercial.
// - tempo médio: SOL-004, SOL-008 e SOL-012 abriram em 23/11 e concluíram em 25/11, 2 dias.

const ANALISTAS = ['RIS-01', 'RIS-02'];
const pdf = (nome = 'balanco-2025.pdf', tamanho = 20000) => ({ nome, tipo: 'application/pdf', tamanho });
function falar(registros, dados, referencia = REF) {
  const resultado = D.registrarMensagem({ texto: '', anexos: [], devolver: false, ...dados }, contexto(registros, referencia));
  if (resultado.mensagem) {
    registros.mensagens = (registros.mensagens || []).concat(resultado.mensagem);
    if (resultado.evento) registros.eventos.push(resultado.evento);
  }
  return resultado;
}

describe('Responsável por analista', () => {
  test('o responsável é quem registrou o último evento que vale', () => {
    const resp = Object.fromEntries(situacao().map((s) => [s.solicitacao_id, s.responsavel]));
    assert.deepEqual(resp, {
      'SOL-001': 'RIS-01', 'SOL-002': 'RIS-01', 'SOL-003': 'RIS-02', 'SOL-004': 'RIS-01',
      'SOL-005': 'RIS-02', 'SOL-006': 'RIS-01', 'SOL-007': 'RIS-02', 'SOL-008': 'RIS-01',
      'SOL-009': 'RIS-02', 'SOL-010': 'RIS-01', 'SOL-011': 'RIS-02', 'SOL-012': 'RIS-01',
    });
  });

  test('o pedido novo vai para o analista com menos pedidos com Riscos: RIS-02, que tem 2 contra 4', () => {
    assert.equal(D.distribuir(situacao(), ANALISTAS), 'RIS-02');
    const registros = semRegistros();
    const { solicitacao } = abrir(registros);
    assert.equal(solicitacao.riscos_id, 'RIS-02');
    assert.equal(pedido('SOL-013', registros).responsavel, 'RIS-02');
  });

  test('pedido esperando o Comercial não pesa na distribuição', () => {
    // RIS-02 tem 3 esperando o Comercial e ainda assim recebe.
    const ris02 = D.porAnalista(situacao(), ANALISTAS).find((a) => a.analista === 'RIS-02');
    assert.equal(ris02.esperandoComercial, 3);
    assert.equal(D.distribuir(situacao(), ANALISTAS), 'RIS-02');
  });

  test('a distribuição se equilibra: com 4 a 4, o empate vai para o primeiro da lista', () => {
    const registros = semRegistros();
    abrir(registros);
    abrir(registros);
    assert.equal(pedido('SOL-014', registros).responsavel, 'RIS-02');
    assert.equal(D.distribuir(situacao(registros), ANALISTAS), 'RIS-01');
  });

  test('quem registra uma mudança assume o pedido', () => {
    const registros = semRegistros();
    mudar(registros, { solicitacao_id: 'SOL-009', etapa: 'EM_ANALISE', riscos_id: 'RIS-01' });
    assert.equal(pedido('SOL-009', registros).responsavel, 'RIS-01');
  });

  test('visão por analista na Gestão', () => {
    assert.deepEqual(D.porAnalista(situacao(), ANALISTAS), [
      { analista: 'RIS-01', comRiscos: 4, esperandoComercial: 0, emAtraso: 2, concluidas: 3 },
      { analista: 'RIS-02', comRiscos: 2, esperandoComercial: 3, emAtraso: 2, concluidas: 0 },
    ]);
  });
});

describe('Previsão de resposta', () => {
  test('o tempo médio vem dos pedidos concluídos da base: 2 dias', () => {
    assert.equal(D.tempoMedio(situacao()), 2);
  });

  test('sem pedido concluído não há tempo médio, e a previsão fica em branco', () => {
    const lista = situacao().filter((s) => s.aberta);
    assert.equal(D.tempoMedio(lista), null);
    assert.deepEqual(D.previsoes(lista, REF), {});
    assert.equal(D.previsaoParaNovo(lista, ANALISTAS, REF, { prazo_desejado: '', prioridade: 'NORMAL' }), null);
  });

  test('cada pedido com Riscos espera os que estão na frente na fila do mesmo analista', () => {
    const p = D.previsoes(situacao(), REF);
    // RIS-01: SOL-001, SOL-002, SOL-010, SOL-006. RIS-02: SOL-009, SOL-005.
    assert.deepEqual(
      Object.fromEntries(Object.entries(p).map(([id, v]) => [id, [v.naFrente, v.dias, v.data]])),
      {
        'SOL-001': [0, 2, '2026-12-03'], 'SOL-002': [1, 4, '2026-12-05'],
        'SOL-010': [2, 6, '2026-12-07'], 'SOL-006': [3, 8, '2026-12-09'],
        'SOL-009': [0, 2, '2026-12-03'], 'SOL-005': [1, 4, '2026-12-05'],
      },
    );
  });

  test('pedido esperando o Comercial ou concluído não tem previsão', () => {
    const p = D.previsoes(situacao(), REF);
    for (const id of ['SOL-003', 'SOL-007', 'SOL-011', 'SOL-004']) assert.equal(p[id], undefined);
  });

  test('previsão do pedido novo: vai para RIS-02, atrás de 2, sai em 6 dias', () => {
    assert.deepEqual(
      D.previsaoParaNovo(situacao(), ANALISTAS, REF, { prazo_desejado: '2026-12-05', prioridade: 'ALTA' }),
      { analista: 'RIS-02', naFrente: 2, dias: 6, data: '2026-12-07' },
    );
  });

  test('prazo mais curto passa na frente e a previsão do pedido novo encurta', () => {
    assert.deepEqual(
      D.previsaoParaNovo(situacao(), ANALISTAS, REF, { prazo_desejado: '2026-12-01', prioridade: 'ALTA' }),
      { analista: 'RIS-02', naFrente: 1, dias: 4, data: '2026-12-05' },
    );
  });

  test('sem prazo informado, o pedido novo entra no fim da fila', () => {
    assert.equal(D.previsaoParaNovo(situacao(), ANALISTAS, REF, { prazo_desejado: '', prioridade: 'NORMAL' }).naFrente, 2);
  });
});

describe('Parecer ao concluir e reabertura', () => {
  const concluir = (registros, dados = {}) => mudar(registros, {
    solicitacao_id: 'SOL-001', etapa: 'CONCLUIDA', decisao: 'NEGADO', motivo: 'Endividamento acima do limite da política.', ...dados,
  });

  test('concluir exige o resultado: aprovado, aprovado com ressalvas ou negado', () => {
    assert.equal(concluir(semRegistros(), { decisao: '' }).erros.decisao, 'Escolha o resultado da análise.');
    assert.ok(concluir(semRegistros(), { decisao: 'TALVEZ' }).erros.decisao);
    for (const decisao of D.DECISOES) assert.ok(concluir(semRegistros(), { decisao }).evento, decisao);
  });

  test('concluir exige o parecer escrito, e outras etapas continuam sem exigir', () => {
    assert.equal(concluir(semRegistros(), { motivo: '' }).erros.motivo, 'Escreva o parecer: o que foi analisado e por que esse resultado.');
    assert.ok(mudar(semRegistros(), { solicitacao_id: 'SOL-001', etapa: 'RECEBIDA' }).evento);
  });

  test('o resultado fica no evento, o parecer vai para a conversa e a análise pode seguir anexada', () => {
    const registros = semRegistros();
    const r = concluir(registros, { anexos: [pdf('parecer-credito.pdf')] });
    assert.equal(r.evento.decisao, 'NEGADO');
    assert.equal(r.mensagem.evento_id, r.evento.evento_id);
    assert.equal(r.mensagem.texto, 'Endividamento acima do limite da política.');
    assert.equal(r.mensagem.anexos[0].nome, 'parecer-credito.pdf');
    const s = pedido('SOL-001', registros);
    assert.deepEqual([s.etapa, s.decisao, s.parecer], ['CONCLUIDA', 'NEGADO', 'Endividamento acima do limite da política.']);
  });

  test('decisão só vale em Concluída: nas outras etapas não é gravada', () => {
    const r = mudar(semRegistros(), { solicitacao_id: 'SOL-001', etapa: 'RECEBIDA', decisao: 'NEGADO' });
    assert.equal(r.evento.decisao, undefined);
  });

  test('os pedidos concluídos da planilha não têm resultado, e não podem ser reabertos', () => {
    const s = pedido('SOL-004', semRegistros());
    assert.deepEqual([s.etapa, s.decisao, s.reabrivel], ['CONCLUIDA', undefined, false]);
  });

  test('negado e aprovado com ressalvas podem ser reabertos; aprovado não', () => {
    for (const [decisao, pode] of [['NEGADO', true], ['APROVADO_COM_RESSALVAS', true], ['APROVADO', false]]) {
      const registros = semRegistros();
      concluir(registros, { decisao });
      assert.equal(pedido('SOL-001', registros).reabrivel, pode, decisao);
    }
  });

  test('o Comercial anexa documentos num pedido negado e ele volta para Em análise, com o mesmo analista', () => {
    const registros = semRegistros();
    concluir(registros);
    const r = falar(registros, { solicitacao_id: 'SOL-001', autor: 'COM-02', papel: 'COMERCIAL', anexos: [pdf('balanco-novo.pdf')], devolver: true });
    assert.equal(r.evento.etapa, 'EM_ANALISE');
    assert.equal(r.evento.riscos_id, 'RIS-01');
    assert.match(r.evento.motivo, /^Pedido reaberto pelo Comercial: balanco-novo\.pdf/);
    const s = pedido('SOL-001', registros);
    assert.deepEqual([s.etapa, s.decisao, s.reabrivel, s.aberta], ['EM_ANALISE', undefined, false, true]);
  });

  test('pedido aprovado, ou concluído sem resultado, não pode ser reaberto', () => {
    const aprovado = semRegistros();
    concluir(aprovado, { decisao: 'APROVADO' });
    assert.ok(falar(aprovado, { solicitacao_id: 'SOL-001', autor: 'COM-02', papel: 'COMERCIAL', anexos: [pdf()], devolver: true }).erros.solicitacao_id);
    assert.ok(falar(semRegistros(), { solicitacao_id: 'SOL-004', autor: 'COM-02', papel: 'COMERCIAL', anexos: [pdf()], devolver: true }).erros.solicitacao_id);
  });

  test('reabrir exige o documento novo, como devolver depois de uma pendência', () => {
    const registros = semRegistros();
    concluir(registros);
    const r = falar(registros, { solicitacao_id: 'SOL-001', autor: 'COM-02', papel: 'COMERCIAL', texto: 'Mandei por e-mail', devolver: true });
    assert.match(r.erros.anexos, /Anexe o documento/);
  });
});

describe('SLA de resposta dos analistas', () => {
  const ev = (n, dia, etapa, riscos, motivo = '') => ({
    evento_id: 'EVT-9' + n, solicitacao_id: 'SOL-050', data_evento: dia + 'T09:00', etapa, riscos_id: riscos, motivo,
  });
  const sla = (c, referencia = REF) => D.slaPorAnalista(D.situacaoDasSolicitacoes(c, semRegistros(), referencia), ['RIS-01', 'RIS-02']);
  const de = (lista, analista) => lista.find((a) => a.analista === analista);

  // Pedido aberto em 23/11. Com RIS-01 de 23/11 a 27/11 (4 dias). De 27/11 a 30/11 está com o
  // Comercial (3 dias que não contam). Volta em 30/11 para RIS-02, e em 01/12 tem 1 dia com ele.
  const c = cargaDeTeste([{ solicitacao_id: 'SOL-050' }], [
    ev(1, '2026-11-23', 'Recebida', 'RIS-01'),
    ev(2, '2026-11-25', 'Em analise', 'RIS-01'),
    ev(3, '2026-11-27', 'Aguardando documentos', 'RIS-01', 'Balancete'),
    ev(4, '2026-11-30', 'Em analise', 'RIS-02'),
  ]);

  test('Recebida e Em análise seguidas contam como uma passagem só, do primeiro ao último dia', () => {
    const passagens = D.situacaoDasSolicitacoes(c, semRegistros(), REF)[0].passagens;
    assert.deepEqual(passagens.map((p) => [p.analista, p.inicio, p.fim, p.dias, p.emAndamento]), [
      ['RIS-01', '2026-11-23', '2026-11-27', 4, false],
      ['RIS-02', '2026-11-30', null, 1, true],
    ]);
  });

  test('o tempo esperando o Comercial não entra para nenhum analista', () => {
    const lista = sla(c);
    assert.equal(de(lista, 'RIS-01').tempoMedio, 4);
    assert.equal(de(lista, 'RIS-02').tempoMedio, null);
    assert.equal(de(lista, 'RIS-02').maisAntigo.dias, 1);
  });

  test('cada analista tem o seu: respondidas, dentro do prazo e em andamento', () => {
    const lista = sla(c);
    assert.deepEqual(
      [de(lista, 'RIS-01').respondidas, de(lista, 'RIS-01').dentroDoSla, de(lista, 'RIS-01').emAndamento],
      [1, 0, 0],
    );
    assert.deepEqual(
      [de(lista, 'RIS-02').respondidas, de(lista, 'RIS-02').emAndamento, de(lista, 'RIS-02').estouradas],
      [0, 1, 0],
    );
  });

  test('passagem em andamento que passou de 3 dias conta como estourada', () => {
    const lista = sla(c, '2026-12-05'); // RIS-02 está com o pedido desde 30/11: 5 dias
    assert.equal(de(lista, 'RIS-02').maisAntigo.dias, 5);
    assert.equal(de(lista, 'RIS-02').estouradas, 1);
  });

  test('concluir fecha a passagem no dia da conclusão e o tempo depois não conta', () => {
    const concluido = cargaDeTeste([{ solicitacao_id: 'SOL-050' }], [
      ev(1, '2026-11-23', 'Recebida', 'RIS-01'),
      ev(2, '2026-11-25', 'Concluida', 'RIS-01'),
    ]);
    const lista = sla(concluido);
    assert.equal(de(lista, 'RIS-01').tempoMedio, 2);
    assert.equal(de(lista, 'RIS-01').dentroDoSla, 1);
    assert.equal(de(lista, 'RIS-01').emAndamento, 0);
  });

  test('o limite do SLA é de 3 dias e 3 dias ainda está dentro', () => {
    assert.equal(D.SLA_DIAS, 3);
    const tres = cargaDeTeste([{ solicitacao_id: 'SOL-050' }], [
      ev(1, '2026-11-23', 'Recebida', 'RIS-01'),
      ev(2, '2026-11-26', 'Concluida', 'RIS-01'),
    ]);
    assert.equal(de(sla(tres), 'RIS-01').dentroDoSla, 1);
  });

  test('pedido cancelado fecha a passagem na data do cancelamento', () => {
    const registros = semRegistros();
    abrir(registros);
    const aberto = D.situacaoDasSolicitacoes(carga, registros, REF).find((s) => s.solicitacao_id === 'SOL-013');
    registros.eventos.push(D.cancelarSolicitacao(
      { solicitacao_id: 'SOL-013', comercial_id: 'COM-02', motivo: 'Aberto errado' }, contexto(registros, '2026-12-03'),
    ).evento);
    const depois = D.situacaoDasSolicitacoes(carga, registros, '2026-12-08').find((s) => s.solicitacao_id === 'SOL-013');
    assert.equal(aberto.passagens[0].emAndamento, true);
    assert.deepEqual([depois.passagens[0].dias, depois.passagens[0].emAndamento], [2, false]);
  });

  test('repasse para outro analista não é resposta: quem recebeu começa do zero', () => {
    const repassado = cargaDeTeste([{ solicitacao_id: 'SOL-050' }], [
      ev(1, '2026-11-23', 'Recebida', 'RIS-01'),
      ev(2, '2026-11-27', 'Em analise', 'RIS-02'),
    ]);
    const lista = sla(repassado);
    assert.equal(de(lista, 'RIS-01').respondidas, 0);
    assert.equal(de(lista, 'RIS-02').maisAntigo.dias, 4);
  });

  test('na carga da planilha, o SLA sai da conta feita à mão', () => {
    // Respondidas (saíram da mão de Riscos): SOL-003, 004, 007, 008, 011 e 012, todas em 25/11,
    // dois dias depois da abertura, cada uma com o analista que registrou o evento. As seis
    // abertas e com Riscos (001, 002, 005, 006, 009, 010) estão em andamento; SOL-001 foi repassada.
    const lista = D.slaPorAnalista(situacao(), carga.perfis.riscos);
    assert.equal(lista.reduce((total, a) => total + a.respondidas, 0), 6);
    assert.equal(lista.reduce((total, a) => total + a.emAndamento, 0), 6);
    for (const a of lista) if (a.respondidas) assert.equal(a.tempoMedio, 2);
  });
});

describe('Correção e cancelamento do pedido', () => {
  const aberto = () => {
    const registros = semRegistros();
    return { registros, id: abrir(registros).solicitacao.solicitacao_id };
  };
  const guardar = (registros, r) => {
    if (r.evento) registros.eventos.push(r.evento);
    return r;
  };
  const corrigir = (registros, id, dados = {}) => guardar(registros, D.corrigirSolicitacao({
    solicitacao_id: id, comercial_id: 'COM-02', valor: '2.000.000,00', garantias: ['AVAL', 'RECEBIVEIS_CARTAO'],
    descricao: pedidoValido.descricao, prioridade: 'ALTA', prazo_desejado: '2026-12-05', motivo: 'Valor digitado errado.', ...dados,
  }, contexto(registros)));
  const cancelar = (registros, id, dados = {}) => guardar(registros, D.cancelarSolicitacao({
    solicitacao_id: id, comercial_id: 'COM-02', motivo: 'Aberto por engano.', ...dados,
  }, contexto(registros)));

  test('corrigir vira evento com o "de" e o "para" de cada campo que mudou, e só desses', () => {
    const { registros, id } = aberto();
    const r = corrigir(registros, id, { prazo_desejado: '2026-12-20', prioridade: 'NORMAL' });
    assert.equal(r.evento.acao, 'CORRECAO');
    assert.equal(r.evento.motivo, 'Valor digitado errado.');
    assert.equal(r.evento.comercial_id, 'COM-02');
    assert.deepEqual(r.evento.correcao, {
      valor: { de: 1500000, para: 2000000 },
      prioridade: { de: 'ALTA', para: 'NORMAL' },
      prazo_desejado: { de: '2026-12-05', para: '2026-12-20' },
    });
  });

  test('o pedido passa a dizer o que foi corrigido; etapa, analista e histórico seguem os mesmos', () => {
    const { registros, id } = aberto();
    const antes = pedido(id, registros);
    corrigir(registros, id, { garantias: ['IMOVEL'], descricao: 'Capital de giro, 12 meses' });
    const s = pedido(id, registros);
    assert.deepEqual([s.valor, s.garantias, s.descricao], [2000000, ['IMOVEL'], 'Capital de giro, 12 meses']);
    assert.deepEqual([s.etapa, s.responsavel, s.comQuem, s.correcoes], [antes.etapa, antes.responsavel, antes.comQuem, 1]);
    assert.equal(s.historico.length, antes.historico.length + 1);
    assert.equal(s.historico.at(-1).aplicado, true);
  });

  test('duas correções valem na ordem em que foram registradas', () => {
    const { registros, id } = aberto();
    corrigir(registros, id, { valor: '2.000.000,00' });
    corrigir(registros, id, { valor: '2.500.000,00' });
    assert.deepEqual([pedido(id, registros).valor, pedido(id, registros).correcoes], [2500000, 2]);
  });

  test('corrigir o prazo muda o atraso na hora, e a correção não vira pendência nem aviso', () => {
    const { registros, id } = aberto();
    mudar(registros, { solicitacao_id: id, etapa: 'AGUARDANDO_DOCUMENTOS', motivo: 'Falta o balanço' });
    corrigir(registros, id, { prazo_desejado: '2026-11-25' });
    const s = pedido(id, registros);
    assert.equal(s.atrasada, true);
    assert.equal(s.diasDeAtraso, 6);
    assert.equal(s.pendencia.motivo, 'Falta o balanço');
    const avisos = D.notificacoesDoComercial(situacao(registros), 'COM-02', []);
    assert.equal(avisos.filter((a) => a.solicitacao_id === id).length, 1);
  });

  test('corrigir exige o motivo, e recusa o que não mudou nada', () => {
    const { registros, id } = aberto();
    assert.equal(corrigir(registros, id, { motivo: '  ' }).erros.motivo, 'Diga o que está corrigindo e por quê. Riscos lê esse texto.');
    const igual = corrigir(registros, id, { valor: '1.500.000,00' });
    assert.equal(igual.erros.correcao, 'Nada foi alterado. Mude ao menos um campo.');
    assert.equal(registros.eventos.length, 0);
  });

  test('corrigir confere cada campo com a mesma regra de abrir o pedido', () => {
    const { registros, id } = aberto();
    const r = corrigir(registros, id, { valor: 'abc', garantias: [], descricao: ' ', prioridade: 'URGENTE', prazo_desejado: '0202-01-01' });
    assert.deepEqual(Object.keys(r.erros).sort(), ['descricao', 'garantias', 'prazo_desejado', 'prioridade', 'valor']);
    assert.equal(corrigir(registros, id, { valor: '20.000.000.000,00' }).erros.valor, 'Confira o valor: passa de R$ 10 bilhões.');
    assert.equal(registros.eventos.length, 0);
  });

  test('pedido da planilha, sem valor nem garantia, corrige outro campo sem ser obrigado a preenchê-los', () => {
    const registros = semRegistros();
    const daCarga = situacao(registros).find((s) => s.aberta && s.valor === undefined && s.prazo_desejado >= '2026-12-01');
    const r = guardar(registros, D.corrigirSolicitacao({
      solicitacao_id: daCarga.solicitacao_id, comercial_id: daCarga.comercial_id, valor: '', garantias: [],
      descricao: daCarga.descricao, prioridade: daCarga.prioridade, prazo_desejado: '2026-12-30', motivo: 'Cliente pediu mais prazo',
    }, contexto(registros)));
    assert.deepEqual(Object.keys(r.evento.correcao), ['prazo_desejado']);
    assert.equal(pedido(daCarga.solicitacao_id, registros).prazo_desejado, '2026-12-30');
  });

  test('prazo antigo, fora da faixa de um pedido novo, não impede corrigir outro campo', () => {
    const antiga = cargaDeTeste([{ solicitacao_id: 'SOL-001', prazo_desejado: '2024-01-01' }]);
    const dados = {
      solicitacao_id: 'SOL-001', comercial_id: 'COM-01', valor: '', garantias: [], descricao: 'Pedido de teste',
      prioridade: 'ALTA', prazo_desejado: '2024-01-01', motivo: 'Prioridade errada',
    };
    const r = D.corrigirSolicitacao(dados, { carga: antiga, registros: semRegistros(), dataReferencia: REF });
    assert.deepEqual(r.evento.correcao, { prioridade: { de: 'NORMAL', para: 'ALTA' } });
    const trocando = D.corrigirSolicitacao({ ...dados, prazo_desejado: '2023-01-01' }, { carga: antiga, registros: semRegistros(), dataReferencia: REF });
    assert.ok(trocando.erros.prazo_desejado);
  });

  test('só o Comercial que abriu o pedido corrige ou cancela', () => {
    const { registros, id } = aberto();
    assert.equal(corrigir(registros, id, { comercial_id: 'COM-01' }).erros.solicitacao_id, 'Só quem abriu a solicitação pode corrigi-la ou cancelá-la.');
    assert.equal(cancelar(registros, id, { comercial_id: 'COM-01' }).erros.solicitacao_id, 'Só quem abriu a solicitação pode corrigi-la ou cancelá-la.');
    assert.equal(corrigir(registros, 'SOL-999').erros.solicitacao_id, 'Solicitação não encontrada.');
    assert.equal(registros.eventos.length, 0);
  });

  test('cancelar exige o motivo e tira o pedido da fila sem apagá-lo', () => {
    const { registros, id } = aberto();
    assert.equal(cancelar(registros, id, { motivo: '' }).erros.motivo, 'Diga por que está cancelando. Riscos e a Gestão leem esse texto.');
    const antes = indicadores(registros);
    const r = cancelar(registros, id);
    assert.equal(r.evento.acao, 'CANCELAMENTO');
    const s = pedido(id, registros);
    assert.deepEqual([s.etapa, s.aberta, s.cancelada, s.comQuem, s.atrasada], ['CANCELADA', false, true, null, false]);
    assert.deepEqual(s.cancelamento, { motivo: 'Aberto por engano.', comercial_id: 'COM-02', data: REF });
    assert.equal(s.historico.at(-1).acao, 'CANCELAMENTO');
    const depois = indicadores(registros);
    assert.equal(depois.abertas, antes.abertas - 1);
    assert.equal(depois.total, antes.total);
    assert.equal(Object.values(depois.porEtapa).reduce((a, b) => a + b, 0), antes.total - 1);
    assert.equal('CANCELADA' in depois.porEtapa, false);
  });

  test('pedido cancelado não conta como concluído, nem entra na previsão ou na carga do analista', () => {
    const { registros, id } = aberto();
    const antes = D.porAnalista(situacao(registros), carga.perfis.riscos);
    const mediaAntes = D.tempoMedio(situacao(registros));
    cancelar(registros, id);
    const lista = situacao(registros);
    assert.equal(D.tempoMedio(lista), mediaAntes);
    assert.equal(D.previsoes(lista, REF)[id], undefined);
    const dele = D.porAnalista(lista, carga.perfis.riscos);
    assert.deepEqual(dele.map((a) => a.concluidas), antes.map((a) => a.concluidas));
    assert.equal(dele.reduce((n, a) => n + a.comRiscos, 0), antes.reduce((n, a) => n + a.comRiscos, 0) - 1);
  });

  test('depois de cancelado, nada mais se registra no pedido', () => {
    const { registros, id } = aberto();
    cancelar(registros, id);
    assert.equal(mudar(registros, { solicitacao_id: id, etapa: 'EM_ANALISE' }).erros.solicitacao_id,
      'Esta solicitação foi cancelada pelo Comercial: não há etapa para mudar.');
    const conversa = D.registrarMensagem({ solicitacao_id: id, texto: 'oi', papel: 'COMERCIAL', autor: 'COM-02' }, contexto(registros));
    assert.equal(conversa.erros.solicitacao_id, 'Esta solicitação foi cancelada pelo Comercial.');
    assert.equal(corrigir(registros, id).erros.solicitacao_id, 'Esta solicitação já foi cancelada.');
    assert.equal(cancelar(registros, id).erros.solicitacao_id, 'Esta solicitação já foi cancelada.');
  });

  test('pedido concluído não se corrige nem se cancela: reabre pela conversa', () => {
    const { registros, id } = aberto();
    mudar(registros, { solicitacao_id: id, etapa: 'CONCLUIDA' });
    const msg = 'Esta solicitação já foi concluída. Para nova análise, envie documentos pela conversa.';
    assert.equal(corrigir(registros, id).erros.solicitacao_id, msg);
    assert.equal(cancelar(registros, id).erros.solicitacao_id, msg);
  });

  test('correção não mexe em "desde": a contagem de dias na etapa segue a etapa', () => {
    const { registros, id } = aberto();
    const antes = pedido(id, registros).desde;
    corrigir(registros, id, { valor: '3.000.000,00' });
    assert.equal(pedido(id, registros).desde, antes);
  });
});

describe('Notificações do Comercial', () => {
  const lista = (registros) => D.situacaoDasSolicitacoes(carga, registros, REF);
  const doComercial = (registros, id = 'COM-02', lidas = []) => D.notificacoesDoComercial(lista(registros), id, lidas);

  test('só aparecem avisos dos pedidos do próprio perfil', () => {
    const registros = semRegistros();
    mudar(registros, { solicitacao_id: 'SOL-001', etapa: 'AGUARDANDO_DOCUMENTOS', motivo: 'Falta o balanço' });
    assert.ok(doComercial(registros, 'COM-02').some((n) => n.id === 'EVT-091' || n.solicitacao_id === 'SOL-001'));
    assert.ok(doComercial(registros, 'COM-03').every((n) => n.solicitacao_id !== 'SOL-001'));
  });

  test('pendência e conclusão viram avisos, e o que o próprio Comercial fez não', () => {
    const registros = semRegistros();
    const pend = mudar(registros, { solicitacao_id: 'SOL-001', etapa: 'AGUARDANDO_DOCUMENTOS', motivo: 'Falta o balanço' });
    const conc = mudar(registros, { solicitacao_id: 'SOL-010', etapa: 'CONCLUIDA', decisao: 'NEGADO', motivo: 'Fora da política' });
    falar(registros, { solicitacao_id: 'SOL-007', autor: 'COM-02', papel: 'COMERCIAL', anexos: [pdf()], devolver: true });
    const avisos = doComercial(registros);
    const p = avisos.find((n) => n.id === pend.evento.evento_id);
    const c = avisos.find((n) => n.id === conc.evento.evento_id);
    assert.deepEqual([p.tipo, p.texto, p.autor], ['PENDENCIA', 'Falta o balanço', 'RIS-01']);
    assert.deepEqual([c.tipo, c.decisao, c.texto], ['CONCLUSAO', 'NEGADO', 'Fora da política']);
    assert.ok(!avisos.some((n) => n.texto.startsWith('Documentos enviados pelo Comercial')), 'o próprio Comercial não se avisa');
  });

  test('mensagem de Riscos é aviso; a de Comercial não, e a que acompanha uma pendência não repete', () => {
    const registros = semRegistros();
    const m = falar(registros, { solicitacao_id: 'SOL-001', autor: 'RIS-01', papel: 'RISCOS', texto: 'Pode mandar até sexta?' });
    falar(registros, { solicitacao_id: 'SOL-001', autor: 'COM-02', papel: 'COMERCIAL', texto: 'Mando amanhã' });
    const avisos = doComercial(registros).filter((n) => n.tipo === 'MENSAGEM');
    assert.deepEqual(avisos.map((n) => n.id), [m.mensagem.mensagem_id]);
  });

  test('o que veio da carga já nasce lido; o criado na aplicação nasce não lido até ser marcado', () => {
    const registros = semRegistros();
    assert.ok(doComercial(registros).every((n) => n.lida), 'carga toda lida');
    const r = mudar(registros, { solicitacao_id: 'SOL-001', etapa: 'AGUARDANDO_DOCUMENTOS', motivo: 'Falta o balanço' });
    assert.equal(doComercial(registros).find((n) => n.id === r.evento.evento_id).lida, false);
    assert.equal(doComercial(registros, 'COM-02', [r.evento.evento_id]).find((n) => n.id === r.evento.evento_id).lida, true);
  });

  test('os mais recentes vêm primeiro', () => {
    const registros = semRegistros();
    mudar(registros, { solicitacao_id: 'SOL-001', etapa: 'AGUARDANDO_DOCUMENTOS', motivo: 'a' });
    mudar(registros, { solicitacao_id: 'SOL-010', etapa: 'CONCLUIDA', decisao: 'APROVADO', motivo: 'b' });
    const datas = doComercial(registros).map((n) => n.data);
    assert.deepEqual(datas, datas.slice().sort().reverse());
  });
});

describe('Conversa e anexos', () => {
  test('Riscos escreve na conversa e a mensagem aparece no pedido', () => {
    const registros = semRegistros();
    const { mensagem } = falar(registros, { solicitacao_id: 'SOL-001', autor: 'RIS-01', papel: 'RISCOS', texto: ' Conferindo o balanço ' });
    assert.deepEqual(mensagem, {
      mensagem_id: 'MSG-001', solicitacao_id: 'SOL-001', data: '2026-12-01', autor: 'RIS-01', papel: 'RISCOS',
      texto: 'Conferindo o balanço', anexos: [], evento_id: '',
    });
    assert.deepEqual(pedido('SOL-001', registros).mensagens.map((m) => m.mensagem_id), ['MSG-001']);
  });

  test('mensagem vazia e sem anexo é recusada', () => {
    const r = falar(semRegistros(), { solicitacao_id: 'SOL-001', autor: 'RIS-01', papel: 'RISCOS', texto: '  ' });
    assert.deepEqual(Object.keys(r.erros), ['texto']);
  });

  test('anexo acima de 1 MB ou fora de PDF, PNG e JPG é recusado', () => {
    const grande = falar(semRegistros(), { solicitacao_id: 'SOL-001', autor: 'RIS-01', papel: 'RISCOS', anexos: [pdf('a.pdf', 1024 * 1024 + 1)] });
    assert.match(grande.erros.anexos, /a\.pdf passa de 1 MB/);
    const tipo = falar(semRegistros(), { solicitacao_id: 'SOL-001', autor: 'RIS-01', papel: 'RISCOS', anexos: [{ nome: 'a.exe', tipo: 'application/x-msdownload', tamanho: 10 }] });
    assert.match(tipo.erros.anexos, /PDF, PNG ou JPG/);
    assert.ok(falar(semRegistros(), { solicitacao_id: 'SOL-001', autor: 'RIS-01', papel: 'RISCOS', anexos: [pdf('a.pdf', 1024 * 1024)] }).mensagem);
  });

  test('cada anexo ganha um identificador próprio, que não se repete entre mensagens', () => {
    const registros = semRegistros();
    falar(registros, { solicitacao_id: 'SOL-001', autor: 'RIS-01', papel: 'RISCOS', anexos: [pdf('a.pdf'), pdf('b.pdf')] });
    const { mensagem } = falar(registros, { solicitacao_id: 'SOL-002', autor: 'RIS-01', papel: 'RISCOS', anexos: [pdf('c.pdf')] });
    assert.deepEqual(registros.mensagens.flatMap((m) => m.anexos.map((a) => a.anexo_id)), ['ANX-001', 'ANX-002', 'ANX-003']);
    assert.equal(mensagem.mensagem_id, 'MSG-002');
  });

  test('a pendência com anexo de Riscos vira mensagem ligada ao evento', () => {
    const registros = semRegistros();
    const r = D.registrarEtapa(
      { solicitacao_id: 'SOL-001', etapa: 'AGUARDANDO_DOCUMENTOS', motivo: 'Balanço com erro na DRE', riscos_id: 'RIS-01', anexos: [pdf('erros-dre.pdf')] },
      contexto(registros),
    );
    assert.equal(r.mensagem.evento_id, r.evento.evento_id);
    assert.equal(r.mensagem.texto, 'Balanço com erro na DRE');
    registros.eventos.push(r.evento);
    registros.mensagens = [r.mensagem];
    assert.deepEqual(pedido('SOL-001', registros).pendencia.anexos.map((a) => a.nome), ['erros-dre.pdf']);
  });

  test('a pendência sem anexo também entra na conversa, e mudança para outra etapa não', () => {
    const registros = semRegistros();
    const comMotivo = D.registrarEtapa({ solicitacao_id: 'SOL-001', etapa: 'AGUARDANDO_DOCUMENTOS', motivo: 'Falta o balanço', riscos_id: 'RIS-01' }, contexto(registros));
    assert.equal(comMotivo.mensagem.texto, 'Falta o balanço');
    const outra = D.registrarEtapa({ solicitacao_id: 'SOL-009', etapa: 'EM_ANALISE', motivo: '', riscos_id: 'RIS-02' }, contexto(registros));
    assert.equal(outra.mensagem, undefined);
  });

  test('anexo inválido na pendência também é recusado', () => {
    const r = D.registrarEtapa(
      { solicitacao_id: 'SOL-001', etapa: 'AGUARDANDO_DOCUMENTOS', motivo: 'x', riscos_id: 'RIS-01', anexos: [pdf('g.pdf', 2 * 1024 * 1024)] },
      contexto(semRegistros()),
    );
    assert.ok(r.erros.anexos);
  });

  test('o Comercial envia os documentos e o pedido volta sozinho para Em análise, com o mesmo analista', () => {
    const registros = semRegistros();
    const r = falar(registros, { solicitacao_id: 'SOL-007', autor: 'COM-02', papel: 'COMERCIAL', texto: 'Segue o balanço', anexos: [pdf()], devolver: true });
    assert.deepEqual(r.evento, {
      evento_id: 'EVT-016', solicitacao_id: 'SOL-007', data_evento: '2026-12-01', etapa: 'EM_ANALISE',
      motivo: 'Documentos enviados pelo Comercial: balanco-2025.pdf', situacao_evento: 'VIGENTE',
      riscos_id: 'RIS-02', comercial_id: 'COM-02',
    });
    assert.equal(r.mensagem.evento_id, 'EVT-016');
    const sol007 = pedido('SOL-007', registros);
    assert.equal(sol007.etapa, 'EM_ANALISE');
    assert.equal(sol007.responsavel, 'RIS-02');
    assert.equal(indicadores(registros).aguardandoDocumentos, 2);
  });

  test('devolver para análise exige ao menos um anexo', () => {
    const r = falar(semRegistros(), { solicitacao_id: 'SOL-007', autor: 'COM-02', papel: 'COMERCIAL', texto: 'Já mandei por e-mail', devolver: true });
    assert.deepEqual(Object.keys(r.erros), ['anexos']);
  });

  test('só pedido aguardando documentos pode ser devolvido, e só pelo Comercial', () => {
    const fora = falar(semRegistros(), { solicitacao_id: 'SOL-001', autor: 'COM-02', papel: 'COMERCIAL', anexos: [pdf()], devolver: true });
    assert.match(fora.erros.solicitacao_id, /não está aguardando documentos/);
    const riscos = falar(semRegistros(), { solicitacao_id: 'SOL-007', autor: 'RIS-02', papel: 'RISCOS', anexos: [pdf()], devolver: true });
    assert.ok(riscos.erros.solicitacao_id);
  });

  test('o Comercial pode só perguntar, sem devolver: o pedido continua parado com ele', () => {
    const registros = semRegistros();
    const r = falar(registros, { solicitacao_id: 'SOL-007', autor: 'COM-02', papel: 'COMERCIAL', texto: 'Vale o balancete de outubro?' });
    assert.equal(r.evento, undefined);
    assert.equal(pedido('SOL-007', registros).etapa, 'AGUARDANDO_DOCUMENTOS');
  });

  test('mensagem posterior à data de referência ainda não aparece', () => {
    const registros = semRegistros();
    falar(registros, { solicitacao_id: 'SOL-001', autor: 'RIS-01', papel: 'RISCOS', texto: 'oi' });
    assert.equal(pedido('SOL-001', registros).mensagens.length, 1);
    registros.mensagens[0].data = '2026-12-05';
    assert.equal(pedido('SOL-001', registros).mensagens.length, 0);
  });

  test('pedido inexistente é recusado', () => {
    const r = falar(semRegistros(), { solicitacao_id: 'SOL-999', autor: 'RIS-01', papel: 'RISCOS', texto: 'oi' });
    assert.ok(r.erros.solicitacao_id);
  });
});

describe('Valor da operação e garantia proposta', () => {
  test('o valor aceita o jeito brasileiro de escrever dinheiro', () => {
    assert.equal(D.lerValor('1.500.000,00'), 1500000);
    assert.equal(D.lerValor('R$ 250.000'), 250000);
    assert.equal(D.lerValor('250000'), 250000);
    assert.equal(D.lerValor('99,9'), 99.9);
    assert.equal(D.lerValor(' 1.234,56 '), 1234.56);
  });

  test('valor que não é número de dinheiro não é lido', () => {
    for (const texto of ['', 'abc', '1,2,3', '1.50,00', '-500', '0', '0,00', '12a']) {
      assert.equal(D.lerValor(texto), null, JSON.stringify(texto));
    }
  });

  test('o valor aparece formatado em reais', () => {
    assert.equal(D.formatarValor(1500000).replace(/\s/g, ' '), 'R$ 1.500.000,00');
    assert.equal(D.formatarValor(undefined), 'Não informado');
  });

  test('o pedido novo guarda o valor como número e as garantias como códigos', () => {
    const r = abrir(semRegistros());
    assert.equal(r.solicitacao.valor, 1500000);
    assert.deepEqual(r.solicitacao.garantias, ['AVAL', 'RECEBIVEIS_CARTAO']);
  });

  test('sem valor, ou com valor ilegível, o pedido não abre', () => {
    assert.equal(abrir(semRegistros(), { ...pedidoValido, valor: '' }).erros.valor, 'Informe o valor da operação.');
    assert.equal(abrir(semRegistros(), { ...pedidoValido, valor: 'um milhão' }).erros.valor, 'Escreva o valor em números, como 1.500.000,00.');
  });

  test('valor acima de R$ 10 bilhões pede conferência, porque é quase sempre zero a mais', () => {
    assert.match(abrir(semRegistros(), { ...pedidoValido, valor: '15.000.000.000' }).erros.valor, /^Confira o valor/);
    assert.ok(abrir(semRegistros(), { ...pedidoValido, valor: '10.000.000.000' }).solicitacao);
  });

  test('é preciso escolher ao menos uma garantia, ou dizer que não há', () => {
    assert.equal(abrir(semRegistros(), { ...pedidoValido, garantias: [] }).erros.garantias, 'Escolha a garantia proposta, ou "Sem garantia".');
    assert.deepEqual(abrir(semRegistros(), { ...pedidoValido, garantias: ['SEM_GARANTIA'] }).solicitacao.garantias, ['SEM_GARANTIA']);
  });

  test('"Sem garantia" não combina com outra garantia', () => {
    assert.equal(abrir(semRegistros(), { ...pedidoValido, garantias: ['SEM_GARANTIA', 'IMOVEL'] }).erros.garantias,
      '"Sem garantia" não combina com outra garantia.');
  });

  test('garantia fora da lista é recusada, e repetida conta uma vez só', () => {
    assert.ok(abrir(semRegistros(), { ...pedidoValido, garantias: ['OURO'] }).erros.garantias);
    assert.deepEqual(abrir(semRegistros(), { ...pedidoValido, garantias: ['IMOVEL', 'IMOVEL'] }).solicitacao.garantias, ['IMOVEL']);
  });

  test('os pedidos da carga não têm valor nem garantia, e continuam valendo', () => {
    const lista = D.situacaoDasSolicitacoes(carga, semRegistros(), REF);
    assert.ok(lista.every((s) => s.valor === undefined && s.garantias === undefined));
  });
});

describe('Documentos na abertura', () => {
  const balanco = { nome: 'balanco-2025.pdf', tipo: 'application/pdf', tamanho: 1000 };

  test('cada tipo tem a sua lista de documentos, agrupada pelos 5 Cs e na ordem deles', () => {
    for (const tipo of D.TIPOS) {
      const grupos = D.DOCUMENTOS_POR_TIPO[tipo];
      assert.ok(grupos.length >= 3, tipo);
      const ordem = grupos.map((g) => D.CINCO_CS.indexOf(g.c));
      assert.ok(ordem.every((n, i) => n >= 0 && (i === 0 || n > ordem[i - 1])), tipo + ': Cs conhecidos, sem repetir, em ordem');
      assert.ok(grupos.every((g) => g.itens.length > 0), tipo);
    }
  });

  test('todo tipo pede a autorização de consulta ao SCR, sem a qual Riscos não vê o endividamento', () => {
    for (const tipo of D.TIPOS) {
      const carater = D.DOCUMENTOS_POR_TIPO[tipo].find((g) => g.c === 'CARATER');
      assert.ok(carater && carater.itens.includes('Autorização de consulta ao SCR'), tipo);
    }
  });

  test('os motivos frequentes de pendência seguem os mesmos 5 Cs', () => {
    assert.deepEqual(D.MOTIVOS_FREQUENTES.map((g) => g.c), D.CINCO_CS);
    assert.ok(D.MOTIVOS_FREQUENTES.find((g) => g.c === 'CARATER').itens.includes('Autorização de consulta ao SCR'));
  });

  test('os documentos enviados na abertura entram na conversa do pedido novo, em nome de quem abriu', () => {
    const r = abrir(semRegistros(), { ...pedidoValido, anexos: [balanco] });
    assert.equal(r.mensagem.solicitacao_id, r.solicitacao.solicitacao_id);
    assert.deepEqual([r.mensagem.papel, r.mensagem.autor, r.mensagem.data, r.mensagem.texto],
      ['COMERCIAL', 'COM-02', REF, 'Documentos enviados na abertura.']);
    assert.equal(r.mensagem.anexos[0].nome, 'balanco-2025.pdf');
  });

  test('sem documento o pedido abre do mesmo jeito, e nada entra na conversa', () => {
    const r = abrir(semRegistros());
    assert.ok(r.solicitacao);
    assert.equal(r.mensagem, undefined);
  });

  test('documento fora de PDF, PNG ou JPG é recusado junto com os outros erros', () => {
    const r = abrir(semRegistros(), { ...pedidoValido, descricao: '', anexos: [{ nome: 'planilha.xlsx', tipo: 'application/vnd.ms-excel', tamanho: 10 }] });
    assert.equal(r.erros.anexos, 'planilha.xlsx não foi aceito. Envie PDF, PNG ou JPG.');
    assert.ok(r.erros.descricao);
  });
});
