// Carga inicial, gerada por ferramentas/converter_base.py. Não edite à mão.
// É uma cópia fiel da planilha: linhas repetidas e espaços nas chaves estão
// aqui como vieram. "linha" é o número da linha na aba de origem.
// O tratamento (normalizar chaves, tirar repetidos) fica em dominio.js.
var CARGA_BRUTA = {
  "origem": "Case_Recrutamento_DATABASE.xlsx",
  "sha256_origem": "5866a97583009025c4f38eff9dcfcdcfc1dd7eaf9d49c24d9b58657b60f1c6d3",
  "data_referencia": "2026-12-01",
  "empresas": [
    {"linha": 2, "empresa_id": "EMP-001", "nome_fantasia": "Empresa Ficticia 01", "segmento": "Servicos"},
    {"linha": 3, "empresa_id": "EMP-002", "nome_fantasia": "Empresa Ficticia 02", "segmento": "Comercio"},
    {"linha": 4, "empresa_id": "EMP-003", "nome_fantasia": "Empresa Ficticia 03", "segmento": "Industria"},
    {"linha": 5, "empresa_id": "EMP-004", "nome_fantasia": "Empresa Ficticia 04", "segmento": "Servicos"},
    {"linha": 6, "empresa_id": "EMP-005", "nome_fantasia": "Empresa Ficticia 05", "segmento": "Comercio"},
    {"linha": 7, "empresa_id": "EMP-006", "nome_fantasia": "Empresa Ficticia 06", "segmento": "Industria"}
  ],
  "solicitacoes": [
    {"linha": 2, "solicitacao_id": "SOL-001", "empresa_id": "EMP-001", "tipo": "Revisao", "descricao": "Pedido ficticio 01", "prioridade": "Alta", "data_abertura": "2026-11-23", "prazo_desejado": "2026-11-29", "comercial_id": "COM-02"},
    {"linha": 3, "solicitacao_id": "SOL-002", "empresa_id": "EMP-002", "tipo": "Atualizacao", "descricao": "Pedido ficticio 02", "prioridade": "Normal", "data_abertura": "2026-11-23", "prazo_desejado": "2026-11-30", "comercial_id": "COM-03"},
    {"linha": 4, "solicitacao_id": "SOL-003", "empresa_id": " emp-003 ", "tipo": "Nova analise", "descricao": "Pedido ficticio 03", "prioridade": "Alta", "data_abertura": "2026-11-23", "prazo_desejado": "2026-12-01", "comercial_id": "COM-01"},
    {"linha": 5, "solicitacao_id": "SOL-004", "empresa_id": "EMP-004", "tipo": "Revisao", "descricao": "Pedido ficticio 04", "prioridade": "Normal", "data_abertura": "2026-11-23", "prazo_desejado": "2026-12-02", "comercial_id": "COM-02"},
    {"linha": 6, "solicitacao_id": "SOL-005", "empresa_id": "EMP-005", "tipo": "Atualizacao", "descricao": "Pedido ficticio 05", "prioridade": "Alta", "data_abertura": "2026-11-23", "prazo_desejado": "2026-12-03", "comercial_id": "COM-03"},
    {"linha": 7, "solicitacao_id": "SOL-006", "empresa_id": "EMP-006", "tipo": "Nova analise", "descricao": "Pedido ficticio 06", "prioridade": "Normal", "data_abertura": "2026-11-23", "prazo_desejado": "2026-12-04", "comercial_id": "COM-01"},
    {"linha": 8, "solicitacao_id": "SOL-007", "empresa_id": "EMP-001", "tipo": "Revisao", "descricao": "Pedido ficticio 07", "prioridade": "Alta", "data_abertura": "2026-11-23", "prazo_desejado": "2026-11-28", "comercial_id": "COM-02"},
    {"linha": 9, "solicitacao_id": "SOL-008", "empresa_id": "EMP-002", "tipo": "Atualizacao", "descricao": "Pedido ficticio 08", "prioridade": "Normal", "data_abertura": "2026-11-23", "prazo_desejado": "2026-11-29", "comercial_id": "COM-03"},
    {"linha": 10, "solicitacao_id": "SOL-009", "empresa_id": "EMP-003", "tipo": "Nova analise", "descricao": "Pedido ficticio 09", "prioridade": "Alta", "data_abertura": "2026-11-23", "prazo_desejado": "2026-11-30", "comercial_id": "COM-01"},
    {"linha": 11, "solicitacao_id": "SOL-010", "empresa_id": "EMP-004", "tipo": "Revisao", "descricao": "Pedido ficticio 10", "prioridade": "Normal", "data_abertura": "2026-11-23", "prazo_desejado": "2026-12-01", "comercial_id": "COM-02"},
    {"linha": 12, "solicitacao_id": "SOL-011", "empresa_id": "EMP-005", "tipo": "Atualizacao", "descricao": "Pedido ficticio 11", "prioridade": "Alta", "data_abertura": "2026-11-23", "prazo_desejado": "2026-12-02", "comercial_id": "COM-03"},
    {"linha": 13, "solicitacao_id": "SOL-012", "empresa_id": "EMP-006", "tipo": "Nova analise", "descricao": "Pedido ficticio 12", "prioridade": "Normal", "data_abertura": "2026-11-23", "prazo_desejado": "2026-12-03", "comercial_id": "COM-01"},
    {"linha": 14, "solicitacao_id": "SOL-002", "empresa_id": "EMP-002", "tipo": "Atualizacao", "descricao": "Pedido ficticio 02", "prioridade": "Normal", "data_abertura": "2026-11-23", "prazo_desejado": "2026-11-30", "comercial_id": "COM-03"},
    {"linha": 15, "solicitacao_id": "SOL-008", "empresa_id": "EMP-002", "tipo": "Atualizacao", "descricao": "Pedido ficticio 08", "prioridade": "Normal", "data_abertura": "2026-11-23", "prazo_desejado": "2026-11-29", "comercial_id": "COM-03"}
  ],
  "eventos": [
    {"linha": 2, "evento_id": "EVT-001", "solicitacao_id": "SOL-001", "data_evento": "2026-11-25T09:00", "etapa": "Recebida", "motivo": "Atualizacao inicial", "situacao_evento": "Vigente", "riscos_id": "RIS-02"},
    {"linha": 3, "evento_id": "EVT-002", "solicitacao_id": "SOL-002", "data_evento": "2026-11-25T09:00", "etapa": "Em analise", "motivo": "Atualizacao inicial", "situacao_evento": "Vigente", "riscos_id": "RIS-01"},
    {"linha": 4, "evento_id": "EVT-003", "solicitacao_id": "SOL-003", "data_evento": "2026-11-25T09:00", "etapa": "Aguardando documentos", "motivo": "Documento complementar", "situacao_evento": "Vigente", "riscos_id": "RIS-02"},
    {"linha": 5, "evento_id": "EVT-004", "solicitacao_id": " sol-004 ", "data_evento": "2026-11-25T09:00", "etapa": "Concluida", "motivo": "Atualizacao inicial", "situacao_evento": "Vigente", "riscos_id": "RIS-01"},
    {"linha": 6, "evento_id": "EVT-005", "solicitacao_id": "SOL-005", "data_evento": "2026-11-25T09:00", "etapa": "Recebida", "motivo": "Atualizacao inicial", "situacao_evento": "Vigente", "riscos_id": "RIS-02"},
    {"linha": 7, "evento_id": "EVT-006", "solicitacao_id": "SOL-006", "data_evento": "2026-11-25T09:00", "etapa": "Em analise", "motivo": "Atualizacao inicial", "situacao_evento": "Vigente", "riscos_id": "RIS-01"},
    {"linha": 8, "evento_id": "EVT-007", "solicitacao_id": "SOL-007", "data_evento": "2026-11-25T09:00", "etapa": "Aguardando documentos", "motivo": "Documento complementar", "situacao_evento": "Vigente", "riscos_id": "RIS-02"},
    {"linha": 9, "evento_id": "EVT-008", "solicitacao_id": "SOL-008", "data_evento": "2026-11-25T09:00", "etapa": "Concluida", "motivo": "Atualizacao inicial", "situacao_evento": "Vigente", "riscos_id": "RIS-01"},
    {"linha": 10, "evento_id": "EVT-009", "solicitacao_id": "SOL-009", "data_evento": "2026-11-25T09:00", "etapa": "Recebida", "motivo": "Atualizacao inicial", "situacao_evento": "Vigente", "riscos_id": "RIS-02"},
    {"linha": 11, "evento_id": "EVT-010", "solicitacao_id": "SOL-010", "data_evento": "2026-11-25T09:00", "etapa": "Em analise", "motivo": "Atualizacao inicial", "situacao_evento": "Vigente", "riscos_id": "RIS-01"},
    {"linha": 12, "evento_id": "EVT-011", "solicitacao_id": "SOL-011", "data_evento": "2026-11-25T09:00", "etapa": "Aguardando documentos", "motivo": "Documento complementar", "situacao_evento": "Vigente", "riscos_id": "RIS-02"},
    {"linha": 13, "evento_id": "EVT-012", "solicitacao_id": "SOL-012", "data_evento": "2026-11-25T09:00", "etapa": "Concluida", "motivo": "Atualizacao inicial", "situacao_evento": "Vigente", "riscos_id": "RIS-01"},
    {"linha": 14, "evento_id": "EVT-013", "solicitacao_id": "SOL-002", "data_evento": "2026-11-30T10:00", "etapa": "Concluida", "motivo": "Evento anulado", "situacao_evento": "Cancelado", "riscos_id": "RIS-01"},
    {"linha": 15, "evento_id": "EVT-014", "solicitacao_id": "SOL-005", "data_evento": "2026-12-03T10:00", "etapa": "Concluida", "motivo": "Evento posterior a referencia", "situacao_evento": "Vigente", "riscos_id": "RIS-02"},
    {"linha": 16, "evento_id": "EVT-015", "solicitacao_id": "SOL-001", "data_evento": "2026-11-29T10:00", "etapa": "Em analise", "motivo": "Inicio da analise", "situacao_evento": "Vigente", "riscos_id": "RIS-01"}
  ]
};

if (typeof module !== "undefined") module.exports = CARGA_BRUTA;
