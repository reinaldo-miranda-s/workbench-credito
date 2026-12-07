'use strict';

// Guarda no navegador só o que nasceu na aplicação: pedidos, eventos, mensagens e anexos.
// A carga da planilha não é copiada para cá; ela vem de carga.js e é só leitura.
// Por isso "restaurar a carga inicial" é apenas apagar esta chave.

var Armazenamento = (function () {
  const CHAVE = 'workbench-credito:registros';
  const CHAVE_PREFERENCIAS = 'workbench-credito:preferencias';
  // Entra no que é gravado para que um formato futuro saiba reconhecer (e migrar) o antigo.
  const VERSAO = 1;

  // Os campos que cada registro gravado precisa ter, todos em texto.
  const CAMPOS_DA_SOLICITACAO = ['solicitacao_id', 'empresa_id', 'tipo', 'descricao', 'prioridade', 'data_abertura', 'prazo_desejado', 'comercial_id'];
  const CAMPOS_DO_EVENTO = ['evento_id', 'solicitacao_id', 'data_evento', 'etapa', 'motivo', 'situacao_evento', 'riscos_id'];
  const CAMPOS_DA_MENSAGEM = ['mensagem_id', 'solicitacao_id', 'data', 'autor', 'papel', 'texto', 'evento_id'];

  // Os arquivos anexados ficam numa chave só deles: são grandes, e faltar espaço para um
  // anexo não pode impedir de gravar pedidos e eventos.
  const CHAVE_ANEXOS = 'workbench-credito:anexos';

  const vazio = () => ({ solicitacoes: [], eventos: [], mensagens: [] });

  // Campos de data começam por AAAA-MM-DD; sem isso a tela mostraria "NaN dias".
  const CAMPOS_DE_DATA = ['data_abertura', 'prazo_desejado', 'data_evento', 'data'];

  function completo(registro, campos) {
    return Boolean(registro) && campos.every((campo) => typeof registro[campo] === 'string' &&
      (!CAMPOS_DE_DATA.includes(campo) || /^\d{4}-\d{2}-\d{2}/.test(registro[campo])));
  }

  // Valor e garantias vieram depois: pedido gravado sem eles continua valendo.
  function extrasDoPedido(s) {
    return (s.valor === undefined || Number.isFinite(s.valor)) && (s.garantias === undefined || Array.isArray(s.garantias));
  }

  // Correção e cancelamento vieram depois: evento gravado sem eles continua valendo. Na correção,
  // cada "para" precisa ter a forma do campo, senão a tela mostraria "NaN" ou quebraria numa data.
  const CORRIGIDO_VALE = {
    valor: (v) => Number.isFinite(v),
    garantias: (v) => Array.isArray(v) && v.every((g) => typeof g === 'string'),
    descricao: (v) => typeof v === 'string',
    prioridade: (v) => typeof v === 'string',
    prazo_desejado: (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v),
  };

  function correcaoValida(correcao) {
    if (!correcao || typeof correcao !== 'object' || Array.isArray(correcao)) return false;
    const campos = Object.keys(correcao);
    return campos.length > 0 && campos.every((c) => CORRIGIDO_VALE[c] && correcao[c] !== null &&
      typeof correcao[c] === 'object' && CORRIGIDO_VALE[c](correcao[c].para));
  }

  function extrasDoEvento(e) {
    if (e.decisao !== undefined && typeof e.decisao !== 'string') return false;
    if (e.acao === undefined) return e.correcao === undefined;
    if (e.acao === 'CANCELAMENTO') return e.correcao === undefined;
    return e.acao === 'CORRECAO' && correcaoValida(e.correcao);
  }

  // O que está gravado só entra na conta se tiver a forma que a aplicação grava.
  // Mensagens vieram depois: gravação sem elas continua valendo.
  function formaConhecida(guardado) {
    return Boolean(guardado) && guardado.versao === VERSAO &&
      Array.isArray(guardado.solicitacoes) && guardado.solicitacoes.every((s) => completo(s, CAMPOS_DA_SOLICITACAO) && extrasDoPedido(s)) &&
      Array.isArray(guardado.eventos) && guardado.eventos.every((e) => completo(e, CAMPOS_DO_EVENTO) && extrasDoEvento(e)) &&
      (guardado.mensagens === undefined || (Array.isArray(guardado.mensagens) &&
        guardado.mensagens.every((m) => completo(m, CAMPOS_DA_MENSAGEM) && Array.isArray(m.anexos))));
  }

  // Faz o papel do localStorage quando o navegador não deixa gravar: mesma
  // interface, mas o conteúdo vale só até fechar ou recarregar a página.
  function storageEmMemoria() {
    const dados = {};
    return {
      getItem: (chave) => (chave in dados ? dados[chave] : null),
      setItem: (chave, texto) => { dados[chave] = texto; },
      removeItem: (chave) => { delete dados[chave]; },
    };
  }

  // storage é o localStorage, ou null quando o navegador bloqueia o acesso.
  function criar(storage) {
    let aviso = null;

    function usarMemoria() {
      storage = storageEmMemoria();
      aviso = 'SEM_ARMAZENAMENTO';
    }

    // Testa uma vez, na abertura, se dá para gravar. Se não der (sem storage,
    // bloqueado ou cheio), a aplicação segue funcionando em memória e avisa.
    try {
      storage.setItem(CHAVE + ':teste', '1');
      storage.removeItem(CHAVE + ':teste');
    } catch (erro) {
      usarMemoria();
    }

    function ler() {
      const texto = storage.getItem(CHAVE);
      if (texto === null) return vazio();

      try {
        const guardado = JSON.parse(texto);
        if (formaConhecida(guardado)) {
          return { solicitacoes: guardado.solicitacoes, eventos: guardado.eventos, mensagens: guardado.mensagens || [] };
        }
      } catch (erro) {
        // JSON quebrado: segue para o tratamento abaixo.
      }

      // Não deu para entender o que estava gravado. Em vez de apagar, o conteúdo
      // vai para uma chave à parte e a aplicação volta só com a carga.
      aviso = 'DADOS_ILEGIVEIS';
      try {
        storage.setItem(CHAVE + ':ilegivel', texto);
        storage.removeItem(CHAVE);
      } catch (erro) {
        // Sem conseguir mover, pelo menos não trava.
      }
      return vazio();
    }

    function gravar(registros) {
      const texto = JSON.stringify({
        versao: VERSAO, solicitacoes: registros.solicitacoes, eventos: registros.eventos, mensagens: registros.mensagens || [],
      });
      try {
        storage.setItem(CHAVE, texto);
      } catch (erro) {
        // O navegador parou de gravar no meio do uso: o que acabou de ser registrado fica em memória.
        usarMemoria();
        storage.setItem(CHAVE, texto);
      }
    }

    function limpar() {
      storage.removeItem(CHAVE);
      storage.removeItem(CHAVE_ANEXOS);
    }

    // Conteúdo de cada anexo (data URL), pelo anexo_id.
    function todosOsAnexos() {
      try {
        return JSON.parse(storage.getItem(CHAVE_ANEXOS)) || {};
      } catch (erro) {
        return {};
      }
    }
    const anexos = {
      ler: (id) => todosOsAnexos()[id] || null,
      // Grava todos ou nenhum. Devolve false quando o navegador está sem espaço.
      gravar(novos) {
        try {
          storage.setItem(CHAVE_ANEXOS, JSON.stringify(Object.assign(todosOsAnexos(), novos)));
          return true;
        } catch (erro) {
          return false;
        }
      },
    };

    // Perfil escolhido e rascunho do formulário. Não são dados do case, só
    // conveniência de tela, por isso ficam em outra chave.
    const preferencias = {
      ler() {
        try {
          return JSON.parse(storage.getItem(CHAVE_PREFERENCIAS)) || {};
        } catch (erro) {
          return {}; // conteúdo ilegível: começa sem preferências
        }
      },
      gravar(valor) {
        try {
          storage.setItem(CHAVE_PREFERENCIAS, JSON.stringify(valor));
        } catch (erro) {
          // Preferência é conveniência: se não der para guardar, a aplicação segue sem ela.
        }
      },
    };

    return { ler, gravar, limpar, aviso: () => aviso, preferencias, anexos };
  }

  return { criar, CHAVE, CHAVE_PREFERENCIAS, CHAVE_ANEXOS };
})();

if (typeof module !== 'undefined') module.exports = Armazenamento;
