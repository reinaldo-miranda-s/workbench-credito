-- Workbench de Crédito Atacado: esquema do banco (PostgreSQL 15 ou mais novo).
--
-- O mesmo modelo da aplicação de hoje, que guarda no navegador: o pedido e os eventos
-- dele. Etapa, atraso, SLA e indicadores NÃO são colunas: são calculados do histórico,
-- como em js/dominio.js. Nada é apagado nem sobrescrito; corrigir e cancelar são eventos.
--
-- Aplicar: migrate -path db/migrations -database "$DATABASE_URL" up
-- (ou qualquer ferramenta que rode os arquivos .up.sql em ordem).

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto; -- gen_random_uuid()

-- ---------- Acesso ----------

CREATE TYPE area AS ENUM ('COMERCIAL', 'RISCOS', 'GESTAO', 'TODAS');

-- A senha nunca é guardada: só o hash (PBKDF2-SHA256, sal próprio por usuário),
-- no formato pbkdf2-sha256$<iterações>$<sal base64>$<hash base64>.
CREATE TABLE usuarios (
  usuario_id    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email         text NOT NULL UNIQUE CHECK (email = lower(trim(email)) AND email LIKE '%_@_%._%'),
  senha_hash    text NOT NULL CHECK (senha_hash LIKE 'pbkdf2-sha256$%'),
  area          area NOT NULL,
  perfil        text,                 -- COM-01, RIS-02, GES-01; nulo para quem vê todas as áreas
  ativo         boolean NOT NULL DEFAULT true,
  criado_em     timestamptz NOT NULL DEFAULT now(),
  CHECK ((area = 'TODAS') = (perfil IS NULL))
);

-- Sessão do lado do servidor: o navegador só recebe um identificador aleatório num cookie
-- HttpOnly e Secure. Guardamos o hash do identificador, não ele.
CREATE TABLE sessoes (
  token_hash    bytea PRIMARY KEY,
  usuario_id    uuid NOT NULL REFERENCES usuarios,
  criada_em     timestamptz NOT NULL DEFAULT now(),
  expira_em     timestamptz NOT NULL,
  encerrada_em  timestamptz
);
CREATE INDEX sessoes_por_usuario ON sessoes (usuario_id);

-- ---------- Cadastro ----------

CREATE TABLE empresas (
  empresa_id    text PRIMARY KEY CHECK (empresa_id ~ '^EMP-[0-9]{3,}$'),
  nome_fantasia text NOT NULL,
  segmento      text NOT NULL
);

-- ---------- Pedidos ----------

CREATE TYPE tipo_pedido AS ENUM ('NOVA_ANALISE', 'REVISAO', 'ATUALIZACAO');
CREATE TYPE prioridade AS ENUM ('NORMAL', 'ALTA');

CREATE TABLE solicitacoes (
  solicitacao_id text PRIMARY KEY CHECK (solicitacao_id ~ '^SOL-[0-9]{3,}$'),
  empresa_id     text NOT NULL REFERENCES empresas,
  tipo           tipo_pedido NOT NULL,
  descricao      text NOT NULL CHECK (length(descricao) BETWEEN 1 AND 1000),
  prioridade     prioridade NOT NULL,
  data_abertura  date NOT NULL,
  prazo_desejado date NOT NULL,
  comercial_id   text NOT NULL,
  riscos_id      text,                       -- quem a distribuição escolheu na abertura
  -- Valor e garantia: nulos nos pedidos da planilha, obrigatórios nos novos (regra da aplicação).
  valor          numeric(16, 2) CHECK (valor > 0 AND valor <= 10000000000),
  garantias      text[] CHECK (garantias IS NULL OR cardinality(garantias) > 0),
  origem         text NOT NULL DEFAULT 'APLICACAO' CHECK (origem IN ('CARGA', 'APLICACAO')),
  criado_por     uuid REFERENCES usuarios,
  criado_em      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX solicitacoes_por_comercial ON solicitacoes (comercial_id);
CREATE INDEX solicitacoes_por_empresa ON solicitacoes (empresa_id);

-- Histórico. Só INSERT: a aplicação nunca faz UPDATE nem DELETE aqui (veja o gatilho abaixo).
CREATE TYPE etapa AS ENUM ('RECEBIDA', 'EM_ANALISE', 'AGUARDANDO_DOCUMENTOS', 'CONCLUIDA');
CREATE TYPE situacao_evento AS ENUM ('VIGENTE', 'CANCELADO');
CREATE TYPE acao_evento AS ENUM ('CORRECAO', 'CANCELAMENTO');
CREATE TYPE decisao AS ENUM ('APROVADO', 'APROVADO_COM_RESSALVAS', 'NEGADO');

CREATE TABLE eventos (
  evento_id       text PRIMARY KEY CHECK (evento_id ~ '^EVT-[0-9]{3,}$'),
  solicitacao_id  text NOT NULL REFERENCES solicitacoes,
  data_evento     timestamp NOT NULL,          -- da carga vem com hora; da aplicação, o dia
  etapa           etapa NOT NULL,              -- em correção e cancelamento, a etapa do momento (informativa)
  motivo          text NOT NULL DEFAULT '',
  situacao_evento situacao_evento NOT NULL DEFAULT 'VIGENTE',
  riscos_id       text NOT NULL DEFAULT '',
  comercial_id    text,                        -- quem corrigiu ou cancelou
  acao            acao_evento,                 -- nulo: mudança de etapa
  decisao         decisao,                     -- só ao concluir
  correcao        jsonb,                       -- {campo: {de, para}}, só em CORRECAO
  origem          text NOT NULL DEFAULT 'APLICACAO' CHECK (origem IN ('CARGA', 'APLICACAO')),
  criado_por      uuid REFERENCES usuarios,
  criado_em       timestamptz NOT NULL DEFAULT now(),
  -- As mesmas regras de js/dominio.js, repetidas aqui como última barreira.
  CHECK (etapa <> 'AGUARDANDO_DOCUMENTOS' OR acao IS NOT NULL OR motivo <> ''),
  CHECK (decisao IS NULL OR (etapa = 'CONCLUIDA' AND motivo <> '')),
  CHECK (acao IS NULL OR (comercial_id IS NOT NULL AND motivo <> '')),
  CHECK ((acao = 'CORRECAO') = (correcao IS NOT NULL))
);
CREATE INDEX eventos_por_pedido ON eventos (solicitacao_id, data_evento, evento_id);

-- ---------- Conversa e anexos ----------

CREATE TYPE papel AS ENUM ('COMERCIAL', 'RISCOS');

CREATE TABLE mensagens (
  mensagem_id    text PRIMARY KEY CHECK (mensagem_id ~ '^MSG-[0-9]{3,}$'),
  solicitacao_id text NOT NULL REFERENCES solicitacoes,
  data           date NOT NULL,
  autor          text NOT NULL,
  papel          papel NOT NULL,
  texto          text NOT NULL DEFAULT '',
  evento_id      text REFERENCES eventos,      -- a pendência ou o parecer a que a mensagem pertence
  criado_em      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX mensagens_por_pedido ON mensagens (solicitacao_id);

-- O conteúdo do anexo é cifrado pelo backend (AES-256-GCM) antes de chegar aqui:
-- o banco guarda só o texto cifrado e o nonce. A chave fica fora do banco.
CREATE TABLE anexos (
  anexo_id       text PRIMARY KEY,
  mensagem_id    text NOT NULL REFERENCES mensagens,
  nome           text NOT NULL,
  tipo           text NOT NULL CHECK (tipo IN ('application/pdf', 'image/png', 'image/jpeg')),
  tamanho        integer NOT NULL CHECK (tamanho BETWEEN 1 AND 1048576),
  nonce          bytea NOT NULL,
  conteudo       bytea NOT NULL,
  sha256         bytea NOT NULL                -- do arquivo original, para conferir na leitura
);

-- O que cada usuário já leu na central de notificações. O aviso em si é calculado do histórico.
CREATE TABLE notificacoes_lidas (
  usuario_id     uuid NOT NULL REFERENCES usuarios,
  aviso_id       text NOT NULL,
  lida_em        timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (usuario_id, aviso_id)
);

-- ---------- Nada se apaga ----------

CREATE FUNCTION recusar_alteracao() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% não aceita %: registre um evento novo', TG_TABLE_NAME, TG_OP;
END $$;

CREATE TRIGGER eventos_so_insercao BEFORE UPDATE OR DELETE ON eventos
  FOR EACH ROW EXECUTE FUNCTION recusar_alteracao();
CREATE TRIGGER mensagens_so_insercao BEFORE UPDATE OR DELETE ON mensagens
  FOR EACH ROW EXECUTE FUNCTION recusar_alteracao();
CREATE TRIGGER anexos_so_insercao BEFORE UPDATE OR DELETE ON anexos
  FOR EACH ROW EXECUTE FUNCTION recusar_alteracao();

COMMIT;
