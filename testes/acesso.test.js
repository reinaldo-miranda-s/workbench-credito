// Login de demonstração: a senha só existe como hash, e a resposta não diz qual campo errou.
// Rodar: npm test

const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const Acesso = require('../js/acesso.js');

describe('Login', () => {
  test('o login de teste entra, e o e-mail vale com maiúsculas e espaços', async () => {
    const r = await Acesso.entrar('  Teste@Teste.com.br ', 'teste');
    assert.equal(r.erros, undefined);
    assert.equal(r.sessao.email, 'teste@teste.com.br');
  });

  test('senha errada e e-mail desconhecido dão a mesma mensagem', async () => {
    assert.deepEqual((await Acesso.entrar('teste@teste.com.br', 'Teste')).erros, { acesso: 'E-mail ou senha não conferem.' });
    assert.deepEqual((await Acesso.entrar('outro@teste.com.br', 'teste')).erros, { acesso: 'E-mail ou senha não conferem.' });
  });

  test('campos vazios ou e-mail sem domínio são recusados antes de conferir', async () => {
    assert.deepEqual((await Acesso.entrar('', '')).erros, { email: 'Informe o e-mail.', senha: 'Informe a senha.' });
    assert.deepEqual((await Acesso.entrar('teste', 'teste')).erros, { email: 'Confira o e-mail: falta o @ ou o domínio.' });
  });

  test('nem o e-mail nem a senha estão escritos no código', () => {
    const codigo = require('node:fs').readFileSync(require.resolve('../js/acesso.js'), 'utf8');
    assert.equal(codigo.includes('teste@teste'), false);
    assert.equal(/['"]teste['"]/.test(codigo), false);
  });

  test('a sessão é gravada, lida e apagada no armazenamento da aba', () => {
    const memoria = new Map();
    const armazem = { getItem: (k) => memoria.get(k) ?? null, setItem: (k, v) => memoria.set(k, v), removeItem: (k) => memoria.delete(k) };
    assert.equal(Acesso.lerSessao(armazem), null);
    Acesso.gravarSessao(armazem, { email: 'teste@teste.com.br', desde: '2026-12-07T10:00:00Z' });
    assert.equal(Acesso.lerSessao(armazem).email, 'teste@teste.com.br');
    Acesso.sair(armazem);
    assert.equal(Acesso.lerSessao(armazem), null);
    memoria.set(Acesso.CHAVE_SESSAO, '{quebrado');
    assert.equal(Acesso.lerSessao(armazem), null, 'sessão ilegível vale como não logado');
  });
});
