package seguranca

import (
	"bytes"
	"testing"
)

// Hash da conta comercial1@teste.com.br, copiado de db/migrations/0002_dados_iniciais.up.sql.
const hashDeTeste = "pbkdf2-sha256$210000$bhnLK4NGs+bHq83oi1vz+A==$M5CeYJYbS7GMiaymCXTVMOFFKQnPKgKk4wC2OYKWctM="

func TestConferirSenha(t *testing.T) {
	if ok, err := ConferirSenha("teste", hashDeTeste); err != nil || !ok {
		t.Fatalf("a senha de teste deveria conferir: ok=%v err=%v", ok, err)
	}
	if ok, _ := ConferirSenha("Teste", hashDeTeste); ok {
		t.Fatal("senha errada não pode conferir")
	}
	if _, err := ConferirSenha("teste", "md5$abc"); err == nil {
		t.Fatal("formato desconhecido tem de dar erro")
	}
}

func TestCifraDeAnexo(t *testing.T) {
	c, err := NovaCifra(bytes.Repeat([]byte{7}, 32))
	if err != nil {
		t.Fatal(err)
	}
	original := []byte("%PDF-1.4 balanço")
	nonce, cifrado, resumo, err := c.Cifrar("ANX-001", original)
	if err != nil {
		t.Fatal(err)
	}
	if bytes.Contains(cifrado, original) {
		t.Fatal("o conteúdo cifrado não pode conter o original")
	}
	volta, err := c.Decifrar("ANX-001", nonce, cifrado, resumo)
	if err != nil || !bytes.Equal(volta, original) {
		t.Fatalf("deveria voltar igual: %v", err)
	}
	if _, err := c.Decifrar("ANX-002", nonce, cifrado, resumo); err == nil {
		t.Fatal("conteúdo levado para outra linha não pode decifrar")
	}
}

func TestToken(t *testing.T) {
	a, ha, _ := NovoToken()
	b, _, _ := NovoToken()
	if a == b || !bytes.Equal(ha, HashDoToken(a)) {
		t.Fatal("tokens precisam ser únicos e o hash, reproduzível")
	}
}
