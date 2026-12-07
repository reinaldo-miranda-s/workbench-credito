// Package seguranca reúne o que protege a informação: hash de senha, token de sessão e
// cifra dos anexos. Tudo com a biblioteca padrão do Go.
package seguranca

import (
	"crypto/pbkdf2"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"errors"
	"strconv"
	"strings"
)

// Formato guardado no banco: pbkdf2-sha256$<iterações>$<sal base64>$<hash base64>.
// É o mesmo que ferramentas/gerar_sementes_sql.js produz para as contas de demonstração.

var ErrFormato = errors.New("hash de senha em formato desconhecido")

// ConferirSenha compara em tempo constante, para a resposta não vazar quanto do hash bateu.
func ConferirSenha(senha, guardado string) (bool, error) {
	partes := strings.Split(guardado, "$")
	if len(partes) != 4 || partes[0] != "pbkdf2-sha256" {
		return false, ErrFormato
	}
	iteracoes, err := strconv.Atoi(partes[1])
	if err != nil || iteracoes < 100000 {
		return false, ErrFormato
	}
	sal, err1 := base64.StdEncoding.DecodeString(partes[2])
	esperado, err2 := base64.StdEncoding.DecodeString(partes[3])
	if err1 != nil || err2 != nil {
		return false, ErrFormato
	}
	calculado, err := pbkdf2.Key(sha256.New, senha, sal, iteracoes, len(esperado))
	if err != nil {
		return false, err
	}
	return subtle.ConstantTimeCompare(calculado, esperado) == 1, nil
}
