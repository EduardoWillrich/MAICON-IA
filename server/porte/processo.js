import sql from "mssql";
import { FalhaPonte } from "../ponte/sessoes.js";
import { vinculoDoProcesso } from "../acessoProcessos.js";
import { PROCESSO_REAL } from "../datasPedido.js";
const status = { 0: "Ainda não iniciada", 1: "Ainda não iniciada", 2: "Em andamento", 3: "Em espera", 4: "Concluída", 5: "Não realizada", 6: "Cancelada" };

const filtroProcessosAbertos = `${PROCESSO_REAL}
  AND Lhs.Data_Fechamento_Processo IS NULL
  AND Lhs.Numero_Processo LIKE @modalidade`;

const projetosDaPessoa = `WITH ProjetosDaPessoa AS (
  SELECT IdProjeto_Atividade FROM mov_Projeto_Atividade_Responsavel WHERE IdResponsavel = @pessoa
  UNION
  SELECT IdProjeto_Atividade FROM mov_Atividade WHERE IdResponsavel = @pessoa
)`;
const vinculoComCarteira = `(Lhs.IdVendedor = @pessoa OR P.IdProjeto_Atividade IS NOT NULL)`;

function consultaDaCarteira(pool, { pessoa, modalidade = "" } = {}) {
  if (!Number.isSafeInteger(pessoa) || pessoa <= 0) {
    throw new FalhaPonte("Conta sem vínculo operacional.", 403);
  }
  return pool.request().input("pessoa", sql.Int, pessoa)
    .input("modalidade", sql.VarChar(8), modalidade ? `${modalidade}%` : "%");
}

export async function listarCarteiraAberta(pool, escopo, quando) {
  const periodo = quando === "hoje" ? "AND Lhs.Data_Abertura_Processo >= CAST(GETDATE() AS date) AND Lhs.Data_Abertura_Processo < DATEADD(day, 1, CAST(GETDATE() AS date))"
    : quando === "semestre" ? "AND Lhs.Data_Abertura_Processo >= DATEADD(month, -6, CAST(GETDATE() AS date))" : "";
  const { recordset } = await consultaDaCarteira(pool, escopo).query(`
    ${projetosDaPessoa}
    SELECT Lhs.Numero_Processo, Cli.Nome AS Cliente, Sta.Descricao AS Situacao, Lhs.Data_Abertura_Processo
    FROM mov_Logistica_House Lhs
    LEFT JOIN ProjetosDaPessoa P ON P.IdProjeto_Atividade = Lhs.IdProjeto_Atividade
    LEFT JOIN cad_Pessoa Cli ON Cli.IdPessoa = Lhs.IdCliente
    LEFT JOIN cad_Status_Processo_Logistico Sta ON Sta.IdStatus_Processo_Logistico = Lhs.IdStatus_Processo_Logistico
    WHERE ${filtroProcessosAbertos} AND ${vinculoComCarteira} ${periodo}
    ORDER BY Lhs.Data_Abertura_Processo DESC, Lhs.IdLogistica_House DESC`);
  return recordset;
}

export async function listarAtrasosDaCarteira(pool, escopo) {
  const { recordset } = await consultaDaCarteira(pool, escopo).query(`
    SELECT Lhs.Numero_Processo, Cli.Nome AS Cliente, COUNT(*) AS Atividades_Atrasadas,
      MIN(A.Previsao_Termino) AS Prazo_Mais_Antigo
    FROM mov_Atividade A
    JOIN mov_Logistica_House Lhs ON Lhs.IdProjeto_Atividade = A.IdProjeto_Atividade
    LEFT JOIN cad_Pessoa Cli ON Cli.IdPessoa = Lhs.IdCliente
    WHERE A.IdResponsavel = @pessoa AND A.Data_Termino IS NULL AND A.Situacao NOT IN (4, 5, 6)
      AND A.Previsao_Termino < CAST(GETDATE() AS date)
      AND ${filtroProcessosAbertos}
    GROUP BY Lhs.IdLogistica_House, Lhs.Numero_Processo, Cli.Nome
    ORDER BY MIN(A.Previsao_Termino), Lhs.Numero_Processo`);
  return recordset;
}

export async function panoramaDosProcessos(pool, escopo) {
  const { recordset: [totais] } = await consultaDaCarteira(pool, escopo).query(`
    ${projetosDaPessoa}
    SELECT
      (SELECT COUNT(*)
       FROM mov_Logistica_House Lhs
       LEFT JOIN ProjetosDaPessoa P ON P.IdProjeto_Atividade = Lhs.IdProjeto_Atividade
       WHERE ${filtroProcessosAbertos} AND ${vinculoComCarteira}) AS Abertos,
      COUNT(*) AS Atividades,
      COUNT(CASE WHEN A.Previsao_Termino < Dia.Inicio THEN 1 END) AS Atrasadas,
      COUNT(CASE WHEN A.Previsao_Termino >= Dia.Inicio AND A.Previsao_Termino < DATEADD(day, 1, Dia.Inicio) THEN 1 END) AS Hoje
    FROM mov_Atividade A
    CROSS JOIN (SELECT CAST(GETDATE() AS date) AS Inicio) Dia
    WHERE A.IdResponsavel = @pessoa
      AND A.Data_Termino IS NULL AND A.Situacao NOT IN (4, 5, 6)
      AND EXISTS (SELECT 1 FROM mov_Logistica_House Lhs
        WHERE Lhs.IdProjeto_Atividade = A.IdProjeto_Atividade AND ${filtroProcessosAbertos})`);
  return {
    abertos: Number(totais.Abertos), atividades: Number(totais.Atividades),
    atrasadas: Number(totais.Atrasadas), hoje: Number(totais.Hoje),
  };
}

export async function listarProcessosWeb(pool, {busca="",pagina=0,abertos=false,cliente=""}={}, {admin=false,pessoa,modalidade="",soVinculados=true}={}) {
  if(typeof busca!=="string"||busca.length>120||!Number.isSafeInteger(pagina)||pagina<0||pagina>20000)throw new FalhaPonte("Filtro de processos inválido.");
  if(!admin&&soVinculados&&(!Number.isSafeInteger(pessoa)||pessoa<=0))throw new FalhaPonte("Conta sem vínculo operacional.",403);
  const termo=busca.trim().replace(/[\[\]%_]/g,c=>`[${c}]`);
  const filtroCliente=String(cliente).slice(0,120).trim().replace(/[\[\]%_]/g,c=>`[${c}]`);
  const r=await pool.request().input("busca",sql.VarChar(250),`%${termo}%`).input("pessoa",sql.Int,pessoa||0).input("admin",sql.Bit,admin).input("modal",sql.VarChar(8),modalidade?`${modalidade}%`:"%").input("offset",sql.Int,pagina*50)
    .input("soVinculados",sql.Bit,soVinculados).input("abertos",sql.Bit,abertos===true).input("cliente",sql.VarChar(250),`%${filtroCliente}%`).query(`
    SELECT H.Numero_Processo AS Numero,C.Nome AS Cliente,H.Referencia_Cliente AS Referencia,S.Descricao AS Situacao,H.Data_Abertura_Processo AS Abertura
    FROM mov_Logistica_House H LEFT JOIN cad_Pessoa C ON C.IdPessoa=H.IdCliente
    LEFT JOIN cad_Status_Processo_Logistico S ON S.IdStatus_Processo_Logistico=H.IdStatus_Processo_Logistico
    WHERE (H.Numero_Processo LIKE @busca OR C.Nome LIKE @busca OR H.Referencia_Cliente LIKE @busca)
      AND (@cliente='%%' OR C.Nome LIKE @cliente)
      AND (@abertos=0 OR (H.Data_Fechamento_Processo IS NULL AND H.Data_Cancelamento IS NULL))
      AND (@admin=1 OR (H.Numero_Processo NOT LIKE '% teste' AND H.Numero_Processo LIKE @modal
        AND (@soVinculados=0 OR ${vinculoDoProcesso("H")})))
    ORDER BY H.Data_Abertura_Processo DESC,H.IdLogistica_House DESC OFFSET @offset ROWS FETCH NEXT 51 ROWS ONLY`);
  return {linhas:r.recordset.slice(0,50),temMais:r.recordset.length>50,pagina};
}

export async function processoAutorizado(pool, numero, { admin = false, pessoa, modalidade = "", soVinculados = true } = {}) {
  if (typeof numero !== "string" || !/^[A-Za-z]{1,4}\d{2,6}-\d{2}( teste)?$/i.test(numero.trim())) throw new FalhaPonte("Informe um número de processo válido.");
  numero = numero.trim();
  if (!admin && (/ teste$/i.test(numero) || (soVinculados && (!Number.isSafeInteger(pessoa) || pessoa <= 0)))) throw new FalhaPonte("Este processo não está disponível para sua conta.",403);
  if (!admin && modalidade && !numero.toUpperCase().startsWith(modalidade)) throw new FalhaPonte("Processo fora da modalidade permitida.",403);
  const request = () => pool.request().input("numero",sql.VarChar(40),numero).input("pessoa",sql.Int,pessoa || 0).input("admin",sql.Bit,admin).input("soVinculados",sql.Bit,soVinculados);
  const r = await request().query(`
    SELECT TOP 2 H.IdLogistica_House, H.IdLogistica_Master, H.IdProjeto_Atividade, H.IdOferta_Frete, H.Numero_Processo, H.Referencia_Cliente,
      H.Data_Abertura_Processo, C.Nome AS Cliente, S.Descricao AS Situacao
    FROM mov_Logistica_House H
    LEFT JOIN cad_Pessoa C ON C.IdPessoa = H.IdCliente
    LEFT JOIN cad_Status_Processo_Logistico S ON S.IdStatus_Processo_Logistico = H.IdStatus_Processo_Logistico
    WHERE H.Numero_Processo = @numero AND (@admin = 1 OR @soVinculados = 0 OR (
      ${vinculoDoProcesso("H")} AND NOT EXISTS (SELECT 1 FROM mov_Logistica_House D
        WHERE D.Numero_Processo = H.Numero_Processo AND D.IdLogistica_House <> H.IdLogistica_House)))`);
  if (r.recordset.length !== 1) throw new FalhaPonte("Processo não encontrado ou sem acesso para sua conta.",404);
  return r.recordset[0];
}

export async function consultarProcessoWeb(pool, numero, contexto = {}) {
  const h = await processoAutorizado(pool, numero, contexto);
  const atividades = await pool.request().input("projeto",sql.Int,h.IdProjeto_Atividade).query(`
    SELECT A.IdAtividade, T.Codigo, T.Descricao AS Atividade, A.Situacao, P.Nome AS Responsavel,
      A.Previsao_Inicio, A.Previsao_Termino, A.Data_Inicio, A.Data_Termino
    FROM mov_Atividade A
    LEFT JOIN cad_Tarefa T ON T.IdTarefa = A.IdTarefa
    LEFT JOIN cad_Pessoa P ON P.IdPessoa = A.IdResponsavel
    WHERE A.IdProjeto_Atividade = @projeto
    ORDER BY A.Previsao_Termino, T.Codigo, A.IdAtividade`);
  return { numero: h.Numero_Processo, cliente: h.Cliente, referencia: h.Referencia_Cliente, situacao: h.Situacao, abertura: h.Data_Abertura_Processo,
    atividades: atividades.recordset.map(a => ({ ...a, SituacaoTexto: status[a.Situacao] || `Situação ${a.Situacao}` })), modo: "somente-leitura" };
}
