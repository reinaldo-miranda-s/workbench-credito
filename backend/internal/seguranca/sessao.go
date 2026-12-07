package seguranca

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
)

// NovoToken gera o identificador da sessão (256 bits aleatórios). O navegador recebe o
// token num cookie HttpOnly, Secure e SameSite=Strict; o banco guarda só o hash dele,
// então quem lê o banco não consegue se passar por ninguém.
func NovoToken() (token string, hash []byte, err error) {
	bruto := make([]byte, 32)
	if _, err = rand.Read(bruto); err != nil {
		return "", nil, err
	}
	token = base64.RawURLEncoding.EncodeToString(bruto)
	return token, HashDoToken(token), nil
}

func HashDoToken(token string) []byte {
	soma := sha256.Sum256([]byte(token))
	return soma[:]
}
