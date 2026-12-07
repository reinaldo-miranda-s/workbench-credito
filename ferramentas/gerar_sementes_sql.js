// Gera db/migrations/0002_dados_iniciais.up.sql a partir da mesma carga que a aplicação usa
// (js/carga.js, já tratada por prepararCarga: ids normalizados, linha repetida fora).
// Também cria as contas de demonstração, com a senha só em hash.
//
//   node ferramentas/gerar_sementes_sql.js
//
// O sal de cada conta sai do próprio e-mail, para o arquivo gerado ser sempre o mesmo
// (um teste confere). Em produção o sal é aleatório e as contas vêm do cadastro da empresa.

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const D = require('../js/dominio.js');

const RAIZ = path.join(__dirname, '..');
const ITERACOES = 210000;
const SENHA_DE_TESTE = process.env.SENHA_DE_TESTE || 'teste';

const CONTAS = [
  ['teste@teste.com.br', 'TODAS', null],
  ['comercial1@teste.com.br', 'COMERCIAL', 'COM-01'],
  ['comercial2@teste.com.br', 'COMERCIAL', 'COM-02'],
  ['riscos1@teste.com.br', 'RISCOS', 'RIS-01'],
  ['riscos2@teste.com.br', 'RISCOS', 'RIS-02'],
  ['gestao1@teste.com.br', 'GESTAO', 'GES-01'],
];

function hashDaSenha(email, senha) {
  const sal = crypto.createHash('sha256').update('workbench-credito:' + email).digest().subarray(0, 16);
  const hash = crypto.pbkdf2Sync(senha, sal, ITERACOES, 32, 'sha256');
  return `pbkdf2-sha256$${ITERACOES}$${sal.toString('base64')}$${hash.toString('base64')}`;
}

const q = (v) => (v === null || v === undefined || v === '' ? 'NULL' : "'" + String(v).replace(/'/g, "''") + "'");

function gerar() {
  const carga = D.prepararCarga(require('../js/carga.js'));
  const linhas = [];
  linhas.push('-- Gerado por ferramentas/gerar_sementes_sql.js. Não edite à mão.');
  linhas.push('-- Dados fictícios da planilha do case e as contas de demonstração (senha só em hash).');
  linhas.push('BEGIN;', '');

  linhas.push('INSERT INTO usuarios (email, senha_hash, area, perfil) VALUES');
  linhas.push(CONTAS.map(([email, area, perfil]) => `  (${q(email)}, ${q(hashDaSenha(email, SENHA_DE_TESTE))}, ${q(area)}, ${q(perfil)})`).join(',\n') + ';', '');

  linhas.push('INSERT INTO empresas (empresa_id, nome_fantasia, segmento) VALUES');
  linhas.push(carga.empresas.map((e) => `  (${q(e.empresa_id)}, ${q(e.nome_fantasia)}, ${q(e.segmento)})`).join(',\n') + ';', '');

  linhas.push('INSERT INTO solicitacoes (solicitacao_id, empresa_id, tipo, descricao, prioridade, data_abertura, prazo_desejado, comercial_id, origem) VALUES');
  linhas.push(carga.solicitacoes.map((s) => `  (${[s.solicitacao_id, s.empresa_id, s.tipo, s.descricao, s.prioridade, s.data_abertura, s.prazo_desejado, s.comercial_id].map(q).join(', ')}, 'CARGA')`).join(',\n') + ';', '');

  linhas.push('INSERT INTO eventos (evento_id, solicitacao_id, data_evento, etapa, motivo, situacao_evento, riscos_id, origem) VALUES');
  linhas.push(carga.eventos.map((e) => `  (${[e.evento_id, e.solicitacao_id, e.data_evento, e.etapa].map(q).join(', ')}, ${q(e.motivo) === 'NULL' ? "''" : q(e.motivo)}, ${q(e.situacao_evento)}, ${q(e.riscos_id) === 'NULL' ? "''" : q(e.riscos_id)}, 'CARGA')`).join(',\n') + ';', '');

  linhas.push('COMMIT;', '');
  return linhas.join('\n');
}

if (require.main === module) {
  fs.writeFileSync(path.join(RAIZ, 'db', 'migrations', '0002_dados_iniciais.up.sql'), gerar());
  console.log('db/migrations/0002_dados_iniciais.up.sql gerado.');
}

module.exports = { gerar, hashDaSenha };
