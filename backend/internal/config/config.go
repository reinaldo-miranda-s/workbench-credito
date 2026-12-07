// Package config lê a configuração do ambiente. Nada de segredo no código nem no
// repositório: endereço do banco, certificado e chaves chegam por variável de ambiente
// (em produção, do cofre de segredos da plataforma).
package config

import (
	"encoding/hex"
	"errors"
	"fmt"
	"os"
	"strings"
	"time"
)

type Config struct {
	Endereco      string        // :8443
	BancoURL      string        // postgres://...?sslmode=verify-full
	CertificadoTLS string       // caminho do certificado
	ChaveTLS      string        // caminho da chave privada do certificado
	ChaveAnexos   []byte        // 32 bytes, AES-256-GCM para o conteúdo dos anexos
	DuracaoSessao time.Duration // 8h
	PastaFront    string        // a pasta do front (raiz do repositório), servida pelo mesmo binário
}

func Ler() (Config, error) {
	c := Config{
		Endereco:       valor("WORKBENCH_ENDERECO", ":8443"),
		BancoURL:       os.Getenv("DATABASE_URL"),
		CertificadoTLS: os.Getenv("WORKBENCH_TLS_CERT"),
		ChaveTLS:       os.Getenv("WORKBENCH_TLS_KEY"),
		DuracaoSessao:  8 * time.Hour,
		PastaFront:     valor("WORKBENCH_PASTA_FRONT", ".."),
	}
	if c.BancoURL == "" {
		return c, errors.New("DATABASE_URL não definida")
	}
	if !strings.Contains(c.BancoURL, "sslmode=verify-full") && !strings.Contains(c.BancoURL, "sslmode=require") {
		return c, errors.New("DATABASE_URL precisa de sslmode=verify-full (ou require): o banco só fala por conexão cifrada")
	}
	if c.CertificadoTLS == "" || c.ChaveTLS == "" {
		return c, errors.New("WORKBENCH_TLS_CERT e WORKBENCH_TLS_KEY são obrigatórias: o servidor só fala HTTPS")
	}
	chave, err := hex.DecodeString(os.Getenv("WORKBENCH_CHAVE_ANEXOS"))
	if err != nil || len(chave) != 32 {
		return c, fmt.Errorf("WORKBENCH_CHAVE_ANEXOS precisa de 32 bytes em hexadecimal (64 caracteres)")
	}
	c.ChaveAnexos = chave
	return c, nil
}

func valor(nome, padrao string) string {
	if v := os.Getenv(nome); v != "" {
		return v
	}
	return padrao
}
