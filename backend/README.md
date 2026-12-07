# Backend em Go (próxima etapa)

O front de hoje roda sozinho no navegador. Esta pasta é o servidor planejado para quando a aplicação sair da demonstração: o mesmo repositório guarda o front, o backend e o banco, e um único binário serve as telas e a API no mesmo endereço, só em HTTPS.

**Estado:** o código está escrito, mas não foi compilado nem testado nesta máquina, que não tem o Go instalado. As migrations em `../db/migrations` foram aplicadas e conferidas num PostgreSQL 16. As regras de `js/dominio.js` (etapa, atraso, SLA) ainda não foram portadas: a API devolve o histórico cru, e o front continua calculando.

## Estrutura

| Caminho | Papel |
|---|---|
| `cmd/api/main.go` | Sobe o servidor HTTPS (TLS 1.2 ou mais novo) e encerra sem cortar requisições |
| `internal/config` | Lê as variáveis de ambiente e recusa banco sem `sslmode` cifrado |
| `internal/seguranca` | Conferência da senha (PBKDF2-SHA256), token de sessão e cifra AES-256-GCM dos anexos |
| `internal/banco` | Consultas parametrizadas ao PostgreSQL |
| `internal/api` | Rotas, sessão por cookie e regra de quem pode registrar o quê |

## Rotas

| Rota | Quem | O que faz |
|---|---|---|
| `POST /api/entrar` | todos | Confere e-mail e senha e grava o cookie de sessão |
| `POST /api/sair` | com sessão | Encerra a sessão no banco e apaga o cookie |
| `GET /api/eu` | com sessão | Devolve e-mail, área e perfil |
| `GET /api/registros` | com sessão | Pedidos e eventos, sem nada calculado |
| `POST /api/solicitacoes/{id}/eventos` | Comercial (correção e cancelamento do próprio pedido) e Riscos (mudança de etapa) | Grava um evento novo |
| `GET /` | todos | Serve o front da pasta de cima |

## Segurança

- **Em trânsito:** HTTPS obrigatório com HSTS; banco com `sslmode=verify-full`.
- **Sessão:** cookie `__Host-` com `HttpOnly`, `Secure` e `SameSite=Strict`. O banco guarda só o hash do token.
- **Senha:** só o hash PBKDF2-SHA256 com 210.000 iterações e sal por conta; comparação em tempo constante. E-mail desconhecido e senha errada dão a mesma resposta.
- **Anexos:** cifrados com AES-256-GCM antes de ir para o banco, com o id do anexo como dado associado (o conteúdo de um anexo não abre se for copiado para outra linha). A chave fica fora do repositório.
- **Banco:** eventos, mensagens e anexos não aceitam UPDATE nem DELETE (gatilho); as regras principais se repetem em CHECK.
- **Cabeçalhos:** CSP restrita ao próprio endereço, `nosniff`, `no-referrer`, corpo limitado a 2 MB.

## Como rodar

Precisa do Go 1.24, do PostgreSQL 16, do [mkcert](https://github.com/FiloSottile/mkcert) e do [migrate](https://github.com/golang-migrate/migrate).

```
cp .env.example .env                       preencha; o .env não vai para o repositório
mkcert -install && mkcert -cert-file certs/localhost.pem -key-file certs/localhost-key.pem localhost
migrate -path ../db/migrations -database "$DATABASE_URL" up
go mod tidy
go test ./...
go run ./cmd/api                           abre em https://localhost:8443
```

As contas de demonstração são as mesmas do front (veja o README principal).
