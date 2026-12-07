'use strict';

// O que aparece. Cada função recebe a "foto" (os dados já calculados) e o estado
// da tela, e devolve HTML em texto. Aqui ninguém grava, decide regra ou mexe na
// página: regra é com dominio.js; cliques, gravação e foco são com app.js.

var Telas = (function () {
  const D = Dominio;

  // Atalhos de digitação para a pendência: documentos que costumam faltar numa
  // análise de crédito de empresa. O texto continua livre.

  const PORQUE_NAO_VALE = {
    CANCELADO: 'Cancelado: não altera a etapa',
    POSTERIOR: 'Posterior à data de referência: ainda não vale',
    ETAPA_DESCONHECIDA: 'Etapa fora da lista: ignorado',
    SITUACAO_DESCONHECIDA: 'Situação não reconhecida: ignorado',
  };

  const CLASSE_DA_ETAPA = {
    RECEBIDA: 'recebida',
    EM_ANALISE: 'analise',
    AGUARDANDO_DOCUMENTOS: 'documentos',
    CONCLUIDA: 'concluida',
    CANCELADA: 'cancelada',
  };

  const ROTULO_DO_CAMPO = {
    valor: 'Valor da operação', garantias: 'Garantia proposta', descricao: 'Descrição',
    prioridade: 'Prioridade', prazo_desejado: 'Prazo desejado',
  };

  const AVISO_DE_ARMAZENAMENTO = {
    SEM_ARMAZENAMENTO: '<strong>Este navegador não está deixando gravar.</strong> O que você registrar vale só até fechar ou recarregar a página.',
    DADOS_ILEGIVEIS: '<strong>Os registros salvos neste navegador estavam ilegíveis.</strong> Eles foram guardados à parte e a aplicação voltou para a carga inicial.',
  };

  const NOME_DO_FILTRO = { TODAS: 'Todas', ABERTAS: 'Abertas', COM_RISCOS: 'Com Riscos', EM_ATRASO: 'Em atraso', MEUS: 'Meus' };
  // Filtro por analista na Gestão: "ANALISTA:RIS-01".
  const PREFIXO_ANALISTA = 'ANALISTA:';
  const nomeDoFiltro = (filtro) => (filtro.startsWith(PREFIXO_ANALISTA)
    ? 'Analista ' + filtro.slice(PREFIXO_ANALISTA.length)
    : NOME_DO_FILTRO[filtro] || D.rotulo(filtro));

  // Recorte da lista. Fora os primeiros, o filtro é a própria etapa. "Meus" são os
  // pedidos abertos do analista do perfil escolhido em Riscos.
  function filtrar(lista, filtro, perfil) {
    if (filtro === 'TODAS') return lista;
    if (filtro === 'MEUS') return lista.filter((s) => s.aberta && s.responsavel === perfil);
    if (filtro.startsWith(PREFIXO_ANALISTA)) return lista.filter((s) => s.responsavel === filtro.slice(PREFIXO_ANALISTA.length));
    if (filtro === 'ABERTAS') return lista.filter((s) => s.aberta);
    if (filtro === 'COM_RISCOS') return lista.filter((s) => s.comQuem === 'RISCOS');
    if (filtro === 'EM_ATRASO') return lista.filter((s) => s.atrasada);
    return lista.filter((s) => s.etapa === filtro);
  }

  // Campos do formulário de pedido, na ordem da tela: nome no dado e id do controle que recebe o foco.
  const CAMPOS_DO_PEDIDO = [
    { nome: 'empresa_id', id: 'pedido-empresa' },
    { nome: 'tipo', id: 'tipo-' + D.TIPOS[0] },
    { nome: 'valor', id: 'pedido-valor' },
    { nome: 'garantias', id: 'garantias-' + D.GARANTIAS[0] },
    { nome: 'descricao', id: 'pedido-descricao' },
    { nome: 'prioridade', id: 'prioridade-' + D.PRIORIDADES[0] },
    { nome: 'prazo_desejado', id: 'pedido-prazo' },
    { nome: 'anexos', id: 'pedido-anexos' },
  ];

  // Campos da janela de correção. O "correcao" é o erro de quem enviou sem mudar nada.
  const CAMPOS_DA_CORRECAO = [
    { nome: 'correcao', id: 'corrigir-valor' },
    { nome: 'valor', id: 'corrigir-valor' },
    { nome: 'garantias', id: 'corrigir-garantias-' + D.GARANTIAS[0] },
    { nome: 'descricao', id: 'corrigir-descricao' },
    { nome: 'prioridade', id: 'corrigir-prioridade-' + D.PRIORIDADES[0] },
    { nome: 'prazo_desejado', id: 'corrigir-prazo' },
    { nome: 'motivo', id: 'corrigir-motivo' },
  ];

  // ---------- Peças pequenas ----------

  // Todo texto que vem de dado ou de digitação passa por aqui antes de virar HTML.
  function esc(texto) {
    return String(texto == null ? '' : texto).replace(/[&<>"']/g, (c) => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    ));
  }

  const plural = (n, um, varios) => n + ' ' + (n === 1 ? um : varios);
  const data = (texto) => esc(D.formatarData(texto));
  const semAcento = (texto) => String(texto).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const rota = (id) => '#/riscos/' + encodeURIComponent(id);

  const nomeDaEmpresa = (s) => (s.empresa ? s.empresa.nome_fantasia : 'Empresa não cadastrada (' + s.empresa_id + ')');
  const selo = (etapa) => '<span class="selo selo--' + (CLASSE_DA_ETAPA[etapa] || 'outra') + '">' + esc(D.rotulo(etapa)) + '</span>';
  const vazio = (texto) => '<p class="vazio">' + esc(texto) + '</p>';
  const erroDoCampo = (mensagem, campo) => (mensagem ? '<p class="erro" id="erro-' + campo + '">' + esc(mensagem) + '</p>' : '');

  // Sempre escrito, inclusive como "false": sem o atributo, o navegador anuncia como
  // inválido todo campo obrigatório ainda vazio, antes de a pessoa tentar enviar.
  const invalido = (erro) => ' aria-invalid="' + Boolean(erro) + '"';

  // Liga o campo às suas explicações (dica e erro) para o leitor de tela ler junto com o rótulo.
  function descritoPor(...ids) {
    const existentes = ids.filter(Boolean);
    return existentes.length ? ' aria-describedby="' + existentes.join(' ') + '"' : '';
  }

  function situacaoDoPrazo(s) {
    if (!s.aberta) return '';
    if (s.atrasada) return plural(s.diasDeAtraso, 'dia', 'dias') + ' de atraso';
    if (s.diasParaPrazo === 0) return 'vence hoje';
    if (s.diasParaPrazo === 1) return 'vence amanhã';
    return 'vence em ' + s.diasParaPrazo + ' dias';
  }

  function prazo(s) {
    const situacao = situacaoDoPrazo(s);
    return '<span class="prazo' + (s.atrasada ? ' prazo--atrasado' : '') + '">' + data(s.prazo_desejado) +
      (situacao ? ' <small>' + situacao + '</small>' : '') + '</span>';
  }

  // Pedido concluído não está com ninguém.
  function comQuemEsta(s) {
    if (s.comQuem === 'COMERCIAL') return 'Comercial · ' + s.comercial_id;
    if (s.comQuem === 'RISCOS') return 'Riscos';
    return 'Ninguém';
  }

  function tempoNaEtapa(s) {
    if (!s.aberta) return 'desde ' + data(s.desde);
    return s.diasNaEtapa === 0 ? 'desde hoje' : 'há ' + plural(s.diasNaEtapa, 'dia', 'dias');
  }

  const decimal = (n) => String(Math.round(n * 10) / 10).replace('.', ',');

  // Previsão de resposta de um pedido que já está na fila. A conta está em dominio.js.
  function previsao(s, foto) {
    if (s.cancelada) return 'Pedido cancelado';
    if (!s.aberta) return 'Respondido em ' + data(s.desde);
    if (s.comQuem === 'COMERCIAL') return 'Depende do envio dos documentos';
    const p = foto.previsoes[s.solicitacao_id];
    if (!p) return 'Sem pedido concluído na base para estimar';
    const depoisDoPrazo = p.data > s.prazo_desejado;
    return '<span class="previsao' + (depoisDoPrazo ? ' previsao--tarde' : '') + '">' + data(p.data) + ' <small>' +
      (p.naFrente ? plural(p.naFrente, 'pedido', 'pedidos') + ' na frente' : 'é o próximo da fila') +
      (depoisDoPrazo ? ' · depois do prazo desejado' : '') + '</small></span>';
  }

  // Lista de arquivos com botão para baixar. O prefixo evita id repetido quando o mesmo
  // anexo aparece em dois lugares da tela.
  function listaDeAnexos(anexos, prefixo) {
    if (!anexos || !anexos.length) return '';
    const tamanho = (bytes) => Math.max(1, Math.round(bytes / 1024)) + ' KB';
    return '<ul class="anexos" role="list">' + anexos.map((a) => `
      <li><button type="button" class="anexo" id="${prefixo}${esc(a.anexo_id)}" data-acao="baixar-anexo" data-anexo="${esc(a.anexo_id)}" data-nome="${esc(a.nome)}">
        <span class="anexo__nome">${esc(a.nome)}</span> <span class="anexo__tamanho">${tamanho(a.tamanho)}<span class="so-leitor">, baixar</span></span>
      </button></li>`).join('') + '</ul>';
  }

  function seletorDePerfil(id, opcoes, atual, fixo) {
    // Conta de um perfil só: o perfil está no menu da conta, e não há o que trocar.
    if (fixo) return '';
    return `
      <label class="perfil" for="${id}">Perfil simulado
        <select id="${id}">
          ${opcoes.map((p) => `<option${p === atual ? ' selected' : ''}>${esc(p)}</option>`).join('')}
        </select>
      </label>`;
  }

  // Grupo de botões de rádio (tipo, prioridade, nova etapa). O navegador cuida das setas e do foco.
  // dicaQueMuda: a linha de dica existe mesmo vazia, porque app.js troca o texto dela
  // quando a escolha muda, sem redesenhar o formulário.
  // O prefixo dá ids próprios ao mesmo grupo quando ele aparece numa janela por cima do formulário da tela.
  function grupoDeOpcoes(grupo, legenda, valores, marcado, erro, dica, dicaQueMuda, prefixo = '') {
    const temDica = dica || dicaQueMuda;
    const id = prefixo + grupo;
    return `
      <fieldset class="campo${erro ? ' campo--erro' : ''}"${descritoPor(temDica && 'dica-' + id, erro && 'erro-' + id)}>
        <legend>${legenda}</legend>
        ${temDica && !dicaQueMuda ? '<p class="dica" id="dica-' + id + '">' + dica + '</p>' : ''}
        ${erroDoCampo(erro, id)}
        <div class="opcoes">
          ${valores.map((valor) => `
            <label class="opcao" for="${id}-${valor}">
              <input type="radio" name="${grupo}" id="${id}-${valor}" value="${valor}" required${invalido(erro)}${marcado === valor ? ' checked' : ''}>
              ${esc(D.rotulo(valor))}
            </label>`).join('')}
        </div>
        ${dicaQueMuda ? '<p class="dica dica--depois" id="dica-' + id + '">' + (dica || '') + '</p>' : ''}
      </fieldset>`;
  }

  // Grupo de caixas de marcar (garantias): mais de uma pode valer ao mesmo tempo.
  function grupoDeCaixas(grupo, legenda, valores, marcados, erro, prefixo = '') {
    const id = prefixo + grupo;
    return `
      <fieldset class="campo${erro ? ' campo--erro' : ''}"${descritoPor(erro && 'erro-' + id)}>
        <legend>${legenda}</legend>
        ${erroDoCampo(erro, id)}
        <div class="caixas">
          ${valores.map((valor) => `
            <label class="caixa" for="${id}-${valor}">
              <input type="checkbox" name="${grupo}" id="${id}-${valor}" value="${valor}"${invalido(erro)}${marcados.includes(valor) ? ' checked' : ''}>
              ${esc(D.rotulo(valor))}
            </label>`).join('')}
        </div>
      </fieldset>`;
  }

  // Resultado da análise, com marca de formato própria: nunca depende só da cor.
  const MARCA_DO_RESULTADO = { APROVADO: '✓', APROVADO_COM_RESSALVAS: '!', NEGADO: '✕' };
  function resultado(decisao) {
    return `<span class="resultado resultado--${decisao.toLowerCase().replace(/_/g, '-')}"><span aria-hidden="true">${MARCA_DO_RESULTADO[decisao]}</span> ${esc(D.rotulo(decisao))}</span>`;
  }

  // Valor e garantia: os pedidos da planilha não trazem esses campos.
  const valorDe = (s) => esc(D.formatarValor(s.valor));
  const garantiasDe = (s) => (Array.isArray(s.garantias) && s.garantias.length
    ? esc(s.garantias.map((g) => D.rotulo(g)).join(', ')) : 'Não informada');
  const valorNaLinha = (s) => (typeof s.valor === 'number' ? ' · ' + valorDe(s) : '');

  // Botão de filtro. O número é o tamanho da lista que o filtro mostra, e
  // aria-pressed diz ao leitor de tela qual está ligado.
  function chip(acao, filtro, lista, atual, perfil) {
    return `
      <button type="button" class="filtro" id="filtro-${filtro}" data-acao="${acao}" data-filtro="${filtro}" aria-pressed="${atual === filtro}">
        ${esc(nomeDoFiltro(filtro))} <span>${filtrar(lista, filtro, perfil).length}</span>
      </button>`;
  }

  // Frase que diz o que a lista está mostrando. app.js repete esta frase na região de status.
  function resumoDoRecorte(mostrando, total, filtro, busca) {
    if (filtro === 'TODAS' && !busca) return plural(total, 'solicitação', 'solicitações');
    return 'Mostrando ' + mostrando + ' de ' + total +
      (filtro === 'TODAS' ? '' : ' · ' + esc(nomeDoFiltro(filtro))) +
      (busca ? ' · busca por "' + esc(busca) + '"' : '');
  }

  // Resumo no topo do formulário, como recomendam o GOV.UK Design System e o W3C:
  // diz quantos campos faltam e leva a cada um. A mensagem também fica junto do campo.
  function resumoDeErros(erros, campos) {
    const comErro = campos.filter((campo) => erros[campo.nome]);
    if (!comErro.length) return '';
    return `
      <div class="resumo-de-erros" id="resumo-de-erros" role="group" aria-labelledby="titulo-dos-erros" tabindex="-1">
        <h3 id="titulo-dos-erros">Corrija ${plural(comErro.length, 'campo', 'campos')}</h3>
        <ul>
          ${comErro.map((campo) => `<li><button type="button" class="link" id="ir-para-${campo.nome}" data-acao="ir-para-campo" data-campo="${campo.id}">${esc(erros[campo.nome])}</button></li>`).join('')}
        </ul>
      </div>`;
  }

  function bloqueioPorSimulacao(foto) {
    return `
      <div class="bloqueio">
        <p><strong>Simulação de data: só leitura.</strong> Para registrar algo, volte para a data da base.</p>
        <button type="button" class="botao" id="voltar-data-bloqueio" data-acao="voltar-data">Voltar para ${data(foto.dataDaBase)}</button>
      </div>`;
  }

  // ---------- Comercial ----------

  function comercial(foto, tela) {
    // O que espera o Comercial vem primeiro; dentro de cada grupo vale a ordem da fila.
    const minhas = D.ordenarFila(foto.lista.filter((s) => s.comercial_id === tela.perfilComercial))
      .sort((a, b) => Number(Boolean(b.pendencia)) - Number(Boolean(a.pendencia)));
    const naoLidas = avisosDoPerfil(foto, tela).filter((n) => !n.lida).length;
    const enviada = tela.enviada && foto.lista.find((s) => s.solicitacao_id === tela.enviada);
    // O que trava a análise fica no topo: em tela estreita os cartões estão longe, depois do formulário.
    const esperando = minhas.filter((s) => s.pendencia);

    return `
      <div class="cabecalho">
        <h1 id="titulo-da-tela" tabindex="-1">Comercial</h1>
        <div class="cabecalho__direita">
          ${conta(foto, tela)}
          <button type="button" class="botao botao--aviso" id="abrir-notificacoes" data-acao="abrir-notificacoes" aria-haspopup="dialog">Notificações${naoLidas
            ? ` <span class="contagem contagem--aviso" aria-hidden="true">${naoLidas}</span><span class="so-leitor">, ${plural(naoLidas, 'não lida', 'não lidas')}</span>` : ''}</button>
          ${seletorDePerfil('perfil-comercial', foto.carga.perfis.comercial, tela.perfilComercial, foto.areaFixa)}
        </div>
      </div>
      ${esperando.length ? `
        <div class="esperando" id="esperando-voce">
          <p><strong>${plural(esperando.length, 'pedido', 'pedidos')} esperando você</strong></p>
          <button type="button" class="botao" id="ir-para-pendente" data-acao="ir-para-pendente" data-id="${esc(esperando[0].solicitacao_id)}">Ir para o pedido</button>
        </div>` : ''}
      <div class="colunas colunas--pedido">
        <section class="painel" aria-labelledby="titulo-pedido">
          ${enviada ? confirmacaoDoPedido(enviada, foto) : formularioDoPedido(foto, tela)}
        </section>
        <section class="painel" aria-labelledby="titulo-minhas">
          <h2 id="titulo-minhas">Minhas solicitações <span class="contagem">${minhas.length}</span></h2>
          ${minhas.length
            ? '<ul class="cartoes" role="list">' + minhas.map((s) => cartaoDoComercial(s, foto)).join('') + '</ul>'
            : vazio('Este perfil ainda não abriu nenhuma solicitação.')}
        </section>
      </div>`;
  }

  // Avisos do perfil: o que Riscos fez nos pedidos dele, com o que já foi lido descontado.
  function avisosDoPerfil(foto, tela) {
    return D.notificacoesDoComercial(foto.lista, tela.perfilComercial, (tela.lidas || {})[tela.perfilComercial]);
  }

  const TEXTO_DO_AVISO = {
    PENDENCIA: (n) => `${esc(n.autor)} pediu documentos de ${esc(n.solicitacao_id)}`,
    CONCLUSAO: (n) => `${esc(n.autor)} concluiu a análise de ${esc(n.solicitacao_id)}`,
    MENSAGEM: (n) => `${esc(n.autor)} escreveu sobre ${esc(n.solicitacao_id)}`,
  };

  function dialogoDeNotificacoes(foto, tela) {
    const avisos = avisosDoPerfil(foto, tela);
    const naoLidas = avisos.filter((n) => !n.lida).length;
    return `
      <div class="dialogo__dentro dialogo__dentro--largo">
        <button type="button" class="botao botao--discreto dialogo__fechar" id="fechar-dialogo-topo" data-acao="fechar-dialogo">Fechar</button>
        <h2 id="titulo-dialogo" tabindex="-1">Notificações de ${esc(tela.perfilComercial)}</h2>
        <p>${naoLidas ? plural(naoLidas, 'aviso novo', 'avisos novos') : 'Nenhum aviso novo'} · ${plural(avisos.length, 'aviso', 'avisos')} no total.</p>
        ${avisos.length ? `
          <ul class="avisos" role="list">
            ${avisos.map((n) => `
              <li class="aviso${n.lida ? '' : ' aviso--novo'}">
                <p class="aviso__titulo"><strong>${TEXTO_DO_AVISO[n.tipo](n)}</strong>${n.lida ? '' : ' <span class="sua-vez">Novo</span>'}
                  ${n.decisao ? resultado(n.decisao) : ''}</p>
                ${n.texto ? '<p class="aviso__texto">' + esc(n.texto) + '</p>' : ''}
                <p class="apagado">${data(n.data)}</p>
                <button type="button" class="link" id="aviso-${esc(n.id)}" data-acao="abrir-aviso" data-id="${esc(n.solicitacao_id)}" data-aviso="${esc(n.id)}" aria-haspopup="dialog">Abrir ${esc(n.solicitacao_id)}<span class="so-leitor">, aviso de ${esc(n.id)}</span></button>
              </li>`).join('')}
          </ul>` : vazio('Nenhum aviso ainda. Quando Riscos pedir documentos ou concluir uma análise, aparece aqui.')}
        <div class="acoes">
          ${naoLidas ? '<button type="button" class="botao botao--principal" id="marcar-lidas" data-acao="marcar-lidas">Marcar todas como lidas</button>' : ''}
          <button type="button" class="botao botao--discreto" id="fechar-dialogo" data-acao="fechar-dialogo">Fechar</button>
        </div>
      </div>`;
  }

  function formularioDoPedido(foto, tela) {
    if (foto.simulando) return '<h2 id="titulo-pedido">Nova solicitação</h2>' + bloqueioPorSimulacao(foto);

    const rascunho = tela.rascunho;
    const erros = tela.erros;
    const classe = (campo) => 'campo' + (erros[campo] ? ' campo--erro' : '');

    return `
      <h2 id="titulo-pedido">Nova solicitação</h2>
      <form id="form-pedido" novalidate>
        ${resumoDeErros(erros, CAMPOS_DO_PEDIDO)}
        <div class="${classe('empresa_id')}">
          <label for="pedido-empresa">Empresa</label>
          ${erroDoCampo(erros.empresa_id, 'empresa_id')}
          <select id="pedido-empresa" name="empresa_id" required${invalido(erros.empresa_id)}${descritoPor(erros.empresa_id && 'erro-empresa_id')}>
            <option value="">Selecione a empresa</option>
            ${foto.carga.empresas.map((emp) => `<option value="${esc(emp.empresa_id)}"${emp.empresa_id === rascunho.empresa_id ? ' selected' : ''}>${esc(emp.nome_fantasia)}</option>`).join('')}
          </select>
          <div id="dica-empresa">${dicaDaEmpresa(foto, rascunho.empresa_id, tela.perfilComercial)}</div>
        </div>

        ${grupoDeOpcoes('tipo', 'Tipo', D.TIPOS, rascunho.tipo, erros.tipo, esc(DESCRICAO_DO_TIPO[rascunho.tipo] || ''), true)}

        <div class="${classe('valor')}">
          <label for="pedido-valor">Valor da operação</label>
          ${erroDoCampo(erros.valor, 'valor')}
          <div class="moeda">
            <span class="moeda__simbolo" aria-hidden="true">R$</span>
            <input type="text" inputmode="decimal" autocomplete="off" id="pedido-valor" name="valor" value="${esc(rascunho.valor)}" required${invalido(erros.valor)}${descritoPor(erros.valor && 'erro-valor')}>
          </div>
        </div>

        ${grupoDeCaixas('garantias', 'Garantia proposta', D.GARANTIAS, rascunho.garantias, erros.garantias)}

        <div class="${classe('descricao')}">
          <label for="pedido-descricao">Descrição do crédito</label>
          <p class="dica" id="dica-descricao">Produto, prazo da operação e o que mais Riscos precisa saber.</p>
          ${erroDoCampo(erros.descricao, 'descricao')}
          <textarea id="pedido-descricao" name="descricao" rows="3" maxlength="500" required${invalido(erros.descricao)}${descritoPor('dica-descricao', erros.descricao && 'erro-descricao')}>${esc(rascunho.descricao)}</textarea>
        </div>

        <div class="lado-a-lado">
          ${grupoDeOpcoes('prioridade', 'Prioridade', D.PRIORIDADES, rascunho.prioridade, erros.prioridade)}
          <div class="${classe('prazo_desejado')}">
            <label for="pedido-prazo">Prazo desejado</label>
            ${erroDoCampo(erros.prazo_desejado, 'prazo_desejado')}
            <input type="date" id="pedido-prazo" name="prazo_desejado" value="${esc(rascunho.prazo_desejado)}" required${invalido(erros.prazo_desejado)}${descritoPor(erros.prazo_desejado && 'erro-prazo_desejado')}>
          </div>
        </div>

        <div class="${classe('anexos')}">
          <label for="pedido-anexos">Documentos <span class="marca-campo">(opcional)</span></label>
          <div class="documentos" id="documentos-necessarios">${documentosNecessarios(rascunho.tipo)}</div>
          <p class="dica" id="dica-pedido-anexos">PDF, PNG ou JPG, até 1 MB cada.</p>
          ${erroDoCampo(erros.anexos, 'pedido-anexos')}
          ${entradaDeArquivo('pedido-anexos', invalido(erros.anexos) + descritoPor('documentos-necessarios', 'dica-pedido-anexos', erros.anexos && 'erro-pedido-anexos'))}
        </div>

        <div class="previsao-do-pedido" id="previsao-do-pedido" aria-live="polite">${previsaoDoPedido(foto, rascunho)}</div>

        <div class="envio">
          <button type="submit" class="botao botao--principal" id="enviar-pedido">Enviar solicitação</button>
        </div>
      </form>`;
  }

  // Muda enquanto a pessoa escolhe prazo e prioridade: app.js troca só este pedaço.
  function previsaoDoPedido(foto, rascunho) {
    const p = D.previsaoParaNovo(foto.lista, foto.carga.perfis.riscos, foto.dataDaBase, rascunho);
    const prazoValido = /^\d{4}-\d{2}-\d{2}$/.test(rascunho.prazo_desejado);
    const vencido = prazoValido && rascunho.prazo_desejado < foto.dataDaBase;
    const aviso = vencido
      ? '<p class="previsao-do-pedido__aviso">O prazo já passou: o pedido nasce em atraso.</p>'
      : (p && prazoValido && p.data > rascunho.prazo_desejado
        ? '<p class="previsao-do-pedido__aviso">Depois do prazo desejado: combine com Riscos pela conversa.</p>' : '');
    if (!p) return aviso;
    return `
      <p><strong>Resposta prevista: ${data(p.data)}</strong> (em ${plural(p.dias, 'dia', 'dias')})
        <span class="apagado">· ${esc(p.analista)}, ${p.naFrente ? plural(p.naFrente, 'pedido', 'pedidos') + ' na frente' : 'fila livre'}</span></p>
      ${aviso}`;
  }

  // Uma linha só, sobre o tipo escolhido: as três explicações juntas eram um parágrafo.
  const DESCRICAO_DO_TIPO = {
    NOVA_ANALISE: 'Empresa ainda sem limite.',
    REVISAO: 'Mudar valor, prazo ou garantia do limite atual.',
    ATUALIZACAO: 'Análise periódica, com documentos novos.',
  };

  // O que Riscos costuma pedir para o tipo escolhido. Muda junto com o tipo.
  // Os grupos seguem os 5 Cs do crédito, o mesmo jeito de pensar de quem analisa.
  function documentosNecessarios(tipo) {
    const grupos = D.DOCUMENTOS_POR_TIPO[tipo];
    if (!grupos) return '';
    return '<p class="dica" id="titulo-documentos">Riscos costuma pedir:</p>' +
      '<ul class="por-c" aria-labelledby="titulo-documentos">' + grupos.map((g) => `
        <li><span class="por-c__nome">${esc(D.rotulo(g.c))}</span>
          <ul class="etiquetas">${g.itens.map((d) => '<li>' + esc(d) + '</li>').join('')}</ul></li>`).join('') + '</ul>';
  }

  // A mesma empresa pode ter vários pedidos, e eles não se misturam. O aviso evita abrir
  // em dobro sem querer. Pedido de outro gerente aparece só com a situação: descrição,
  // conversa e documentos ficam com quem abriu.
  function dicaDaEmpresa(foto, empresaId, perfil) {
    const emAberto = foto.lista.filter((s) => s.aberta && s.empresa_id === empresaId);
    if (!emAberto.length) return '';
    // Três bastam para conferir; uma lista de dezenas viraria dezenas de paradas de Tab.
    const mostrados = emAberto.slice(0, 3);
    const resto = emAberto.length - mostrados.length;
    const codigo = (s) => (s.comercial_id === perfil
      ? `<button type="button" class="link" id="aberto-${esc(s.solicitacao_id)}" data-acao="ver" data-id="${esc(s.solicitacao_id)}" aria-haspopup="dialog">${esc(s.solicitacao_id)}</button>`
      : '<strong>' + esc(s.solicitacao_id) + '</strong>');
    const dono = (s) => (s.comercial_id === perfil ? 'seu pedido' : 'aberto por ' + esc(s.comercial_id));
    return `
      <div class="dica dica--atencao">
        <p>Esta empresa já tem ${plural(emAberto.length, 'pedido em aberto', 'pedidos em aberto')}:</p>
        <ul class="situacoes">
          ${mostrados.map((s) => `<li>${codigo(s)} · ${esc(D.rotulo(s.etapa))} · ${dono(s)} · analista ${esc(s.responsavel || 'a definir')}</li>`).join('')}
        </ul>
        ${resto ? '<p>E mais ' + resto + '.</p>' : ''}
      </div>`;
  }

  function documentosDaAbertura(s) {
    const m = s.mensagens.find((x) => x.texto === D.TEXTO_DOCUMENTOS_NA_ABERTURA);
    if (!m) return '<p class="apagado">Nenhum documento foi junto. Se Riscos precisar, o pedido volta para você.</p>';
    return '<p>' + plural(m.anexos.length, 'documento enviado', 'documentos enviados') + ': ' + m.anexos.map((a) => esc(a.nome)).join(', ') + '.</p>';
  }

  function confirmacaoDoPedido(s, foto) {
    return `
      <div class="confirmacao">
        <h2 id="titulo-pedido" tabindex="-1">
          <span class="confirmacao__rotulo">Solicitação enviada</span>
          <span class="confirmacao__codigo">${esc(s.solicitacao_id)}</span>
        </h2>
        <p>${esc(nomeDaEmpresa(s))}, ${esc(D.rotulo(s.tipo).toLowerCase())}. Entrou na fila de Riscos como <strong>${esc(D.rotulo(s.etapa))}</strong>${s.atrasada ? ', já em atraso: o prazo desejado é anterior à data de abertura' : ''}.</p>
        <p class="apagado">Daqui em diante é com ${esc(s.responsavel)}, de Riscos. Se faltar documento, o pedido volta para você com o motivo, em "Minhas solicitações", e você responde pela conversa do pedido.</p>
        ${documentosDaAbertura(s)}
        <dl class="ficha">
          <div><dt>Aberta em</dt><dd>${data(s.data_abertura)} por ${esc(s.comercial_id)}</dd></div>
          <div><dt>Prazo desejado</dt><dd>${prazo(s)}</dd></div>
          <div><dt>Analista responsável</dt><dd>${esc(s.responsavel)}</dd></div>
          <div><dt>Previsão de resposta</dt><dd>${previsao(s, foto)}</dd></div>
          <div><dt>Prioridade</dt><dd>${esc(D.rotulo(s.prioridade))}</dd></div>
          <div><dt>Valor da operação</dt><dd>${valorDe(s)}</dd></div>
          <div><dt>Garantia proposta</dt><dd>${garantiasDe(s)}</dd></div>
          <div class="ficha__larga"><dt>Descrição do crédito</dt><dd>${esc(s.descricao)}</dd></div>
        </dl>
        <div class="acoes">
          <button type="button" class="botao botao--principal" id="novo-pedido" data-acao="novo-pedido">Abrir outra solicitação</button>
          ${foto.areaFixa ? '' : `<a class="botao" id="ver-na-fila" href="${rota(s.solicitacao_id)}">Ver na fila de Riscos</a>`}
        </div>
      </div>`;
  }

  // O cartão responde à pergunta do gerente: "o que falta para o meu pedido andar?"
  function cartaoDoComercial(s, foto) {
    let andamento;
    let oQueFazer = '';
    if (s.pendencia) {
      andamento = '<strong>Parado esperando você ' + tempoNaEtapa(s) + '.</strong> Falta: ' + esc(s.pendencia.motivo);
      oQueFazer = esc(s.pendencia.riscos_id) + ' registrou a pendência em ' + data(s.pendencia.desde) +
        '. Envie o documento pela conversa do pedido: ao enviar, ele volta sozinho para Em análise.';
    } else if (s.etapa === 'RECEBIDA') {
      andamento = 'Na fila de ' + esc(s.responsavel) + ' ' + tempoNaEtapa(s) + '. A análise ainda não começou.';
    } else if (s.etapa === 'EM_ANALISE') {
      andamento = 'Em análise com ' + esc(s.responsavel) + ' ' + tempoNaEtapa(s) + '. Nada pendente com você.';
    } else if (s.cancelada) {
      andamento = '<strong>Cancelado</strong> por ' + esc(s.cancelamento.comercial_id) + ' em ' + data(s.cancelamento.data) + '.';
      oQueFazer = esc(s.cancelamento.motivo);
    } else {
      andamento = 'Análise concluída em ' + data(s.desde) + '.' + (s.decisao ? ' Resultado: ' + resultado(s.decisao) + '.' : '');
      if (s.decisao) oQueFazer = esc(s.responsavel) + ': ' + esc(s.parecer);
      if (s.reabrivel) oQueFazer += ' Para pedir nova análise, envie os documentos pela conversa: o pedido reabre com o mesmo analista.';
    }
    const resposta = s.comQuem === 'RISCOS' ? ' · resposta prevista ' + previsao(s, foto) : '';
    const mensagens = s.mensagens.length ? ' · ' + plural(s.mensagens.length, 'mensagem', 'mensagens') : '';

    return `
      <li class="cartao${s.pendencia ? ' cartao--sua-vez' : ''}">
        <div class="cartao__topo">
          <span class="codigo">${esc(s.solicitacao_id)}</span>
          <strong class="cartao__empresa">${esc(nomeDaEmpresa(s))}</strong>
          ${s.pendencia ? '<span class="sua-vez">Sua vez</span>' : ''}
          ${selo(s.etapa)}
        </div>
        <p>${andamento}</p>
        ${s.pendencia ? listaDeAnexos(s.pendencia.anexos, 'cartao-') : ''}
        ${oQueFazer ? '<p class="apagado">' + oQueFazer + '</p>' : ''}
        <p class="cartao__base">${esc(D.rotulo(s.tipo))}${valorNaLinha(s)} · prioridade ${esc(D.rotulo(s.prioridade).toLowerCase())} · prazo ${prazo(s)}${resposta}${mensagens}${s.correcoes ? ' · corrigido ' + plural(s.correcoes, 'vez', 'vezes') : ''}</p>
        <div class="acoes">
          ${s.pendencia ? `<button type="button" class="botao botao--principal" id="responder-${esc(s.solicitacao_id)}" data-acao="responder" data-id="${esc(s.solicitacao_id)}" aria-haspopup="dialog">Enviar documentos<span class="so-leitor"> de ${esc(s.solicitacao_id)}</span></button>` : ''}
          ${s.reabrivel ? `<button type="button" class="botao" id="responder-${esc(s.solicitacao_id)}" data-acao="responder" data-id="${esc(s.solicitacao_id)}" aria-haspopup="dialog">Reabrir com documentos<span class="so-leitor"> de ${esc(s.solicitacao_id)}</span></button>` : ''}
          ${s.aberta && !foto.simulando ? `
            <button type="button" class="botao" id="corrigir-${esc(s.solicitacao_id)}" data-acao="corrigir" data-id="${esc(s.solicitacao_id)}" aria-haspopup="dialog">Corrigir<span class="so-leitor"> ${esc(s.solicitacao_id)}</span></button>
            <button type="button" class="botao" id="cancelar-${esc(s.solicitacao_id)}" data-acao="cancelar-pedido" data-id="${esc(s.solicitacao_id)}" aria-haspopup="dialog">Cancelar pedido<span class="so-leitor"> ${esc(s.solicitacao_id)}</span></button>` : ''}
          <button type="button" class="link" id="ver-${esc(s.solicitacao_id)}" data-acao="ver" data-id="${esc(s.solicitacao_id)}" aria-haspopup="dialog">Ver histórico e conversa<span class="so-leitor"> de ${esc(s.solicitacao_id)}</span></button>
        </div>
      </li>`;
  }

  // ---------- Riscos ----------

  const filaDoFiltro = (foto, tela) => D.ordenarFila(filtrar(foto.lista, tela.filtroRiscos, tela.perfilRiscos));

  // O pedido que aparece ao lado da fila. Sem um escolhido, é o primeiro do filtro: o mais
  // urgente. A busca não entra nessa escolha, para o pedido não trocar a cada letra digitada.
  // Código pedido no endereço que não existe (link antigo, carga restaurada) não cai no primeiro da fila.
  function solicitacaoExibida(foto, tela) {
    if (tela.selecionada) return foto.lista.find((s) => s.solicitacao_id === tela.selecionada) || null;
    return filaDoFiltro(foto, tela)[0] || null;
  }

  function semPedidoAberto(tela) {
    if (!tela.selecionada) return '<h2 id="titulo-detalhe" tabindex="-1">Nenhuma solicitação selecionada</h2>' + vazio('Escolha uma solicitação na fila.');
    return `
      <h2 id="titulo-detalhe" tabindex="-1">${esc(tela.selecionada)} não encontrada</h2>
      <p class="vazio">Esse código não existe nesta base. Pode ter vindo de um link antigo ou de dados apagados.
        <a href="#/riscos">Voltar para a fila</a></p>`;
  }

  // Duas vistas do mesmo trabalho: a fila, por urgência, e o quadro, por etapa.
  function seletorDeVista(tela) {
    const botao = (vista, nome) => `<button type="button" class="vista" id="vista-${vista}" data-acao="trocar-vista" data-vista="${vista}" aria-pressed="${tela.vistaRiscos === vista}">${nome}</button>`;
    return '<div class="vistas" role="group" aria-label="Vista">' + botao('fila', 'Fila') + botao('quadro', 'Quadro') + '</div>';
  }

  function riscos(foto, tela) {
    const exibida = solicitacaoExibida(foto, tela);
    const filtros = ['MEUS', 'COM_RISCOS'].concat(D.ETAPAS, 'TODAS');
    const cabecalho = `
      <div class="cabecalho">
        <h1 id="titulo-da-tela" tabindex="-1">Riscos</h1>
        <div class="cabecalho__direita">
          ${conta(foto, tela)}
          ${seletorDeVista(tela)}
          ${seletorDePerfil('perfil-riscos', foto.carga.perfis.riscos, tela.perfilRiscos, foto.areaFixa)}
        </div>
      </div>`;

    if (tela.vistaRiscos === 'quadro') return cabecalho + quadro(foto, tela);

    return `
      ${cabecalho}
      <div class="colunas colunas--fila">
        <section class="painel painel--fila" id="painel-da-fila" aria-labelledby="titulo-fila">
          <h2 id="titulo-fila">Fila</h2>
          <label class="rotulo" for="busca">Buscar por código ou empresa</label>
          <div class="busca-campo"><input type="search" id="busca" value="${esc(tela.busca)}" autocomplete="off"></div>
          <div class="filtros" role="group" aria-label="Filtrar a fila">
            ${filtros.map((filtro) => chip('filtrar-riscos', filtro, foto.lista, tela.filtroRiscos, tela.perfilRiscos)).join('')}
          </div>
          <div id="resultado-da-fila">${resultadoDaFila(foto, tela)}</div>
        </section>
        <section class="painel" id="painel-detalhe" aria-labelledby="titulo-detalhe">
          ${exibida
            ? ficha(exibida, foto, 'titulo-detalhe') + formularioDeMudanca(exibida, foto, tela) +
              conversa(exibida, foto, tela, { papel: 'RISCOS', autor: tela.perfilRiscos }) + historico(exibida)
            : semPedidoAberto(tela)}
        </section>
      </div>`;
  }

  // Quadro: uma coluna por etapa, cada uma pela ordem de prazo. O cartão é arrastado para
  // outra coluna ou movido pelo botão Mover, que é o caminho de quem não usa mouse.
  function quadro(foto, tela) {
    const doPerfil = filtrar(foto.lista, PREFIXO_ANALISTA + tela.perfilRiscos);
    const lista = tela.filtroQuadro === 'MEUS' ? doPerfil : foto.lista;
    const podeMover = !foto.simulando;
    const recorte = (filtro, nome, quantos) => `
      <button type="button" class="filtro" id="quadro-${filtro.toLowerCase()}" data-acao="filtrar-quadro" data-filtro="${filtro}" aria-pressed="${tela.filtroQuadro === filtro}">
        ${nome} <span>${quantos}</span>
      </button>`;

    return `
      <div class="quadro__topo">
        <div class="filtros" role="group" aria-label="Recortar o quadro">
          ${recorte('TODAS', 'Todas', foto.lista.length)}
          ${recorte('MEUS', 'Meus', doPerfil.length)}
        </div>
        <p class="apagado">${podeMover
          ? 'Arraste o cartão para outra coluna ou use Mover. Aguardando documentos e Concluída abrem uma janela com o que é obrigatório: o que falta, ou o resultado e o parecer.'
          : 'Simulação de data: só leitura.'}</p>
      </div>
      <div class="quadro">
        ${D.ETAPAS.map((etapa) => {
          const cartoes = D.ordenarFila(lista.filter((s) => s.etapa === etapa));
          return `
            <section class="coluna coluna--${CLASSE_DA_ETAPA[etapa]}" id="coluna-${etapa}" data-etapa="${etapa}" aria-labelledby="titulo-coluna-${etapa}">
              <h2 id="titulo-coluna-${etapa}">${esc(D.rotulo(etapa))} <span class="contagem">${cartoes.length}</span></h2>
              ${cartoes.length
                ? '<ol class="coluna__cartoes" role="list">' + cartoes.map((s) => cartaoDoQuadro(s, foto, podeMover)).join('') + '</ol>'
                : '<p class="coluna__vazia">Nenhum pedido.</p>'}
            </section>`;
        }).join('')}
      </div>`;
  }

  function cartaoDoQuadro(s, foto, podeMover) {
    const id = esc(s.solicitacao_id);
    return `
      <li class="cartao-quadro${s.atrasada ? ' cartao-quadro--atrasado' : ''}" id="cartao-${id}" data-id="${id}"${podeMover ? ' draggable="true"' : ''}>
        <a class="cartao-quadro__link" id="abrir-${id}" href="${rota(s.solicitacao_id)}" data-acao="abrir-no-quadro" data-id="${id}" aria-haspopup="dialog"><span class="codigo">${id}</span> <strong>${esc(nomeDaEmpresa(s))}</strong></a>
        ${s.decisao ? '<span class="cartao-quadro__base">' + resultado(s.decisao) + '</span>' : ''}
        ${typeof s.valor === 'number' ? '<span class="cartao-quadro__base">' + valorDe(s) + '</span>' : ''}
        <span class="cartao-quadro__base">${esc(s.responsavel || 'Sem analista')} · prazo ${prazo(s)}</span>
        ${s.comQuem === 'RISCOS' ? '<span class="cartao-quadro__base">resposta ' + previsao(s, foto) + '</span>' : ''}
        ${s.pendencia ? '<span class="cartao-quadro__base">falta: ' + esc(s.pendencia.motivo) + '</span>' : ''}
        ${podeMover ? `<button type="button" class="botao botao--discreto" id="mover-${id}" data-acao="mover" data-id="${id}" aria-haspopup="dialog">Mover<span class="so-leitor"> ${id}</span></button>` : ''}
      </li>`;
  }

  // A parte da fila que muda enquanto a pessoa digita na busca: a frase do recorte e a lista.
  // app.js troca só este pedaço a cada letra, para não recriar o campo de busca.
  function resultadoDaFila(foto, tela) {
    const busca = tela.busca.trim();
    const fila = filaDoFiltro(foto, tela).filter((s) =>
      semAcento(s.solicitacao_id + ' ' + nomeDaEmpresa(s) + ' ' + s.empresa_id).includes(semAcento(busca)));
    const exibida = solicitacaoExibida(foto, tela);

    return `
      <p class="recorte" id="recorte">${resumoDoRecorte(fila.length, foto.lista.length, tela.filtroRiscos, busca)}</p>
      ${fila.length
        ? '<ul class="fila" role="list">' + fila.map((s) => itemDaFila(s, s === exibida)).join('') + '</ul>'
        : filaVazia(tela.filtroRiscos, busca)}`;
  }

  // Lista vazia nunca é beco sem saída: diz por quê e, se houver busca, oferece a saída.
  function filaVazia(filtro, busca) {
    if (!busca) {
      if (filtro === 'MEUS') return vazio('Nenhum pedido aberto com este perfil. Pedidos novos chegam aqui sozinhos.');
      return vazio(filtro === 'COM_RISCOS' ? 'Nada com Riscos agora. A fila está em dia.' : 'Nenhuma solicitação nesse filtro.');
    }
    const emTodas = filtro === 'TODAS';
    return `
      <div class="vazio">
        <p>Nenhuma solicitação ${emTodas ? '' : 'nesse filtro '}com "${esc(busca)}".</p>
        <div class="acoes">
          ${emTodas ? '' : '<button type="button" class="botao" id="buscar-em-todas" data-acao="filtrar-riscos" data-filtro="TODAS">Buscar em todas</button>'}
          <button type="button" class="botao" id="limpar-busca" data-acao="limpar-busca">Limpar a busca</button>
        </div>
      </div>`;
  }

  function itemDaFila(s, estaExibida) {
    return `
      <li>
        <a class="item" id="item-${esc(s.solicitacao_id)}" href="${rota(s.solicitacao_id)}"${estaExibida ? ' aria-current="true"' : ''}>
          <span class="item__topo"><span class="codigo">${esc(s.solicitacao_id)}</span> ${selo(s.etapa)}</span>
          <span class="item__empresa">${esc(nomeDaEmpresa(s))}</span>
          <span class="item__base">${esc(D.rotulo(s.tipo))}${valorNaLinha(s)}${s.prioridade === 'ALTA' ? ' · prioridade alta' : ''} · ${esc(s.responsavel || 'sem analista')} · ${prazo(s)}</span>
        </a>
      </li>`;
  }

  // Ficha do pedido: de quem é, em que etapa está, o que falta e com quem está. É a mesma em
  // Riscos e nas consultas do Comercial e da Gestão (diálogo); só muda o id do título.
  function ficha(s, foto, idDoTitulo) {
    const outros = foto.lista.filter((o) => o.empresa_id === s.empresa_id && o.solicitacao_id !== s.solicitacao_id);

    return `
      <div class="detalhe__topo">
        <div>
          <h2 id="${idDoTitulo}" tabindex="-1"><span class="codigo">${esc(s.solicitacao_id)}</span> ${esc(nomeDaEmpresa(s))}</h2>
          <p class="apagado">${s.empresa ? esc(D.rotulo(s.empresa.segmento)) + ' · ' : ''}${esc(s.empresa_id)}</p>
        </div>
        ${selo(s.etapa)}
      </div>

      ${s.cancelada ? `
        <div class="cancelamento">
          <p><strong>Pedido cancelado</strong> por ${esc(s.cancelamento.comercial_id)} (Comercial) em ${data(s.cancelamento.data)}.</p>
          <p>${esc(s.cancelamento.motivo)}</p>
        </div>` : ''}

      ${s.pendencia ? `
        <div class="pendencia">
          <p><strong>Falta:</strong> ${esc(s.pendencia.motivo)}</p>
          ${listaDeAnexos(s.pendencia.anexos, 'pendencia-')}
          <p>Quem precisa agir: ${esc(s.comercial_id)} (Comercial). Pendência registrada por ${esc(s.pendencia.riscos_id)} em ${data(s.pendencia.desde)}.</p>
        </div>` : ''}

      <dl class="ficha">
        <div><dt>Tipo</dt><dd>${esc(D.rotulo(s.tipo))}</dd></div>
        <div><dt>Prioridade</dt><dd>${esc(D.rotulo(s.prioridade))}</dd></div>
        <div><dt>Aberta em</dt><dd>${data(s.data_abertura)} por ${esc(s.comercial_id)}</dd></div>
        <div><dt>Prazo desejado</dt><dd>${prazo(s)}</dd></div>
        <div><dt>Analista responsável</dt><dd>${esc(s.responsavel || 'Sem analista')}</dd></div>
        <div><dt>Previsão de resposta</dt><dd>${previsao(s, foto)}</dd></div>
        <div><dt>Valor da operação</dt><dd>${valorDe(s)}</dd></div>
        <div><dt>Garantia proposta</dt><dd>${garantiasDe(s)}</dd></div>
        <div class="ficha__larga"><dt>Descrição do crédito</dt><dd>${esc(s.descricao)}</dd></div>
        <div><dt>Com quem está</dt><dd>${esc(comQuemEsta(s))}</dd></div>
        <div><dt>Na etapa</dt><dd>${tempoNaEtapa(s)}</dd></div>
        ${s.correcoes ? '<div><dt>Correções</dt><dd>' + plural(s.correcoes, 'vez', 'vezes') + ', no histórico abaixo</dd></div>' : ''}
        ${s.decisao ? `<div><dt>Resultado da análise</dt><dd>${resultado(s.decisao)}</dd></div>
        <div class="ficha__larga"><dt>Parecer de ${esc(s.responsavel)}</dt><dd>${esc(s.parecer)}</dd></div>` : ''}
        <div class="ficha__larga"><dt>Outros pedidos da empresa</dt><dd>${outros.length
          ? outros.map((o) => '<a href="' + rota(o.solicitacao_id) + '">' + esc(o.solicitacao_id) + '</a> (' + esc(D.rotulo(o.etapa)) + ')').join(', ')
          : 'Nenhum'}</dd></div>
      </dl>`;
  }

  function formularioDeMudanca(s, foto, tela) {
    if (s.cancelada) return '<p class="apagado">Pedido cancelado pelo Comercial: não há etapa para mudar.</p>';
    if (foto.simulando) return bloqueioPorSimulacao(foto);

    // O que foi digitado, e o erro do último envio, só valem para o pedido em que aconteceram.
    const mudanca = tela.mudanca.id === s.solicitacao_id ? tela.mudanca : { etapa: '', motivo: '', decisao: '', erros: {} };
    const erros = mudanca.erros;
    const concluindo = mudanca.etapa === 'CONCLUIDA';
    const pedeMotivo = mudanca.etapa === 'AGUARDANDO_DOCUMENTOS' || concluindo;
    const feito = tela.feito && tela.feito.id === s.solicitacao_id ? tela.feito.texto : '';
    const outrasEtapas = D.ETAPAS.filter((etapa) => etapa !== s.etapa);
    const dicaDaEtapa = s.pendencia ? 'Quando o Comercial enviar pela conversa, o pedido volta sozinho para Em análise.' : '';

    return `
      <form id="form-mudanca" class="mudanca" data-id="${esc(s.solicitacao_id)}" aria-labelledby="titulo-mudanca" novalidate>
        <h3 id="titulo-mudanca">Mudar etapa</h3>
        ${feito ? '<p class="feito" id="feito" tabindex="-1">' + esc(feito) + '</p>' : ''}
        ${erroDoCampo(erros.solicitacao_id, 'solicitacao_id')}

        ${grupoDeOpcoes('etapa', 'Nova etapa', outrasEtapas, mudanca.etapa, erros.etapa, dicaDaEtapa)}

        ${concluindo ? grupoDeOpcoes('decisao', 'Resultado da análise <span class="marca-campo">(obrigatório)</span>', D.DECISOES, mudanca.decisao, erros.decisao) : ''}

        <div class="campo${erros.motivo ? ' campo--erro' : ''}">
          <label for="mudanca-motivo">${concluindo
            ? 'Parecer <span class="marca-campo">(obrigatório)</span>'
            : pedeMotivo
              ? 'O que falta? <span class="marca-campo">(obrigatório)</span>'
              : 'Observação <span class="marca-campo">(opcional)</span>'}</label>
          ${pedeMotivo && !concluindo ? '<p class="dica" id="dica-motivo">O pedido passa para ' + esc(s.comercial_id) + ', que lê este texto na tela do Comercial.</p>' : ''}
          ${concluindo ? '<p class="dica" id="dica-motivo">O que foi analisado e por que esse resultado. ' + esc(s.comercial_id) + ' lê este texto.</p>' : ''}
          ${erroDoCampo(erros.motivo, 'motivo')}
          <textarea id="mudanca-motivo" name="motivo" rows="${concluindo ? 4 : 2}" maxlength="${concluindo ? 1000 : 300}"${pedeMotivo ? ' required' : ''}${invalido(erros.motivo)}${descritoPor(pedeMotivo && 'dica-motivo', erros.motivo && 'erro-motivo')}>${esc(mudanca.motivo)}</textarea>
          ${pedeMotivo && !concluindo ? `
            <div class="motivos" role="group" aria-label="Motivos frequentes">
              ${motivosFrequentes()}
            </div>` : ''}
        </div>

        ${pedeMotivo ? campoDeAnexos('mudanca-anexos', concluindo ? 'Anexar a análise' : 'Anexar o que você achou',
          concluindo ? 'Por exemplo, o parecer de crédito em PDF. Vai junto com o parecer para a conversa do pedido.'
            : 'Por exemplo, o balanço com os erros marcados. Vai junto com o motivo para a conversa do pedido.', erros.anexos) : ''}

        <div class="envio">
          <button type="submit" class="botao botao--principal" id="registrar">Registrar mudança</button>
        </div>
      </form>`;
  }

  // Campo de arquivo, igual no formulário de etapa e na conversa. O navegador não deixa
  // devolver o arquivo escolhido depois de redesenhar, então o erro diz o que escolher de novo.
  function campoDeAnexos(id, rotulo, dica, erro) {
    return `
      <div class="campo${erro ? ' campo--erro' : ''}">
        <label for="${id}">${rotulo} <span class="marca-campo">(opcional)</span></label>
        <p class="dica" id="dica-${id}">${dica} PDF, PNG ou JPG, até 1 MB cada.</p>
        ${erroDoCampo(erro, id)}
        ${entradaDeArquivo(id, invalido(erro) + descritoPor('dica-' + id, erro && 'erro-' + id))}
      </div>`;
  }

  // Atalhos de "O que falta?", nos grupos dos 5 Cs. O número no id segue a lista inteira.
  function motivosFrequentes() {
    let n = 0;
    return D.MOTIVOS_FREQUENTES.map((g) => `
      <div class="por-c__linha" role="group" aria-labelledby="motivos-${g.c}">
        <span class="por-c__nome" id="motivos-${g.c}">${esc(D.rotulo(g.c))}</span>
        <div class="atalhos">${g.itens.map((texto) => `<button type="button" class="atalho" id="motivo-${n++}" data-acao="motivo-frequente" data-texto="${esc(texto)}">${esc(texto)}</button>`).join('')}</div>
      </div>`).join('');
  }

  // O campo de arquivo do navegador some atrás de um botão e de uma linha com os nomes,
  // no desenho da aplicação. O campo continua lá, transparente por cima: clique, teclado e
  // leitor de tela são os dele. A linha de nomes é só visual; app.js a atualiza na escolha.
  function entradaDeArquivo(id, atributos) {
    return `
        <div class="arquivo">
          <input type="file" id="${id}" name="anexos" multiple accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"${atributos}>
          <span class="arquivo__botao" aria-hidden="true">Escolher arquivos</span>
          <span class="arquivo__nomes" aria-hidden="true">${nomesDosArquivos([])}</span>
        </div>`;
  }

  function nomesDosArquivos(arquivos) {
    const nomes = Array.from(arquivos, (a) => a.name);
    if (nomes.length === 0) return 'Nenhum arquivo escolhido';
    return esc(nomes.length === 1 ? nomes[0] : `${nomes.length} arquivos: ${nomes.join(', ')}`);
  }

  // Conversa interna do pedido, entre Comercial e Riscos. "quem" diz em nome de quem a
  // pessoa escreve; sem ele (Gestão), a conversa é só leitura.
  function conversa(s, foto, tela, quem) {
    const estado = tela.conversa.id === s.solicitacao_id ? tela.conversa : { texto: '', erros: {} };
    const erros = estado.erros;
    const feito = tela.conversaFeita && tela.conversaFeita.id === s.solicitacao_id ? tela.conversaFeita.texto : '';
    const papel = (m) => (m.papel === 'COMERCIAL' ? 'Comercial' : 'Riscos');
    const marca = (m) => {
      if (!m.evento_id) return '';
      const ev = s.historico.find((e) => e.evento_id === m.evento_id);
      if (m.papel === 'RISCOS') return '<span class="ressalva">' + (ev && ev.etapa === 'CONCLUIDA' ? 'registrou o parecer' : 'pediu documentos') + '</span>';
      return '<span class="ressalva">' + (ev && ev.motivo.startsWith('Pedido reaberto') ? 'reabriu a análise' : 'devolveu para análise') + '</span>';
    };

    // Balões de conversa: a foto de quem escreveu ao lado, e o que a própria pessoa escreveu à direita.
    const mensagens = s.mensagens.slice().reverse().map((m) => `
      <li class="mensagem${quem && m.autor === quem.autor ? ' mensagem--minha' : ''}">
        ${fotoDoPerfil(foto, m.autor)}
        <div class="mensagem__balao">
          <p class="mensagem__quem"><strong>${esc(m.autor)}</strong> <span class="apagado">${papel(m)} · ${data(m.data)}</span> ${marca(m)}</p>
          ${m.texto ? '<p class="mensagem__texto">' + esc(m.texto) + '</p>' : ''}
          ${listaDeAnexos(m.anexos, 'msg-')}
        </div>
      </li>`).join('');

    let escrever = '';
    if (s.cancelada) {
      escrever = '<p class="apagado">Pedido cancelado: a conversa está encerrada.</p>';
    } else if (foto.simulando) {
      escrever = '<p class="apagado">Simulação de data: só leitura.</p>';
    } else if (!quem) {
      escrever = '<p class="apagado">A Gestão acompanha a conversa; quem escreve são o Comercial e Riscos.</p>';
    } else {
      const podeDevolver = quem.papel === 'COMERCIAL' && (s.etapa === 'AGUARDANDO_DOCUMENTOS' || s.reabrivel);
      const para = quem.papel === 'RISCOS' ? esc(s.comercial_id) + ' (Comercial)' : esc(s.responsavel || 'Riscos') + ' (Riscos)';
      escrever = `
        <form id="form-conversa" class="conversa__form" data-id="${esc(s.solicitacao_id)}" data-papel="${quem.papel}" data-autor="${esc(quem.autor)}" aria-label="Escrever na conversa" novalidate>
          ${feito ? '<p class="feito" id="feito-conversa" tabindex="-1">' + esc(feito) + '</p>' : ''}
          ${erroDoCampo(erros.solicitacao_id, 'conversa-pedido')}
          <div class="campo${erros.texto ? ' campo--erro' : ''}">
            <label for="conversa-texto">Mensagem para ${para}</label>
            ${erroDoCampo(erros.texto, 'conversa-texto')}
            <textarea id="conversa-texto" name="texto" rows="2" maxlength="1000"${invalido(erros.texto)}${descritoPor(erros.texto && 'erro-conversa-texto')}>${esc(estado.texto)}</textarea>
          </div>
          ${campoDeAnexos('conversa-anexos', 'Anexos', podeDevolver ? (s.reabrivel ? 'Os documentos que respondem ao parecer.' : 'O documento que faltava.') : 'Fica guardado neste navegador.', erros.anexos)}
          <div class="envio">
            ${podeDevolver ? '<button type="submit" class="botao botao--principal" id="devolver" name="acao" value="devolver">' + (s.reabrivel ? 'Enviar documentos e reabrir a análise' : 'Enviar documentos e devolver para análise') + '</button>' : ''}
            <button type="submit" class="botao${podeDevolver ? '' : ' botao--principal'}" id="enviar-mensagem" name="acao" value="mensagem">Enviar mensagem</button>
          </div>
        </form>`;
    }

    return `
      <section class="conversa" aria-labelledby="titulo-conversa">
        <h3 id="titulo-conversa">Conversa <span class="contagem">${s.mensagens.length}</span></h3>
        ${escrever}
        ${s.mensagens.length ? '<ol class="mensagens" role="list" aria-label="Mensagens, da mais recente para a mais antiga">' + mensagens + '</ol>' : vazio('Nenhuma mensagem ainda.')}
      </section>`;
  }

  // Mais recente em cima, com a abertura do pedido embaixo. "Etapa atual" marca o evento que
  // define a etapa: o último que vale. Evento que não vale continua na lista com o porquê
  // escrito; o cancelado aparece riscado, o futuro não, porque ainda vai valer.
  function seloDaAcao(e) {
    return '<span class="selo selo--' + (e.acao === 'CANCELAMENTO' ? 'cancelada' : 'outra') + '">' + esc(D.rotulo(e.acao)) + '</span>';
  }

  // O valor de um campo corrigido, como a ficha o mostra.
  function valorCorrigido(campo, valor) {
    if (campo === 'valor') return esc(D.formatarValor(valor));
    if (campo === 'garantias') return Array.isArray(valor) && valor.length ? esc(valor.map((g) => D.rotulo(g)).join(', ')) : 'Não informada';
    if (campo === 'prazo_desejado') return data(valor);
    if (campo === 'prioridade') return esc(D.rotulo(valor));
    return esc(valor);
  }

  function mudancasDaCorrecao(e) {
    const campos = D.CAMPOS_CORRIGIVEIS.filter((campo) => e.correcao && e.correcao[campo]);
    return '<ul class="correcoes" role="list">' + campos.map((campo) =>
      '<li><strong>' + ROTULO_DO_CAMPO[campo] + ':</strong> ' + valorCorrigido(campo, e.correcao[campo].de) +
      ' <span aria-hidden="true">→</span><span class="so-leitor"> passou para </span> ' + valorCorrigido(campo, e.correcao[campo].para) + '</li>').join('') + '</ul>';
  }

  function historico(s) {
    // Correção e cancelamento não definem a etapa; o cancelamento, quando há, é o que define o estado do pedido.
    const validos = s.historico.filter((e) => e.aplicado && !e.acao);
    const cancelamento = s.historico.find((e) => e.aplicado && e.acao === 'CANCELAMENTO');
    const defineAEtapa = cancelamento || validos[validos.length - 1] || null;
    const etapaAtual = '<span class="ressalva ressalva--atual">etapa atual</span>';

    const linhas = s.historico.slice().reverse().map((e) => {
      const riscado = !e.aplicado && e.porque !== 'POSTERIOR';
      return `
        <li${riscado ? ' class="nao-vale"' : ''}>
          <span class="historico__quando">${data(e.data_evento)}</span>
          <span class="historico__oque">
            ${e.acao ? seloDaAcao(e) : selo(e.etapa)}
            ${e.decisao && e.aplicado ? resultado(e.decisao) : ''}
            ${e === defineAEtapa ? etapaAtual : ''}
            ${e.motivo ? '<span class="historico__motivo">' + esc(e.motivo) + '</span>' : ''}
            ${e.acao === 'CORRECAO' ? mudancasDaCorrecao(e) : ''}
            ${e.aplicado ? '' : '<span class="ressalva">' + PORQUE_NAO_VALE[e.porque] + '</span>'}
          </span>
          <span class="historico__quem">${e.comercial_id ? esc(e.comercial_id) + ' (Comercial)' : esc(e.riscos_id)} · ${esc(e.evento_id)}</span>
        </li>`;
    });

    // Todo pedido nasce Recebida. Sem evento que valha, é a abertura que define a etapa.
    linhas.push(`
      <li>
        <span class="historico__quando">${data(s.data_abertura)}</span>
        <span class="historico__oque">${selo('RECEBIDA')} ${defineAEtapa ? '' : etapaAtual} Pedido aberto</span>
        <span class="historico__quem">${esc(s.comercial_id)}</span>
      </li>`);

    return '<h3>Histórico</h3><ol class="historico" role="list">' + linhas.join('') + '</ol>';
  }

  // ---------- Gestão ----------

  // SLA de resposta de cada analista. Conta só os dias em que o pedido esteve na mão dele; o tempo
  // esperando documento do Comercial fica de fora. A meta de 3 dias é hipótese (README).
  function painelDeSla(foto) {
    const linhas = D.slaPorAnalista(foto.lista, foto.carga.perfis.riscos);
    const dias = (n) => plural(n, 'dia', 'dias');
    return `
      <section class="painel painel--sla" aria-labelledby="titulo-sla">
        <h2 id="titulo-sla">SLA de resposta por analista</h2>
        <p class="apagado">Quantos dias cada analista leva para responder (pedir documento ou concluir) a cada vez que um pedido chega nele. Meta: até ${dias(D.SLA_DIAS)}. Só conta o tempo na mão do analista: pedido esperando o Comercial fica de fora, e pedido repassado começa do zero com quem recebeu.</p>
        <div class="rolagem" role="region" aria-label="Tabela de SLA por analista">
          <table>
            <caption class="so-leitor">SLA de resposta, um analista por linha</caption>
            <thead>
              <tr>
                <th scope="col">Analista</th>
                <th scope="col">Respondidas</th>
                <th scope="col">Tempo médio</th>
                <th scope="col">Dentro da meta</th>
                <th scope="col">Em andamento</th>
                <th scope="col">Há mais tempo com ele</th>
              </tr>
            </thead>
            <tbody>
              ${linhas.map((a) => `
              <tr>
                <th scope="row">${esc(a.analista)}</th>
                <td>${a.respondidas}</td>
                <td>${a.tempoMedio === null ? 'Sem resposta ainda' : decimal(a.tempoMedio) + ' dias'}</td>
                <td>${a.respondidas ? a.dentroDoSla + ' de ' + a.respondidas : '—'}</td>
                <td>${a.emAndamento}${a.estouradas ? ` <span class="sla__estouro">(${a.estouradas} além da meta)</span>` : ''}</td>
                <td>${a.maisAntigo ? esc(a.maisAntigo.solicitacao_id) + ', ' + dias(a.maisAntigo.dias) : '—'}</td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </section>`;
  }

  function gestao(foto, tela) {
    const i = foto.indicadores;
    const lista = D.ordenarFila(filtrar(foto.lista, tela.filtroGestao));
    const media = D.tempoMedio(foto.lista);
    const atraso = i.atrasoPorResponsavel;
    const filtros = ['TODAS'].concat(D.ETAPAS);

    // Cada indicador é também um filtro: clicar mostra exatamente os pedidos que ele conta.
    const indicador = (filtro, valor, explicacao) => `
      <button type="button" class="indicador" id="indicador-${filtro}" data-acao="filtrar-gestao" data-filtro="${filtro}" aria-pressed="${tela.filtroGestao === filtro}">
        <span class="indicador__rotulo">${esc(nomeDoFiltro(filtro))}</span>
        <span class="indicador__valor">${valor}</span>
        <span class="indicador__detalhe">${explicacao}</span>
      </button>`;

    return `
      <div class="cabecalho">
        <div>
          <h1 id="titulo-da-tela" tabindex="-1">Gestão</h1>
          <p>Posição em ${data(foto.referencia)}. Clique em um número para ver os pedidos que ele conta.</p>
        </div>
        <div class="cabecalho__direita">${conta(foto, tela)}</div>
      </div>

      <div class="indicadores" role="group" aria-label="Indicadores">
        ${indicador('ABERTAS', i.abertas, 'de ' + plural(i.total, 'solicitação', 'solicitações'))}
        ${indicador('AGUARDANDO_DOCUMENTOS', i.aguardandoDocumentos,
          i.aguardandoDocumentos ? 'paradas com o Comercial' : 'nenhuma parada por documento')}
        ${indicador('EM_ATRASO', i.emAtraso,
          i.emAtraso ? atraso.RISCOS + ' com Riscos · ' + atraso.COMERCIAL + ' com o Comercial' : 'nenhuma passou do prazo')}
      </div>

      <section class="painel painel--analistas" aria-labelledby="titulo-analistas">
        <h2 id="titulo-analistas">Por analista</h2>
        <p class="apagado">Pedido novo vai sozinho para quem tem menos pedidos com Riscos. ${media === null
          ? 'Ainda não há pedido concluído para calcular o tempo médio.'
          : 'Tempo médio da abertura à conclusão: ' + decimal(media) + ' dias.'} Clique num analista para ver os pedidos dele.</p>
        <div class="analistas" role="group" aria-label="Filtrar por analista">
          ${D.porAnalista(foto.lista, foto.carga.perfis.riscos).map((a) => `
            <button type="button" class="analista" id="analista-${esc(a.analista)}" data-acao="filtrar-gestao" data-filtro="${PREFIXO_ANALISTA}${esc(a.analista)}" aria-pressed="${tela.filtroGestao === PREFIXO_ANALISTA + a.analista}">
              <span class="analista__nome">${esc(a.analista)}</span>
              <span class="analista__numeros">
                <span><strong>${a.comRiscos}</strong> na fila</span>
                <span><strong>${a.esperandoComercial}</strong> esperando o Comercial</span>
                <span${a.emAtraso ? ' class="analista__atraso"' : ''}><strong>${a.emAtraso}</strong> em atraso</span>
                <span><strong>${a.concluidas}</strong> concluídas</span>
              </span>
            </button>`).join('')}
        </div>
      </section>

      ${painelDeSla(foto)}

      <section class="painel" aria-labelledby="titulo-lista">
        <div class="lista__topo">
          <h2 id="titulo-lista">Solicitações</h2>
          <div class="filtros" role="group" aria-label="Filtrar por etapa">
            ${filtros.map((filtro) => chip('filtrar-gestao', filtro, foto.lista, tela.filtroGestao)).join('')}
          </div>
        </div>
        <p class="recorte"><span id="recorte">${resumoDoRecorte(lista.length, i.total, tela.filtroGestao, '')}</span>
          ${tela.filtroGestao === 'TODAS' ? '' : '<button type="button" class="link" id="limpar-filtro" data-acao="filtrar-gestao" data-filtro="TODAS">Limpar filtro</button>'}</p>
        ${lista.length ? `
          <div class="rolagem" role="region" aria-label="Tabela de solicitações">
            <table>
              <caption class="so-leitor">Solicitações, da mais urgente para a menos urgente</caption>
              <thead>
                <tr>
                  <th scope="col">Solicitação</th>
                  <th scope="col">Empresa</th>
                  <th scope="col">Etapa</th>
                  <th scope="col">Com quem está</th>
                  <th scope="col">Analista</th>
                  <th scope="col">Na etapa</th>
                  <th scope="col">Prazo desejado</th>
                  <th scope="col">Tipo</th>
                  <th scope="col" class="numero">Valor</th>
                  <th scope="col">Prioridade</th>
                </tr>
              </thead>
              <tbody>${lista.map(linhaDaGestao).join('')}</tbody>
            </table>
          </div>` : vazio('Nenhuma solicitação nesse filtro.')}
      </section>`;
  }

  function linhaDaGestao(s) {
    return `
      <tr${s.atrasada ? ' class="atrasada"' : ''}>
        <th scope="row"><button type="button" class="link codigo" id="ver-${esc(s.solicitacao_id)}" data-acao="ver" data-id="${esc(s.solicitacao_id)}" aria-haspopup="dialog">${esc(s.solicitacao_id)}</button></th>
        <td>${esc(nomeDaEmpresa(s))}</td>
        <td>${selo(s.etapa)}${s.decisao ? '<div class="resultado-na-tabela">' + resultado(s.decisao) + '</div>' : ''}</td>
        <td>${esc(comQuemEsta(s))}</td>
        <td>${esc(s.responsavel || '')}</td>
        <td>${tempoNaEtapa(s)}</td>
        <td>${prazo(s)}</td>
        <td>${esc(D.rotulo(s.tipo))}</td>
        <td class="numero">${typeof s.valor === 'number' ? valorDe(s) : '<span class="apagado" aria-hidden="true">–</span><span class="so-leitor">Não informado</span>'}</td>
        <td>${esc(D.rotulo(s.prioridade))}</td>
      </tr>`;
  }

  // ---------- Topo: data e avisos ----------

  // Texto do botão da data de referência.
  // Quem está conectado: um botão redondo no cabeçalho da tela. O menu mostra o e-mail, o
  // perfil e a área, e é dele que se sai. A conta de teste usa o perfil escolhido na tela.
  const GESTOR = 'GES-01';
  const PAPEL = { comercial: 'Comercial', riscos: 'Riscos', gestao: 'Gestão' };
  // A foto de um perfil, sempre com alt vazio: o nome de quem é já está escrito ao lado.
  const fotoDoPerfil = (foto, perfil, classe = '') =>
    `<img class="foto${classe ? ' ' + classe : ''}" src="${esc(foto.fotos[perfil] || '')}" alt="" width="40" height="40">`;

  function conta(foto, tela) {
    const sessao = foto.sessao;
    if (!sessao) return '';
    const perfil = sessao.perfil || (tela.area === 'comercial' ? tela.perfilComercial : tela.area === 'riscos' ? tela.perfilRiscos : GESTOR);
    return `
          <div class="conta">
            <button type="button" class="conta__botao" id="conta" data-acao="menu-conta" aria-label="Conta de ${esc(sessao.email)}" aria-expanded="${tela.menuConta}" aria-controls="menu-conta">${fotoDoPerfil(foto, perfil)}</button>
            ${tela.menuConta ? `
              <div class="conta__menu" id="menu-conta" role="group" aria-label="Conta">
                <div class="conta__quem">
                  ${fotoDoPerfil(foto, perfil, 'foto--grande')}
                  <div>
                    <p class="conta__email">${esc(sessao.email)}</p>
                    <dl class="conta__dados">
                      <div><dt>Perfil</dt> <dd>${esc(perfil)}</dd></div>
                      <div><dt>Área</dt> <dd>${PAPEL[tela.area]}</dd></div>
                    </dl>
                  </div>
                </div>
                <div class="conta__foto">
                  <button type="button" class="botao botao--discreto" id="escolher-foto" data-acao="escolher-foto">Trocar foto</button>
                  ${foto.fotoPropria ? '<button type="button" class="link" id="remover-foto" data-acao="remover-foto">Voltar para a foto padrão</button>' : ''}
                  <input type="file" id="arquivo-foto" accept="image/png,image/jpeg,image/webp" hidden>
                </div>
                ${tela.erroFoto ? '<p class="erro" id="erro-foto" role="alert">' + esc(tela.erroFoto) + '</p>' : ''}
                <label class="conta__som"><input type="checkbox" id="conta-som"${tela.som ? ' checked' : ''}> Som de notificação</label>
                <button type="button" class="botao conta__sair" id="sair" data-acao="sair">Sair</button>
              </div>` : ''}
          </div>`;
  }

  // Tela de entrada. Os erros seguem o padrão dos formulários: resumo no topo e cada um no seu campo.
  function entrada(estado) {
    const erros = estado.erros || {};
    const campo = (id, nome, rotulo, tipo, autocomplete, valor) => `
      <div class="campo${erros[nome] ? ' campo--erro' : ''}">
        <label for="${id}">${rotulo}</label>
        ${erroDoCampo(erros[nome], nome)}
        <input id="${id}" name="${nome}" type="${tipo}" autocomplete="${autocomplete}" required${valor !== undefined ? ' value="' + esc(valor) + '"' : ''}${invalido(erros[nome])}${erros[nome] ? ' aria-describedby="erro-' + nome + '"' : ''}>
      </div>`;
    return `
      <div class="entrada__cartao">
        <img class="entrada__logo" src="assets/santander.svg" alt="Santander" width="136" height="24">
        <h1 id="titulo-entrada" tabindex="-1">Workbench de Crédito <span>Atacado</span></h1>
        <p class="apagado">Entre com seu e-mail e senha.</p>
        <form id="form-entrada" aria-labelledby="titulo-entrada" novalidate>
          ${erros.acesso ? '<p class="erro erro--resumo" id="erro-acesso" role="alert" tabindex="-1">' + esc(erros.acesso) + '</p>' : ''}
          ${campo('entrada-email', 'email', 'E-mail', 'email', 'username', estado.email || '')}
          ${campo('entrada-senha', 'senha', 'Senha', 'password', 'current-password')}
          <button type="submit" class="botao botao--principal" id="entrar"${estado.conferindo ? ' aria-disabled="true"' : ''}>${estado.conferindo ? 'Conferindo…' : 'Entrar'}</button>
        </form>
        <p class="entrada__nota">Demonstração: a senha é conferida no navegador, por hash, e nunca fica escrita no código. Em produção quem confere é o servidor.</p>
      </div>`;
  }

  function relogio(foto) {
    return (foto.simulando ? 'Simulando ' : 'Referência ') + '<strong>' + data(foto.referencia) + '</strong>';
  }

  function faixaDeSimulacao(foto) {
    if (!foto.simulando) return '';
    return `
      <div class="faixa faixa--simulacao">
        <p><strong>Simulando o dia ${data(foto.referencia)}.</strong> Só leitura: etapas, atrasos e indicadores foram recalculados para esse dia. A data da base é ${data(foto.dataDaBase)}.</p>
        <button type="button" class="botao" id="voltar-data" data-acao="voltar-data">Voltar para ${data(foto.dataDaBase)}</button>
      </div>`;
  }

  // aviso vem do armazenamento: null, 'SEM_ARMAZENAMENTO' ou 'DADOS_ILEGIVEIS'.
  function avisoDeArmazenamento(aviso) {
    return aviso ? '<div class="faixa faixa--alerta" role="alert"><p>' + AVISO_DE_ARMAZENAMENTO[aviso] + '</p></div>' : '';
  }

  // ---------- Diálogos ----------

  function dialogoDeData(foto, tela) {
    const erro = tela.dialogo.erro;
    return `
      <form id="form-data" class="dialogo__dentro" novalidate>
        <h2 id="titulo-dialogo" tabindex="-1">Data de referência</h2>
        <p>É o "hoje" da aplicação. A base define <strong>${data(foto.dataDaBase)}</strong>, e é dessa data que tudo parte.</p>
        <div class="campo${erro ? ' campo--erro' : ''}">
          <label for="data-simulada">Simular outro dia</label>
          <p class="dica" id="dica-data">Recalcula etapas, atrasos e indicadores para o dia escolhido, só para leitura. Pedidos e eventos novos usam sempre a data da base.</p>
          ${erroDoCampo(erro, 'data')}
          <input type="date" id="data-simulada" name="dia" min="${esc(foto.dataDaBase)}" value="${esc(tela.dialogo.dia || foto.referencia)}" required${invalido(erro)}${descritoPor('dica-data', erro && 'erro-data')}>
        </div>
        <div class="acoes">
          <button type="submit" class="botao botao--principal" id="simular">Simular</button>
          ${foto.simulando ? '<button type="button" class="botao" id="voltar-data-dialogo" data-acao="voltar-data">Voltar para ' + data(foto.dataDaBase) + '</button>' : ''}
          <button type="button" class="botao botao--discreto" id="fechar-dialogo" data-acao="fechar-dialogo">Fechar</button>
        </div>
      </form>`;
  }

  // O que foi tratado na carga e o que existe só neste navegador.
  function dialogoDeDados(foto, tela) {
    const t = foto.carga.tratamentos;
    const eventosDaCarga = foto.lista.flatMap((s) => s.historico.filter((e) => e.origem === 'carga'));
    const semEfeito = eventosDaCarga.filter((e) => !e.aplicado);

    const repetidas = t.repetidas.map((r) =>
      'linha ' + r.linha + ' (' + esc(r.solicitacao_id) + (r.identica ? '' : ', com conteúdo diferente da primeira') + ')').join(' e ');
    const chaves = t.chavesNormalizadas.map((c) =>
      '<li><code>"' + esc(c.de) + '"</code> virou <code>' + esc(c.para) + '</code> (' + esc(c.aba) + ', linha ' + c.linha + ')</li>').join('');
    const orfaos = t.eventosSemPedido.map((e) => esc(e.evento_id)).concat(t.solicitacoesSemEmpresa.map((s) => esc(s.solicitacao_id)));

    const criados = [];
    if (foto.registros.solicitacoes.length) criados.push(plural(foto.registros.solicitacoes.length, 'pedido', 'pedidos'));
    if (foto.registros.eventos.length) criados.push(plural(foto.registros.eventos.length, 'evento', 'eventos'));
    if (foto.registros.mensagens.length) criados.push(plural(foto.registros.mensagens.length, 'mensagem', 'mensagens'));

    let acoes;
    if (tela.dialogo.confirmar) {
      acoes = `
        <p class="pergunta">Apagar o que foi criado aqui e voltar à carga inicial?</p>
        <div class="acoes">
          <button type="button" class="botao botao--perigo" id="restaurar-sim" data-acao="restaurar-sim">Sim, apagar</button>
          <button type="button" class="botao" id="restaurar-nao" data-acao="restaurar-nao">Cancelar</button>
        </div>`;
    } else {
      // A simulação de data é só leitura: nela nada é gravado nem apagado.
      const podeRestaurar = criados.length > 0 && !foto.simulando;
      acoes = `
        ${criados.length && foto.simulando ? '<p>Para restaurar a carga inicial, volte para a data da base.</p>' : ''}
        <div class="acoes">
          ${podeRestaurar ? '<button type="button" class="botao" id="restaurar" data-acao="restaurar">Restaurar a carga inicial</button>' : ''}
          <button type="button" class="botao botao--discreto" id="fechar-dialogo" data-acao="fechar-dialogo">Fechar</button>
        </div>`;
    }

    return `
      <div class="dialogo__dentro">
        <h2 id="titulo-dialogo" tabindex="-1">Sobre os dados</h2>

        <h3>Carga inicial</h3>
        <p>Vem de <code>${esc(foto.carga.origem)}</code>, convertida sem alterar o arquivo. Data de referência da base: ${data(foto.dataDaBase)}.</p>
        <ul class="lista-simples">
          <li><strong>${t.linhasDeSolicitacoes} linhas viraram ${plural(foto.carga.solicitacoes.length, 'pedido', 'pedidos')}.</strong>
            ${t.repetidas.length ? 'Repetem um pedido que já existia: ' + repetidas + '.' : 'Nenhuma linha repetida.'}</li>
          <li><strong>${plural(t.chavesNormalizadas.length, 'identificador corrigido', 'identificadores corrigidos')}</strong> antes de relacionar as abas (espaços e maiúsculas):
            <ul>${chaves}</ul></li>
          <li><strong>${plural(eventosDaCarga.length, 'evento', 'eventos')}.</strong>
            ${semEfeito.length
              ? 'Em ' + data(foto.referencia) + ', ' + plural(semEfeito.length, 'não muda', 'não mudam') + ' a etapa: ' +
                semEfeito.map((e) => esc(e.evento_id) + ' (' + PORQUE_NAO_VALE[e.porque].toLowerCase() + ')').join('; ') + '.'
              : 'Todos valem em ' + data(foto.referencia) + '.'}</li>
          ${orfaos.length ? '<li><strong>Sem par na planilha</strong> (evento sem pedido ou pedido sem empresa): ' + orfaos.join(', ') + '.</li>' : ''}
        </ul>

        <h3>Neste navegador</h3>
        ${tela.dialogo.feito ? '<p class="feito" id="feito-dialogo" tabindex="-1">' + esc(tela.dialogo.feito) + '</p>' : ''}
        <p>${criados.length
          ? 'O que foi criado na aplicação: ' + criados.join(' e ') + '. Fica no armazenamento local deste navegador; a carga não é copiada para lá.'
          : 'Nada foi criado na aplicação ainda.'}</p>
        ${acoes}
      </div>`;
  }

  // O pedido aberto a partir do quadro: o mesmo que a fila mostra ao lado, numa janela.
  function dialogoDoPedido(foto, tela) {
    const s = foto.lista.find((x) => x.solicitacao_id === tela.dialogo.id);
    if (!s) return dialogoDeConsulta(foto, tela);
    return `
      <div class="dialogo__dentro dialogo__dentro--largo">
        <button type="button" class="botao botao--discreto dialogo__fechar" id="fechar-dialogo-topo" data-acao="fechar-dialogo">Fechar</button>
        ${ficha(s, foto, 'titulo-dialogo')}
        ${formularioDeMudanca(s, foto, tela)}
        ${conversa(s, foto, tela, { papel: 'RISCOS', autor: tela.perfilRiscos })}
        ${historico(s)}
        <div class="acoes">
          <a class="botao" id="abrir-na-fila" href="${rota(s.solicitacao_id)}">Abrir na fila</a>
          <button type="button" class="botao botao--discreto" id="fechar-dialogo" data-acao="fechar-dialogo">Fechar</button>
        </div>
      </div>`;
  }

  // Mover pelo quadro: o mesmo formulário de etapa da fila, com as mesmas regras.
  function dialogoDeMover(foto, tela) {
    const s = foto.lista.find((x) => x.solicitacao_id === tela.dialogo.id);
    if (!s) return dialogoDeConsulta(foto, tela);
    return `
      <div class="dialogo__dentro">
        <h2 id="titulo-dialogo" tabindex="-1">Mover ${esc(s.solicitacao_id)}</h2>
        <p>${esc(nomeDaEmpresa(s))}, hoje em <strong>${esc(D.rotulo(s.etapa))}</strong>.</p>
        ${formularioDeMudanca(s, foto, tela)}
        <div class="acoes"><button type="button" class="botao botao--discreto" id="fechar-dialogo" data-acao="fechar-dialogo">Cancelar</button></div>
      </div>`;
  }

  // O que a janela de correção mostra antes de a pessoa mexer: o pedido como está agora.
  function valoresDoPedido(s) {
    return {
      id: s.solicitacao_id,
      valor: typeof s.valor === 'number' ? s.valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '',
      garantias: Array.isArray(s.garantias) ? s.garantias : [],
      descricao: s.descricao,
      prioridade: s.prioridade,
      prazo_desejado: s.prazo_desejado,
      motivo: '',
      erros: {},
    };
  }

  // Janela de quem está corrigindo ou cancelando: se o pedido deixou de estar aberto (outra aba,
  // por exemplo), só diz isso e deixa fechar.
  function janelaDoAjuste(s, titulo, corpo) {
    return `
      <div class="dialogo__dentro">
        <h2 id="titulo-dialogo" tabindex="-1">${titulo} ${esc(s.solicitacao_id)}</h2>
        ${corpo}
      </div>`;
  }
  const fecharJanela = (rotulo) => '<button type="button" class="botao botao--discreto" id="fechar-dialogo" data-acao="fechar-dialogo">' + rotulo + '</button>';

  function dialogoDeCorrecao(foto, tela) {
    const s = foto.lista.find((x) => x.solicitacao_id === tela.dialogo.id);
    if (!s) return dialogoDeConsulta(foto, tela);
    if (foto.simulando) return janelaDoAjuste(s, 'Corrigir', bloqueioPorSimulacao(foto) + '<div class="acoes">' + fecharJanela('Fechar') + '</div>');
    if (!s.aberta) return janelaDoAjuste(s, 'Corrigir', '<p>Este pedido não está mais aberto, então não há o que corrigir.</p><div class="acoes">' + fecharJanela('Fechar') + '</div>');

    const c = tela.correcao.id === s.solicitacao_id ? tela.correcao : valoresDoPedido(s);
    const erros = c.erros;
    const classe = (campo) => 'campo' + (erros[campo] ? ' campo--erro' : '');
    return janelaDoAjuste(s, 'Corrigir', `
      <p>${esc(nomeDaEmpresa(s))}, hoje em <strong>${esc(D.rotulo(s.etapa))}</strong>. A correção vira um evento no histórico, com o valor de antes e o de depois, e Riscos vê o que mudou. Empresa e tipo não se corrigem: para trocar um deles, cancele e abra outra solicitação.</p>
      <form id="form-correcao" data-id="${esc(s.solicitacao_id)}" novalidate>
        ${resumoDeErros(erros, CAMPOS_DA_CORRECAO)}
        ${erroDoCampo(erros.solicitacao_id, 'correcao-pedido')}

        <div class="${classe('valor')}">
          <label for="corrigir-valor">Valor da operação</label>
          ${erroDoCampo(erros.valor, 'corrigir-valor')}
          <div class="moeda">
            <span class="moeda__simbolo" aria-hidden="true">R$</span>
            <input type="text" inputmode="decimal" autocomplete="off" id="corrigir-valor" name="valor" value="${esc(c.valor)}"${invalido(erros.valor)}${descritoPor(erros.valor && 'erro-corrigir-valor')}>
          </div>
        </div>

        ${grupoDeCaixas('garantias', 'Garantia proposta', D.GARANTIAS, c.garantias, erros.garantias, 'corrigir-')}

        <div class="${classe('descricao')}">
          <label for="corrigir-descricao">Descrição do crédito</label>
          ${erroDoCampo(erros.descricao, 'corrigir-descricao')}
          <textarea id="corrigir-descricao" name="descricao" rows="3" maxlength="500" required${invalido(erros.descricao)}${descritoPor(erros.descricao && 'erro-corrigir-descricao')}>${esc(c.descricao)}</textarea>
        </div>

        <div class="lado-a-lado">
          ${grupoDeOpcoes('prioridade', 'Prioridade', D.PRIORIDADES, c.prioridade, erros.prioridade, '', false, 'corrigir-')}
          <div class="${classe('prazo_desejado')}">
            <label for="corrigir-prazo">Prazo desejado</label>
            ${erroDoCampo(erros.prazo_desejado, 'corrigir-prazo')}
            <input type="date" id="corrigir-prazo" name="prazo_desejado" value="${esc(c.prazo_desejado)}" required${invalido(erros.prazo_desejado)}${descritoPor(erros.prazo_desejado && 'erro-corrigir-prazo')}>
          </div>
        </div>

        <div class="${classe('motivo')}">
          <label for="corrigir-motivo">Motivo da correção <span class="marca-campo">(obrigatório)</span></label>
          <p class="dica" id="dica-corrigir-motivo">O que estava errado e por quê. Fica no histórico do pedido.</p>
          ${erroDoCampo(erros.motivo, 'corrigir-motivo')}
          <textarea id="corrigir-motivo" name="motivo" rows="2" maxlength="300" required${invalido(erros.motivo)}${descritoPor('dica-corrigir-motivo', erros.motivo && 'erro-corrigir-motivo')}>${esc(c.motivo)}</textarea>
        </div>

        <div class="envio">
          <button type="submit" class="botao botao--principal" id="registrar-correcao">Registrar correção</button>
          ${fecharJanela('Fechar sem corrigir')}
        </div>
      </form>`);
  }

  function dialogoDeCancelamento(foto, tela) {
    const s = foto.lista.find((x) => x.solicitacao_id === tela.dialogo.id);
    if (!s) return dialogoDeConsulta(foto, tela);
    if (foto.simulando) return janelaDoAjuste(s, 'Cancelar', bloqueioPorSimulacao(foto) + '<div class="acoes">' + fecharJanela('Fechar') + '</div>');
    if (!s.aberta) return janelaDoAjuste(s, 'Cancelar', '<p>Este pedido não está mais aberto, então não há o que cancelar.</p><div class="acoes">' + fecharJanela('Fechar') + '</div>');

    const c = tela.cancelamento.id === s.solicitacao_id ? tela.cancelamento : { motivo: '', erros: {} };
    const erros = c.erros;
    return janelaDoAjuste(s, 'Cancelar', `
      <p>${esc(nomeDaEmpresa(s))}, hoje em <strong>${esc(D.rotulo(s.etapa))}</strong>. Cancelar tira o pedido da fila de Riscos e dos números de pedidos abertos. Ele continua na lista e no histórico, com o seu motivo, e não volta: para pedir de novo, abra outra solicitação.</p>
      <form id="form-cancelamento" data-id="${esc(s.solicitacao_id)}" novalidate>
        ${erroDoCampo(erros.solicitacao_id, 'cancelamento-pedido')}
        <div class="campo${erros.motivo ? ' campo--erro' : ''}">
          <label for="cancelar-motivo">Motivo do cancelamento <span class="marca-campo">(obrigatório)</span></label>
          <p class="dica" id="dica-cancelar-motivo">Riscos e a Gestão leem este texto.</p>
          ${erroDoCampo(erros.motivo, 'cancelar-motivo')}
          <textarea id="cancelar-motivo" name="motivo" rows="3" maxlength="300" required${invalido(erros.motivo)}${descritoPor('dica-cancelar-motivo', erros.motivo && 'erro-cancelar-motivo')}>${esc(c.motivo)}</textarea>
        </div>
        <div class="envio">
          <button type="submit" class="botao botao--principal" id="registrar-cancelamento">Cancelar ${esc(s.solicitacao_id)}</button>
          ${fecharJanela('Manter o pedido')}
        </div>
      </form>`);
  }

  function dialogoDeConsulta(foto, tela) {
    const s = foto.lista.find((x) => x.solicitacao_id === tela.dialogo.id);
    if (!s) {
      return `
        <div class="dialogo__dentro">
          <h2 id="titulo-dialogo" tabindex="-1">Solicitação não encontrada</h2>
          <div class="acoes"><button type="button" class="botao" id="fechar-dialogo" data-acao="fechar-dialogo">Fechar</button></div>
        </div>`;
    }
    // No Comercial, o dono do pedido escreve em nome do perfil; na Gestão, só lê.
    const quem = tela.area === 'comercial' && s.comercial_id === tela.perfilComercial
      ? { papel: 'COMERCIAL', autor: tela.perfilComercial }
      : null;
    return `
      <div class="dialogo__dentro dialogo__dentro--largo">
        <button type="button" class="botao botao--discreto dialogo__fechar" id="fechar-dialogo-topo" data-acao="fechar-dialogo">Fechar</button>
        ${ficha(s, foto, 'titulo-dialogo')}
        ${conversa(s, foto, tela, quem)}
        ${historico(s)}
        <div class="acoes">
          ${foto.areaFixa ? '' : `<a class="botao" id="abrir-em-riscos" href="${rota(s.solicitacao_id)}">Abrir em Riscos</a>`}
          <button type="button" class="botao botao--discreto" id="fechar-dialogo" data-acao="fechar-dialogo">Fechar</button>
        </div>
      </div>`;
  }

  return {
    comercial,
    riscos,
    resultadoDaFila,
    previsaoDoPedido,
    dicaDaEmpresa,
    documentosNecessarios,
    nomesDosArquivos,
    descricaoDoTipo: (tipo) => DESCRICAO_DO_TIPO[tipo] || '',
    gestao,
    relogio,
    entrada,
    faixaDeSimulacao,
    avisoDeArmazenamento,
    dialogos: { data: dialogoDeData, dados: dialogoDeDados, consulta: dialogoDeConsulta, notificacoes: dialogoDeNotificacoes, mover: dialogoDeMover, pedido: dialogoDoPedido, corrigir: dialogoDeCorrecao, cancelar: dialogoDeCancelamento },
  };
})();
