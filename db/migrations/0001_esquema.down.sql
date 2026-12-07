-- Desfaz 0001_esquema.up.sql. Só para ambiente de desenvolvimento: apaga tudo.
BEGIN;
DROP TABLE IF EXISTS notificacoes_lidas, anexos, mensagens, eventos, solicitacoes, empresas, sessoes, usuarios;
DROP FUNCTION IF EXISTS recusar_alteracao();
DROP TYPE IF EXISTS papel, decisao, acao_evento, situacao_evento, etapa, prioridade, tipo_pedido, area;
COMMIT;
