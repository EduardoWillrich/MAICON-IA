import { FalhaPonte } from "../ponte/sessoes.js";
import { abrirSqlite } from "../sqlite.js";

export function criarLayoutsImpressao(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS modelos_pdf_layout (
      modelo TEXT NOT NULL,
      variante TEXT NOT NULL,
      html TEXT,
      versao INTEGER NOT NULL,
      alterado_por TEXT NOT NULL,
      alterado_em TEXT NOT NULL,
      PRIMARY KEY (modelo, variante)
    )
  `);
  const ler = db.prepare("SELECT html, versao FROM modelos_pdf_layout WHERE modelo = ? AND variante = ?");
  const inserir = db.prepare(`
    INSERT INTO modelos_pdf_layout (modelo, variante, html, versao, alterado_por, alterado_em)
    VALUES (?, ?, ?, 1, ?, ?) ON CONFLICT (modelo, variante) DO NOTHING
  `);
  const atualizar = db.prepare(`
    UPDATE modelos_pdf_layout
    SET html = ?, versao = versao + 1, alterado_por = ?, alterado_em = ?
    WHERE modelo = ? AND variante = ? AND versao = ?
  `);
  return {
    obter(modelo, variante) {
      return ler.get(modelo, variante) ?? { html: null, versao: 0 };
    },
    salvar(modelo, variante, { html, versao }, conta) {
      if (!Number.isSafeInteger(versao) || versao < 0 ||
        (html !== null && (typeof html !== "string" || !html.trim() || html.length > 250_000))) {
        throw new FalhaPonte("Informe um modelo HTML de até 250.000 caracteres e a revisão atual.", 400);
      }
      const agora = new Date().toISOString();
      const resultado = versao === 0
        ? inserir.run(modelo, variante, html, conta, agora)
        : atualizar.run(html, conta, agora, modelo, variante, versao);
      if (resultado.changes !== 1) {
        throw new FalhaPonte("O modelo foi alterado por outra sessão. Reabra a prévia para carregar a revisão atual.", 409);
      }
      return { html, versao: versao + 1 };
    },
  };
}

let layouts;
export function layoutsImpressao() {
  return layouts ??= criarLayoutsImpressao(abrirSqlite("modelos-pdf.sqlite"));
}
