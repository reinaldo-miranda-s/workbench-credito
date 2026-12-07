// Package banco fala com o PostgreSQL. As consultas são parametrizadas ($1, $2...):
// nada do que a pessoa digita é colado no SQL.
package banco

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"time"

	_ "github.com/jackc/pgx/v5/stdlib" // driver do PostgreSQL para database/sql
)

var ErrNaoEncontrado = errors.New("não encontrado")

type Banco struct{ db *sql.DB }

// Abrir exige conexão cifrada: a URL tem de pedir sslmode=verify-full (ou require),
// e a conferência fica na configuração da plataforma.
func Abrir(ctx context.Context, url string) (*Banco, error) {
	db, err := sql.Open("pgx", url)
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(20)
	db.SetConnMaxIdleTime(5 * time.Minute)
	if err := db.PingContext(ctx); err != nil {
		return nil, err
	}
	return &Banco{db: db}, nil
}

func (b *Banco) Fechar() error { return b.db.Close() }

type Usuario struct {
	ID        string
	Email     string
	SenhaHash string
	Area      string // COMERCIAL, RISCOS, GESTAO ou TODAS
	Perfil    string // vazio quando Area = TODAS
}

func (b *Banco) UsuarioPorEmail(ctx context.Context, email string) (Usuario, error) {
	var u Usuario
	var perfil sql.NullString
	err := b.db.QueryRowContext(ctx,
		`SELECT usuario_id, email, senha_hash, area, perfil FROM usuarios WHERE email = $1 AND ativo`, email,
	).Scan(&u.ID, &u.Email, &u.SenhaHash, &u.Area, &perfil)
	if errors.Is(err, sql.ErrNoRows) {
		return u, ErrNaoEncontrado
	}
	u.Perfil = perfil.String
	return u, err
}

func (b *Banco) CriarSessao(ctx context.Context, tokenHash []byte, usuarioID string, expira time.Time) error {
	_, err := b.db.ExecContext(ctx,
		`INSERT INTO sessoes (token_hash, usuario_id, expira_em) VALUES ($1, $2, $3)`, tokenHash, usuarioID, expira)
	return err
}

func (b *Banco) UsuarioDaSessao(ctx context.Context, tokenHash []byte) (Usuario, error) {
	var u Usuario
	var perfil sql.NullString
	err := b.db.QueryRowContext(ctx, `
		SELECT u.usuario_id, u.email, u.area, u.perfil
		  FROM sessoes s JOIN usuarios u USING (usuario_id)
		 WHERE s.token_hash = $1 AND s.encerrada_em IS NULL AND s.expira_em > now() AND u.ativo`, tokenHash,
	).Scan(&u.ID, &u.Email, &u.Area, &perfil)
	if errors.Is(err, sql.ErrNoRows) {
		return u, ErrNaoEncontrado
	}
	u.Perfil = perfil.String
	return u, err
}

func (b *Banco) EncerrarSessao(ctx context.Context, tokenHash []byte) error {
	_, err := b.db.ExecContext(ctx, `UPDATE sessoes SET encerrada_em = now() WHERE token_hash = $1`, tokenHash)
	return err
}

// Registros devolve o histórico cru (pedidos e eventos). A etapa, o atraso e o SLA são
// calculados a partir dele, como no front: o banco não guarda nada derivado.
type Solicitacao struct {
	SolicitacaoID string   `json:"solicitacao_id"`
	EmpresaID     string   `json:"empresa_id"`
	Tipo          string   `json:"tipo"`
	Descricao     string   `json:"descricao"`
	Prioridade    string   `json:"prioridade"`
	DataAbertura  string   `json:"data_abertura"`
	PrazoDesejado string   `json:"prazo_desejado"`
	ComercialID   string   `json:"comercial_id"`
	RiscosID      *string  `json:"riscos_id,omitempty"`
	Valor         *float64 `json:"valor,omitempty"`
}

type Evento struct {
	EventoID       string  `json:"evento_id"`
	SolicitacaoID  string  `json:"solicitacao_id"`
	DataEvento     string  `json:"data_evento"`
	Etapa          string  `json:"etapa"`
	Motivo         string  `json:"motivo"`
	SituacaoEvento string  `json:"situacao_evento"`
	RiscosID       string  `json:"riscos_id"`
	ComercialID    *string `json:"comercial_id,omitempty"`
	Acao           *string `json:"acao,omitempty"`
	Decisao        *string `json:"decisao,omitempty"`
}

func (b *Banco) Solicitacoes(ctx context.Context) ([]Solicitacao, error) {
	linhas, err := b.db.QueryContext(ctx, `
		SELECT solicitacao_id, empresa_id, tipo, descricao, prioridade,
		       to_char(data_abertura, 'YYYY-MM-DD'), to_char(prazo_desejado, 'YYYY-MM-DD'),
		       comercial_id, riscos_id, valor::float8
		  FROM solicitacoes ORDER BY solicitacao_id`)
	if err != nil {
		return nil, err
	}
	defer linhas.Close()
	var lista []Solicitacao
	for linhas.Next() {
		var s Solicitacao
		if err := linhas.Scan(&s.SolicitacaoID, &s.EmpresaID, &s.Tipo, &s.Descricao, &s.Prioridade,
			&s.DataAbertura, &s.PrazoDesejado, &s.ComercialID, &s.RiscosID, &s.Valor); err != nil {
			return nil, err
		}
		lista = append(lista, s)
	}
	return lista, linhas.Err()
}

func (b *Banco) Eventos(ctx context.Context) ([]Evento, error) {
	linhas, err := b.db.QueryContext(ctx, `
		SELECT evento_id, solicitacao_id, to_char(data_evento, 'YYYY-MM-DD"T"HH24:MI'), etapa, motivo,
		       situacao_evento, riscos_id, comercial_id, acao, decisao
		  FROM eventos ORDER BY data_evento, evento_id`)
	if err != nil {
		return nil, err
	}
	defer linhas.Close()
	var lista []Evento
	for linhas.Next() {
		var e Evento
		if err := linhas.Scan(&e.EventoID, &e.SolicitacaoID, &e.DataEvento, &e.Etapa, &e.Motivo,
			&e.SituacaoEvento, &e.RiscosID, &e.ComercialID, &e.Acao, &e.Decisao); err != nil {
			return nil, err
		}
		lista = append(lista, e)
	}
	return lista, linhas.Err()
}

// RegistrarEvento grava o evento com o próximo número livre, numa transação serializável:
// duas pessoas registrando ao mesmo tempo não pegam o mesmo EVT.
func (b *Banco) RegistrarEvento(ctx context.Context, e Evento, criadoPor string) (string, error) {
	tx, err := b.db.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelSerializable})
	if err != nil {
		return "", err
	}
	defer tx.Rollback()
	var proximo int
	if err := tx.QueryRowContext(ctx,
		`SELECT coalesce(max(substring(evento_id from 5)::int), 0) + 1 FROM eventos`).Scan(&proximo); err != nil {
		return "", err
	}
	id := fmt.Sprintf("EVT-%03d", proximo)
	_, err = tx.ExecContext(ctx, `
		INSERT INTO eventos (evento_id, solicitacao_id, data_evento, etapa, motivo, riscos_id, comercial_id, acao, decisao, criado_por)
		VALUES ($1, $2, current_date, $3, $4, $5, $6, $7, $8, $9)`,
		id, e.SolicitacaoID, e.Etapa, e.Motivo, e.RiscosID, e.ComercialID, e.Acao, e.Decisao, criadoPor)
	if err != nil {
		return "", err
	}
	return id, tx.Commit()
}

// ComercialDoPedido diz quem abriu o pedido: só ele corrige ou cancela.
func (b *Banco) ComercialDoPedido(ctx context.Context, solicitacaoID string) (string, error) {
	var comercial string
	err := b.db.QueryRowContext(ctx, `SELECT comercial_id FROM solicitacoes WHERE solicitacao_id = $1`, solicitacaoID).Scan(&comercial)
	if errors.Is(err, sql.ErrNoRows) {
		return "", ErrNaoEncontrado
	}
	return comercial, err
}
