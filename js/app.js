'use strict';

// O que acontece. Guarda o estado da tela, ouve cliques, digitação e envios,
// grava pelo armazenamento e manda redesenhar. O ciclo é sempre o mesmo:
//
//   a pessoa faz algo  ->  muda o estado da tela ou grava  ->  desenhar()
//
// desenhar() lê tudo de novo do armazenamento e refaz a tela inteira. É por isso
// que Comercial, Riscos e Gestão nunca mostram números diferentes.
// A única exceção é a busca da fila: a cada letra só a lista é refeita, porque
// recriar o campo no meio da digitação embaralha o texto no teclado do celular.
// Regra de negócio fica em dominio.js; o HTML, em telas.js.

(function () {
  const D = Dominio;
  const carga = D.prepararCarga(CARGA_BRUTA);
  const DATA_DA_BASE = carga.dataReferencia;
  const AREAS = ['comercial', 'riscos', 'gestao'];
  const NOME_DA_AREA = { comercial: 'Comercial', riscos: 'Riscos', gestao: 'Gestão' };

  let localStorageDoNavegador = null;
  try {
    localStorageDoNavegador = window.localStorage;
  } catch (erro) {
    // Alguns navegadores bloqueiam o acesso; a aplicação segue em memória e avisa.
  }
  const armazenamento = Armazenamento.criar(localStorageDoNavegador);

  // Sessão da aba. Sem ela, só a tela de entrada aparece.
  let armazemDaSessao = null;
  try {
    armazemDaSessao = window.sessionStorage;
  } catch (erro) {
    // Sem acesso: a sessão fica só em memória e acaba ao recarregar.
  }
  const sessaoEmMemoria = new Map();
  const armazemSessao = armazemDaSessao || {
    getItem: (k) => (sessaoEmMemoria.has(k) ? sessaoEmMemoria.get(k) : null),
    setItem: (k, v) => sessaoEmMemoria.set(k, v),
    removeItem: (k) => sessaoEmMemoria.delete(k),
  };
  let sessao = Acesso.lerSessao(armazemSessao);

  // A conta de uma área usa sempre o próprio perfil; a escolha não é gravada nas preferências,
  // que são do navegador inteiro e valem para as outras abas.
  function aplicarSessao() {
    if (!sessao || !sessao.area) return;
    if (sessao.area === 'comercial') tela.perfilComercial = sessao.perfil;
    if (sessao.area === 'riscos') tela.perfilRiscos = sessao.perfil;
  }

  // ---------- Estado da tela ----------

  const RASCUNHO_VAZIO = { empresa_id: '', tipo: '', valor: '', garantias: [], descricao: '', prioridade: 'NORMAL', prazo_desejado: '' };
  const MUDANCA_VAZIA = { id: null, etapa: '', decisao: '', motivo: '', erros: {} };
  const CONVERSA_VAZIA = { id: null, texto: '', erros: {} };
  // Janelas de corrigir e de cancelar: "id" diz de qual pedido é o que foi digitado.
  const CORRECAO_VAZIA = { id: null };
  const CANCELAMENTO_VAZIO = { id: null };
  const preferencias = armazenamento.preferencias.ler();
  function rascunhoGuardado(guardado) {
    const r = Object.assign({}, RASCUNHO_VAZIO, guardado);
    if (!Array.isArray(r.garantias)) r.garantias = [];
    return r;
  }
  const umDe = (valor, opcoes) => (opcoes.includes(valor) ? valor : opcoes[0]);

  // Só o que é de tela mora aqui. Pedidos e eventos nunca: esses são lidos do armazenamento.
  const tela = {
    area: 'comercial',
    selecionada: null,       // pedido escolhido em Riscos (vem do endereço)
    dataSimulada: null,      // simulação de outro dia; só leitura e nunca gravada
    perfilComercial: umDe(preferencias.comercial, carga.perfis.comercial),
    perfilRiscos: umDe(preferencias.riscos, carga.perfis.riscos),
    lidas: preferencias.lidas && typeof preferencias.lidas === 'object' ? preferencias.lidas : {}, // avisos já lidos, por perfil
    rascunho: rascunhoGuardado(preferencias.rascunho), // formulário de pedido
    erros: {},               // erros do último envio do pedido, um por campo
    enviada: null,           // código do pedido que acabou de ser enviado
    filtroRiscos: 'MEUS',    // a fila do analista do perfil
    vistaRiscos: preferencias.vista === 'quadro' ? 'quadro' : 'fila', // fila ou quadro
    filtroQuadro: 'TODAS',
    busca: '',
    mudanca: MUDANCA_VAZIA,  // formulário de etapa; "id" diz a qual pedido ele pertence
    feito: null,             // confirmação da última mudança de etapa: { id, texto }
    conversa: CONVERSA_VAZIA, // o que foi digitado na conversa e o erro do último envio
    correcao: CORRECAO_VAZIA, // o que foi digitado na janela de correção
    cancelamento: CANCELAMENTO_VAZIO, // o que foi digitado na janela de cancelamento
    conversaFeita: null,     // confirmação da última mensagem: { id, texto }
    filtroGestao: 'TODAS',
    dialogo: null,           // janela aberta: { tipo, id, erro, dia, confirmar, feito, voltarPara }
    tema: ['claro', 'escuro'].includes(preferencias.tema) ? preferencias.tema : null, // null: segue o sistema
    menuConta: false,        // menu da conta aberto
    erroFoto: '',            // erro da última foto escolhida
    som: preferencias.som !== false, // som quando outra aba registra algo
  };

  // Tudo o que as telas mostram sai daqui, de uma leitura só.
  function fotografia() {
    const referencia = tela.dataSimulada || DATA_DA_BASE;
    const registros = armazenamento.ler();
    const lista = D.situacaoDasSolicitacoes(carga, registros, referencia);
    return {
      carga,
      registros,
      lista,
      indicadores: D.calcularIndicadores(lista),
      previsoes: D.previsoes(lista, referencia),
      dataDaBase: DATA_DA_BASE,
      referencia,
      simulando: tela.dataSimulada !== null,
      areaFixa: sessao && sessao.area, // conta de uma área só: sem atalhos para as outras
      sessao,
      fotos: Fotos.todas(localStorageDoNavegador, carga.perfis.comercial.concat(carga.perfis.riscos, 'GES-01')),
      fotoPropria: Fotos.temPropria(localStorageDoNavegador, perfilEmUso()),
    };
  }

  // O perfil em nome de quem a pessoa está: o da conta, ou o escolhido na tela pela conta de teste.
  function perfilEmUso() {
    if (sessao && sessao.perfil) return sessao.perfil;
    return tela.area === 'comercial' ? tela.perfilComercial : tela.area === 'riscos' ? tela.perfilRiscos : 'GES-01';
  }

  // Lê o que está gravado antes de gravar: assim uma aba não apaga o tema que outra escolheu.
  function salvarPreferencias(mudancas = {}) {
    armazenamento.preferencias.gravar(Object.assign({}, armazenamento.preferencias.ler(), {
      comercial: tela.perfilComercial,
      riscos: tela.perfilRiscos,
      rascunho: tela.rascunho,
      vista: tela.vistaRiscos,
      lidas: tela.lidas,
    }, mudancas));
  }

  // ---------- Tema ----------

  // As cores dos dois temas estão no CSS. Aqui só se decide qual vale: sem escolha da pessoa,
  // vale o do sistema; com escolha, o atributo data-tema prende a página nela.
  const sistemaEscuro = window.matchMedia('(prefers-color-scheme: dark)');
  const temaEfetivo = () => tela.tema || (sistemaEscuro.matches ? 'escuro' : 'claro');

  function aplicarTema() {
    if (tela.tema) document.documentElement.dataset.tema = tela.tema;
    else delete document.documentElement.dataset.tema;
    document.getElementById('trocar-tema').setAttribute('aria-pressed', String(temaEfetivo() === 'escuro'));
  }
  sistemaEscuro.addEventListener('change', aplicarTema);

  // ---------- Desenho ----------

  const elTela = document.getElementById('tela');
  const elDialogo = document.getElementById('dialogo');
  const elRelogio = document.getElementById('relogio');
  let avisoNaTela = null;

  // A fila de Riscos tem rolagem própria em tela larga.
  const rolagemDaFila = () => {
    const painel = document.getElementById('painel-da-fila');
    return painel ? painel.scrollTop : 0;
  };

  let areaDesenhada = null;

  function desenhar() {
    const foto = fotografia();

    // A tela é refeita inteira, então o que tinha o foco deixa de existir. Todo controle
    // tem id; é por ele que o foco (e o cursor, em campo de texto) volta ao lugar. A
    // posição da rolagem da fila é guardada e devolvida do mesmo jeito.
    const comFoco = document.activeElement || document.body;
    const foco = { id: comFoco.id, inicio: comFoco.selectionStart, fim: comFoco.selectionEnd };
    const rolagem = rolagemDaFila();

    for (const area of AREAS) {
      const link = document.getElementById('area-' + area);
      link.hidden = Boolean(sessao && sessao.area && sessao.area !== area);
      if (area === tela.area) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    elRelogio.innerHTML = Telas.relogio(foto);
    elRelogio.classList.toggle('relogio--simulando', foto.simulando);
    document.getElementById('faixa-de-simulacao').innerHTML = Telas.faixaDeSimulacao(foto);

    // O alerta de gravação só é trocado quando muda: inserir de novo faria o leitor de tela repetir.
    const aviso = armazenamento.aviso();
    if (aviso !== avisoNaTela) {
      document.getElementById('aviso-de-armazenamento').innerHTML = Telas.avisoDeArmazenamento(aviso);
      avisoNaTela = aviso;
    }

    elTela.innerHTML = Telas[tela.area](foto, tela);
    // Ao trocar de área, a tela nova entra com um fade curto. Redesenhar a mesma área não anima.
    if (tela.area !== areaDesenhada) {
      elTela.classList.remove('tela--entrando');
      void elTela.offsetWidth; // reinicia a animação
      elTela.classList.add('tela--entrando');
      areaDesenhada = tela.area;
    }
    if (tela.dialogo) elDialogo.innerHTML = Telas.dialogos[tela.dialogo.tipo](foto, tela);
    document.title = NOME_DA_AREA[tela.area] + ' · Workbench de Crédito Atacado';

    const painel = document.getElementById('painel-da-fila');
    if (painel) painel.scrollTop = rolagem;
    ajustarRolagens();
    focar(foco.id);
    const el = foco.id && document.getElementById(foco.id);
    if (el && typeof foco.inicio === 'number') el.setSelectionRange(foco.inicio, foco.fim);
  }

  // A tabela da Gestão rola para o lado só em tela estreita. Só então ela precisa
  // receber o foco, para quem usa teclado conseguir rolar; senão seria uma parada de Tab à toa.
  function ajustarRolagens() {
    for (const el of document.querySelectorAll('.rolagem')) {
      if (el.scrollWidth > el.clientWidth) el.setAttribute('tabindex', '0');
      else el.removeAttribute('tabindex');
    }
  }
  window.addEventListener('resize', ajustarRolagens);

  function focar(id) {
    const el = id && document.getElementById(id);
    if (el) el.focus();
  }

  // Região de status da página (#anuncio): o leitor de tela fala o texto sem o foco sair de onde está.
  function anunciar(texto) {
    document.getElementById('anuncio').textContent = texto;
  }

  // Repete na região de status um texto que acabou de mudar na tela.
  function anunciarTextoDe(id) {
    anunciar(document.getElementById(id).textContent.replace(/\s+/g, ' ').trim());
  }

  // Depois de filtrar ou buscar, diz quantos pedidos sobraram (a mesma frase que aparece acima da lista).
  // Se a pessoa trocou de tela antes do aviso sair, a lista já não existe e não há o que dizer.
  const anunciarRecorte = () => { if (document.getElementById('recorte')) anunciarTextoDe('recorte'); };

  // ---------- Avisos ----------

  const avisosDoPerfilAtual = () => D.notificacoesDoComercial(fotografia().lista, tela.perfilComercial, tela.lidas[tela.perfilComercial]);

  function marcarLidas(ids) {
    const ja = tela.lidas[tela.perfilComercial] || [];
    tela.lidas = Object.assign({}, tela.lidas, { [tela.perfilComercial]: [...new Set(ja.concat(ids))] });
    salvarPreferencias();
  }

  // ---------- Diálogos ----------

  function abrirDialogo(tipo, id) {
    tela.dialogo = { tipo, id: id || null, erro: '', dia: '', confirmar: false, feito: '', voltarPara: document.activeElement.id };
    desenhar();
    elDialogo.showModal();
    // Na data, o foco já cai no campo; nos outros, no título, para a leitura começar do topo.
    focar(tipo === 'data' ? 'data-simulada' : 'titulo-dialogo');
  }

  // Fechar devolve o foco para quem abriu.
  function fecharDialogo() {
    if (!tela.dialogo) return;
    const voltarPara = tela.dialogo.voltarPara;
    tela.dialogo = null;
    elDialogo.close();
    // Fechado, o conteúdo sai da página: senão os ids dele (ficha, conversa) ficariam
    // repetidos com os da tela de Riscos.
    elDialogo.innerHTML = '';
    focar(voltarPara);
  }

  // Esc fecha pelo mesmo caminho do botão Fechar.
  elDialogo.addEventListener('cancel', (evento) => {
    evento.preventDefault();
    fecharDialogo();
  });

  // Clique no fundo escurecido também fecha, mas só se começou e terminou no fundo:
  // arrastar de dentro para fora, selecionando um texto, não pode fechar a janela.
  // O navegador entrega ao próprio <dialog> os eventos que acontecem no fundo.
  let cliqueComecouNoFundo = false;
  elDialogo.addEventListener('pointerdown', (evento) => {
    cliqueComecouNoFundo = evento.target === elDialogo;
  });
  elDialogo.addEventListener('click', (evento) => {
    if (evento.target === elDialogo && cliqueComecouNoFundo) fecharDialogo();
  });

  // ---------- Envios (formulários) ----------

  // Lê os campos do formulário pelo atributo name. Rádio sem marcação fica com o valor padrão.
  // Só os campos do padrão: o arquivo escolhido não entra no rascunho nem nas preferências.
  // Campo que vale uma lista no padrão (garantias) é lido com todas as caixas marcadas.
  function lerFormulario(form, padrao) {
    const dados = new FormData(form);
    const campos = Object.assign({}, padrao);
    for (const nome of Object.keys(padrao)) {
      if (Array.isArray(padrao[nome])) campos[nome] = dados.getAll(nome).filter((v) => typeof v === 'string');
      else if (typeof dados.get(nome) === 'string') campos[nome] = dados.get(nome);
    }
    return campos;
  }

  // O formulário de etapa sabe de qual pedido é (data-id). É isso que garante
  // que a mudança vale para o pedido que está na tela, e não para outro.
  function lerMudanca(form) {
    const campos = lerFormulario(form, { etapa: '', decisao: '', motivo: '' });
    return { id: form.dataset.id, etapa: campos.etapa, decisao: campos.decisao, motivo: campos.motivo, erros: {} };
  }

  function lerCorrecao(form) {
    const campos = lerFormulario(form, { valor: '', garantias: [], descricao: '', prioridade: '', prazo_desejado: '', motivo: '' });
    return Object.assign(campos, { id: form.dataset.id, erros: {} });
  }

  // Corrigir e cancelar são do Comercial do perfil escolhido. A regra confere se é o dono do pedido.
  // Fechada a janela, o foco vai para o botão que existe depois da mudança.
  function concluirAjuste(id, texto, focoDepois) {
    tela.dialogo = null;
    elDialogo.close();
    elDialogo.innerHTML = '';
    desenhar();
    anunciar(texto);
    focar(focoDepois);
  }

  function registrarCorrecao(form) {
    const correcao = lerCorrecao(form);
    const registros = armazenamento.ler();
    const resultado = D.corrigirSolicitacao(
      Object.assign({ solicitacao_id: correcao.id, comercial_id: tela.perfilComercial }, correcao),
      { carga, registros, dataReferencia: DATA_DA_BASE },
    );
    if (resultado.erros) {
      correcao.erros = resultado.erros;
      tela.correcao = correcao;
      desenhar();
      focar(document.getElementById('resumo-de-erros') ? 'resumo-de-erros' : 'titulo-dialogo');
      return;
    }
    registros.eventos.push(resultado.evento);
    armazenamento.gravar(registros);
    tela.correcao = CORRECAO_VAZIA;
    const quantos = Object.keys(resultado.evento.correcao).length;
    concluirAjuste(correcao.id, correcao.id + ' corrigido: ' + quantos + (quantos === 1 ? ' campo mudou' : ' campos mudaram') +
      '. Registrado como ' + resultado.evento.evento_id + '.', 'corrigir-' + correcao.id);
  }

  function registrarCancelamento(form) {
    const cancelamento = { id: form.dataset.id, motivo: form.elements.motivo.value, erros: {} };
    const registros = armazenamento.ler();
    const resultado = D.cancelarSolicitacao(
      { solicitacao_id: cancelamento.id, comercial_id: tela.perfilComercial, motivo: cancelamento.motivo },
      { carga, registros, dataReferencia: DATA_DA_BASE },
    );
    if (resultado.erros) {
      cancelamento.erros = resultado.erros;
      tela.cancelamento = cancelamento;
      desenhar();
      focar(resultado.erros.motivo ? 'cancelar-motivo' : 'titulo-dialogo');
      return;
    }
    registros.eventos.push(resultado.evento);
    armazenamento.gravar(registros);
    tela.cancelamento = CANCELAMENTO_VAZIO;
    concluirAjuste(cancelamento.id, cancelamento.id + ' cancelado. Registrado como ' + resultado.evento.evento_id + '.', 'ver-' + cancelamento.id);
  }

  async function enviarPedido(form) {
    if (gravando) return;
    const arquivos = arquivosDe(form);
    const campos = Object.assign(lerFormulario(form, RASCUNHO_VAZIO), { comercial_id: tela.perfilComercial, anexos: descrever(arquivos) });
    let registros = armazenamento.ler();
    let resultado = D.abrirSolicitacao(campos, { carga, registros, dataReferencia: DATA_DA_BASE });

    if (!resultado.erros) {
      gravando = true;
      try {
        // Lê de novo depois de carregar os arquivos: outra aba pode ter criado um pedido nesse meio-tempo.
        registros = armazenamento.ler();
        resultado = D.abrirSolicitacao(campos, { carga, registros, dataReferencia: DATA_DA_BASE });
        if (!resultado.erros && !(await guardarAnexos(resultado.mensagem, arquivos))) resultado = { erros: { anexos: SEM_ESPACO } };
      } finally {
        gravando = false;
      }
    }

    // Recusado: as mensagens ficam na tela até o próximo envio e o foco vai para o resumo delas.
    if (resultado.erros) {
      tela.erros = resultado.erros;
      desenhar();
      focar('resumo-de-erros');
      return;
    }

    registros.solicitacoes.push(resultado.solicitacao);
    if (resultado.mensagem) registros.mensagens.push(resultado.mensagem);
    armazenamento.gravar(registros);

    tela.enviada = resultado.solicitacao.solicitacao_id;
    tela.rascunho = Object.assign({}, RASCUNHO_VAZIO);
    tela.erros = {};
    salvarPreferencias();
    desenhar();
    focar('titulo-pedido');
  }

  // ---------- Anexos ----------

  const SEM_ESPACO = 'O navegador ficou sem espaço para guardar o arquivo. Nada foi registrado. ' +
    'Tente um arquivo menor ou apague os dados criados em "Sobre os dados".';

  // Nome, tipo e tamanho dos arquivos escolhidos: é o que a regra confere.
  const arquivosDe = (form) => Array.from(form.elements.anexos ? form.elements.anexos.files : []);
  const descrever = (arquivos) => arquivos.map((f) => ({ nome: f.name, tipo: f.type, tamanho: f.size }));

  // O conteúdo só é lido depois que a regra aceitou os arquivos: um arquivo grande
  // demais nem chega a ser carregado.
  function lerConteudo(arquivo) {
    return new Promise((resolver, recusar) => {
      const leitor = new FileReader();
      leitor.onload = () => resolver(leitor.result);
      leitor.onerror = () => recusar(leitor.error);
      leitor.readAsDataURL(arquivo);
    });
  }

  // Grava o conteúdo de cada anexo da mensagem. Devolve false se faltou espaço.
  async function guardarAnexos(mensagem, arquivos) {
    if (!mensagem || !mensagem.anexos.length) return true;
    const conteudos = await Promise.all(arquivos.map(lerConteudo));
    const novos = {};
    mensagem.anexos.forEach((a, n) => { novos[a.anexo_id] = conteudos[n]; });
    return armazenamento.anexos.gravar(novos);
  }

  // Evita gravar duas vezes se a pessoa clicar de novo enquanto o arquivo é lido.
  let gravando = false;

  async function registrarMudanca(form) {
    if (gravando) return;
    const mudanca = lerMudanca(form);
    const arquivos = arquivosDe(form);
    const dados = {
      solicitacao_id: mudanca.id, etapa: mudanca.etapa, decisao: mudanca.decisao, motivo: mudanca.motivo,
      riscos_id: tela.perfilRiscos, anexos: descrever(arquivos),
    };
    let registros = armazenamento.ler();
    let resultado = D.registrarEtapa(dados, { carga, registros, dataReferencia: DATA_DA_BASE });

    if (!resultado.erros) {
      gravando = true;
      try {
        // Lê de novo depois de carregar o arquivo: outra aba pode ter gravado nesse meio-tempo.
        registros = armazenamento.ler();
        resultado = D.registrarEtapa(dados, { carga, registros, dataReferencia: DATA_DA_BASE });
        if (!resultado.erros && !(await guardarAnexos(resultado.mensagem, arquivos))) resultado = { erros: { anexos: SEM_ESPACO } };
      } finally {
        gravando = false;
      }
    }

    // Aqui só um campo pode faltar, então o foco vai direto para ele.
    if (resultado.erros) {
      mudanca.erros = resultado.erros;
      tela.mudanca = mudanca;
      desenhar();
      const comErro = document.querySelector('#form-mudanca .campo--erro :is(input, textarea)');
      if (comErro) comErro.focus();
      return;
    }

    registros.eventos.push(resultado.evento);
    if (resultado.mensagem) registros.mensagens.push(resultado.mensagem);
    armazenamento.gravar(registros);
    const texto = mudanca.id + ' passou para ' + D.rotulo(resultado.evento.etapa) + '. Registrado como ' + resultado.evento.evento_id +
      (resultado.mensagem && resultado.mensagem.anexos.length
        ? ', com ' + resultado.mensagem.anexos.length + (resultado.mensagem.anexos.length === 1 ? ' anexo' : ' anexos') : '') + '.';
    tela.mudanca = MUDANCA_VAZIA;

    // Veio do quadro: a janela fecha e o foco volta para o cartão, já na coluna nova.
    if (tela.dialogo && tela.dialogo.tipo === 'mover') {
      tela.dialogo = null;
      elDialogo.close();
      elDialogo.innerHTML = '';
      desenhar();
      anunciar(texto);
      focar('mover-' + mudanca.id);
      return;
    }

    // Mantém este pedido na tela mesmo que ele saia do filtro (ao concluir, por exemplo).
    // replaceState troca o endereço sem disparar hashchange, que apagaria a confirmação.
    // Aberto pelo quadro, o pedido está numa janela: o endereço continua o do quadro.
    if (!(tela.dialogo && tela.dialogo.tipo === 'pedido')) {
      tela.selecionada = mudanca.id;
      history.replaceState(null, '', '#/riscos/' + encodeURIComponent(mudanca.id));
    }
    tela.feito = { id: mudanca.id, texto };
    desenhar();
    focar('feito');
  }

  // Mensagem na conversa. O botão usado diz se o Comercial está só escrevendo ou
  // devolvendo o pedido para análise junto com os documentos.
  async function enviarMensagem(form, botao) {
    if (gravando) return;
    const arquivos = arquivosDe(form);
    const dados = {
      solicitacao_id: form.dataset.id,
      autor: form.dataset.autor,
      papel: form.dataset.papel,
      texto: form.elements.texto.value,
      anexos: descrever(arquivos),
      devolver: Boolean(botao && botao.value === 'devolver'),
    };
    let registros = armazenamento.ler();
    let resultado = D.registrarMensagem(dados, { carga, registros, dataReferencia: DATA_DA_BASE });

    if (!resultado.erros) {
      gravando = true;
      try {
        registros = armazenamento.ler();
        resultado = D.registrarMensagem(dados, { carga, registros, dataReferencia: DATA_DA_BASE });
        if (!resultado.erros && !(await guardarAnexos(resultado.mensagem, arquivos))) resultado = { erros: { anexos: SEM_ESPACO } };
      } finally {
        gravando = false;
      }
    }

    if (resultado.erros) {
      tela.conversa = { id: dados.solicitacao_id, texto: dados.texto, erros: resultado.erros };
      tela.conversaFeita = null;
      desenhar();
      focar(resultado.erros.texto ? 'conversa-texto' : 'conversa-anexos');
      return;
    }

    registros.mensagens.push(resultado.mensagem);
    if (resultado.evento) registros.eventos.push(resultado.evento);
    armazenamento.gravar(registros);

    tela.conversa = CONVERSA_VAZIA;
    tela.conversaFeita = {
      id: dados.solicitacao_id,
      texto: resultado.evento
        ? 'Documentos enviados. ' + dados.solicitacao_id + ' voltou para Em análise com ' + resultado.evento.riscos_id + '.'
        : 'Mensagem enviada.',
    };
    desenhar();
    focar('feito-conversa');
  }

  function simularData(form) {
    const dia = form.elements.dia.value;
    if (!dia || dia < DATA_DA_BASE) {
      tela.dialogo.erro = 'Escolha um dia a partir de ' + D.formatarData(DATA_DA_BASE) + '. A simulação só anda para frente.';
      tela.dialogo.dia = dia; // o campo continua com o que a pessoa digitou
      desenhar();
      focar('data-simulada');
      return;
    }
    tela.dataSimulada = dia === DATA_DA_BASE ? null : dia;
    fecharDialogo();
    desenhar();
    anunciar(tela.dataSimulada
      ? 'Simulando o dia ' + D.formatarData(dia) + '. Só leitura.'
      : 'De volta à data da base, ' + D.formatarData(DATA_DA_BASE) + '.');
  }

  // ---------- Entrada e saída ----------

  const elEntrada = document.getElementById('entrada');
  let estadoDaEntrada = {};

  function mostrarEntrada(estado = {}, foco = 'entrada-email') {
    estadoDaEntrada = estado;
    document.body.classList.add('sem-sessao');
    elEntrada.hidden = false;
    elEntrada.innerHTML = Telas.entrada(estado);
    document.title = 'Entrar · Workbench de Crédito Atacado';
    focar(foco);
  }

  async function entrar(form) {
    if (estadoDaEntrada.conferindo) return;
    const email = form.elements.email.value;
    const senha = form.elements.senha.value;
    mostrarEntrada({ email, conferindo: true }, null);
    const resultado = await Acesso.entrar(email, senha);
    if (resultado.erros) {
      const e = resultado.erros;
      mostrarEntrada({ email, erros: e }, e.acesso ? 'entrada-senha' : e.email ? 'entrada-email' : 'entrada-senha');
      if (e.acesso) anunciar(e.acesso);
      return;
    }
    sessao = resultado.sessao;
    Acesso.gravarSessao(armazemSessao, sessao);
    aplicarSessao();
    lerEndereco();
    estadoDaEntrada = {};
    elEntrada.hidden = true;
    elEntrada.innerHTML = '';
    document.body.classList.remove('sem-sessao');
    desenhar();
    focar('titulo-da-tela');
    anunciar('Conectado como ' + sessao.email + '.');
  }

  function sair() {
    tela.menuConta = false;
    Acesso.sair(armazemSessao);
    sessao = null;
    fecharDialogo();
    mostrarEntrada();
    anunciar('Você saiu.');
  }

  document.addEventListener('submit', (evento) => {
    evento.preventDefault();
    const form = evento.target;
    if (form.id === 'form-entrada') entrar(form);
    else if (form.id === 'form-pedido') enviarPedido(form);
    else if (form.id === 'form-mudanca') registrarMudanca(form);
    else if (form.id === 'form-conversa') enviarMensagem(form, evento.submitter);
    else if (form.id === 'form-correcao') registrarCorrecao(form);
    else if (form.id === 'form-cancelamento') registrarCancelamento(form);
    else if (form.id === 'form-data') simularData(form);
  });

  // ---------- Cliques (botões e links com data-acao) ----------

  // Filtro da lista, em Riscos e na Gestão. Clicar de novo no que já está ligado volta para o padrão.
  function filtrarPor(campoDoEstado, padrao, el) {
    const clicado = el.dataset.filtro;
    tela[campoDoEstado] = tela[campoDoEstado] === clicado ? padrao : clicado;
    desenhar();
    anunciarRecorte();
    // "Limpar filtro" e "Buscar em todas" somem depois do clique: o foco vai para o filtro que ficou ligado.
    if (!document.getElementById(el.id)) focar('filtro-' + tela[campoDoEstado]);
  }

  const acoes = {
    // O endereço da página guarda a tela atual; por isso este link não pode trocar o endereço.
    'pular-para-conteudo': (el, evento) => {
      evento.preventDefault();
      focar('tela');
    },

    // Escolher o mesmo tema do sistema apaga a escolha: a página volta a seguir o sistema.
    'trocar-tema': () => {
      const novo = temaEfetivo() === 'escuro' ? 'claro' : 'escuro';
      const doSistema = sistemaEscuro.matches ? 'escuro' : 'claro';
      tela.tema = novo === doSistema ? null : novo;
      aplicarTema();
      salvarPreferencias({ tema: tela.tema });
      anunciar(novo === 'escuro' ? 'Tema escuro ligado.' : 'Tema claro ligado.');
    },

    'abrir-data': () => abrirDialogo('data'),
    'abrir-dados': () => abrirDialogo('dados'),
    'ver': (el) => abrirDialogo('consulta', el.dataset.id),
    'abrir-notificacoes': () => abrirDialogo('notificacoes'),
    'sair': () => sair(),
    'menu-conta': () => {
      tela.menuConta = !tela.menuConta;
      tela.erroFoto = '';
      desenhar();
    },
    'escolher-foto': () => document.getElementById('arquivo-foto').click(),
    'remover-foto': () => {
      Fotos.gravar(localStorageDoNavegador, perfilEmUso(), null);
      tela.erroFoto = '';
      desenhar();
      focar('escolher-foto');
      anunciar('A foto voltou a ser a ilustração.');
    },
    'corrigir': (el) => {
      tela.correcao = CORRECAO_VAZIA;
      abrirDialogo('corrigir', el.dataset.id);
    },
    'cancelar-pedido': (el) => {
      tela.cancelamento = CANCELAMENTO_VAZIO;
      abrirDialogo('cancelar', el.dataset.id);
    },
    // Abrir o pedido a partir do aviso conta como ler esse aviso.
    'abrir-aviso': (el) => {
      marcarLidas([el.dataset.aviso]);
      const voltarPara = tela.dialogo.voltarPara;
      tela.dialogo = null;
      elDialogo.close();
      elDialogo.innerHTML = '';
      abrirDialogo('consulta', el.dataset.id);
      tela.dialogo.voltarPara = voltarPara;
    },
    'marcar-lidas': () => {
      marcarLidas(avisosDoPerfilAtual().filter((n) => !n.lida).map((n) => n.id));
      desenhar();
      anunciar('Todos os avisos foram marcados como lidos.');
      focar('fechar-dialogo');
    },
    // Faixa do topo do Comercial: leva ao cartão do primeiro pedido parado.
    'ir-para-pendente': (el) => {
      const botao = document.getElementById('responder-' + el.dataset.id);
      botao.scrollIntoView({ block: 'center' });
      botao.focus();
    },

    // Abre o pedido já no campo da conversa, para o Comercial anexar o que falta.
    'responder': (el) => {
      abrirDialogo('consulta', el.dataset.id);
      focar('conversa-texto');
    },

    // O arquivo volta do armazenamento e o navegador baixa com o nome original.
    'baixar-anexo': (el) => {
      const conteudo = armazenamento.anexos.ler(el.dataset.anexo);
      if (!conteudo) {
        anunciar('Este arquivo não está guardado neste navegador.');
        return;
      }
      const link = document.createElement('a');
      link.href = conteudo;
      link.download = el.dataset.nome;
      document.body.appendChild(link);
      link.click();
      link.remove();
    },
    'fechar-dialogo': fecharDialogo,

    'voltar-data': () => {
      tela.dataSimulada = null;
      fecharDialogo();
      desenhar();
      anunciar('De volta à data da base, ' + D.formatarData(DATA_DA_BASE) + '.');
      focar('relogio');
    },

    'novo-pedido': () => {
      tela.enviada = null;
      desenhar();
      focar('pedido-empresa');
    },

    // Link do resumo de erros: leva ao campo que precisa de correção.
    'ir-para-campo': (el) => focar(el.dataset.campo),

    'filtrar-riscos': (el) => filtrarPor('filtroRiscos', 'MEUS', el),

    // Fila ou quadro: a escolha fica gravada, como o perfil.
    'trocar-vista': (el) => {
      tela.vistaRiscos = el.dataset.vista;
      salvarPreferencias();
      desenhar();
    },
    'filtrar-quadro': (el) => {
      tela.filtroQuadro = el.dataset.filtro;
      desenhar();
    },
    // O cartão abre o pedido numa janela, por cima do quadro. O link continua sendo
    // link: aberto em outra aba, leva ao pedido na fila.
    'abrir-no-quadro': (el, evento) => {
      evento.preventDefault();
      tela.mudanca = MUDANCA_VAZIA;
      tela.feito = null;
      tela.conversaFeita = null;
      abrirDialogo('pedido', el.dataset.id);
    },
    // O caminho do teclado para o que o arrastar faz.
    'mover': (el) => {
      tela.mudanca = MUDANCA_VAZIA;
      abrirDialogo('mover', el.dataset.id);
    },
    'filtrar-gestao': (el) => filtrarPor('filtroGestao', 'TODAS', el),

    'limpar-busca': () => {
      tela.busca = '';
      desenhar();
      anunciarRecorte();
      focar('busca');
    },

    // Atalho de digitação: acrescenta o texto ao que já estiver escrito e deixa o cursor no fim.
    'motivo-frequente': (el) => {
      const mudanca = lerMudanca(el.form);
      const escrito = mudanca.motivo.trim();
      // Clicar duas vezes no mesmo atalho não repete o texto.
      if (escrito.includes(el.dataset.texto)) mudanca.motivo = escrito;
      else mudanca.motivo = escrito ? escrito + '; ' + el.dataset.texto : el.dataset.texto;
      tela.mudanca = mudanca;
      desenhar();
      const campo = document.getElementById('mudanca-motivo');
      campo.focus();
      campo.setSelectionRange(campo.value.length, campo.value.length);
    },

    'restaurar': () => {
      tela.dialogo.confirmar = true;
      desenhar();
      focar('restaurar-nao');
    },
    'restaurar-nao': () => {
      tela.dialogo.confirmar = false;
      desenhar();
      focar('restaurar');
    },
    // A janela continua aberta para mostrar o resultado, e o foco vai para a mensagem.
    'restaurar-sim': () => {
      armazenamento.limpar();
      tela.enviada = null;
      tela.feito = null;
      tela.mudanca = MUDANCA_VAZIA;
      tela.conversa = CONVERSA_VAZIA;
      tela.conversaFeita = null;
      tela.correcao = CORRECAO_VAZIA;
      tela.cancelamento = CANCELAMENTO_VAZIO;
      // O pedido que estava aberto em Riscos pode ter sido apagado: o endereço volta para a fila.
      tela.selecionada = null;
      if (tela.area === 'riscos') history.replaceState(null, '', '#/riscos');
      tela.dialogo.confirmar = false;
      tela.dialogo.feito = 'Carga inicial restaurada.';
      desenhar();
      focar('feito-dialogo');
    },
  };

  // O menu da conta fecha com um clique fora dele ou com Esc; com Esc, o foco volta ao botão.
  function fecharMenuDaConta(focarBotao) {
    if (!tela.menuConta) return;
    tela.menuConta = false;
    desenhar();
    if (focarBotao) focar('conta');
  }
  document.addEventListener('keydown', (evento) => {
    if (evento.key === 'Escape' && tela.menuConta && !elDialogo.open) fecharMenuDaConta(true);
  });

  document.addEventListener('click', (evento) => {
    if (tela.menuConta && !evento.target.closest('.conta')) fecharMenuDaConta(false);
    const el = evento.target.closest('[data-acao]');
    if (el) acoes[el.dataset.acao](el, evento);
  });

  // ---------- Digitação e escolhas ----------

  let esperaDaBusca = null;

  // Ao sair do campo de valor, o número fica escrito como dinheiro: "1500000" vira "1.500.000,00".
  async function trocarFoto(arquivo) {
    const resultado = await Fotos.reduzir(arquivo);
    const gravado = resultado.foto ? Fotos.gravar(localStorageDoNavegador, perfilEmUso(), resultado.foto) : resultado;
    tela.erroFoto = gravado.erro || '';
    desenhar();
    if (gravado.erro) return;
    focar('escolher-foto');
    anunciar('Foto atualizada.');
  }

  document.addEventListener('change', (evento) => {
    const campo = evento.target;
    if (campo.id === 'arquivo-foto') {
      if (campo.files.length) trocarFoto(campo.files[0]);
      return;
    }
    if (campo.id === 'conta-som') {
      tela.som = campo.checked;
      salvarPreferencias({ som: tela.som });
      return;
    }
    if (campo.id !== 'pedido-valor' && campo.id !== 'corrigir-valor') return;
    const valor = D.lerValor(campo.value);
    if (valor === null) return;
    campo.value = valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    if (campo.id === 'corrigir-valor') {
      tela.correcao = lerCorrecao(campo.form);
      return;
    }
    tela.rascunho = lerFormulario(campo.form, RASCUNHO_VAZIO);
    salvarPreferencias();
  });

  document.addEventListener('input', (evento) => {
    const campo = evento.target;
    const idDoFormulario = campo.form ? campo.form.id : '';

    if (campo.type === 'file' && campo.parentElement.classList.contains('arquivo')) {
      campo.parentElement.querySelector('.arquivo__nomes').innerHTML = Telas.nomesDosArquivos(campo.files);
    }

    // "Sem garantia" e as garantias se excluem: marcar um desmarca o outro lado.
    if (campo.name === 'garantias' && campo.checked) {
      for (const outra of campo.form.querySelectorAll('input[name="garantias"]')) {
        if (outra !== campo && (campo.value === 'SEM_GARANTIA' || outra.value === 'SEM_GARANTIA')) outra.checked = false;
      }
    }

    if (idDoFormulario === 'form-pedido') {
      tela.rascunho = lerFormulario(campo.form, RASCUNHO_VAZIO);
      salvarPreferencias(); // o rascunho sobrevive a um F5: ninguém preenche duas vezes
      // Só o pedaço que muda é refeito: redesenhar o formulário perderia o arquivo escolhido.
      // Trocar a empresa muda o aviso de pedidos em aberto, e o leitor de tela também é avisado.
      if (campo.name === 'empresa_id') {
        document.getElementById('dica-empresa').innerHTML = Telas.dicaDaEmpresa(fotografia(), tela.rascunho.empresa_id, tela.perfilComercial);
        anunciarTextoDe('dica-empresa');
      }
      if (campo.name === 'tipo') {
        document.getElementById('documentos-necessarios').innerHTML = Telas.documentosNecessarios(tela.rascunho.tipo);
        document.getElementById('dica-tipo').textContent = Telas.descricaoDoTipo(tela.rascunho.tipo);
      }
      // Prazo e prioridade mudam a posição na fila: só a previsão é refeita, para não
      // recriar o campo de data no meio da digitação. A região avisa o leitor de tela sozinha.
      if (campo.name === 'prazo_desejado' || campo.name === 'prioridade') {
        document.getElementById('previsao-do-pedido').innerHTML = Telas.previsaoDoPedido(fotografia(), tela.rascunho);
      }
    } else if (idDoFormulario === 'form-correcao') {
      tela.correcao = lerCorrecao(campo.form);
    } else if (idDoFormulario === 'form-cancelamento') {
      tela.cancelamento = { id: campo.form.dataset.id, motivo: campo.form.elements.motivo.value, erros: {} };
    } else if (idDoFormulario === 'form-conversa') {
      if (campo.name === 'texto') {
        tela.conversa = { id: campo.form.dataset.id, texto: campo.value, erros: tela.conversa.erros };
        tela.conversaFeita = null;
      }
    } else if (idDoFormulario === 'form-mudanca') {
      tela.mudanca = lerMudanca(campo.form);
      tela.feito = null;
      // Trocar a etapa muda o formulário: o motivo passa a ser obrigatório ou opcional.
      if (campo.name === 'etapa') desenhar();
    } else if (campo.id === 'busca') {
      // A exceção ao ciclo: só a lista é refeita, e o campo fica como está.
      tela.busca = campo.value;
      document.getElementById('resultado-da-fila').innerHTML = Telas.resultadoDaFila(fotografia(), tela);
      // O leitor de tela é avisado quando a pessoa para de digitar, e não a cada letra.
      clearTimeout(esperaDaBusca);
      esperaDaBusca = setTimeout(anunciarRecorte, 600);
    } else if (campo.id === 'perfil-comercial') {
      tela.perfilComercial = campo.value;
      tela.enviada = null;
      salvarPreferencias();
      desenhar();
    } else if (campo.id === 'perfil-riscos') {
      tela.perfilRiscos = campo.value;
      salvarPreferencias();
      desenhar();
    }
  });

  // ---------- Arrastar no quadro ----------

  // Soltar numa coluna registra a etapa na hora, quando a etapa não pede nada. As que pedem
  // abrem a janela com a etapa já escolhida e os campos obrigatórios à mostra, com o foco no
  // primeiro: Aguardando documentos pede o que falta; Concluída, o resultado e o parecer.
  const PRIMEIRO_OBRIGATORIO = { AGUARDANDO_DOCUMENTOS: 'mudanca-motivo', CONCLUIDA: 'decisao-' + D.DECISOES[0] };

  function pedirObrigatorios(id, etapa, erros = {}) {
    abrirDialogo('mover', id);
    tela.mudanca = { id, etapa, motivo: '', decisao: '', erros };
    desenhar();
    const comErro = document.querySelector('#form-mudanca .campo--erro :is(input, textarea)');
    focar(comErro ? comErro.id : PRIMEIRO_OBRIGATORIO[etapa]);
  }

  function soltarNaColuna(id, etapa) {
    const s = fotografia().lista.find((x) => x.solicitacao_id === id);
    if (!s || s.etapa === etapa) return;
    const botao = document.getElementById('mover-' + id);
    if (botao) botao.focus(); // é para ele que o foco volta ao fechar a janela

    if (PRIMEIRO_OBRIGATORIO[etapa]) {
      pedirObrigatorios(id, etapa);
      return;
    }

    const registros = armazenamento.ler();
    const resultado = D.registrarEtapa({ solicitacao_id: id, etapa, motivo: '', riscos_id: tela.perfilRiscos, anexos: [] },
      { carga, registros, dataReferencia: DATA_DA_BASE });
    if (resultado.erros) {
      // Regra nova que peça algo e não esteja na lista acima: em vez de só avisar, abre a janela com o erro.
      pedirObrigatorios(id, etapa, resultado.erros);
      return;
    }
    registros.eventos.push(resultado.evento);
    armazenamento.gravar(registros);
    desenhar();
    anunciar(id + ' passou para ' + D.rotulo(etapa) + '. Registrado como ' + resultado.evento.evento_id + '.');
    focar('mover-' + id);
  }

  const colunaDe = (evento) => evento.target.closest && evento.target.closest('.coluna');
  const marcarAlvo = (alvo) => document.querySelectorAll('.coluna--alvo').forEach((c) => c.classList.toggle('coluna--alvo', c === alvo));

  document.addEventListener('dragstart', (evento) => {
    const cartao = evento.target.closest && evento.target.closest('.cartao-quadro[draggable="true"]');
    if (!cartao) return;
    evento.dataTransfer.setData('text/plain', cartao.dataset.id);
    evento.dataTransfer.effectAllowed = 'move';
  });
  document.addEventListener('dragover', (evento) => {
    const coluna = colunaDe(evento);
    if (!coluna || tela.dataSimulada) return;
    evento.preventDefault();
    evento.dataTransfer.dropEffect = 'move';
    if (!coluna.classList.contains('coluna--alvo')) {
      marcarAlvo(null);
      coluna.classList.add('coluna--alvo');
    }
  });
  document.addEventListener('dragend', () => marcarAlvo(null));
  document.addEventListener('drop', (evento) => {
    const coluna = colunaDe(evento);
    if (!coluna) return;
    evento.preventDefault();
    marcarAlvo(null);
    soltarNaColuna(evento.dataTransfer.getData('text/plain'), coluna.dataset.etapa);
  });

  // ---------- Navegação ----------

  // O endereço guarda a tela e, em Riscos, o pedido aberto: #/riscos/SOL-007.
  function lerEndereco() {
    const [area, codigo] = location.hash.replace(/^#\/?/, '').split('/');
    tela.area = AREAS.includes(area) ? area : 'comercial';
    tela.selecionada = null;
    // Conta de uma área só: qualquer outro endereço volta para a área dela.
    if (sessao && sessao.area && tela.area !== sessao.area) {
      tela.area = sessao.area;
      history.replaceState(null, '', '#/' + sessao.area);
      return;
    }
    if (tela.area === 'riscos' && codigo) {
      tela.vistaRiscos = 'fila'; // o pedido aberto aparece na fila, ao lado do detalhe
      try {
        tela.selecionada = D.normalizarId(decodeURIComponent(codigo));
      } catch (erro) {
        // Endereço digitado com caracteres inválidos: abre a fila sem pedido escolhido.
      }
    }
  }

  window.addEventListener('hashchange', () => {
    const areaAnterior = tela.area;
    lerEndereco();
    tela.feito = null;
    tela.conversaFeita = null;
    fecharDialogo();
    desenhar();

    // Navegar leva o foco para o título do que abriu. Dentro de Riscos é o título do
    // pedido, inclusive quando a pessoa volta para a fila pelo botão Voltar do navegador.
    const abriuPedido = tela.area === 'riscos' && (tela.selecionada || areaAnterior === 'riscos');
    if (tela.area !== areaAnterior) window.scrollTo(0, 0);
    focar(abriuPedido ? 'titulo-detalhe' : 'titulo-da-tela');
  });

  // Outra aba ou janela gravou alguma coisa: esta aqui se atualiza sozinha.
  // Quantos registros (pedidos, eventos e mensagens) há num valor gravado.
  function quantosRegistros(texto) {
    try {
      const r = JSON.parse(texto || '{}');
      return ['solicitacoes', 'eventos', 'mensagens'].reduce((n, k) => n + (Array.isArray(r[k]) ? r[k].length : 0), 0);
    } catch (erro) {
      return 0;
    }
  }

  // O som é preparado no primeiro gesto na aba: antes disso o navegador não deixa tocar.
  document.addEventListener('pointerdown', () => Som.preparar(), { once: true });
  document.addEventListener('keydown', () => Som.preparar(), { once: true });

  window.addEventListener('storage', (evento) => {
    if (evento.key === null || evento.key === Armazenamento.CHAVE || evento.key === Fotos.CHAVE) desenhar();
    // Outra aba registrou algo novo (pedido, mudança de etapa ou mensagem): toca o aviso.
    if (evento.key === Armazenamento.CHAVE && sessao && tela.som &&
      quantosRegistros(evento.newValue) > quantosRegistros(evento.oldValue)) Som.tocar();
    // O tema escolhido em outra aba vale aqui também.
    if (evento.key === null || evento.key === Armazenamento.CHAVE_PREFERENCIAS) {
      const tema = armazenamento.preferencias.ler().tema;
      tela.tema = ['claro', 'escuro'].includes(tema) ? tema : null;
      aplicarTema();
    }
  });

  aplicarTema();
  aplicarSessao();
  lerEndereco();
  if (sessao) desenhar();
  else mostrarEntrada();
})();
