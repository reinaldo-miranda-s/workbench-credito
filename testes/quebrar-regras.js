// Os testes acusam quando uma regra do case é quebrada?
// Este script quebra uma regra por vez numa cópia temporária de js/dominio.js e
// roda testes/dominio.test.js contra a cópia. Cada quebra tem de deixar pelo
// menos um teste vermelho. Os arquivos do projeto não são alterados.
//
//   npm run test:quebras

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const RAIZ = path.join(__dirname, '..');
const DOMINIO = path.join('js', 'dominio.js');
const TESTE = path.join('testes', 'dominio.test.js');
const original = fs.readFileSync(path.join(RAIZ, DOMINIO), 'utf8');

// regra: o que o case (ou uma hipótese do README) diz.
// de -> para: o trecho de dominio.js e como ele fica com a regra quebrada.
const QUEBRAS = [
  {
    regra: "O tempo esperando o Comercial não conta no SLA",
    de: "const comRiscos = e.etapa === 'RECEBIDA' || e.etapa === 'EM_ANALISE';",
    para: "const comRiscos = e.etapa === 'RECEBIDA' || e.etapa === 'EM_ANALISE' || e.etapa === 'AGUARDANDO_DOCUMENTOS';",
  },
  {
    regra: "No SLA, 3 dias ainda está dentro da meta",
    de: "p.dias <= SLA_DIAS).length",
    para: "p.dias < SLA_DIAS).length",
  },
  {
    regra: "Repasse para outro analista não é resposta",
    de: "p.encerrou === 'resposta');",
    para: "!p.emAndamento);",
  },
  {
    regra: "Cada analista conta só as passagens dele no SLA",
    de: "p.analista === analista).map(",
    para: "p.analista !== null).map(",
  },
  {
    regra: "Cancelamento fecha a passagem na data do cancelamento",
    de: "fecharPassagem(soData(cancelouEm.data_evento), 'cancelamento')",
    para: "fecharPassagem(dataReferencia, null)",
  },
  {
    regra: 'Cancelar exige o motivo',
    de: "if (!motivo) return { erros: { motivo: 'Diga por que está cancelando",
    para: "if (false) return { erros: { motivo: 'Diga por que está cancelando",
  },
  {
    regra: 'Corrigir exige o motivo',
    de: "if (!motivo) erros.motivo = 'Diga o que está corrigindo",
    para: "if (false) erros.motivo = 'Diga o que está corrigindo",
  },
  {
    regra: 'Corrigir sem mudar nada é recusado',
    de: "&& !Object.keys(correcao).length) erros.correcao",
    para: "&& false) erros.correcao",
  },
  {
    regra: 'Só quem abriu o pedido corrige ou cancela',
    de: "if (atual.comercial_id !== comercial_id) return",
    para: "if (false) return",
  },
  {
    regra: 'Pedido concluído não se cancela nem se corrige',
    de: "if (!atual.aberta) return { erros: { solicitacao_id: 'Esta solicitação já foi concluída.",
    para: "if (false) return { erros: { solicitacao_id: 'Esta solicitação já foi concluída.",
  },
  {
    regra: 'Pedido cancelado não recebe mudança de etapa',
    de: "if (atual.cancelada) return { erros: { solicitacao_id: 'Esta solicitação foi cancelada pelo Comercial: não há etapa",
    para: "if (false) return { erros: { solicitacao_id: 'Esta solicitação foi cancelada pelo Comercial: não há etapa",
  },
  {
    regra: 'Pedido cancelado não recebe mensagem',
    de: "if (atual.cancelada) return { erros: { solicitacao_id: 'Esta solicitação foi cancelada pelo Comercial.' } };",
    para: "if (false) return { erros: { solicitacao_id: 'Esta solicitação foi cancelada pelo Comercial.' } };",
  },
  {
    regra: 'Pedido cancelado não conta como concluído para o analista',
    de: "concluidas: dele.filter((s) => s.etapa === 'CONCLUIDA').length,",
    para: "concluidas: dele.filter((s) => !s.aberta).length,",
  },
  {
    regra: 'Cancelada não é uma das quatro etapas contadas nos indicadores',
    de: "if (s.etapa in porEtapa) porEtapa[s.etapa]++;",
    para: "porEtapa[s.etapa] = (porEtapa[s.etapa] || 0) + 1;",
  },
  {
    regra: 'Correção e cancelamento não são mudança de etapa',
    de: "if (!e.aplicado || e.acao) continue;",
    para: "if (!e.aplicado) continue;",
  },
  {
    regra: 'Correção do Comercial não vira aviso para ele mesmo',
    de: "if (e.acao || !e.aplicado || (e.etapa",
    para: "if (!e.aplicado || (e.etapa",
  },
  {
    regra: 'Prazo só é conferido se foi o que mudou na correção',
    de: "if (prazo !== atual.prazo_desejado) {",
    para: "if (true) {",
  },
  {
    regra: 'Corrigir valor sem tê-lo no pedido da planilha não é obrigatório',
    de: "if (textoDoValor || typeof atual.valor === 'number') {",
    para: "if (true) {",
  },
  {
    regra: 'Concluir exige o resultado da análise',
    de: "if (!DECISOES.includes(dados.decisao)) erros.decisao",
    para: "if (false) erros.decisao",
  },
  {
    regra: 'Concluir exige o parecer escrito',
    de: "if (!motivo) erros.motivo = 'Escreva o parecer",
    para: "if (false) erros.motivo = 'Escreva o parecer",
  },
  {
    regra: 'Pedido aprovado não pode ser reaberto',
    de: "const DECISOES_REABRIVEIS = ['APROVADO_COM_RESSALVAS', 'NEGADO'];",
    para: "const DECISOES_REABRIVEIS = ['APROVADO', 'APROVADO_COM_RESSALVAS', 'NEGADO'];",
  },
  {
    regra: 'Aviso que veio da carga nasce lido',
    de: "lida: e.origem === 'carga' || jaLidas.includes(e.evento_id),",
    para: "lida: jaLidas.includes(e.evento_id),",
  },
  {
    regra: 'Pedido novo sem valor da operação não abre',
    de: "if (!String(texto == null ? '' : texto).trim()) return 'Informe o valor da operação.';",
    para: "if (false) return 'Informe o valor da operação.';",
  },
  {
    regra: 'Valor ilegível não abre o pedido',
    de: "if (valor === null) return 'Escreva o valor em números",
    para: "if (false) return 'Escreva o valor em números",
  },
  {
    regra: 'Valor acima de R$ 10 bilhões pede conferência',
    de: "if (valor > VALOR_MAXIMO) return",
    para: "if (false) return",
  },
  {
    regra: '"Sem garantia" não combina com outra garantia',
    de: "if (garantias.includes('SEM_GARANTIA') && garantias.length > 1)",
    para: "if (false)",
  },
  {
    regra: 'Pedido novo precisa de ao menos uma garantia ou "Sem garantia"',
    de: "if (!garantias.length) return",
    para: "if (false) return",
  },
  {
    regra: 'Prazo igual à referência não é atraso',
    de: 'solicitacao.prazo_desejado < dataReferencia',
    para: 'solicitacao.prazo_desejado <= dataReferencia',
  },
  {
    regra: 'Aberto é qualquer etapa diferente de Concluída',
    de: "const aberta = etapa !== 'CONCLUIDA' && !cancelamento;",
    para: 'const aberta = true;',
  },
  {
    regra: 'Evento cancelado não altera a etapa',
    de: "if (e.situacao_evento === 'CANCELADO') porque = 'CANCELADO';\n      else if (e.situacao_evento !== 'VIGENTE') porque = 'SITUACAO_DESCONHECIDA';",
    para: "if (false) porque = 'CANCELADO';\n      else if (false) porque = 'SITUACAO_DESCONHECIDA';",
  },
  {
    regra: 'Evento posterior à referência não altera a etapa',
    de: "else if (soData(e.data_evento) > dataReferencia) porque = 'POSTERIOR';",
    para: "else if (false) porque = 'POSTERIOR';",
  },
  {
    regra: 'Evento do próprio dia da referência vale',
    de: 'soData(e.data_evento) > dataReferencia',
    para: 'soData(e.data_evento) >= dataReferencia',
  },
  {
    regra: 'No empate de data vale o maior evento_id',
    de: 'comparar(a.data_evento, b.data_evento) || numeroDoId(a.evento_id) - numeroDoId(b.evento_id));',
    para: 'comparar(a.data_evento, b.data_evento));',
  },
  {
    regra: 'Identificadores são normalizados antes de relacionar as abas',
    de: "return String(valor == null ? '' : valor).replace(/\\s+/g, '').toUpperCase();",
    para: "return String(valor == null ? '' : valor);",
  },
  {
    regra: 'Linha repetida com o mesmo solicitacao_id não conta duas vezes',
    de: 'identica: JSON.stringify(primeira) === JSON.stringify(s),\n        });\n        continue;',
    para: 'identica: JSON.stringify(primeira) === JSON.stringify(s),\n        });',
  },
  {
    regra: 'Entrar em Aguardando documentos exige motivo',
    de: "dados.etapa === 'AGUARDANDO_DOCUMENTOS' && !motivo",
    para: "dados.etapa === 'AGUARDANDO_DOCUMENTOS' && false",
  },
  {
    regra: 'Pedido novo abre na data de referência',
    de: 'data_abertura: dataReferencia,',
    para: "data_abertura: '2026-01-01',",
  },
  {
    regra: 'Evento novo recebe a data de referência',
    de: 'data_evento: dataReferencia,',
    para: "data_evento: '2026-01-01',",
  },
  {
    regra: 'Vale a data: evento futuro da carga passa à frente de evento antigo da aplicação',
    de: "      .sort((a, b) => comparar(soData(a.data_evento), soData(b.data_evento)) ||\n        (a.origem === b.origem ? 0 : (a.origem === 'carga' ? -1 : 1)));",
    para: ';',
  },
  {
    regra: 'No mesmo dia, o evento da aplicação vem depois dos da carga',
    de: "(a.origem === b.origem ? 0 : (a.origem === 'carga' ? -1 : 1))",
    para: 'comparar(a.data_evento, b.data_evento)',
  },
  {
    regra: 'Pedido novo vai para o analista com menos pedidos com Riscos',
    de: '(a.comRiscos < menor.comRiscos ? a : menor)',
    para: '(a.comRiscos > menor.comRiscos ? a : menor)',
  },
  {
    regra: 'Pedido esperando o Comercial não pesa na distribuição',
    de: "comRiscos: dele.filter((s) => s.comQuem === 'RISCOS').length,",
    para: 'comRiscos: dele.filter((s) => s.aberta).length,',
  },
  {
    regra: 'Previsão conta só os pedidos na frente na fila do mesmo analista',
    de: 'const naFrente = posicao[s.responsavel] || 0;\n      posicao[s.responsavel] = naFrente + 1;',
    para: "const naFrente = posicao.todos || 0;\n      posicao.todos = naFrente + 1;",
  },
  {
    regra: 'Devolver para análise exige anexo',
    de: "else if (dados.devolver && !anexos.length) erros.anexos",
    para: 'else if (false) erros.anexos',
  },
  {
    regra: 'O documento do Comercial devolve o pedido para quem pediu',
    de: 'riscos_id: atual.responsavel, // volta para quem pediu',
    para: "riscos_id: 'RIS-01',",
  },
  {
    regra: 'Documento enviado na abertura passa pela mesma regra dos anexos',
    de: 'if (erroDosAnexos) erros.anexos = erroDosAnexos;',
    para: '',
  },
  {
    regra: 'Documento enviado na abertura entra na conversa do pedido novo',
    de: 'const mensagem = anexos.length ? novaMensagem(',
    para: 'const mensagem = false ? novaMensagem(',
  },
  {
    regra: 'Pedido novo passa pelas mesmas regras da carga (atraso inclusive)',
    de: 'const solicitacoes = carga.solicitacoes.concat(registros.solicitacoes);',
    para: 'const solicitacoes = carga.solicitacoes;',
  },
  {
    regra: 'Identificador novo vem do maior número já usado, não da quantidade',
    de: 'const maior = ids.reduce((m, id) => Math.max(m, numeroDoId(id)), 0);',
    para: 'const maior = ids.length;',
  },
  {
    regra: 'Número de evento descartado da carga não é reaproveitado',
    de: 'const idsDeEventos = (carga, registros) => carga.idsDeEventos.concat(',
    para: 'const idsDeEventos = (carga, registros) => carga.eventos.map((e) => e.evento_id).concat(',
  },
  {
    regra: 'Hipótese: na fila, a prioridade só desempata pedidos de mesmo prazo',
    de: 'comparar(a.prazo_desejado, b.prazo_desejado) || peso(a) - peso(b);',
    para: 'comparar(a.prazo_desejado, b.prazo_desejado);',
  },
];

// Cópia de trabalho só com o que o teste das regras usa.
const copia = fs.mkdtempSync(path.join(os.tmpdir(), 'workbench-quebras-'));
for (const arquivo of [DOMINIO, TESTE, path.join('js', 'carga.js')]) {
  fs.mkdirSync(path.dirname(path.join(copia, arquivo)), { recursive: true });
  fs.copyFileSync(path.join(RAIZ, arquivo), path.join(copia, arquivo));
}

// Roda a suíte na cópia e devolve quantos testes ficaram vermelhos.
function vermelhos() {
  const execucao = spawnSync(process.execPath, ['--test', TESTE], { cwd: copia, encoding: 'utf8' });
  const contagem = execucao.stdout.match(/^(?:ℹ|#) fail (\d+)/m);
  return contagem ? Number(contagem[1]) : (execucao.status === 0 ? 0 : 1);
}

let escaparam = 0;
try {
  if (vermelhos() !== 0) throw new Error('A suíte já falha sem quebra nenhuma. Rode "npm test" primeiro.');

  for (const { regra, de, para } of QUEBRAS) {
    if (!original.includes(de)) {
      console.log('NÃO ACHEI O TRECHO  ' + regra);
      escaparam++;
      continue;
    }
    fs.writeFileSync(path.join(copia, DOMINIO), original.replace(de, para));
    const quantos = vermelhos();
    if (quantos === 0) escaparam++;
    console.log(quantos
      ? 'acusou   ' + regra + '  (' + quantos + (quantos === 1 ? ' teste vermelho)' : ' testes vermelhos)')
      : 'ESCAPOU  ' + regra);
  }
} finally {
  fs.rmSync(copia, { recursive: true, force: true });
}

console.log(escaparam
  ? '\n' + escaparam + ' quebra(s) passaram sem nenhum teste acusar.'
  : '\nAs ' + QUEBRAS.length + ' quebras foram acusadas pelos testes.');
process.exit(escaparam ? 1 : 0);
