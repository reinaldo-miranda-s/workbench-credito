package seguranca

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"crypto/sha256"
	"errors"
)

// Cifra cuida do conteúdo dos anexos: o banco recebe só o texto cifrado (AES-256-GCM),
// e o identificador do anexo entra como dado associado, então um conteúdo trocado de
// linha no banco não decifra.
type Cifra struct{ aead cipher.AEAD }

func NovaCifra(chave []byte) (*Cifra, error) {
	if len(chave) != 32 {
		return nil, errors.New("a chave dos anexos precisa de 32 bytes")
	}
	bloco, err := aes.NewCipher(chave)
	if err != nil {
		return nil, err
	}
	aead, err := cipher.NewGCM(bloco)
	if err != nil {
		return nil, err
	}
	return &Cifra{aead: aead}, nil
}

// Cifrar devolve o nonce, o conteúdo cifrado e o SHA-256 do original.
func (c *Cifra) Cifrar(anexoID string, original []byte) (nonce, cifrado, resumo []byte, err error) {
	nonce = make([]byte, c.aead.NonceSize())
	if _, err = rand.Read(nonce); err != nil {
		return nil, nil, nil, err
	}
	soma := sha256.Sum256(original)
	return nonce, c.aead.Seal(nil, nonce, original, []byte(anexoID)), soma[:], nil
}

func (c *Cifra) Decifrar(anexoID string, nonce, cifrado, resumo []byte) ([]byte, error) {
	original, err := c.aead.Open(nil, nonce, cifrado, []byte(anexoID))
	if err != nil {
		return nil, errors.New("anexo não confere: alterado ou de outra linha")
	}
	if soma := sha256.Sum256(original); string(soma[:]) != string(resumo) {
		return nil, errors.New("anexo não confere com o resumo gravado")
	}
	return original, nil
}
