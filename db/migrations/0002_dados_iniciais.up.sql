-- Gerado por ferramentas/gerar_sementes_sql.js. Não edite à mão.
-- Dados fictícios da planilha do case e as contas de demonstração (senha só em hash).
BEGIN;

INSERT INTO usuarios (email, senha_hash, area, perfil) VALUES
  ('teste@teste.com.br', 'pbkdf2-sha256$210000$CxMhml73VB3PrXm2OwiDgA==$ltXAmteMiGkJH1A4G4KTw77o8ERKbvySiQ3e3ikn7w4=', 'TODAS', NULL),
  ('comercial1@teste.com.br', 'pbkdf2-sha256$210000$bhnLK4NGs+bHq83oi1vz+A==$M5CeYJYbS7GMiaymCXTVMOFFKQnPKgKk4wC2OYKWctM=', 'COMERCIAL', 'COM-01'),
  ('comercial2@teste.com.br', 'pbkdf2-sha256$210000$6uq8VWz7uDFpoXJaaFLHIA==$HqSVQebmqP8nweSOHx64NAn5CsZIqyvjD3qJXJflpQs=', 'COMERCIAL', 'COM-02'),
  ('riscos1@teste.com.br', 'pbkdf2-sha256$210000$abthE93RIM0yGT6jANI/vQ==$OWHV4bbVRtA1MHibqe0vjzqXED+b+7aFgG1NBvdB4cg=', 'RISCOS', 'RIS-01'),
  ('riscos2@teste.com.br', 'pbkdf2-sha256$210000$ypFWJhdtyzRcdJce7DgZHA==$M2GABU7G+TvNRvwNC3MjssNy0aJvs7VRiAw9/LrUBSw=', 'RISCOS', 'RIS-02'),
  ('gestao1@teste.com.br', 'pbkdf2-sha256$210000$0pGmVOqh6ym+EHvUQLEbEw==$vQdzg1BP4kP7hkCOsAvuIlCHtneDRHMgihykUuMZjXE=', 'GESTAO', 'GES-01');

INSERT INTO empresas (empresa_id, nome_fantasia, segmento) VALUES
  ('EMP-001', 'Empresa Ficticia 01', 'SERVICOS'),
  ('EMP-002', 'Empresa Ficticia 02', 'COMERCIO'),
  ('EMP-003', 'Empresa Ficticia 03', 'INDUSTRIA'),
  ('EMP-004', 'Empresa Ficticia 04', 'SERVICOS'),
  ('EMP-005', 'Empresa Ficticia 05', 'COMERCIO'),
  ('EMP-006', 'Empresa Ficticia 06', 'INDUSTRIA');

INSERT INTO solicitacoes (solicitacao_id, empresa_id, tipo, descricao, prioridade, data_abertura, prazo_desejado, comercial_id, origem) VALUES
  ('SOL-001', 'EMP-001', 'REVISAO', 'Pedido ficticio 01', 'ALTA', '2026-11-23', '2026-11-29', 'COM-02', 'CARGA'),
  ('SOL-002', 'EMP-002', 'ATUALIZACAO', 'Pedido ficticio 02', 'NORMAL', '2026-11-23', '2026-11-30', 'COM-03', 'CARGA'),
  ('SOL-003', 'EMP-003', 'NOVA_ANALISE', 'Pedido ficticio 03', 'ALTA', '2026-11-23', '2026-12-01', 'COM-01', 'CARGA'),
  ('SOL-004', 'EMP-004', 'REVISAO', 'Pedido ficticio 04', 'NORMAL', '2026-11-23', '2026-12-02', 'COM-02', 'CARGA'),
  ('SOL-005', 'EMP-005', 'ATUALIZACAO', 'Pedido ficticio 05', 'ALTA', '2026-11-23', '2026-12-03', 'COM-03', 'CARGA'),
  ('SOL-006', 'EMP-006', 'NOVA_ANALISE', 'Pedido ficticio 06', 'NORMAL', '2026-11-23', '2026-12-04', 'COM-01', 'CARGA'),
  ('SOL-007', 'EMP-001', 'REVISAO', 'Pedido ficticio 07', 'ALTA', '2026-11-23', '2026-11-28', 'COM-02', 'CARGA'),
  ('SOL-008', 'EMP-002', 'ATUALIZACAO', 'Pedido ficticio 08', 'NORMAL', '2026-11-23', '2026-11-29', 'COM-03', 'CARGA'),
  ('SOL-009', 'EMP-003', 'NOVA_ANALISE', 'Pedido ficticio 09', 'ALTA', '2026-11-23', '2026-11-30', 'COM-01', 'CARGA'),
  ('SOL-010', 'EMP-004', 'REVISAO', 'Pedido ficticio 10', 'NORMAL', '2026-11-23', '2026-12-01', 'COM-02', 'CARGA'),
  ('SOL-011', 'EMP-005', 'ATUALIZACAO', 'Pedido ficticio 11', 'ALTA', '2026-11-23', '2026-12-02', 'COM-03', 'CARGA'),
  ('SOL-012', 'EMP-006', 'NOVA_ANALISE', 'Pedido ficticio 12', 'NORMAL', '2026-11-23', '2026-12-03', 'COM-01', 'CARGA');

INSERT INTO eventos (evento_id, solicitacao_id, data_evento, etapa, motivo, situacao_evento, riscos_id, origem) VALUES
  ('EVT-001', 'SOL-001', '2026-11-25T09:00', 'RECEBIDA', 'Atualizacao inicial', 'VIGENTE', 'RIS-02', 'CARGA'),
  ('EVT-002', 'SOL-002', '2026-11-25T09:00', 'EM_ANALISE', 'Atualizacao inicial', 'VIGENTE', 'RIS-01', 'CARGA'),
  ('EVT-003', 'SOL-003', '2026-11-25T09:00', 'AGUARDANDO_DOCUMENTOS', 'Documento complementar', 'VIGENTE', 'RIS-02', 'CARGA'),
  ('EVT-004', 'SOL-004', '2026-11-25T09:00', 'CONCLUIDA', 'Atualizacao inicial', 'VIGENTE', 'RIS-01', 'CARGA'),
  ('EVT-005', 'SOL-005', '2026-11-25T09:00', 'RECEBIDA', 'Atualizacao inicial', 'VIGENTE', 'RIS-02', 'CARGA'),
  ('EVT-006', 'SOL-006', '2026-11-25T09:00', 'EM_ANALISE', 'Atualizacao inicial', 'VIGENTE', 'RIS-01', 'CARGA'),
  ('EVT-007', 'SOL-007', '2026-11-25T09:00', 'AGUARDANDO_DOCUMENTOS', 'Documento complementar', 'VIGENTE', 'RIS-02', 'CARGA'),
  ('EVT-008', 'SOL-008', '2026-11-25T09:00', 'CONCLUIDA', 'Atualizacao inicial', 'VIGENTE', 'RIS-01', 'CARGA'),
  ('EVT-009', 'SOL-009', '2026-11-25T09:00', 'RECEBIDA', 'Atualizacao inicial', 'VIGENTE', 'RIS-02', 'CARGA'),
  ('EVT-010', 'SOL-010', '2026-11-25T09:00', 'EM_ANALISE', 'Atualizacao inicial', 'VIGENTE', 'RIS-01', 'CARGA'),
  ('EVT-011', 'SOL-011', '2026-11-25T09:00', 'AGUARDANDO_DOCUMENTOS', 'Documento complementar', 'VIGENTE', 'RIS-02', 'CARGA'),
  ('EVT-012', 'SOL-012', '2026-11-25T09:00', 'CONCLUIDA', 'Atualizacao inicial', 'VIGENTE', 'RIS-01', 'CARGA'),
  ('EVT-015', 'SOL-001', '2026-11-29T10:00', 'EM_ANALISE', 'Inicio da analise', 'VIGENTE', 'RIS-01', 'CARGA'),
  ('EVT-013', 'SOL-002', '2026-11-30T10:00', 'CONCLUIDA', 'Evento anulado', 'CANCELADO', 'RIS-01', 'CARGA'),
  ('EVT-014', 'SOL-005', '2026-12-03T10:00', 'CONCLUIDA', 'Evento posterior a referencia', 'VIGENTE', 'RIS-02', 'CARGA');

COMMIT;
