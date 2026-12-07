// Persistência no navegador. Aqui o localStorage é trocado por um objeto com a
// mesma interface; o localStorage de verdade é exercitado em testes/interface.test.js.

const { describe, test } = require('node:test');
const assert = require('node:assert/strict');

const Armazenamento = require('../js/armazenamento.js');

class StorageFalso {
  constructor(inicial = {}) { this.dados = new Map(Object.entries(inicial)); }
  getItem(chave) { return this.dados.has(chave) ? this.dados.get(chave) : null; }
  setItem(chave, valor) { this.dados.set(chave, String(valor)); }
  removeItem(chave) { this.dados.delete(chave); }
}

class StorageBloqueado extends StorageFalso {
  setItem() { throw new Error('QuotaExceededError'); }
}

// Deixa gravar até "encher": a partir daí toda gravação falha.
class StorageQueEnche extends StorageFalso {
  setItem(chave, valor) {
    if (this.cheio) throw new Error('QuotaExceededError');
    super.setItem(chave, valor);
  }
}

const registros = {
  solicitacoes: [{
    solicitacao_id: 'SOL-013', empresa_id: 'EMP-001', tipo: 'REVISAO', descricao: 'Revisão do limite de capital de giro',
    prioridade: 'ALTA', data_abertura: '2026-12-01', prazo_desejado: '2026-12-05', comercial_id: 'COM-02',
  }],
  eventos: [{
    evento_id: 'EVT-016', solicitacao_id: 'SOL-013', data_evento: '2026-12-01', etapa: 'EM_ANALISE',
    motivo: '', situacao_evento: 'VIGENTE', riscos_id: 'RIS-01',
  }],
  mensagens: [{
    mensagem_id: 'MSG-001', solicitacao_id: 'SOL-013', data: '2026-12-01', autor: 'RIS-01', papel: 'RISCOS',
    texto: 'Balanço com erro na DRE', evento_id: '',
    anexos: [{ anexo_id: 'ANX-001', nome: 'erros.pdf', tipo: 'application/pdf', tamanho: 12 }],
  }],
};

describe('Armazenamento', () => {
  test('sem nada gravado começa vazio e sem aviso', () => {
    const a = Armazenamento.criar(new StorageFalso());
    assert.deepEqual(a.ler(), { solicitacoes: [], eventos: [], mensagens: [] });
    assert.equal(a.aviso(), null);
  });

  test('o que foi gravado volta igual depois de recarregar a página', () => {
    const storage = new StorageFalso();
    Armazenamento.criar(storage).gravar(registros);
    // "Recarregar" é começar de novo só com o que ficou no navegador.
    const depois = Armazenamento.criar(storage);
    assert.deepEqual(depois.ler(), registros);
    assert.equal(depois.aviso(), null);
  });

  test('correção e cancelamento gravados voltam iguais depois de recarregar', () => {
    const comAcoes = {
      ...registros,
      eventos: registros.eventos.concat([
        { ...registros.eventos[0], evento_id: 'EVT-017', acao: 'CORRECAO', comercial_id: 'COM-02', motivo: 'Valor errado',
          correcao: { valor: { de: 1, para: 2000000 }, garantias: { para: ['AVAL'] }, prazo_desejado: { de: '2026-12-05', para: '2026-12-20' } } },
        { ...registros.eventos[0], evento_id: 'EVT-018', acao: 'CANCELAMENTO', comercial_id: 'COM-02', motivo: 'Engano' },
      ]),
    };
    const storage = new StorageFalso();
    Armazenamento.criar(storage).gravar(comAcoes);
    const depois = Armazenamento.criar(storage);
    assert.deepEqual(depois.ler(), comAcoes);
    assert.equal(depois.aviso(), null);
  });

  test('conteúdo ilegível não derruba a aplicação: começa vazio, avisa e guarda o original à parte', () => {
    const storage = new StorageFalso({ [Armazenamento.CHAVE]: '{"solicitacoes": [' });
    const a = Armazenamento.criar(storage);
    assert.deepEqual(a.ler(), { solicitacoes: [], eventos: [], mensagens: [] });
    assert.equal(a.aviso(), 'DADOS_ILEGIVEIS');
    assert.equal(storage.getItem(Armazenamento.CHAVE + ':ilegivel'), '{"solicitacoes": [');
  });

  test('conteúdo em formato que a aplicação não conhece também é tratado como ilegível', () => {
    const outroFormato = JSON.stringify({ versao: 99, pedidos: [] });
    const a = Armazenamento.criar(new StorageFalso({ [Armazenamento.CHAVE]: outroFormato }));
    assert.deepEqual(a.ler(), { solicitacoes: [], eventos: [], mensagens: [] });
    assert.equal(a.aviso(), 'DADOS_ILEGIVEIS');
  });

  const malformados = [
    ['uma posição vazia na lista de pedidos', { versao: 1, solicitacoes: [null], eventos: [] }],
    ['um pedido sem prazo', { versao: 1, solicitacoes: [{ ...registros.solicitacoes[0], prazo_desejado: undefined }], eventos: [] }],
    ['um evento sem o pedido a que pertence', { versao: 1, solicitacoes: [], eventos: [{ ...registros.eventos[0], solicitacao_id: 13 }] }],
    ['um pedido com prazo que não é data', { versao: 1, solicitacoes: [{ ...registros.solicitacoes[0], prazo_desejado: 'zzz' }], eventos: [] }],
    ['um evento com data que não é data', { versao: 1, solicitacoes: [], eventos: [{ ...registros.eventos[0], data_evento: 'ontem' }] }],
    ['uma mensagem sem texto', { versao: 1, solicitacoes: [], eventos: [], mensagens: [{ ...registros.mensagens[0], texto: null }] }],
    ['um pedido com valor em texto', { versao: 1, solicitacoes: [{ ...registros.solicitacoes[0], valor: '1.000' }], eventos: [] }],
    ['um pedido com garantias fora de lista', { versao: 1, solicitacoes: [{ ...registros.solicitacoes[0], garantias: 'AVAL' }], eventos: [] }],
    ['um evento com resultado que não é texto', { versao: 1, solicitacoes: [], eventos: [{ ...registros.eventos[0], decisao: 3 }] }],
    ['um evento com ação desconhecida', { versao: 1, solicitacoes: [], eventos: [{ ...registros.eventos[0], acao: 'APAGAR' }] }],
    ['uma correção sem o que mudou', { versao: 1, solicitacoes: [], eventos: [{ ...registros.eventos[0], acao: 'CORRECAO' }] }],
    ['uma correção com valor em texto', { versao: 1, solicitacoes: [], eventos: [{ ...registros.eventos[0], acao: 'CORRECAO', correcao: { valor: { para: '1.000' } } }] }],
    ['uma correção com prazo que não é data', { versao: 1, solicitacoes: [], eventos: [{ ...registros.eventos[0], acao: 'CORRECAO', correcao: { prazo_desejado: { para: 'zzz' } } }] }],
    ['uma correção de campo que não se corrige', { versao: 1, solicitacoes: [], eventos: [{ ...registros.eventos[0], acao: 'CORRECAO', correcao: { empresa_id: { para: 'EMP-002' } } }] }],
    ['um cancelamento com correção junto', { versao: 1, solicitacoes: [], eventos: [{ ...registros.eventos[0], acao: 'CANCELAMENTO', correcao: { valor: { para: 1 } } }] }],
    ['uma mensagem com anexos fora de lista', { versao: 1, solicitacoes: [], eventos: [], mensagens: [{ ...registros.mensagens[0], anexos: 'x' }] }],
  ];

  test('o que foi gravado antes da conversa existir continua valendo, sem mensagens', () => {
    const antigo = { versao: 1, solicitacoes: registros.solicitacoes, eventos: registros.eventos };
    const a = Armazenamento.criar(new StorageFalso({ [Armazenamento.CHAVE]: JSON.stringify(antigo) }));
    assert.deepEqual(a.ler(), { solicitacoes: registros.solicitacoes, eventos: registros.eventos, mensagens: [] });
    assert.equal(a.aviso(), null);
  });
  for (const [caso, conteudo] of malformados) {
    test(`registro gravado com ${caso} é tratado como ilegível, em vez de entrar na conta`, () => {
      const a = Armazenamento.criar(new StorageFalso({ [Armazenamento.CHAVE]: JSON.stringify(conteudo) }));
      assert.deepEqual(a.ler(), { solicitacoes: [], eventos: [], mensagens: [] });
      assert.equal(a.aviso(), 'DADOS_ILEGIVEIS');
    });
  }

  test('se o navegador parar de gravar no meio do uso, o que foi registrado continua valendo em memória', () => {
    const storage = new StorageQueEnche();
    const a = Armazenamento.criar(storage);
    assert.equal(a.aviso(), null);
    storage.cheio = true;
    a.gravar(registros);
    assert.deepEqual(a.ler(), registros);
    assert.equal(a.aviso(), 'SEM_ARMAZENAMENTO');
  });

  test('navegador que não deixa gravar: segue em memória e avisa', () => {
    const a = Armazenamento.criar(new StorageBloqueado());
    a.gravar(registros);
    assert.deepEqual(a.ler(), registros);
    assert.equal(a.aviso(), 'SEM_ARMAZENAMENTO');
  });

  test('navegador sem armazenamento nenhum: segue em memória e avisa', () => {
    const a = Armazenamento.criar(null);
    a.gravar(registros);
    assert.deepEqual(a.ler(), registros);
    assert.equal(a.aviso(), 'SEM_ARMAZENAMENTO');
  });

  test('quem lê recebe uma cópia: alterar o resultado não muda o que está guardado', () => {
    const a = Armazenamento.criar(null);
    a.gravar(registros);
    a.ler().solicitacoes.push({ solicitacao_id: 'SOL-999' });
    assert.equal(a.ler().solicitacoes.length, 1);
  });

  test('limpar apaga os registros criados na aplicação', () => {
    const storage = new StorageFalso();
    const a = Armazenamento.criar(storage);
    a.gravar(registros);
    a.limpar();
    assert.deepEqual(a.ler(), { solicitacoes: [], eventos: [], mensagens: [] });
    assert.equal(storage.getItem(Armazenamento.CHAVE), null);
  });

  test('perfil e rascunho ficam guardados à parte e sobrevivem ao recarregar e ao limpar', () => {
    const storage = new StorageFalso();
    const a = Armazenamento.criar(storage);
    a.preferencias.gravar({ comercial: 'COM-03', rascunho: { descricao: 'Revisão do limite' } });
    a.limpar();
    assert.deepEqual(Armazenamento.criar(storage).preferencias.ler(), {
      comercial: 'COM-03', rascunho: { descricao: 'Revisão do limite' },
    });
  });

  test('o arquivo anexado fica guardado à parte e volta pelo identificador', () => {
    const storage = new StorageFalso();
    assert.equal(Armazenamento.criar(storage).anexos.gravar({ 'ANX-001': 'data:application/pdf;base64,AAA' }), true);
    assert.equal(Armazenamento.criar(storage).anexos.ler('ANX-001'), 'data:application/pdf;base64,AAA');
    assert.equal(Armazenamento.criar(storage).anexos.ler('ANX-404'), null);
  });

  test('sem espaço para o anexo, nada é gravado e quem chamou fica sabendo', () => {
    const storage = new StorageQueEnche();
    const a = Armazenamento.criar(storage);
    a.anexos.gravar({ 'ANX-001': 'um' });
    storage.cheio = true;
    assert.equal(a.anexos.gravar({ 'ANX-002': 'dois' }), false);
    assert.equal(a.anexos.ler('ANX-002'), null);
    assert.equal(a.anexos.ler('ANX-001'), 'um');
    // Faltar espaço para anexo não joga os registros para a memória.
    assert.equal(a.aviso(), null);
  });

  test('limpar apaga também os anexos', () => {
    const storage = new StorageFalso();
    const a = Armazenamento.criar(storage);
    a.anexos.gravar({ 'ANX-001': 'um' });
    a.limpar();
    assert.equal(a.anexos.ler('ANX-001'), null);
  });

  test('anexos ilegíveis voltam vazios em vez de quebrar', () => {
    const a = Armazenamento.criar(new StorageFalso({ [Armazenamento.CHAVE_ANEXOS]: '{' }));
    assert.equal(a.anexos.ler('ANX-001'), null);
    assert.equal(a.anexos.gravar({ 'ANX-002': 'dois' }), true);
  });

  test('preferências ilegíveis voltam vazias em vez de quebrar', () => {
    const a = Armazenamento.criar(new StorageFalso({ [Armazenamento.CHAVE_PREFERENCIAS]: 'não é json' }));
    assert.deepEqual(a.preferencias.ler(), {});
  });
});
