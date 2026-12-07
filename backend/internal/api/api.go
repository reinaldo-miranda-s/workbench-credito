// Package api expõe as rotas HTTP. Toda rota de dados passa por autenticação e pela regra
// de área: o Comercial só registra correção e cancelamento dos próprios pedidos, Riscos só
// muda etapa, e a Gestão só lê. A conta TODAS (demonstração) pode tudo.
package api

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/reinaldo-miranda-s/workbench-credito/backend/internal/banco"
	"github.com/reinaldo-miranda-s/workbench-credito/backend/internal/seguranca"
)

const cookieSessao = "__Host-workbench-sessao" // __Host-: só HTTPS, sem domínio, caminho "/"

type API struct {
	Banco         *banco.Banco
	DuracaoSessao time.Duration
	PastaFront    string
	Log           *slog.Logger
}

func (a *API) Rotas() http.Handler {
	m := http.NewServeMux()
	m.HandleFunc("POST /api/entrar", a.entrar)
	m.HandleFunc("POST /api/sair", a.comSessao(a.sair))
	m.HandleFunc("GET /api/eu", a.comSessao(a.eu))
	m.HandleFunc("GET /api/registros", a.comSessao(a.registros))
	m.HandleFunc("POST /api/solicitacoes/{id}/eventos", a.comSessao(a.registrarEvento))
	// O front é o mesmo de hoje, servido pelo mesmo binário: um repositório, um endereço.
	m.Handle("GET /", http.FileServer(http.Dir(a.PastaFront)))
	return cabecalhosSeguros(limitarCorpo(m))
}

// ---------- Entrada e sessão ----------

type pedidoDeEntrada struct {
	Email string `json:"email"`
	Senha string `json:"senha"`
}

func (a *API) entrar(w http.ResponseWriter, r *http.Request) {
	var p pedidoDeEntrada
	if err := json.NewDecoder(r.Body).Decode(&p); err != nil {
		responder(w, http.StatusBadRequest, erro("Corpo inválido."))
		return
	}
	email := strings.ToLower(strings.TrimSpace(p.Email))
	u, err := a.Banco.UsuarioPorEmail(r.Context(), email)
	ok := false
	if err == nil {
		ok, err = seguranca.ConferirSenha(p.Senha, u.SenhaHash)
	}
	// Mesma resposta para e-mail desconhecido e senha errada: não diz qual dos dois errou.
	if err != nil && !errors.Is(err, banco.ErrNaoEncontrado) {
		a.Log.Error("entrar", "erro", err)
	}
	if !ok {
		responder(w, http.StatusUnauthorized, erro("E-mail ou senha não conferem."))
		return
	}
	token, hash, err := seguranca.NovoToken()
	if err != nil {
		a.falhar(w, err)
		return
	}
	expira := time.Now().Add(a.DuracaoSessao)
	if err := a.Banco.CriarSessao(r.Context(), hash, u.ID, expira); err != nil {
		a.falhar(w, err)
		return
	}
	http.SetCookie(w, &http.Cookie{
		Name: cookieSessao, Value: token, Path: "/", Expires: expira,
		HttpOnly: true, Secure: true, SameSite: http.SameSiteStrictMode,
	})
	responder(w, http.StatusOK, quem(u))
}

func (a *API) sair(w http.ResponseWriter, r *http.Request, _ banco.Usuario) {
	if c, err := r.Cookie(cookieSessao); err == nil {
		_ = a.Banco.EncerrarSessao(r.Context(), seguranca.HashDoToken(c.Value))
	}
	http.SetCookie(w, &http.Cookie{Name: cookieSessao, Value: "", Path: "/", MaxAge: -1, HttpOnly: true, Secure: true, SameSite: http.SameSiteStrictMode})
	w.WriteHeader(http.StatusNoContent)
}

func (a *API) eu(w http.ResponseWriter, _ *http.Request, u banco.Usuario) {
	responder(w, http.StatusOK, quem(u))
}

type comUsuario func(http.ResponseWriter, *http.Request, banco.Usuario)

func (a *API) comSessao(proxima comUsuario) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		c, err := r.Cookie(cookieSessao)
		if err != nil {
			responder(w, http.StatusUnauthorized, erro("Entre de novo."))
			return
		}
		u, err := a.Banco.UsuarioDaSessao(r.Context(), seguranca.HashDoToken(c.Value))
		if err != nil {
			responder(w, http.StatusUnauthorized, erro("Sessão expirada. Entre de novo."))
			return
		}
		proxima(w, r, u)
	}
}

// ---------- Dados ----------

func (a *API) registros(w http.ResponseWriter, r *http.Request, _ banco.Usuario) {
	ctx, cancelar := context.WithTimeout(r.Context(), 5*time.Second)
	defer cancelar()
	solicitacoes, err := a.Banco.Solicitacoes(ctx)
	if err != nil {
		a.falhar(w, err)
		return
	}
	eventos, err := a.Banco.Eventos(ctx)
	if err != nil {
		a.falhar(w, err)
		return
	}
	responder(w, http.StatusOK, map[string]any{"solicitacoes": solicitacoes, "eventos": eventos})
}

type pedidoDeEvento struct {
	Etapa   string  `json:"etapa"`
	Motivo  string  `json:"motivo"`
	Acao    *string `json:"acao"`
	Decisao *string `json:"decisao"`
}

func (a *API) registrarEvento(w http.ResponseWriter, r *http.Request, u banco.Usuario) {
	var p pedidoDeEvento
	if err := json.NewDecoder(r.Body).Decode(&p); err != nil {
		responder(w, http.StatusBadRequest, erro("Corpo inválido."))
		return
	}
	e := banco.Evento{SolicitacaoID: r.PathValue("id"), Etapa: p.Etapa, Motivo: strings.TrimSpace(p.Motivo), Acao: p.Acao, Decisao: p.Decisao}

	// Quem pode o quê. As regras de conteúdo (motivo obrigatório, parecer ao concluir...)
	// são as de js/dominio.js; o banco repete as principais em CHECK, como última barreira.
	switch {
	case p.Acao != nil && (u.Area == "COMERCIAL" || u.Area == "TODAS"):
		e.ComercialID = &u.Perfil
	case p.Acao == nil && (u.Area == "RISCOS" || u.Area == "TODAS"):
		e.RiscosID = u.Perfil
	default:
		responder(w, http.StatusForbidden, erro("Seu perfil não registra este tipo de evento."))
		return
	}
	if p.Acao != nil && u.Area == "COMERCIAL" {
		dono, err := a.Banco.ComercialDoPedido(r.Context(), e.SolicitacaoID)
		if errors.Is(err, banco.ErrNaoEncontrado) {
			responder(w, http.StatusNotFound, erro("Solicitação não encontrada."))
			return
		}
		if err != nil {
			a.falhar(w, err)
			return
		}
		if dono != u.Perfil {
			responder(w, http.StatusForbidden, erro("Só quem abriu a solicitação pode corrigi-la ou cancelá-la."))
			return
		}
	}
	if e.Etapa == "AGUARDANDO_DOCUMENTOS" && e.Motivo == "" && p.Acao == nil {
		responder(w, http.StatusUnprocessableEntity, map[string]any{"erros": map[string]string{"motivo": "Diga o que falta. Sem o motivo, o Comercial não sabe o que enviar."}})
		return
	}

	id, err := a.Banco.RegistrarEvento(r.Context(), e, u.ID)
	if err != nil {
		a.falhar(w, err)
		return
	}
	responder(w, http.StatusCreated, map[string]string{"evento_id": id})
}

// ---------- Apoio ----------

func quem(u banco.Usuario) map[string]string {
	return map[string]string{"email": u.Email, "area": u.Area, "perfil": u.Perfil}
}

func erro(mensagem string) map[string]string { return map[string]string{"erro": mensagem} }

func responder(w http.ResponseWriter, status int, corpo any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(corpo)
}

// O detalhe do erro vai para o log, nunca para a resposta.
func (a *API) falhar(w http.ResponseWriter, err error) {
	a.Log.Error("requisição", "erro", err)
	responder(w, http.StatusInternalServerError, erro("Não foi possível concluir. Tente de novo."))
}

// HSTS obriga HTTPS nas próximas visitas; a CSP só deixa carregar o que vem do próprio endereço.
func cabecalhosSeguros(h http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		c := w.Header()
		c.Set("Strict-Transport-Security", "max-age=63072000; includeSubDomains")
		c.Set("Content-Security-Policy", "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self' 'unsafe-inline'; frame-ancestors 'none'")
		c.Set("X-Content-Type-Options", "nosniff")
		c.Set("Referrer-Policy", "no-referrer")
		h.ServeHTTP(w, r)
	})
}

// Anexo vai até 1 MB; o corpo inteiro, com folga, até 2 MB.
func limitarCorpo(h http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		r.Body = http.MaxBytesReader(w, r.Body, 2<<20)
		h.ServeHTTP(w, r)
	})
}
