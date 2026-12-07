// Servidor do Workbench de Crédito Atacado: API e front no mesmo endereço, só em HTTPS
// (TLS 1.2 ou mais novo), com o banco também em conexão cifrada.
//
//   cd backend && go mod tidy && go run ./cmd/api
//
// Variáveis de ambiente: veja backend/.env.example.
package main

import (
	"context"
	"crypto/tls"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/reinaldo-miranda-s/workbench-credito/backend/internal/api"
	"github.com/reinaldo-miranda-s/workbench-credito/backend/internal/banco"
	"github.com/reinaldo-miranda-s/workbench-credito/backend/internal/config"
)

func main() {
	log := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	if err := rodar(log); err != nil {
		log.Error("encerrado", "erro", err)
		os.Exit(1)
	}
}

func rodar(log *slog.Logger) error {
	cfg, err := config.Ler()
	if err != nil {
		return err
	}
	ctx, parar := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer parar()

	b, err := banco.Abrir(ctx, cfg.BancoURL)
	if err != nil {
		return err
	}
	defer b.Fechar()

	rotas := (&api.API{Banco: b, DuracaoSessao: cfg.DuracaoSessao, PastaFront: cfg.PastaFront, Log: log}).Rotas()
	servidor := &http.Server{
		Addr:              cfg.Endereco,
		Handler:           rotas,
		TLSConfig:         &tls.Config{MinVersion: tls.VersionTLS12},
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      30 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	erros := make(chan error, 1)
	go func() {
		log.Info("ouvindo", "endereco", cfg.Endereco)
		erros <- servidor.ListenAndServeTLS(cfg.CertificadoTLS, cfg.ChaveTLS)
	}()

	select {
	case err := <-erros:
		if !errors.Is(err, http.ErrServerClosed) {
			return err
		}
	case <-ctx.Done():
		log.Info("encerrando")
	}
	fim, cancelar := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancelar()
	return servidor.Shutdown(fim)
}
