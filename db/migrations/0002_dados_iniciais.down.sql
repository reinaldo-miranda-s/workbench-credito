-- Desfaz 0002_dados_iniciais.up.sql: tira a carga e as contas de demonstração.
-- O gatilho de eventos recusa DELETE, então ele é desligado só nesta transação.
BEGIN;
ALTER TABLE eventos DISABLE TRIGGER eventos_so_insercao;
DELETE FROM eventos WHERE origem = 'CARGA';
ALTER TABLE eventos ENABLE TRIGGER eventos_so_insercao;
DELETE FROM solicitacoes WHERE origem = 'CARGA';
DELETE FROM empresas;
DELETE FROM sessoes;
DELETE FROM usuarios WHERE email LIKE '%@teste.com.br';
COMMIT;
