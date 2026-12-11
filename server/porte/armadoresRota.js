import sql from "mssql";
import { FalhaPonte } from "../ponte/sessoes.js";
import { escopo, escopoDaConsulta, normalizarBusca, termoLike } from "./analisesOperacionais.js";
import { processoAutorizado } from "./processo.js";

const limite = 50;
const formatoDia = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" });

function termoPorto(valor, campo) {
  if (typeof valor !== "string" || valor.trim().length < 2 || valor.trim().length > 120) {
    throw new FalhaPonte(`Informe o nome ou o código do porto de ${campo}.`);
  }
  return valor.trim();
}

async function portosDoCadastro(pool, termo) {
  const shanghai = /^(?:shanghai|shangai|xangai)$/.test(normalizarBusca(termo));
  const { recordset } = await pool.request().input("porto", sql.NVarChar(120), termo)
    .input("unlocode", sql.NVarChar(5), shanghai ? "CNSHA" : null)
    .input("nome", sql.NVarChar(400), `%${termoLike(termo)}%`).query(`
    WITH Cadastro AS (
      SELECT O.IdOrigem_Destino AS id, O.Nome AS nome, O.Sigla AS sigla, Porto.codigo,
        P.Nome AS pais,
        CASE WHEN @porto COLLATE Latin1_General_CI_AI IN (O.Sigla,Porto.codigo,Porto.codigoPais)
          OR @unlocode COLLATE Latin1_General_CI_AI IN (O.Sigla,Porto.codigo,Porto.codigoPais) THEN 0
          WHEN @porto COLLATE Latin1_General_CI_AI IN (O.Nome,CONCAT(O.Nome,' (',COALESCE(NULLIF(O.Sigla,''),Porto.codigo),')')) THEN 1
          ELSE 2 END AS prioridade
      FROM cad_Origem_Destino O LEFT JOIN cad_Pais P ON P.IdPais=O.IdPais
      CROSS APPLY (SELECT CONVERT(nvarchar(120),O.Codigo) AS codigo,
        CASE WHEN LEN(P.Sigla)=2 AND LEN(O.Sigla)=3 THEN CONCAT(P.Sigla,O.Sigla) END AS codigoPais) Porto
      WHERE O.Ativo=1 AND O.Tipo=1 AND (O.Nome COLLATE Latin1_General_CI_AI LIKE @nome OR
        @unlocode COLLATE Latin1_General_CI_AI IN (O.Sigla,Porto.codigo,Porto.codigoPais) OR
        (@unlocode='CNSHA' AND O.Nome COLLATE Latin1_General_CI_AI IN (N'Shanghai',N'Shangai',N'Xangai')) OR
        @porto COLLATE Latin1_General_CI_AI IN (O.Sigla,Porto.codigo,Porto.codigoPais,CONCAT(O.Nome,' (',COALESCE(NULLIF(O.Sigla,''),Porto.codigo),')')))
    )
    SELECT TOP 8 id,nome,sigla,codigo,pais,prioridade FROM Cadastro ORDER BY prioridade,nome,pais,id`);
  return recordset.filter(porto => porto.prioridade === recordset[0].prioridade);
}

async function portosDoTrecho(pool, { numero, trecho }, ctx) {
  if (!Number.isSafeInteger(trecho) || trecho <= 0 || trecho > 2147483647) {
    throw new FalhaPonte("Selecione um trecho marítimo válido no mapa.");
  }
  const processo = await processoAutorizado(pool, numero, ctx);
  const { recordset: [rota] } = await pool.request().input("house", sql.Int, processo.IdLogistica_House)
    .input("trecho", sql.Int, trecho).query(`
      SELECT V.IdOrigem AS origem, O.Nome AS nomeOrigem, O.Sigla AS siglaOrigem, CONVERT(nvarchar(120),O.Codigo) AS codigoOrigem,
        V.IdDestino AS destino, D.Nome AS nomeDestino, D.Sigla AS siglaDestino, CONVERT(nvarchar(120),D.Codigo) AS codigoDestino
      FROM mov_Logistica_Viagem V
      JOIN cad_Origem_Destino O ON O.IdOrigem_Destino=V.IdOrigem
      JOIN cad_Origem_Destino D ON D.IdOrigem_Destino=V.IdDestino
      WHERE V.IdLogistica_House=@house AND V.IdLogistica_Viagem=@trecho AND V.Modalidade_Transporte=2
        AND ISNULL(V.Situacao_Embarque,0)<>9 AND ISNULL(V.Ignorar_Tracking,0)=0`);
  if (!rota) throw new FalhaPonte("O trecho marítimo não está disponível neste processo.", 404);
  return [
    [{ id: rota.origem, nome: rota.nomeOrigem, sigla: rota.siglaOrigem, codigo: rota.codigoOrigem }],
    [{ id: rota.destino, nome: rota.nomeDestino, sigla: rota.siglaDestino, codigo: rota.codigoDestino }],
  ];
}

function identificarPorto({ nome, sigla, codigo, pais }) {
  const referencia = sigla?.trim() || codigo?.trim();
  const valor = referencia ? `${nome} (${referencia})` : nome;
  return { valor, rotulo: pais ? `${valor} · ${pais}` : valor };
}

const viagensDaRota = `WITH Ocorrencias AS (
  SELECT M.IdLogistica_Master AS movimento,M.IdCompanhia_Transporte AS armador,
    M.Data_Embarque AS embarque,M.Data_Desembarque AS desembarque,
    MAX(CASE WHEN LEFT(H.Numero_Processo,2)='IM' THEN 1 ELSE 0 END) AS importa,
    MAX(CASE WHEN LEFT(H.Numero_Processo,2)='EM' THEN 1 ELSE 0 END) AS exporta
  FROM mov_Logistica_Master M JOIN mov_Logistica_House H ON H.IdLogistica_Master=M.IdLogistica_Master
  WHERE M.IdOrigem=@origem AND M.IdDestino=@destino AND M.Modalidade_Processo=2 AND ${escopo}
    AND H.Numero_Processo NOT LIKE '% teste' AND ISNULL(M.Situacao_Embarque,0) NOT IN (4,9)
    AND M.Data_Desembarque>=@de AND M.Data_Desembarque<DATEADD(day,1,@ate) AND M.Data_Embarque<=M.Data_Desembarque
  GROUP BY M.IdLogistica_Master,M.IdCompanhia_Transporte,M.Data_Embarque,M.Data_Desembarque
  UNION ALL
  SELECT COALESCE(NULLIF(H.IdLogistica_Master,0),-H.IdLogistica_House),V.IdCompanhia_Transporte,V.Data_Embarque,V.Data_Desembarque,
    CASE WHEN LEFT(H.Numero_Processo,2)='IM' THEN 1 ELSE 0 END,
    CASE WHEN LEFT(H.Numero_Processo,2)='EM' THEN 1 ELSE 0 END
  FROM mov_Logistica_Viagem V JOIN mov_Logistica_House H ON H.IdLogistica_House=V.IdLogistica_House
  WHERE V.IdOrigem=@origem AND V.IdDestino=@destino AND V.Modalidade_Transporte=2 AND ${escopo}
    AND H.Numero_Processo NOT LIKE '% teste' AND ISNULL(V.Situacao_Embarque,0) NOT IN (4,9)
    AND ISNULL(V.Ignorar_Tracking,0)=0
    AND V.Data_Desembarque>=@de AND V.Data_Desembarque<DATEADD(day,1,@ate) AND V.Data_Embarque<=V.Data_Desembarque
), Armadores AS (
  SELECT TOP (@limite) P.IdPessoa AS id,P.Nome AS nome,COUNT(DISTINCT R.movimento) AS movimentacoes,
    MAX(R.embarque) AS ultimoEmbarque,MAX(R.desembarque) AS ultimoDesembarque,MAX(R.importa) AS importa,MAX(R.exporta) AS exporta
  FROM Ocorrencias R JOIN cad_Companhia_Transporte C ON C.IdPessoa=R.armador
  JOIN cad_Pessoa P ON P.IdPessoa=C.IdPessoa AND P.Ativo=1
  GROUP BY P.IdPessoa,P.Nome ORDER BY movimentacoes DESC,ultimoDesembarque DESC,P.Nome,P.IdPessoa
)
SELECT A.*, C.EMail AS email, T.Nome AS atribuicao, K.Nome AS categoria, S.Nome AS setor, G.Nome AS grupo
FROM Armadores A LEFT JOIN cad_Pessoa_Contato C ON C.IdPessoa=A.id AND C.Ativo=1
LEFT JOIN cad_Contato_Atribuicao T ON T.IdContato_Atribuicao=C.IdContato_Atribuicao
LEFT JOIN cad_Contato_Categoria K ON K.IdContato_Categoria=C.IdContato_Categoria
LEFT JOIN cad_Setor S ON S.IdSetor=C.IdSetor
LEFT JOIN cad_Contato_Grupo_Envio E ON E.IdPessoa_Contato=C.IdPessoa_Contato
LEFT JOIN cad_Grupo_Envio_Mensagem G ON G.IdGrupo_Envio_Mensagem=E.IdGrupo_Envio_Mensagem
ORDER BY A.movimentacoes DESC,A.ultimoDesembarque DESC,A.nome,A.id`;

function destinoDeCotacao(linha) {
  const campos = [linha.atribuicao, linha.categoria, linha.setor, linha.grupo].filter(Boolean).map(normalizarBusca);
  const area = /^(?:e-?mails? d[aeo] |equipe d[aeo] |setor d[aeo] )?(?:cotac(?:ao|oes)(?: (?:de )?frete)?|pricing|freight quotes?|freight rates?)(?:(?:\s*[-–/]\s*|\s+(?:(?:de|para)\s+)?)(?:maritim[ao]|ocean|importacao|exportacao|import|export|im|em|fcl|lcl))*$/;
  const areas = campos.map(campo => campo.trim()).filter(campo => area.test(campo));
  if (!areas.length) return false;
  const escopo = campos.join(" ");
  if (/\b(?:aere[ao]|air|rodoviari[ao]|terrestre|trucking|fcl|lcl)\b/.test(escopo)) return false;
  const importacao = /\b(?:importacao|import)\b/.test(escopo) || areas.some(campo => /\bim$/.test(campo));
  const exportacao = /\b(?:exportacao|export)\b/.test(escopo) || areas.some(campo => /\bem$/.test(campo));
  return (!importacao && !exportacao) || (importacao && linha.importa) || (exportacao && linha.exporta);
}

function enderecosDoCadastro(valor) {
  return String(valor ?? "").split(/[;,\s]+/).map(item => item.replace(/^<|>$/g, "").toLowerCase())
    .filter(item => /^[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(item));
}

export async function consultarArmadoresDaRota(pool, pedido, ctx) {
  const peloMapa = pedido.trecho != null;
  const termos = peloMapa ? null : [termoPorto(pedido.origem, "origem"), termoPorto(pedido.destino, "destino")];
  const ate = pedido.ate || formatoDia.format();
  const fim = Date.parse(ate);
  const de = pedido.de || (Number.isFinite(fim) ? new Date(fim - 364 * 86400000).toISOString().slice(0, 10) : undefined);
  const { de: inicio, ate: final, req } = escopoDaConsulta(pool, { de, ate, modalidade: "M" }, ctx);
  const [origem, destino] = await (termos
    ? Promise.all(termos.map(termo => portosDoCadastro(pool, termo)))
    : portosDoTrecho(pool, pedido, ctx));
  const titulo = "Armadores para cotação marítima";
  const portos = { origem: origem.map(identificarPorto), destino: destino.map(identificarPorto) };
  if (origem.length !== 1 || destino.length !== 1) {
    const resposta = [["origem", origem], ["destino", destino]].flatMap(([campo, opcoes]) => {
      if (!opcoes.length) return [`Porto de ${campo} não encontrado. Confira o nome ou o código.`];
      return opcoes.length > 1 ? [`Escolha o porto de ${campo} entre os resultados do cadastro.`] : [];
    }).join(" ");
    return { titulo, resposta, portos };
  }
  if (origem[0].id === destino[0].id) return { titulo, resposta: "Informe portos diferentes para origem e destino." };

  const { recordset } = await req.input("origem", sql.Int, origem[0].id).input("destino", sql.Int, destino[0].id)
    .input("limite", sql.Int, limite + 1).query(viagensDaRota);
  const armadores = new Map();
  for (const item of recordset) {
    if (!armadores.has(item.id)) {
      armadores.set(item.id, { nome: item.nome, movimentacoes: item.movimentacoes,
        embarque: item.ultimoEmbarque, desembarque: item.ultimoDesembarque, emails: new Set() });
    }
    if (destinoDeCotacao(item)) {
      for (const email of enderecosDoCadastro(item.email)) armadores.get(item.id).emails.add(email);
    }
  }
  const resultados = [...armadores.values()].slice(0, limite);
  const contatosPorArmador = resultados.map(item => ({ nome: item.nome, destinatarios: [...item.emails].sort() }));
  const destinatarios = [...new Set(contatosPorArmador.flatMap(item => item.destinatarios))].sort();
  const rota = { origem: portos.origem[0].valor, destino: portos.destino[0].valor };
  return {
    titulo: `${rota.origem} → ${rota.destino}`, rota, periodo: { de: inicio, ate: final }, limite, destinatarios,
    armadores: contatosPorArmador,
    resposta: resultados.length ? undefined : "O histórico autorizado do HeadCargo não tem embarques marítimos concluídos nessa rota e no período consultado.",
    nota: `Histórico do HeadCargo por rota e desembarque efetivo. Confirme a disponibilidade atual com o armador. Os destinatários vêm dos contatos ativos identificados para cotação no cadastro.${armadores.size > limite ? ` Exibindo os ${limite} armadores com mais movimentações.` : ""}`,
    linhas: resultados.map((item,indice) => ({ Armador: item.nome, Movimentações: item.movimentacoes,
      "Último embarque": item.embarque, "Último desembarque": item.desembarque,
      "E-mails de cotação": contatosPorArmador[indice].destinatarios.join(", ") || "Sem contato de cotação identificado" })),
  };
}
