import { createHash } from "node:crypto";
import sql from "mssql";
import { vinculoDoProcesso } from "./acessoProcessos.js";
import { PROCESSO_REAL } from "./datasPedido.js";

const janelaEmMs = 7 * 86_400_000;
const texto = valor => String(valor ?? "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/gi, " ").replace(/\s+/g, " ").trim();

export async function consultarAvisosAcompanhamentos(pool, favoritos, contexto, desde, agora = Date.now()) {
  if (!favoritos.length || (contexto.soVinculados && !contexto.pessoa)) return [];
  const dataSolicitada = typeof desde === "string" ? Date.parse(desde) : NaN;
  const inicio = Math.max(agora - janelaEmMs, Math.min(Number.isFinite(dataSolicitada) ? dataSolicitada : agora, agora));
  const req = pool.request()
    .input("modalidade", sql.VarChar(8), contexto.modalidade ? `${contexto.modalidade}%` : "%")
    .input("soVinculados", sql.Bit, Boolean(contexto.soVinculados))
    .input("pessoa", sql.Int, contexto.pessoa || 0);
  const parametros = favoritos.map((item, indice) => {
    const criado = Date.parse(item.criado);
    req.input(`processo${indice}`, sql.VarChar(30), item.processo);
    req.input(`desde${indice}`, sql.DateTime2, new Date(Math.max(inicio, Number.isFinite(criado) ? criado : agora)));
    req.input(`ultimo${indice}`, sql.Int, item.ultimoAcompanhamento ?? null);
    return `(@processo${indice}, @desde${indice}, @ultimo${indice})`;
  });
  // O HeadCargo arredonda Data ao minuto. O último ID exclui notas anteriores ao início em favoritos novos.
  const { recordset } = await req.query(`
    WITH Favoritos AS (
      SELECT F.Processo, F.Ultimo, DATEADD(minute, DATEPART(TZOFFSET, SYSDATETIMEOFFSET()), F.Desde) AS DesdeLocal
      FROM (VALUES ${parametros.join(", ")}) F(Processo, Desde, Ultimo)
    )
    SELECT Lhs.Numero_Processo AS Processo, C.Nome AS Cliente, R.Nome AS Responsavel,
      Nota.IdAcompanhamento, Nota.Titulo, Nota.Descricao,
      DATEADD(minute, -DATEPART(TZOFFSET, SYSDATETIMEOFFSET()), Nota.Data) AS Quando
    FROM Favoritos F
    JOIN mov_Logistica_House Lhs ON Lhs.Numero_Processo = F.Processo
    LEFT JOIN cad_Pessoa C ON C.IdPessoa = Lhs.IdCliente
    CROSS APPLY (
      SELECT TOP 20 A.IdAcompanhamento, A.IdResponsavel, A.Titulo, LEFT(CONVERT(nvarchar(max), A.Descricao), 1200) AS Descricao, A.Data
      FROM mov_Acompanhamento A
      WHERE A.IdProjeto_Atividade = Lhs.IdProjeto_Atividade AND A.Data <= SYSDATETIME()
        AND ((F.Ultimo IS NULL AND A.Data > F.DesdeLocal)
          OR (A.IdAcompanhamento > F.Ultimo AND A.Data >= DATEADD(second, -30, F.DesdeLocal)))
      ORDER BY A.Data DESC, A.IdAcompanhamento DESC
    ) Nota
    LEFT JOIN cad_Pessoa R ON R.IdPessoa = Nota.IdResponsavel
    WHERE ${PROCESSO_REAL} AND Lhs.Numero_Processo LIKE @modalidade
      AND (@soVinculados = 0 OR ${vinculoDoProcesso("Lhs")})
      AND NOT EXISTS (SELECT 1 FROM mov_Logistica_House D
        WHERE D.Numero_Processo = Lhs.Numero_Processo AND D.IdLogistica_House <> Lhs.IdLogistica_House)
    ORDER BY Nota.Data DESC, Nota.IdAcompanhamento DESC, Lhs.Numero_Processo`);
  return recordset.map(linha => {
    const processo = texto(linha.Processo);
    const assunto = texto(linha.Titulo);
    const descricao = texto(linha.Descricao);
    return {
      chave: createHash("sha256").update(`${processo}:${linha.IdAcompanhamento}`).digest("base64url").slice(0, 24),
      processo, cliente: texto(linha.Cliente), responsavel: texto(linha.Responsavel), quando: linha.Quando.toISOString(),
      titulo: assunto || "Novo acompanhamento",
      trecho: descricao && descricao !== assunto ? descricao.slice(0, 360) : "",
    };
  });
}
