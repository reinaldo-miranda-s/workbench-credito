'use strict';

// Regras do case, sem tela e sem armazenamento: entram dados, saem dados.
// É o único lugar que decide etapa, atraso e indicadores, por isso as três
// telas mostram sempre a mesma conta. Testes em testes/dominio.test.js.

var Dominio = (function () {
  const ETAPAS = ['RECEBIDA', 'EM_ANALISE', 'AGUARDANDO_DOCUMENTOS', 'CONCLUIDA'];
  const TIPOS = ['NOVA_ANALISE', 'REVISAO', 'ATUALIZACAO'];
  const PRIORIDADES = ['NORMAL', 'ALTA'];

  // O que Riscos costuma pedir em cada tipo. A planilha não traz essa lista: é hipótese
  // do README e pergunta de descoberta. Na abertura é aviso, não exigência.
  const TEXTO_DOCUMENTOS_NA_ABERTURA = 'Documentos enviados na abertura.';
  // Os 5 Cs do crédito organizam o que se pede na entrada e o que falta na pendência.
  // A análise de cada C continua com Riscos: a aplicação só cuida de chegar o material.
  const CINCO_CS = ['CARATER', 'CAPACIDADE', 'CAPITAL', 'COLATERAL', 'CONDICOES'];

  const DOCUMENTOS_POR_TIPO = {
    NOVA_ANALISE: [
      { c: 'CARATER', itens: ['Contrato social e última alteração', 'Quadro societário', 'Autorização de consulta ao SCR'] },
      { c: 'CAPACIDADE', itens: ['Faturamento dos últimos 12 meses', 'Relação de endividamento bancário'] },
      { c: 'CAPITAL', itens: ['Balanço e DRE dos dois últimos exercícios'] },
      { c: 'COLATERAL', itens: ['Documentos da garantia'] },
      { c: 'CONDICOES', itens: ['Principais clientes e fornecedores'] },
    ],
    REVISAO: [
      { c: 'CARATER', itens: ['Autorização de consulta ao SCR'] },
      { c: 'CAPACIDADE', itens: ['Faturamento dos últimos 12 meses', 'Relação de endividamento bancário'] },
      { c: 'CAPITAL', itens: ['Balancete recente'] },
      { c: 'COLATERAL', itens: ['Documentos da garantia, se mudar'] },
    ],
    ATUALIZACAO: [
      { c: 'CARATER', itens: ['Última alteração do contrato social', 'Autorização de consulta ao SCR'] },
      { c: 'CAPACIDADE', itens: ['Faturamento dos últimos 12 meses', 'Relação de endividamento bancário'] },
      { c: 'CAPITAL', itens: ['Balanço e DRE do último exercício'] },
      { c: 'CONDICOES', itens: ['Principais clientes e fornecedores'] },
    ],
  };

  // Atalhos do campo "O que falta?" em Riscos, nos mesmos grupos da entrada.
  const MOTIVOS_FREQUENTES = [
    { c: 'CARATER', itens: ['Autorização de consulta ao SCR', 'Contrato social e última alteração'] },
    { c: 'CAPACIDADE', itens: ['Faturamento dos últimos 12 meses', 'Relação de endividamento bancário'] },
    { c: 'CAPITAL', itens: ['Balanço e DRE do último exercício', 'Balancete recente'] },
    { c: 'COLATERAL', itens: ['Documentos da garantia'] },
    { c: 'CONDICOES', itens: ['Principais clientes e fornecedores'] },
  ];

  // Garantia proposta na abertura. "Sem garantia" é uma resposta, não a falta dela.
  const GARANTIAS = ['AVAL', 'RECEBIVEIS_CARTAO', 'DUPLICATAS', 'IMOVEL', 'VEICULOS', 'APLICACAO', 'SEM_GARANTIA'];
  // Resultado da análise, registrado ao concluir. Negado e aprovado com ressalvas podem ser
  // reabertos pelo Comercial com documentos novos; aprovado fecha o pedido.
  const DECISOES = ['APROVADO', 'APROVADO_COM_RESSALVAS', 'NEGADO'];
  const DECISOES_REABRIVEIS = ['APROVADO_COM_RESSALVAS', 'NEGADO'];
  // O que o Comercial pode corrigir num pedido aberto. Empresa e tipo ficam de fora: mudar
  // um deles é outro pedido, e para isso se cancela e abre de novo.
  const CAMPOS_CORRIGIVEIS = ['valor', 'garantias', 'descricao', 'prioridade', 'prazo_desejado'];
  const VALOR_MAXIMO = 10e9; // acima disso é quase sempre zero a mais

  const ROTULOS = {
    RECEBIDA: 'Recebida',
    EM_ANALISE: 'Em análise',
    AGUARDANDO_DOCUMENTOS: 'Aguardando documentos',
    CONCLUIDA: 'Concluída',
    // Cancelada não é etapa do case: é o que o pedido vira quando o Comercial o cancela.
    CANCELADA: 'Cancelada',
    CORRECAO: 'Correção',
    CANCELAMENTO: 'Cancelamento',
    // Os códigos são os da planilha; os nomes dizem o que o Comercial está pedindo.
    NOVA_ANALISE: 'Crédito novo',
    REVISAO: 'Revisão de limite',
    ATUALIZACAO: 'Renovação',
    NORMAL: 'Normal',
    ALTA: 'Alta',
    CARATER: 'Caráter',
    CAPACIDADE: 'Capacidade',
    CAPITAL: 'Capital',
    COLATERAL: 'Colateral',
    CONDICOES: 'Condições',
    APROVADO: 'Aprovado',
    APROVADO_COM_RESSALVAS: 'Aprovado com ressalvas',
    NEGADO: 'Negado',
    AVAL: 'Aval ou fiança dos sócios',
    RECEBIVEIS_CARTAO: 'Recebíveis de cartão',
    DUPLICATAS: 'Duplicatas',
    IMOVEL: 'Imóvel',
    VEICULOS: 'Veículos ou máquinas',
    APLICACAO: 'Aplicação financeira',
    SEM_GARANTIA: 'Sem garantia',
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

    // Vale a data. Os eventos da carga já estão em ordem de data e hora; os criados na
    // aplicação têm só o dia e ficam na ordem em que foram criados. No mesmo dia, o da
    // aplicação vem depois dos da carga: foi registrado agora, com a base já carregada.
    const eventos = carga.eventos.map((e) => Object.assign({ origem: 'carga' }, e))
      .concat(registros.eventos.map((e) => Object.assign({ origem: 'app' }, e)))
      .sort((a, b) => comparar(soData(a.data_evento), soData(b.data_evento)) ||
        (a.origem === b.origem ? 0 : (a.origem === 'carga' ? -1 : 1)));

    // Pedido da carga e pedido novo entram na mesma lista e passam pelas mesmas regras.
    const solicitacoes = carga.solicitacoes.concat(registros.solicitacoes);
    // A conversa segue a data de referência, como os eventos: mensagem de outro dia ainda não existe.
    const mensagens = (registros.mensagens || []).filter((m) => m.data <= dataReferencia);

    // Agrupa uma vez por pedido, em vez de percorrer a lista inteira para cada um.
    const eventosDo = agruparPorPedido(eventos);
    const mensagensDo = agruparPorPedido(mensagens);

    return solicitacoes.map((s) => situacaoDe(
      s,
      eventosDo.get(s.solicitacao_id) || [],
      empresas.get(s.empresa_id) || null,
      dataReferencia,
      mensagensDo.get(s.solicitacao_id) || [],
    ));
  }

  function agruparPorPedido(lista) {
    const grupos = new Map();
    for (const item of lista) {
      if (!grupos.has(item.solicitacao_id)) grupos.set(item.solicitacao_id, []);
      grupos.get(item.solicitacao_id).push(item);
    }
    return grupos;
  }

  function situacaoDe(solicitacao, eventos, empresa, dataReferencia, mensagens) {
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
      // Correção e cancelamento são eventos do pedido, mas não são mudança de etapa.
      if (!e.aplicado || e.acao) continue;
      if (e.etapa !== etapa) desde = soData(e.data_evento);
      etapa = e.etapa;
      ultimoEvento = e;
    }

    // Passagens por Riscos: cada trecho seguido em que o pedido esteve na mão de um analista
    // (Recebida ou Em análise). Aguardando documentos fecha a passagem, porque a bola está com o
    // Comercial; quando o pedido volta, abre outra. O SLA de resposta conta só esses trechos.
    const passagens = [];
    let aberta_ = { analista: solicitacao.riscos_id || null, inicio: solicitacao.data_abertura };
    // "encerrou": resposta (saiu da mão de Riscos: pediu documento ou concluiu), repasse (passou
    // para outro analista) ou cancelamento. Só resposta entra no SLA: repasse e cancelamento
    // não são resposta, e quem recebeu o repasse começa a contar do zero.
    const fecharPassagem = (fim, encerrou, quemFechou) => {
      if (!aberta_) return;
      passagens.push({ analista: aberta_.analista || quemFechou || null, inicio: aberta_.inicio, fim: encerrou ? fim : null,
        dias: Math.max(0, diasEntre(aberta_.inicio, fim)), emAndamento: !encerrou, encerrou: encerrou || null });
      aberta_ = null;
    };
    for (const e of historico) {
      if (!e.aplicado || e.acao) continue;
      const comRiscos = e.etapa === 'RECEBIDA' || e.etapa === 'EM_ANALISE';
      const analista = e.riscos_id || (aberta_ && aberta_.analista) || null;
      if (comRiscos && aberta_ && (aberta_.analista === analista || !aberta_.analista)) {
        aberta_.analista = analista; // pedido ainda sem dono assume o de quem registrou
        continue;
      }
      fecharPassagem(soData(e.data_evento), comRiscos ? 'repasse' : 'resposta', e.riscos_id);
      if (comRiscos) aberta_ = { analista, inicio: soData(e.data_evento) };
    }
    const cancelouEm = historico.find((e) => e.aplicado && e.acao === 'CANCELAMENTO');
    if (cancelouEm) fecharPassagem(soData(cancelouEm.data_evento), 'cancelamento');
    else fecharPassagem(dataReferencia, null);

    // A correção troca o que o pedido diz (valor, garantia, prazo...), na ordem em que foi
    // registrada; o original continua na carga e o "de" e o "para" no histórico. O cancelamento
    // tira o pedido da fila: ele deixa de estar aberto, mas não some.
    const registradas = historico.filter((e) => e.aplicado && e.acao);
    const corrigidos = {};
    let correcoes = 0;
    for (const e of registradas) {
      if (e.acao !== 'CORRECAO') continue;
      correcoes++;
      for (const campo of CAMPOS_CORRIGIVEIS) if (e.correcao && e.correcao[campo]) corrigidos[campo] = e.correcao[campo].para;
    }
    solicitacao = Object.assign({}, solicitacao, corrigidos);
    const cancelamento = registradas.find((e) => e.acao === 'CANCELAMENTO') || null;
    if (cancelamento) {
      etapa = 'CANCELADA';
      desde = soData(cancelamento.data_evento);
    }

    // Aberta é qualquer etapa diferente de Concluída e Cancelada. Atraso é aberta com prazo
    // anterior à referência; prazo igual não é atraso e prioridade não entra.
    const aberta = etapa !== 'CONCLUIDA' && !cancelamento;
    // O resultado vale enquanto o pedido está concluído; reaberto, o histórico guarda o parecer antigo.
    const decisao = etapa === 'CONCLUIDA' && ultimoEvento && DECISOES.includes(ultimoEvento.decisao) ? ultimoEvento.decisao : undefined;
    const parecer = decisao ? ultimoEvento.motivo : undefined;
    const reabrivel = DECISOES_REABRIVEIS.includes(decisao);
    const atrasada = aberta && solicitacao.prazo_desejado < dataReferencia;

    // Com quem está o pedido: é o que separa trabalho de Riscos de espera por documento.
    let comQuem = null;
    if (etapa === 'AGUARDANDO_DOCUMENTOS') comQuem = 'COMERCIAL';
    else if (aberta) comQuem = 'RISCOS';

    // Os anexos que Riscos mandou junto com a pendência, se mandou.
    const daPendencia = etapa === 'AGUARDANDO_DOCUMENTOS' &&
      mensagens.find((m) => m.evento_id && m.evento_id === ultimoEvento.evento_id);

    return Object.assign({}, solicitacao, {
      decisao, parecer, reabrivel,
      correcoes,
      passagens,
      cancelada: Boolean(cancelamento),
      cancelamento: cancelamento ? { motivo: cancelamento.motivo, comercial_id: cancelamento.comercial_id, data: soData(cancelamento.data_evento) } : null,
      empresa,
      etapa,
      aberta,
      atrasada,
      diasDeAtraso: atrasada ? diasEntre(solicitacao.prazo_desejado, dataReferencia) : 0,
      diasParaPrazo: diasEntre(dataReferencia, solicitacao.prazo_desejado),
      desde,
      diasNaEtapa: Math.max(0, diasEntre(desde, dataReferencia)),
      comQuem,
      // O analista dono do pedido: quem registrou o último evento que vale. Pedido novo,
      // ainda sem evento, fica com quem a distribuição escolheu na abertura.
      responsavel: ultimoEvento ? ultimoEvento.riscos_id : (solicitacao.riscos_id || null),
      pendencia: etapa === 'AGUARDANDO_DOCUMENTOS'
        ? Object.assign(
          { motivo: ultimoEvento.motivo, riscos_id: ultimoEvento.riscos_id, desde },
          daPendencia ? { anexos: daPendencia.anexos } : {},
        )
        : null,
      historico,
      mensagens,
    });
  }

  // Os indicadores saem da mesma lista que as telas mostram: não há como o
  // número do topo divergir das linhas da tabela.
  function calcularIndicadores(lista) {
    const porEtapa = {};
    for (const etapa of ETAPAS) porEtapa[etapa] = 0;
    const atrasoPorResponsavel = { RISCOS: 0, COMERCIAL: 0 };

    for (const s of lista) {
      if (s.etapa in porEtapa) porEtapa[s.etapa]++;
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

  // ---------- Analistas e previsão ----------

  // Para a Gestão: o que está com cada analista agora.
  function porAnalista(lista, analistas) {
    return analistas.map((analista) => {
      const dele = lista.filter((s) => s.responsavel === analista);
      return {
        analista,
        comRiscos: dele.filter((s) => s.comQuem === 'RISCOS').length,
        esperandoComercial: dele.filter((s) => s.comQuem === 'COMERCIAL').length,
        emAtraso: dele.filter((s) => s.atrasada).length,
        concluidas: dele.filter((s) => s.etapa === 'CONCLUIDA').length,
      };
    });
  }

  // SLA de resposta: quantos dias Riscos leva para responder cada vez que o pedido chega nele.
  // Hipótese minha (pergunta 5 do case): 3 dias corridos. Só conta o tempo na mão do analista;
  // o tempo esperando documento do Comercial não entra, nem para um nem para outro.
  const SLA_DIAS = 3;

  function slaPorAnalista(lista, analistas) {
    return analistas.map((analista) => {
      const dele = lista.flatMap((s) => s.passagens.filter((p) => p.analista === analista).map((p) => Object.assign({ solicitacao_id: s.solicitacao_id }, p)));
      const respondidas = dele.filter((p) => p.encerrou === 'resposta');
      const andamento = dele.filter((p) => p.emAndamento);
      const soma = respondidas.reduce((total, p) => total + p.dias, 0);
      const maisAntigo = andamento.reduce((maior, p) => (!maior || p.dias > maior.dias ? p : maior), null);
      return {
        analista,
        respondidas: respondidas.length,
        dentroDoSla: respondidas.filter((p) => p.dias <= SLA_DIAS).length,
        tempoMedio: respondidas.length ? soma / respondidas.length : null,
        emAndamento: andamento.length,
        estouradas: andamento.filter((p) => p.dias > SLA_DIAS).length,
        maisAntigo: maisAntigo ? { solicitacao_id: maisAntigo.solicitacao_id, dias: maisAntigo.dias } : null,
      };
    });
  }

  // Pedido novo vai para quem tem menos trabalho com Riscos. Pedido esperando o
  // Comercial não conta: o analista não pode fazer nada nele. No empate, o primeiro da lista.
  function distribuir(lista, analistas) {
    const trabalho = porAnalista(lista, analistas);
    return trabalho.reduce((menor, a) => (a.comRiscos < menor.comRiscos ? a : menor)).analista;
  }

  // Quantos dias, em média, um pedido leva da abertura à conclusão. Sai da própria base,
  // então muda sozinho conforme os pedidos são concluídos. Sem nenhum concluído, não há média.
  function tempoMedio(lista) {
    const concluidos = lista.filter((s) => s.etapa === 'CONCLUIDA');
    if (!concluidos.length) return null;
    const soma = concluidos.reduce((total, s) => total + Math.max(0, diasEntre(s.data_abertura, s.desde)), 0);
    return soma / concluidos.length;
  }

  function somarDias(texto, dias) {
    return new Date(emUTC(texto) + dias * 86400000).toISOString().slice(0, 10);
  }

  // Previsão de resposta de cada pedido com Riscos: os que estão na frente dele na fila
  // do mesmo analista, mais ele, vezes o tempo médio. Esperando o Comercial não tem
  // previsão, porque depende de documento; concluído já foi respondido.
  function previsoes(lista, dataReferencia) {
    const media = tempoMedio(lista);
    const resultado = {};
    if (media === null) return resultado;

    const naFila = ordenarFila(lista.filter((s) => s.comQuem === 'RISCOS'));
    const posicao = {};
    for (const s of naFila) {
      const naFrente = posicao[s.responsavel] || 0;
      posicao[s.responsavel] = naFrente + 1;
      const dias = Math.max(1, Math.ceil((naFrente + 1) * media));
      resultado[s.solicitacao_id] = { naFrente, dias, data: somarDias(dataReferencia, dias) };
    }
    return resultado;
  }

  // A mesma conta para o pedido que ainda está sendo preenchido: entra na fila de quem
  // a distribuição escolheria, na posição que o prazo e a prioridade dariam a ele.
  function previsaoParaNovo(lista, analistas, dataReferencia, campos) {
    const analista = distribuir(lista, analistas);
    const novo = {
      solicitacao_id: 'NOVO-999999', // número alto: no empate fica atrás dos que já estavam
      aberta: true,
      comQuem: 'RISCOS',
      responsavel: analista,
      prazo_desejado: dataValida(String(campos.prazo_desejado)) ? campos.prazo_desejado : '9999-12-31',
      prioridade: campos.prioridade,
    };
    const previsao = previsoes(lista.concat(novo), dataReferencia)[novo.solicitacao_id];
    return previsao ? Object.assign({ analista }, previsao) : null;
  }

  // ---------- Registros criados na aplicação ----------

  function proximoId(prefixo, ids) {
    const maior = ids.reduce((m, id) => Math.max(m, numeroDoId(id)), 0);
    return prefixo + '-' + String(maior + 1).padStart(3, '0');
  }

  // Prazo aceito para pedido novo: de um ano antes a cinco anos depois da abertura.
  function faixaDoPrazo(dataReferencia) {
    const ano = Number(dataReferencia.slice(0, 4));
    return { min: (ano - 1) + dataReferencia.slice(4), max: (ano + 5) + dataReferencia.slice(4) };
  }

  // Valida só o que o case chama de essencial: campo preenchido e com valor que
  // existe. Devolve { solicitacao } quando está tudo certo ou { erros } com uma
  // mensagem por campo. Quem chama é que grava.
  // Valor em reais como se escreve no Brasil: "1.500.000,00", "R$ 250.000" ou "250000".
  // Devolve null quando não dá para ler um valor positivo.
  function lerValor(texto) {
    const limpo = String(texto == null ? '' : texto).replace(/R\$/i, '').replace(/\s/g, '');
    if (!/^(\d{1,3}(\.\d{3})+|\d+)(,\d{1,2})?$/.test(limpo)) return null;
    const valor = Number(limpo.replace(/\./g, '').replace(',', '.'));
    return valor > 0 ? valor : null;
  }

  function formatarValor(valor) {
    if (typeof valor !== 'number') return 'Não informado';
    return valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }

  function erroNaGarantia(garantias) {
    if (!garantias.length) return 'Escolha a garantia proposta, ou "Sem garantia".';
    if (garantias.some((g) => !GARANTIAS.includes(g))) return 'Garantia desconhecida. Escolha uma da lista.';
    if (garantias.includes('SEM_GARANTIA') && garantias.length > 1) return '"Sem garantia" não combina com outra garantia.';
    return '';
  }

  // Uma mensagem só por campo; a mesma regra vale para abrir e para corrigir o pedido.
  function erroNoValor(texto, valor) {
    if (!String(texto == null ? '' : texto).trim()) return 'Informe o valor da operação.';
    if (valor === null) return 'Escreva o valor em números, como 1.500.000,00.';
    if (valor > VALOR_MAXIMO) return 'Confira o valor: passa de R$ 10 bilhões.';
    return '';
  }

  // O limite pega ano digitado errado (0202, 1900), que viraria milhares de dias de atraso.
  function erroNoPrazo(prazo, dataReferencia) {
    const faixa = faixaDoPrazo(dataReferencia);
    if (!prazo) return 'Informe o prazo desejado.';
    if (/^\d{4}-\d{2}-\d{2}$/.test(prazo) && (prazo < faixa.min || prazo > faixa.max)) {
      return 'Confira o ano: o prazo vai de ' + formatarData(faixa.min) + ' a ' + formatarData(faixa.max) + '.';
    }
    if (!dataValida(prazo)) return 'Essa data não existe.';
    return '';
  }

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

    const valor = lerValor(campos.valor);
    const erroDoValor = erroNoValor(campos.valor, valor);
    if (erroDoValor) erros.valor = erroDoValor;

    const garantias = [...new Set(Array.isArray(campos.garantias) ? campos.garantias : [])];
    const erroDaGarantia = erroNaGarantia(garantias);
    if (erroDaGarantia) erros.garantias = erroDaGarantia;

    if (!PRIORIDADES.includes(campos.prioridade)) erros.prioridade = 'Escolha a prioridade.';

    // Prazo que já passou é aceito: o case diz que atraso vale também para pedido
    // novo. O pedido nasce em atraso e a tela avisa.
    const erroDoPrazo = erroNoPrazo(prazo, dataReferencia);
    if (erroDoPrazo) erros.prazo_desejado = erroDoPrazo;

    if (!comercial_id) erros.comercial_id = 'Escolha o perfil comercial.';

    const anexos = campos.anexos || [];
    const erroDosAnexos = erroNosAnexos(anexos);
    if (erroDosAnexos) erros.anexos = erroDosAnexos;

    if (Object.keys(erros).length) return { erros };

    const ids = carga.solicitacoes.concat(registros.solicitacoes).map((s) => s.solicitacao_id);
    const lista = situacaoDasSolicitacoes(carga, registros, dataReferencia);
    const solicitacao_id = proximoId('SOL', ids);
    // Os documentos que já vão junto abrem a conversa do pedido.
    const mensagem = anexos.length ? novaMensagem(registros, {
      solicitacao_id, data: dataReferencia, autor: comercial_id, papel: 'COMERCIAL',
      texto: TEXTO_DOCUMENTOS_NA_ABERTURA, anexos,
    }) : undefined;
    return {
      mensagem,
      solicitacao: {
        solicitacao_id,
        empresa_id,
        tipo: campos.tipo,
        descricao,
        valor,
        garantias,
        prioridade: campos.prioridade,
        data_abertura: dataReferencia,
        prazo_desejado: prazo,
        comercial_id,
        riscos_id: distribuir(lista, carga.perfis.riscos),
      },
    };
  }

  // Anexo: PDF ou imagem de até 1 MB. O arquivo em si quem guarda é o armazenamento;
  // aqui entram só nome, tipo e tamanho.
  const TIPOS_DE_ANEXO = ['application/pdf', 'image/png', 'image/jpeg'];
  const LIMITE_DO_ANEXO = 1024 * 1024;

  function erroNosAnexos(anexos) {
    for (const a of anexos) {
      if (!TIPOS_DE_ANEXO.includes(a.tipo)) return a.nome + ' não foi aceito. Envie PDF, PNG ou JPG.';
      if (a.tamanho > LIMITE_DO_ANEXO) return a.nome + ' passa de 1 MB. Reduza o arquivo ou divida em partes.';
    }
    return '';
  }

  // Monta a mensagem com identificador próprio e um identificador para cada anexo.
  function novaMensagem(registros, dados) {
    const anteriores = registros.mensagens || [];
    const idsDeAnexos = anteriores.flatMap((m) => m.anexos.map((a) => a.anexo_id));
    return {
      mensagem_id: proximoId('MSG', anteriores.map((m) => m.mensagem_id)),
      solicitacao_id: dados.solicitacao_id,
      data: dados.data,
      autor: dados.autor,
      papel: dados.papel,
      texto: dados.texto,
      anexos: dados.anexos.map((a) => {
        const anexo_id = proximoId('ANX', idsDeAnexos);
        idsDeAnexos.push(anexo_id);
        return { anexo_id, nome: String(a.nome), tipo: a.tipo, tamanho: a.tamanho };
      }),
      evento_id: dados.evento_id || '',
    };
  }

  const idsDeEventos = (carga, registros) => carga.idsDeEventos.concat(registros.eventos.map((e) => e.evento_id));

  // Mensagem na conversa do pedido, de Riscos ou do Comercial, com ou sem anexo.
  // Com "devolver", o Comercial diz que mandou o que faltava: o pedido volta para
  // Em análise com o mesmo analista. Devolve { mensagem, evento? } ou { erros }.
  function registrarMensagem(dados, contexto) {
    const { carga, registros, dataReferencia } = contexto;
    const solicitacao_id = normalizarId(dados.solicitacao_id);
    const texto = String(dados.texto == null ? '' : dados.texto).trim();
    const anexos = dados.anexos || [];
    const autor = normalizarId(dados.autor);

    const atual = situacaoDasSolicitacoes(carga, registros, dataReferencia)
      .find((s) => s.solicitacao_id === solicitacao_id);
    if (!atual) return { erros: { solicitacao_id: 'Solicitação não encontrada.' } };
    if (atual.cancelada) return { erros: { solicitacao_id: 'Esta solicitação foi cancelada pelo Comercial.' } };

    const erros = {};
    const reabrindo = atual.etapa === 'CONCLUIDA' && atual.reabrivel;
    if (dados.devolver && (dados.papel !== 'COMERCIAL' || (atual.etapa !== 'AGUARDANDO_DOCUMENTOS' && !reabrindo))) {
      erros.solicitacao_id = 'Esta solicitação não está aguardando documentos do Comercial, nem pode ser reaberta.';
    }
    const erroDoAnexo = erroNosAnexos(anexos);
    if (erroDoAnexo) erros.anexos = erroDoAnexo;
    else if (dados.devolver && !anexos.length) erros.anexos = 'Anexe o documento que faltava antes de devolver para análise.';
    else if (!texto && !anexos.length) erros.texto = 'Escreva a mensagem ou anexe um arquivo.';
    if (Object.keys(erros).length) return { erros };

    let evento;
    if (dados.devolver) {
      evento = {
        evento_id: proximoId('EVT', idsDeEventos(carga, registros)),
        solicitacao_id,
        data_evento: dataReferencia,
        etapa: 'EM_ANALISE',
        motivo: (reabrindo ? 'Pedido reaberto pelo Comercial: ' : 'Documentos enviados pelo Comercial: ') + anexos.map((a) => a.nome).join(', '),
        situacao_evento: 'VIGENTE',
        riscos_id: atual.responsavel, // volta para quem pediu
        comercial_id: autor,
      };
    }
    const mensagem = novaMensagem(registros, {
      solicitacao_id, data: dataReferencia, autor, papel: dados.papel, texto, anexos,
      evento_id: evento ? evento.evento_id : '',
    });
    return evento ? { mensagem, evento } : { mensagem };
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
    if (atual.cancelada) return { erros: { solicitacao_id: 'Esta solicitação foi cancelada pelo Comercial: não há etapa para mudar.' } };

    const erros = {};
    if (!ETAPAS.includes(dados.etapa)) erros.etapa = 'Escolha a nova etapa.';
    else if (dados.etapa === atual.etapa) erros.etapa = 'A solicitação já está em ' + rotulo(atual.etapa) + '.';
    else if (dados.etapa === 'AGUARDANDO_DOCUMENTOS' && !motivo) erros.motivo = 'Diga o que falta. Sem o motivo, o Comercial não sabe o que enviar.';

    // Concluir é dar um resultado e dizer por quê.
    const concluindo = dados.etapa === 'CONCLUIDA' && !erros.etapa;
    if (concluindo) {
      if (!DECISOES.includes(dados.decisao)) erros.decisao = 'Escolha o resultado da análise.';
      if (!motivo) erros.motivo = 'Escreva o parecer: o que foi analisado e por que esse resultado.';
    }

    if (!riscos_id) erros.riscos_id = 'Escolha o perfil de Riscos.';

    // Anexo acompanha a pendência (o que está errado) e o parecer (a análise feita).
    const comAnexo = dados.etapa === 'AGUARDANDO_DOCUMENTOS' || dados.etapa === 'CONCLUIDA';
    const anexos = comAnexo ? (dados.anexos || []) : [];
    const erroDoAnexo = erroNosAnexos(anexos);
    if (erroDoAnexo) erros.anexos = erroDoAnexo;

    if (Object.keys(erros).length) return { erros };

    const evento = {
      evento_id: proximoId('EVT', idsDeEventos(carga, registros)),
      solicitacao_id,
      data_evento: dataReferencia,
      etapa: dados.etapa,
      motivo,
      situacao_evento: 'VIGENTE',
      riscos_id,
    };
    if (dados.etapa === 'CONCLUIDA') evento.decisao = dados.decisao;
    if (!comAnexo) return { evento };

    // A pendência e o parecer também entram na conversa do pedido, para o Comercial ler e responder ali.
    const mensagem = novaMensagem(registros, {
      solicitacao_id, data: dataReferencia, autor: riscos_id, papel: 'RISCOS', texto: motivo, anexos,
      evento_id: evento.evento_id,
    });
    return { evento, mensagem };
  }

  // Corrigir e cancelar são do Comercial que abriu o pedido, e só valem enquanto ele está
  // aberto. Os dois viram evento: o histórico mostra quem fez, quando e por quê, e nada é apagado.
  function pedidoDoComercial(dados, contexto) {
    const { carga, registros, dataReferencia } = contexto;
    const solicitacao_id = normalizarId(dados.solicitacao_id);
    const comercial_id = normalizarId(dados.comercial_id);
    const atual = situacaoDasSolicitacoes(carga, registros, dataReferencia)
      .find((s) => s.solicitacao_id === solicitacao_id);
    if (!atual) return { erros: { solicitacao_id: 'Solicitação não encontrada.' } };
    if (atual.comercial_id !== comercial_id) return { erros: { solicitacao_id: 'Só quem abriu a solicitação pode corrigi-la ou cancelá-la.' } };
    if (atual.cancelada) return { erros: { solicitacao_id: 'Esta solicitação já foi cancelada.' } };
    if (!atual.aberta) return { erros: { solicitacao_id: 'Esta solicitação já foi concluída. Para nova análise, envie documentos pela conversa.' } };
    return { atual, comercial_id };
  }

  function eventoDoComercial(acao, atual, comercial_id, motivo, contexto, extra) {
    return Object.assign({
      evento_id: proximoId('EVT', idsDeEventos(contexto.carga, contexto.registros)),
      solicitacao_id: atual.solicitacao_id,
      data_evento: contexto.dataReferencia,
      etapa: atual.etapa, // continua onde estava: nem corrigir nem cancelar muda a etapa por si
      acao,
      motivo,
      situacao_evento: 'VIGENTE',
      riscos_id: atual.responsavel || '',
      comercial_id,
    }, extra);
  }

  const mesmasGarantias = (a, b) => JSON.stringify([...(a || [])].sort()) === JSON.stringify([...(b || [])].sort());

  // Corrige o que está errado no pedido aberto. Valor e garantia vazios num pedido que nunca
  // teve esses dados (os da planilha) ficam como estão. Só o que mudou entra no evento, com o
  // "de" e o "para". Devolve { evento } ou { erros }.
  function corrigirSolicitacao(dados, contexto) {
    const base = pedidoDoComercial(dados, contexto);
    if (base.erros) return base;
    const { atual, comercial_id } = base;
    const erros = {};
    const correcao = {};

    const textoDoValor = String(dados.valor == null ? '' : dados.valor).trim();
    if (textoDoValor || typeof atual.valor === 'number') {
      const valor = lerValor(dados.valor);
      const erro = erroNoValor(dados.valor, valor);
      if (erro) erros.valor = erro;
      else if (valor !== atual.valor) correcao.valor = { de: atual.valor, para: valor };
    }

    const garantias = [...new Set(Array.isArray(dados.garantias) ? dados.garantias : [])];
    if (garantias.length || (atual.garantias && atual.garantias.length)) {
      const erro = erroNaGarantia(garantias);
      if (erro) erros.garantias = erro;
      else if (!mesmasGarantias(garantias, atual.garantias)) correcao.garantias = { de: atual.garantias, para: garantias };
    }

    const descricao = String(dados.descricao == null ? '' : dados.descricao).trim();
    if (!descricao) erros.descricao = 'Descreva o crédito solicitado.';
    else if (descricao !== atual.descricao) correcao.descricao = { de: atual.descricao, para: descricao };

    if (!PRIORIDADES.includes(dados.prioridade)) erros.prioridade = 'Escolha a prioridade.';
    else if (dados.prioridade !== atual.prioridade) correcao.prioridade = { de: atual.prioridade, para: dados.prioridade };

    // O prazo só é conferido se mudou: um pedido antigo, com prazo fora da faixa, continua corrigível.
    const prazo = String(dados.prazo_desejado == null ? '' : dados.prazo_desejado);
    if (prazo !== atual.prazo_desejado) {
      const erro = erroNoPrazo(prazo, contexto.dataReferencia);
      if (erro) erros.prazo_desejado = erro;
      else correcao.prazo_desejado = { de: atual.prazo_desejado, para: prazo };
    }

    const motivo = String(dados.motivo == null ? '' : dados.motivo).trim();
    if (!motivo) erros.motivo = 'Diga o que está corrigindo e por quê. Riscos lê esse texto.';
    if (!Object.keys(erros).length && !Object.keys(correcao).length) erros.correcao = 'Nada foi alterado. Mude ao menos um campo.';

    if (Object.keys(erros).length) return { erros };
    return { evento: eventoDoComercial('CORRECAO', atual, comercial_id, motivo, contexto, { correcao }) };
  }

  // Cancela o pedido aberto, com o motivo. Ele sai da fila e dos números de pedidos abertos,
  // mas continua na lista e no histórico. Devolve { evento } ou { erros }.
  function cancelarSolicitacao(dados, contexto) {
    const base = pedidoDoComercial(dados, contexto);
    if (base.erros) return base;
    const motivo = String(dados.motivo == null ? '' : dados.motivo).trim();
    if (!motivo) return { erros: { motivo: 'Diga por que está cancelando. Riscos e a Gestão leem esse texto.' } };
    return { evento: eventoDoComercial('CANCELAMENTO', base.atual, base.comercial_id, motivo, contexto) };
  }

  // O que o Comercial quer saber sem abrir pedido por pedido: Riscos pediu documentos,
  // concluiu a análise ou escreveu na conversa. Sai do histórico, não é gravado; só o que
  // já foi lido fica guardado. O que veio da carga é passado e nasce lido.
  function notificacoesDoComercial(lista, comercial_id, lidas) {
    const jaLidas = lidas || [];
    const avisos = [];
    for (const s of lista) {
      if (s.comercial_id !== comercial_id) continue;
      for (const e of s.historico) {
        // Só pendência e conclusão avisam; o que o próprio Comercial faz (devolver) é Em análise.
        if (e.acao || !e.aplicado || (e.etapa !== 'AGUARDANDO_DOCUMENTOS' && e.etapa !== 'CONCLUIDA')) continue;
        avisos.push({
          id: e.evento_id, data: soData(e.data_evento), solicitacao_id: s.solicitacao_id, autor: e.riscos_id,
          tipo: e.etapa === 'CONCLUIDA' ? 'CONCLUSAO' : 'PENDENCIA', decisao: e.decisao, texto: e.motivo,
          lida: e.origem === 'carga' || jaLidas.includes(e.evento_id),
        });
      }
      for (const m of s.mensagens) {
        if (m.papel !== 'RISCOS' || m.evento_id) continue;
        avisos.push({
          id: m.mensagem_id, data: soData(m.data), solicitacao_id: s.solicitacao_id, autor: m.autor,
          tipo: 'MENSAGEM', texto: m.texto, lida: jaLidas.includes(m.mensagem_id),
        });
      }
    }
    return avisos.sort((a, b) => (a.data === b.data ? (a.id < b.id ? 1 : -1) : (a.data < b.data ? 1 : -1)));
  }

  return {
    ETAPAS,
    notificacoesDoComercial,
    TIPOS,
    DOCUMENTOS_POR_TIPO,
    CINCO_CS,
    MOTIVOS_FREQUENTES,
    GARANTIAS,
    DECISOES,
    CAMPOS_CORRIGIVEIS,
    corrigirSolicitacao,
    cancelarSolicitacao,
    lerValor,
    formatarValor,
    TEXTO_DOCUMENTOS_NA_ABERTURA,
    PRIORIDADES,
    rotulo,
    normalizarId,
    prepararCarga,
    situacaoDasSolicitacoes,
    calcularIndicadores,
    ordenarFila,
    porAnalista,
    SLA_DIAS,
    slaPorAnalista,
    distribuir,
    tempoMedio,
    previsoes,
    previsaoParaNovo,
    faixaDoPrazo,
    abrirSolicitacao,
    registrarEtapa,
    registrarMensagem,
    diasEntre,
    formatarData,
  };
})();

if (typeof module !== 'undefined') module.exports = Dominio;
