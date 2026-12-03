"""Gera js/carga.js a partir de dados/Case_Recrutamento_DATABASE.xlsx.

A planilha é só lida, nunca gravada. A saída é uma cópia fiel das abas
Empresas, Solicitacoes e Eventos: linhas repetidas e espaços nas chaves vão
para o arquivo do jeito que vieram. O tratamento fica em js/dominio.js, onde
dá para testar. A única coisa que muda de forma são as datas, que saem de
número serial do Excel e viram texto (AAAA-MM-DD).

Usa só a biblioteca padrão do Python: um .xlsx é um zip com XML dentro.

Uso:  python ferramentas/converter_base.py              grava js/carga.js
      python ferramentas/converter_base.py --conferir   só compara, não grava
"""
import hashlib
import json
import sys
import xml.etree.ElementTree as ET
import zipfile
from datetime import datetime, timedelta
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
PLANILHA = RAIZ / "dados" / "Case_Recrutamento_DATABASE.xlsx"
SAIDA = RAIZ / "js" / "carga.js"

NS = {
    "p": "http://schemas.openxmlformats.org/spreadsheetml/2006/main",
    "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
    "rel": "http://schemas.openxmlformats.org/package/2006/relationships",
}
TAG_TEXTO = "{%s}t" % NS["p"]
ATRIBUTO_ID = "{%s}id" % NS["r"]

# O serial 1 do Excel é 01/01/1900, mas ele conta um 29/02/1900 que não existiu.
# Partir de 30/12/1899 acerta todas as datas de março de 1900 em diante.
EPOCA_EXCEL = datetime(1899, 12, 30)

CABECALHO = """\
// Carga inicial, gerada por ferramentas/converter_base.py. Não edite à mão.
// É uma cópia fiel da planilha: linhas repetidas e espaços nas chaves estão
// aqui como vieram. "linha" é o número da linha na aba de origem.
// O tratamento (normalizar chaves, tirar repetidos) fica em dominio.js.
"""
RODAPE = 'if (typeof module !== "undefined") module.exports = CARGA_BRUTA;'


def ler_abas(caminho):
    """Devolve {aba: [(numero_da_linha, {coluna: valor})]} com os valores calculados."""
    with zipfile.ZipFile(caminho) as z:
        textos = [
            "".join(t.text or "" for t in item.iter(TAG_TEXTO))
            for item in ET.fromstring(z.read("xl/sharedStrings.xml")).findall("p:si", NS)
        ]
        relacoes = ET.fromstring(z.read("xl/_rels/workbook.xml.rels"))
        arquivos = {r.get("Id"): r.get("Target") for r in relacoes.findall("rel:Relationship", NS)}

        abas = {}
        for aba in ET.fromstring(z.read("xl/workbook.xml")).findall("p:sheets/p:sheet", NS):
            alvo = "xl/" + arquivos[aba.get(ATRIBUTO_ID)]
            linhas = []
            for linha in ET.fromstring(z.read(alvo)).findall("p:sheetData/p:row", NS):
                celulas = {}
                for celula in linha.findall("p:c", NS):
                    coluna = celula.get("r").rstrip("0123456789")
                    valor = celula.find("p:v", NS)
                    if valor is None:
                        continue  # célula vazia
                    if celula.get("t") == "s":
                        # Texto: a célula guarda a posição na tabela de textos da planilha.
                        celulas[coluna] = textos[int(valor.text)]
                    else:
                        # Número ou fórmula: fica o valor que o Excel calculou.
                        celulas[coluna] = float(valor.text)
                linhas.append((int(linha.get("r")), celulas))
            abas[aba.get("name")] = linhas
    return abas


def tabela(linhas):
    """Primeira linha vira cabeçalho; cada registro guarda a linha de origem."""
    cabecalho = linhas[0][1]
    return [
        {"linha": numero, **{cabecalho[coluna]: valor for coluna, valor in celulas.items()}}
        for numero, celulas in linhas[1:]
    ]


def para_data(serial):
    return (EPOCA_EXCEL + timedelta(days=int(serial))).strftime("%Y-%m-%d")


def para_data_hora(serial):
    # Arredonda no minuto: 46356,41666... é 10:00, e sem arredondar viraria 09:59.
    minutos = round(serial * 24 * 60)
    return (EPOCA_EXCEL + timedelta(minutes=minutos)).strftime("%Y-%m-%dT%H:%M")


def bloco(nome, registros):
    linhas = ",\n".join("    " + json.dumps(r, ensure_ascii=False) for r in registros)
    return f'  "{nome}": [\n{linhas}\n  ]'


def gerar():
    """Devolve o texto de js/carga.js e um resumo do que foi lido."""
    abas = ler_abas(PLANILHA)

    # A aba Leia_me manda usar a data de referência que está em Configuracao!B1.
    referencia = para_data(abas["Configuracao"][0][1]["B"])
    empresas = tabela(abas["Empresas"])
    solicitacoes = tabela(abas["Solicitacoes"])
    eventos = tabela(abas["Eventos"])

    # Na planilha as datas são fórmulas relativas à data de referência
    # (ex.: =Configuracao!$B$1-8). Aqui entram como datas fixas.
    for s in solicitacoes:
        s["data_abertura"] = para_data(s["data_abertura"])
        s["prazo_desejado"] = para_data(s["prazo_desejado"])
    for e in eventos:
        e["data_evento"] = para_data_hora(e["data_evento"])

    sha256 = hashlib.sha256(PLANILHA.read_bytes()).hexdigest()
    partes = [
        f'  "origem": {json.dumps(PLANILHA.name)}',
        f'  "sha256_origem": "{sha256}"',
        f'  "data_referencia": "{referencia}"',
        bloco("empresas", empresas),
        bloco("solicitacoes", solicitacoes),
        bloco("eventos", eventos),
    ]
    conteudo = CABECALHO + "var CARGA_BRUTA = {\n" + ",\n".join(partes) + "\n};\n\n" + RODAPE + "\n"
    resumo = (
        f"Data de referência: {referencia}\n"
        f"{len(empresas)} empresas, {len(solicitacoes)} linhas de solicitações, {len(eventos)} eventos"
    )
    return conteudo, resumo


def main():
    conteudo, resumo = gerar()

    if "--conferir" in sys.argv:
        # Não grava nada: só responde se js/carga.js ainda é o que a planilha gera.
        if SAIDA.read_text(encoding="utf-8") != conteudo:
            sys.exit("js/carga.js difere do que a planilha gera. Rode o conversor sem --conferir.")
        print("js/carga.js confere com a planilha.")
        return

    SAIDA.write_text(conteudo, encoding="utf-8", newline="\n")
    print(resumo)
    print(f"Gravado em {SAIDA.relative_to(RAIZ)}")


if __name__ == "__main__":
    main()
