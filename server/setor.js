import sql from "mssql";
import { usuarioPonteDaConta } from "./ponte/identidade.js";
import { FalhaPonte } from "./ponte/sessoes.js";
import { equipeAtiva,perfilDaEquipe } from "./equipeTarefa.js";

const cachePorPool = new WeakMap();
const MINUTOS = 5 * 60 * 1000;

export function classificarCargo(nome) {
  const texto = String(nome ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase();
  if (/\bQUALIDADE\b/.test(texto)) return "qualidade";
  if (/\b(?:GERENTE|GERENCIA)\b/.test(texto)) return "gerencia";
  if (texto.includes("PRICING") || /\bPRECIFICACAO\b/.test(texto)) return "pricing";
  if (texto.includes("INSIDE") || texto.includes("SUPPORT SALES")) return "inside";
  if (texto.includes("DOCUMENT")) return "documental";
  if (
    texto.includes("OPERAC") ||
    texto.includes("CUSTOMER SERVICE")
  ) {
    return "operacional";
  }
  if (texto.includes("COMMERCIAL") || texto.includes("COMERCIAL") || texto.includes("SALES EXECUTIVE") || /\bVEND/.test(texto)) {
    return "comercial";
  }
  return "geral";
}

async function pessoaPorConta(pool, email) {
  let pessoa;
  try { pessoa = await usuarioPonteDaConta(pool, {email}); }
  catch (erro) {
    if (erro instanceof FalhaPonte) return null;
    throw erro;
  }
  const cargo = await pool.request().input("id", sql.Int, pessoa.idPessoa).query(`
    SELECT TOP 1 C.Nome AS Cargo
    FROM cad_Funcionario F
    JOIN cad_Cargo C ON C.IdCargo = F.IdCargo
    WHERE F.IdPessoa = @id
  `);
  return { IdPessoa: pessoa.idPessoa, Cargo: cargo.recordset[0]?.Cargo ?? "" };
}

async function modalidadeDaPessoa(pool, idPessoa) {
  const r = await pool.request().input("id", sql.Int, idPessoa).query(`
    SELECT TOP 2 LEFT(Lhs.Numero_Processo, 2) AS Prefixo, COUNT(*) AS Qtd
    FROM mov_Projeto_Atividade_Responsavel Rel
    JOIN mov_Logistica_House Lhs ON Lhs.IdProjeto_Atividade = Rel.IdProjeto_Atividade
    WHERE Rel.IdResponsavel = @id
      AND Rel.IdPapel_Projeto IN (2, 16, 17)
      AND Lhs.Numero_Processo LIKE '%-${String(new Date().getFullYear()).slice(-2)}'
      AND LEFT(Lhs.Numero_Processo, 2) IN ('IA', 'EA', 'IM', 'EM')
    GROUP BY LEFT(Lhs.Numero_Processo, 2)
    ORDER BY COUNT(*) DESC
  `);
  const primeiro = r.recordset[0];
  if (!primeiro) return "";
  const principal = Number(primeiro.Qtd) || 0;
  const seguinte = Number(r.recordset[1]?.Qtd) || 0;
  if (principal < 8) return "";
  if (seguinte > 0 && principal / (principal + seguinte) < 0.7) return "";
  const prefixo = String(primeiro.Prefixo ?? "").toUpperCase();
  return ["IA", "EA", "IM", "EM"].includes(prefixo) ? prefixo : "";
}

async function papeisDaPessoa(pool, idPessoa) {
  const r = await pool.request().input("id", sql.Int, idPessoa).query(`
    SELECT DISTINCT Pap.Nome AS Papel,
      L.Visualizar_Comissoes_Vendedor AS ComissaoVendedor
    FROM cad_Funcionario F
    JOIN sys_Papel_Membro M ON M.IdUsuario = F.IdUsuario_Correspondente
    JOIN sys_Papel Pap ON Pap.IdPapel = M.IdPapel_Superior
    LEFT JOIN cad_Papel_Usuario_Logistica L ON L.IdPapel = Pap.IdPapel
    WHERE F.IdPessoa = @id
  `);
  return r.recordset;
}

async function equipesDaPessoa(pool,idPessoa) {
  const {recordset}=await pool.request().input("id",sql.Int,idPessoa).query(`
    SELECT DISTINCT E.Codigo AS codigo,E.Nome AS nome,S.Nome AS superior,ISNULL(M.Lider,0) AS lider
    FROM cad_Funcionario F
    JOIN cad_Equipe_Tarefa_Membro M ON M.IdFuncionario=F.IdPessoa
    JOIN cad_Equipe_Tarefa E ON E.IdEquipe_Tarefa=M.IdEquipe_Tarefa
    LEFT JOIN cad_Equipe_Tarefa S ON S.IdEquipe_Tarefa=E.IdEquipe_Tarefa_Superior
    WHERE F.IdPessoa=@id ORDER BY E.Nome,E.Codigo`);
  return recordset.filter(equipeAtiva).map(equipe=>({...equipe,lider:Boolean(equipe.lider)}));
}

export async function perfilDaConta(pool, email, nome) {
  const conta = String(email ?? "").trim().toLowerCase();
  let cache = cachePorPool.get(pool);
  if (!cache) {
    cache = new Map();
    cachePorPool.set(pool, cache);
  }
  const salvo = cache.get(conta);
  if (salvo && Date.now() - salvo.quando < MINUTOS) return salvo.perfil;

  const pessoa = await pessoaPorConta(pool, conta, nome);
  if (!pessoa) {
    const perfil = { encontrado: false, setor: "geral", cargo: "", semComissao: false, papeis: [], modalidade: "" };
    cache.set(conta, { quando: Date.now(), perfil });
    return perfil;
  }
  const [linhas,equipes] = await Promise.all([
    papeisDaPessoa(pool,Number(pessoa.IdPessoa)),
    equipesDaPessoa(pool,Number(pessoa.IdPessoa)).catch(()=>null),
  ]);
  const papeis = [...new Set(linhas.map((l) => String(l.Papel ?? "").trim()).filter(Boolean))];
  const deteccao=perfilDaEquipe(equipes??[],classificarCargo(pessoa.Cargo));
  const {setor}=deteccao;
  const bloqueiaComissao = papeis.some((p) => p.toUpperCase().includes("BLOQ_VIS_TAXA_COMISSAO"));
  const flag = linhas.reduce((max, l) => Math.max(max, Number(l.ComissaoVendedor) || 0), 0);
  const modalidade = deteccao.equipeComModalidade ? deteccao.modalidadeEquipe
    : setor === "operacional" ? await modalidadeDaPessoa(pool, Number(pessoa.IdPessoa)) : "";
  const perfil = {
    encontrado: true,
    idPessoa: Number(pessoa.IdPessoa),
    setor,
    fonteSetor:deteccao.fonteSetor,
    conflitoEquipes:deteccao.conflitoEquipes,
    equipes:equipes??[],
    equipesDisponiveis:equipes!==null,
    modalidadeEquipe:deteccao.modalidadeEquipe,
    cargo: String(pessoa.Cargo ?? "").trim(),
    semComissao: bloqueiaComissao || (setor === "operacional" && flag === 0),
    papeis: papeis.slice(0, 12),
    modalidade,
  };
  cache.set(conta, { quando: Date.now(), perfil });
  return perfil;
}
