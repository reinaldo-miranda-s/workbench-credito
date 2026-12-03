'use strict';

// Guarda no navegador só o que nasceu na aplicação: pedidos e eventos novos.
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

  const vazio = () => ({ solicitacoes: [], eventos: [] });

  function completo(registro, campos) {
    return Boolean(registro) && campos.every((campo) => typeof registro[campo] === 'string');
  }

  // O que está gravado só entra na conta se tiver a forma que a aplicação grava.
  function formaConhecida(guardado) {
    return Boolean(guardado) && guardado.versao === VERSAO &&
      Array.isArray(guardado.solicitacoes) && guardado.solicitacoes.every((s) => completo(s, CAMPOS_DA_SOLICITACAO)) &&
      Array.isArray(guardado.eventos) && guardado.eventos.every((e) => completo(e, CAMPOS_DO_EVENTO));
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
        if (formaConhecida(guardado)) return { solicitacoes: guardado.solicitacoes, eventos: guardado.eventos };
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
      const texto = JSON.stringify({ versao: VERSAO, solicitacoes: registros.solicitacoes, eventos: registros.eventos });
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
    }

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

    return { ler, gravar, limpar, aviso: () => aviso, preferencias };
  }

  return { criar, CHAVE, CHAVE_PREFERENCIAS };
})();

if (typeof module !== 'undefined') module.exports = Armazenamento;
