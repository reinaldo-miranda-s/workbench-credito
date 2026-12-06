'use strict';

// Regras do case, sem tela e sem armazenamento: entram dados, saem dados.
// É o único lugar que decide etapa, atraso e indicadores, por isso as três
// telas mostram sempre a mesma conta. Testes em testes/dominio.test.js.

var Dominio = (function () {
  const ETAPAS = ['RECEBIDA', 'EM_ANALISE', 'AGUARDANDO_DOCUMENTOS', 'CONCLUIDA'];
  const TIPOS = ['NOVA_ANALISE', 'REVISAO', 'ATUALIZACAO'];
  const PRIORIDADES = ['NORMAL', 'ALTA'];

  const ROTULOS = {
    RECEBIDA: 'Recebida',
    EM_ANALISE: 'Em análise',
    AGUARDANDO_DOCUMENTOS: 'Aguardando documentos',
    CONCLUIDA: 'Concluída',
    // Os códigos são os da planilha; os nomes dizem o que o Comercial está pedindo.
    NOVA_ANALISE: 'Crédito novo',
    REVISAO: 'Revisão de limite',
    ATUALIZACAO: 'Renovação',
    NORMAL: 'Normal',
    ALTA: 'Alta',
    SERVICOS: 'Serviços',
    COMERCIO: 'Comércio',
    INDUSTRIA: 'Indústria',
  };

  // Valor que não está na tabela aparece como veio, só com a caixa arrumada.
  function rotulo(chave) {
    if (ROTULOS[chave]) return ROTULOS[chave];
    const texto = String(chave || '').replace(/_/g, ' ').toLowerCase();
    return texto.charAt(0).toUpperCase() + texto.slice(1);
  }

  // ---------- Texto e datas ----------

  // "Identificadores podem conter espaços e variação de caixa": " emp-003 " vira EMP-003.
  function normalizarId(valor) {
    return String(valor == null ? '' : valor).replace(/\s+/g, '').toUpperCase();
  }

  // Campos de lista (etapa, tipo, prioridade...): "Em análise" e "em analise" viram EM_ANALISE.
  function chave(valor) {
    return String(valor == null ? '' : valor)
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '') // separa os acentos das letras e joga os acentos fora
      .trim().toUpperCase().replace(/\s+/g, '_');
  }

  function numeroDoId(id) {
    return Number(String(id).replace(/\D/g, '')) || 0;
  }

  function comparar(a, b) {
    if (a < b) return -1;
    if (a > b) return 1;
    return 0;
  }

  // Datas são texto AAAA-MM-DD do começo ao fim. Nesse formato, comparar texto é
  // comparar data, e nada passa por fuso: new Date('2026-12-01') é meia-noite em
  // UTC, que no horário de Brasília ainda é 30/11.
  function soData(texto) {
    return String(texto).slice(0, 10);
  }

  function emUTC(texto) {
    const [ano, mes, dia] = soData(texto).split('-').map(Number);
    return Date.UTC(ano, mes - 1, dia);
  }

  function diasEntre(inicio, fim) {
    return Math.round((emUTC(fim) - emUTC(inicio)) / 86400000);
  }

  function dataValida(texto) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(texto)) return false;
    const [ano, mes, dia] = texto.split('-').map(Number);
    const data = new Date(Date.UTC(ano, mes - 1, dia));
    return data.getUTCFullYear() === ano && data.getUTCMonth() === mes - 1 && data.getUTCDate() === dia;
  }

  // "2026-12-01" vira "01/12/2026"; se vier hora ("2026-11-25T09:00"), ela vai junto.
  function formatarData(texto) {
    if (!texto) return '';
    const [ano, mes, dia] = soData(texto).split('-');
    const hora = String(texto).length > 10 ? ' ' + String(texto).slice(11, 16) : '';
    return dia + '/' + mes + '/' + ano + hora;
  }

  // ---------- Carga inicial ----------

  // Recebe a cópia fiel da planilha (js/carga.js) e devolve os dados prontos
  // para uso, mais a lista do que precisou ser tratado. Não altera a entrada.
  function prepararCarga(bruta) {
    const tratamentos = {
      linhasDeSolicitacoes: bruta.solicitacoes.length,
      repetidas: [],
      chavesNormalizadas: [],
      eventosSemPedido: [],
      solicitacoesSemEmpresa: [],
    };

    // Limpa um identificador e anota quando a planilha trazia outra coisa.
    function idLimpo(aba, registro, campo) {
      const original = registro[campo];
      const limpo = normalizarId(original);
      if (limpo !== original) {
        tratamentos.chavesNormalizadas.push({ aba, linha: registro.linha, campo, de: original, para: limpo });
      }
      return limpo;
    }

    const empresas = bruta.empresas.map((e) => ({
      empresa_id: idLimpo('Empresas', e, 'empresa_id'),
      nome_fantasia: String(e.nome_fantasia).trim(),
      segmento: chave(e.segmento),
    }));
    const idsDeEmpresas = new Set(empresas.map((e) => e.empresa_id));

    const solicitacoes = [];
    const porId = new Map();
    for (const linha of bruta.solicitacoes) {
      const s = {
        solicitacao_id: idLimpo('Solicitacoes', linha, 'solicitacao_id'),
        empresa_id: idLimpo('Solicitacoes', linha, 'empresa_id'),
        tipo: chave(linha.tipo),
        descricao: String(linha.descricao).trim(),
        prioridade: chave(linha.prioridade),
        data_abertura: soData(linha.data_abertura),
        prazo_desejado: soData(linha.prazo_desejado),
        comercial_id: idLimpo('Solicitacoes', linha, 'comercial_id'),
      };

      // Mesmo solicitacao_id é o mesmo pedido: fica a primeira linha e a repetição
      // é só anotada. Se o conteúdo for diferente, o relatório avisa.
      const primeira = porId.get(s.solicitacao_id);
      if (primeira) {
        tratamentos.repetidas.push({
          solicitacao_id: s.solicitacao_id,
          linha: linha.linha,
          identica: JSON.stringify(primeira) === JSON.stringify(s),
        });
        continue;
      }
      porId.set(s.solicitacao_id, s);
      solicitacoes.push(s);
      if (!idsDeEmpresas.has(s.empresa_id)) {
        tratamentos.solicitacoesSemEmpresa.push({ solicitacao_id: s.solicitacao_id, linha: linha.linha, empresa_id: s.empresa_id });
      }
    }

    const eventos = [];
    // Todos os evento_id da planilha, inclusive os de eventos descartados logo
    // abaixo: um evento novo não pode reaproveitar o número de nenhum deles.
    const idsDeEventos = [];
    for (const linha of bruta.eventos) {
      const e = {
        evento_id: idLimpo('Eventos', linha, 'evento_id'),
        solicitacao_id: idLimpo('Eventos', linha, 'solicitacao_id'),
        data_evento: String(linha.data_evento),
        etapa: chave(linha.etapa),
        motivo: String(linha.motivo == null ? '' : linha.motivo).trim(),
        situacao_evento: chave(linha.situacao_evento),
        riscos_id: idLimpo('Eventos', linha, 'riscos_id'),
      };
      idsDeEventos.push(e.evento_id);
      if (!porId.has(e.solicitacao_id)) {
        tratamentos.eventosSemPedido.push({ evento_id: e.evento_id, linha: linha.linha, solicitacao_id: e.solicitacao_id });
        continue;
      }
      eventos.push(e);
    }

    // Ordem dos eventos da carga: data e hora; no empate, o maior evento_id
    // fica por último, ou seja, é ele que vale.
    eventos.sort((a, b) =>
      comparar(a.data_evento, b.data_evento) || numeroDoId(a.evento_id) - numeroDoId(b.evento_id));

    const distintos = (valores) => Array.from(new Set(valores)).sort();

    return {
      origem: bruta.origem,
      dataReferencia: soData(bruta.data_referencia),
      empresas,
      solicitacoes,
      eventos,
      idsDeEventos,
      perfis: {
        comercial: distintos(solicitacoes.map((s) => s.comercial_id)),
        riscos: distintos(eventos.map((e) => e.riscos_id)),
      },
      tratamentos,
    };
  }

  // ---------- Etapa, atraso e indicadores ----------

  // A fotografia de cada pedido na data de referência. Nada disso é gravado:
  // é recalculado a cada vez a partir da carga e do que foi criado na aplicação.
  function situacaoDasSolicitacoes(carga, registros, dataReferencia) {
    const empresas = new Map(carga.empresas.map((e) => [e.empresa_id, e]));

    // Os eventos da carga já estão em ordem. Os criados na aplicação entram
    // depois de todos eles, na ordem em que foram criados.
    const eventos = carga.eventos.map((e) => Object.assign({ origem: 'carga' }, e))
      .concat(registros.eventos.map((e) => Object.assign({ origem: 'app' }, e)));

    // Pedido da carga e pedido novo entram na mesma lista e passam pelas mesmas regras.
    const solicitacoes = carga.solicitacoes.concat(registros.solicitacoes);

    return solicitacoes.map((s) => situacaoDe(
      s,
      eventos.filter((e) => e.solicitacao_id === s.solicitacao_id),
      empresas.get(s.empresa_id) || null,
      dataReferencia,
    ));
  }

  function situacaoDe(solicitacao, eventos, empresa, dataReferencia) {
    // Só muda a etapa o evento vigente, de etapa conhecida e com data até a
    // referência. Os outros continuam no histórico, marcados com o motivo.
    const historico = eventos.map((e) => {
      let porque = null;
      if (e.situacao_evento === 'CANCELADO') porque = 'CANCELADO';
      else if (e.situacao_evento !== 'VIGENTE') porque = 'SITUACAO_DESCONHECIDA';
      else if (!ETAPAS.includes(e.etapa)) porque = 'ETAPA_DESCONHECIDA';
      else if (soData(e.data_evento) > dataReferencia) porque = 'POSTERIOR';
      return Object.assign({}, e, { aplicado: porque === null, porque });
    });

    // Todo pedido nasce Recebida na abertura; sem evento válido, continua assim.
    // Cada evento que vale passa a ser a etapa. "desde" só anda quando a etapa muda de
    // fato: um evento Recebida num pedido que já estava Recebida não reinicia a contagem.
    let etapa = 'RECEBIDA';
    let desde = solicitacao.data_abertura;
    let ultimoEvento = null;
    for (const e of historico) {
      if (!e.aplicado) continue;
      if (e.etapa !== etapa) desde = soData(e.data_evento);
      etapa = e.etapa;
      ultimoEvento = e;
    }

    // Aberta é qualquer etapa diferente de Concluída. Atraso é aberta com prazo
    // anterior à referência; prazo igual não é atraso e prioridade não entra.
    const aberta = etapa !== 'CONCLUIDA';
    const atrasada = aberta && solicitacao.prazo_desejado < dataReferencia;

    // Com quem está o pedido: é o que separa trabalho de Riscos de espera por documento.
    let comQuem = null;
    if (etapa === 'AGUARDANDO_DOCUMENTOS') comQuem = 'COMERCIAL';
    else if (aberta) comQuem = 'RISCOS';

    return Object.assign({}, solicitacao, {
      empresa,
      etapa,
      aberta,
      atrasada,
      diasDeAtraso: atrasada ? diasEntre(solicitacao.prazo_desejado, dataReferencia) : 0,
      diasParaPrazo: diasEntre(dataReferencia, solicitacao.prazo_desejado),
      desde,
      diasNaEtapa: Math.max(0, diasEntre(desde, dataReferencia)),
      comQuem,
      pendencia: etapa === 'AGUARDANDO_DOCUMENTOS'
        ? { motivo: ultimoEvento.motivo, riscos_id: ultimoEvento.riscos_id, desde }
        : null,
      historico,
    });
  }

  // Os indicadores saem da mesma lista que as telas mostram: não há como o
  // número do topo divergir das linhas da tabela.
  function calcularIndicadores(lista) {
    const porEtapa = {};
    for (const etapa of ETAPAS) porEtapa[etapa] = 0;
    const atrasoPorResponsavel = { RISCOS: 0, COMERCIAL: 0 };

    for (const s of lista) {
      porEtapa[s.etapa]++;
      if (s.atrasada) atrasoPorResponsavel[s.comQuem]++;
    }

    return {
      total: lista.length,
      abertas: lista.filter((s) => s.aberta).length,
      aguardandoDocumentos: porEtapa.AGUARDANDO_DOCUMENTOS,
      emAtraso: lista.filter((s) => s.atrasada).length,
      porEtapa,
      atrasoPorResponsavel,
    };
  }

  // Fila de trabalho: abertas primeiro, pelo prazo. Prioridade só desempata
  // pedidos com o mesmo prazo (ela não altera o prazo). Concluídas no fim.
  function ordenarFila(lista) {
    const peso = (s) => (s.prioridade === 'ALTA' ? 0 : 1);
    return lista.slice().sort((a, b) => {
      if (a.aberta !== b.aberta) return a.aberta ? -1 : 1;
      if (a.aberta) {
        const porPrazoEPrioridade = comparar(a.prazo_desejado, b.prazo_desejado) || peso(a) - peso(b);
        if (porPrazoEPrioridade) return porPrazoEPrioridade;
      }
      return numeroDoId(a.solicitacao_id) - numeroDoId(b.solicitacao_id);
    });
  }

  // ---------- Registros criados na aplicação ----------

  function proximoId(prefixo, ids) {
    const maior = ids.reduce((m, id) => Math.max(m, numeroDoId(id)), 0);
    return prefixo + '-' + String(maior + 1).padStart(3, '0');
  }

  // Valida só o que o case chama de essencial: campo preenchido e com valor que
  // existe. Devolve { solicitacao } quando está tudo certo ou { erros } com uma
  // mensagem por campo. Quem chama é que grava.
  function abrirSolicitacao(campos, contexto) {
    const { carga, registros, dataReferencia } = contexto;
    const empresa_id = normalizarId(campos.empresa_id);
    const descricao = String(campos.descricao == null ? '' : campos.descricao).trim();
    const prazo = String(campos.prazo_desejado == null ? '' : campos.prazo_desejado);
    const comercial_id = normalizarId(campos.comercial_id);
    const erros = {};

    if (!empresa_id) erros.empresa_id = 'Escolha a empresa.';
    else if (!carga.empresas.some((e) => e.empresa_id === empresa_id)) erros.empresa_id = 'Empresa não encontrada no cadastro.';

    if (!TIPOS.includes(campos.tipo)) erros.tipo = 'Escolha o tipo de solicitação.';

    if (!descricao) erros.descricao = 'Descreva o crédito solicitado.';

    if (!PRIORIDADES.includes(campos.prioridade)) erros.prioridade = 'Escolha a prioridade.';

    // Prazo que já passou é aceito: o case diz que atraso vale também para pedido
    // novo. O pedido nasce em atraso e a tela avisa.
    if (!prazo) erros.prazo_desejado = 'Informe o prazo desejado.';
    else if (!dataValida(prazo)) erros.prazo_desejado = 'Essa data não existe.';

    if (!comercial_id) erros.comercial_id = 'Escolha o perfil comercial.';

    if (Object.keys(erros).length) return { erros };

    const ids = carga.solicitacoes.concat(registros.solicitacoes).map((s) => s.solicitacao_id);
    return {
      solicitacao: {
        solicitacao_id: proximoId('SOL', ids),
        empresa_id,
        tipo: campos.tipo,
        descricao,
        prioridade: campos.prioridade,
        data_abertura: dataReferencia,
        prazo_desejado: prazo,
        comercial_id,
      },
    };
  }

  // Qualquer mudança entre etapas é aceita, desde que vire evento. Entrar em
  // Aguardando documentos exige motivo. Devolve { evento } ou { erros }.
  function registrarEtapa(dados, contexto) {
    const { carga, registros, dataReferencia } = contexto;
    const solicitacao_id = normalizarId(dados.solicitacao_id);
    const motivo = String(dados.motivo == null ? '' : dados.motivo).trim();
    const riscos_id = normalizarId(dados.riscos_id);

    const atual = situacaoDasSolicitacoes(carga, registros, dataReferencia)
      .find((s) => s.solicitacao_id === solicitacao_id);
    if (!atual) return { erros: { solicitacao_id: 'Solicitação não encontrada.' } };

    const erros = {};
    if (!ETAPAS.includes(dados.etapa)) erros.etapa = 'Escolha a nova etapa.';
    else if (dados.etapa === atual.etapa) erros.etapa = 'A solicitação já está em ' + rotulo(atual.etapa) + '.';
    else if (dados.etapa === 'AGUARDANDO_DOCUMENTOS' && !motivo) erros.motivo = 'Diga o que falta. Sem o motivo, o Comercial não sabe o que enviar.';

    if (!riscos_id) erros.riscos_id = 'Escolha o perfil de Riscos.';

    if (Object.keys(erros).length) return { erros };

    const ids = carga.idsDeEventos.concat(registros.eventos.map((e) => e.evento_id));
    return {
      evento: {
        evento_id: proximoId('EVT', ids),
        solicitacao_id,
        data_evento: dataReferencia,
        etapa: dados.etapa,
        motivo,
        situacao_evento: 'VIGENTE',
        riscos_id,
      },
    };
  }

  return {
    ETAPAS,
    TIPOS,
    PRIORIDADES,
    rotulo,
    normalizarId,
    prepararCarga,
    situacaoDasSolicitacoes,
    calcularIndicadores,
    ordenarFila,
    abrirSolicitacao,
    registrarEtapa,
    diasEntre,
    formatarData,
  };
})();

if (typeof module !== 'undefined') module.exports = Dominio;
