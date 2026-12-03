// A carga que a aplicação usa (js/carga.js) é mesmo a planilha do case?
// Dois testes respondem: a planilha em dados/ é a mesma que gerou a carga, e o
// arquivo js/carga.js é exatamente o que o conversor gera a partir dela.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const RAIZ = path.join(__dirname, '..');
const CARGA_BRUTA = require('../js/carga.js');

// O conversor é em Python. Sem Python na máquina, o segundo teste é pulado e diz por quê.
const python = ['python', 'python3', 'py'].find((comando) => spawnSync(comando, ['--version']).status === 0);

test('a planilha em dados/ é exatamente a que gerou a carga', () => {
  const planilha = fs.readFileSync(path.join(RAIZ, 'dados', CARGA_BRUTA.origem));
  assert.equal(crypto.createHash('sha256').update(planilha).digest('hex'), CARGA_BRUTA.sha256_origem);
});

test('js/carga.js é exatamente o que o conversor gera a partir da planilha', { skip: python ? false : 'Python não encontrado' }, () => {
  const conferencia = spawnSync(python, ['-I', path.join('ferramentas', 'converter_base.py'), '--conferir'], { cwd: RAIZ, encoding: 'utf8' });
  assert.equal(conferencia.status, 0, conferencia.stderr || conferencia.stdout);
});
