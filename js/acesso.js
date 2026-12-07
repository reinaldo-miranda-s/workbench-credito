'use strict';

// Login de demonstração. Não há servidor, então a conferência acontece no navegador:
// o e-mail e a senha digitados passam por PBKDF2 (SHA-256, 210.000 iterações, com sal)
// e o resultado é comparado com o hash guardado aqui. Nem o e-mail nem a senha ficam
// escritos no código. Isso não protege de quem abre o código do navegador e pula a tela:
// a autenticação de verdade é do backend (pasta backend/), com a senha conferida no servidor.
//
// A sessão vale para a aba (sessionStorage): fechou a aba, entra de novo. Por isso dá para
// ter o Comercial numa aba, Riscos em outra e a Gestão numa terceira, ao mesmo tempo: o que
// um grava aparece nos outros (o armazenamento é o mesmo e as abas se avisam).
//
// Cada conta tem uma área e um perfil. A conta sem área vê as três telas e escolhe o perfil
// (a demonstração do fluxo inteiro numa aba só).

var Acesso = (function () {
  const CHAVE_SESSAO = 'workbench-credito:sessao';
  const ITERACOES = 210000;
  const SAL = '2jz0aU6Ko8R9ZLuljtOW8Q==';
  // Só o hash de "e-mail + senha" de cada conta. A conta é achada pelo hash, então nem o
  // e-mail fica escrito aqui: depois de entrar, a tela mostra o que a pessoa digitou.
  const CONTAS = [
    { hash: 'eAwiCKETYCUGsjXCmrrdBFdNRjmGQ4W/UkN71hd+mac=', area: null, perfil: null },
    { hash: 'KZ5t5n91uPzDRPABfuDv6XYFlnbGBscqaVFBlz6Zzj8=', area: 'comercial', perfil: 'COM-01' },
    { hash: 'qUPWDaZxfPtKiVOazniZQeSuZs4XlSimeFWuad+YF1M=', area: 'comercial', perfil: 'COM-02' },
    { hash: 'Lj+1sd1qAxywk+JfwMq9xB1Ybvv+FijyxZImnFkFzZg=', area: 'riscos', perfil: 'RIS-01' },
    { hash: 'IhHdrOtcX4ApZCl39BkCvDbYEQnWFaC7Ml1R3l7Ojnk=', area: 'riscos', perfil: 'RIS-02' },
    { hash: 'tx+YoAK/9/mdNhZO8DlGeeBjoqSmaftmY7R4CGsJhUc=', area: 'gestao', perfil: 'GES-01' },
  ];

  const paraBytes = (base64) => Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const paraBase64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
  const normalizarEmail = (email) => String(email || '').trim().toLowerCase();

  async function derivar(email, senha) {
    const sutil = globalThis.crypto.subtle;
    const chave = await sutil.importKey('raw', new TextEncoder().encode(normalizarEmail(email) + '\n' + String(senha || '')),
      'PBKDF2', false, ['deriveBits']);
    const bits = await sutil.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: paraBytes(SAL), iterations: ITERACOES }, chave, 256);
    return paraBase64(bits);
  }

  // Devolve { erros } quando falta algo ou não confere, ou { sessao } quando entrou.
  // A mensagem de "não confere" é a mesma para e-mail e senha: não diz qual dos dois errou.
  async function entrar(email, senha) {
    const erros = {};
    if (!normalizarEmail(email)) erros.email = 'Informe o e-mail.';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizarEmail(email))) erros.email = 'Confira o e-mail: falta o @ ou o domínio.';
    if (!senha) erros.senha = 'Informe a senha.';
    if (Object.keys(erros).length) return { erros };
    const hash = await derivar(email, senha);
    const conta = CONTAS.find((c) => c.hash === hash);
    if (!conta) return { erros: { acesso: 'E-mail ou senha não conferem.' } };
    return { sessao: { email: normalizarEmail(email), area: conta.area, perfil: conta.perfil, desde: new Date().toISOString() } };
  }

  function lerSessao(armazem) {
    try {
      const sessao = JSON.parse(armazem.getItem(CHAVE_SESSAO));
      if (!sessao || typeof sessao.email !== 'string') return null;
      return { email: sessao.email, area: sessao.area || null, perfil: sessao.perfil || null, desde: sessao.desde };
    } catch (erro) {
      return null;
    }
  }

  function gravarSessao(armazem, sessao) {
    try {
      armazem.setItem(CHAVE_SESSAO, JSON.stringify(sessao));
    } catch (erro) {
      // Sem armazenamento: a sessão dura só até recarregar.
    }
  }

  function sair(armazem) {
    try {
      armazem.removeItem(CHAVE_SESSAO);
    } catch (erro) { /* nada a apagar */ }
  }

  return { CHAVE_SESSAO, entrar, derivar, lerSessao, gravarSessao, sair, normalizarEmail };
})();

if (typeof module !== 'undefined') module.exports = Acesso;
