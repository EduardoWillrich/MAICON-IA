import sql from "mssql";
import { gunzipSync, inflateSync } from "node:zlib";
import { FalhaPonte } from "../ponte/sessoes.js";
import { mensagensDaConsulta } from "../gmail.js";
import { arquivosProcesso } from "./arquivos.js";
import { processoAutorizado } from "./processo.js";
import { consultarAisDoProcesso, consultarCarteiraMapa, consultarMapaEmbarque, consultarRotasDoDestino } from "./mapaEmbarque.js";
import { consultarAnalise, filaDocumentalChegadas, normalizarBusca, passagemPlantao, simularPrazos } from "./analisesOperacionais.js";
import { acoesCarga, consultarCarga, consultarDevolucoes, consultarJanelas } from "./cargaInteligencia.js";
import { conferirTaxas } from "./conferenciaFaturamento.js";
import { consultarArmadoresDaRota } from "./armadoresRota.js";

const lista = ["gargalos","transportadoras","relatorio"];
const limparTexto = v => String(v ?? "").replace(/<[^>]*>/g," ").replace(/&nbsp;/gi," ").replace(/&amp;/gi,"&").replace(/\s+/g," ").trim();
export function textoMensagemHeadcargo(dados) {
  if (!Buffer.isBuffer(dados)) return typeof dados==="string" ? dados : "";
  let corpo=dados;
  try {
    if (dados[0]===0x1f && dados[1]===0x8b) corpo=gunzipSync(dados,{maxOutputLength:512*1024});
    else if (dados[0]===0x78 && [1,94,156,218].includes(dados[1])) corpo=inflateSync(dados,{maxOutputLength:512*1024});
  } catch {return "";}
  if (corpo[0]===0xff && corpo[1]===0xfe) return corpo.subarray(2).toString("utf16le");
  const bruto=corpo.toString("utf8");
  const texto=bruto.includes("\ufffd") ? new TextDecoder("windows-1252").decode(corpo) : bruto;
  return /[\x00-\x08\x0e-\x1f]/.test(texto) ? "" : texto;
}
const prazoAtividade = `SELECT TOP 80 T.Descricao AS Marco,A.Previsao_Termino AS Prazo,P.Nome AS Responsável
  FROM mov_Atividade A LEFT JOIN cad_Tarefa T ON T.IdTarefa=A.IdTarefa LEFT JOIN cad_Pessoa P ON P.IdPessoa=A.IdResponsavel
  WHERE A.IdProjeto_Atividade=@projeto AND A.Data_Termino IS NULL AND ISNULL(A.Situacao,0) NOT IN (4,5,6)
  AND A.Previsao_Termino IS NOT NULL ORDER BY A.Previsao_Termino,A.IdAtividade`;

async function documentosDe(pool,pedido,ctx,maxPaginas) {
  const arquivos = [];
  for (let pagina=0;pagina<maxPaginas;pagina++) {
    const r = await arquivosProcesso(pool,{acao:"listar",numero:pedido.numero,pagina},ctx);
    arquivos.push(...r.arquivos);
    if (!r.temMais) return {arquivos,limitado:false};
  }
  return {arquivos,limitado:true};
}

const documentosComuns = [
  ["Fatura comercial",/commercial invoice|fatura comercial|\binvoice\b/],
  ["Packing list",/packing\s*list|romaneio/],
  ["Conhecimento marítimo",/bill of lading|\b(?:hbl|mbl|bl)\b|conhecimento maritimo/,/^[IE]M/],
  ["Conhecimento aéreo",/air waybill|\b(?:awb|mawb|hawb)\b|conhecimento aereo/,/^[IE]A/],
  ["Conhecimento rodoviário",/conhecimento rodoviario|\b(?:crt|ct-e|cte)\b/,/^[IE]T/],
];
async function checklist(pool,pedido,ctx) {
  const {arquivos,limitado} = await documentosDe(pool,pedido,ctx,10);
  const evidencias = {};
  const linhas = documentosComuns.filter(([, ,modal])=>!modal||modal.test(pedido.numero.toUpperCase())).map(([nome,regra])=>{
    const candidatos = arquivos.filter(a=>a.ativo!==false && regra.test(normalizarBusca(`${a.nome} ${a.descricao || ""} ${a.grupo}`)));
    evidencias[nome] = candidatos.map(a=>({id:a.id,nome:a.nome,disponivel:a.disponivel}));
    return {Documento:nome,Estado:candidatos.length ? "Anexo identificado" : "A conferir",
      Evidências:candidatos.map(a=>a.nome).join(" · ") || "Sem correspondência na consulta"};
  });
  return {titulo:"Checklist documental",linhas,evidencias,nota:"Lista de referência por modalidade. A identificação usa nome, descrição e grupo do anexo. A validade e as exigências específicas ainda precisam de conferência."+(limitado?" Pesquisa limitada a 300 anexos.":"")};
}

const termoFreeTime = /\bfree[\s-]*time\b/i;

function trechoQueCorresponde(texto,palavras,buscaFreeTime) {
  const original = limparTexto(texto);
  const normalizado = normalizarBusca(original);
  const mencoes = buscaFreeTime ? [...original.matchAll(new RegExp(termoFreeTime.source,"gi"))] : [];
  const duracoes = mencoes.flatMap((mencao, indice)=>{
    const inicio = mencao.index + mencao[0].length;
    const fim = Math.min(inicio + 110,mencoes[indice+1]?.index ?? original.length);
    const contexto = original.slice(inicio,fim).split(/[.!?;]|\b(?:transit\s*time|tempo de tr[aâ]nsito)\b/i,1)[0];
    const dias = contexto.match(/(?<![\d.,/-])([1-9]\d{0,2})\s+dias?\b(?!\s+(?:de|em)\s+(?:tr[aâ]nsito|viagem|atraso)\b)/i)?.[1];
    return dias ? [{dias:Number(dias),inicio:mencao.index}] : [];
  });
  const encontrados = buscaFreeTime ? mencoes.map(m=>m.index) : palavras.map(p=>normalizado.indexOf(p)).filter(i=>i>=0);
  if (!encontrados.length) return null;
  const i = duracoes[0]?.inicio ?? Math.min(...encontrados);
  const relevancia = buscaFreeTime ? (duracoes.length ? 2 : 1) : encontrados.length;
  return {trecho:(i>85?"…":"")+original.slice(Math.max(0,i-85),i+210)+(i+210<original.length?"…":""),relevancia,
    ...(duracoes.length ? {prazosFreeTime:[...new Set(duracoes.map(d=>d.dias))]} : {})};
}

async function buscarEmPdf(buffer,palavras,buscaFreeTime) {
  const {getDocument} = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const pdf = getDocument({data:new Uint8Array(buffer),isEvalSupported:false,useSystemFonts:false,verbosity:0});
  try {
    const doc = await pdf.promise;
    let melhor;
    for (let pagina=1;pagina<=Math.min(doc.numPages,20);pagina++) {
      const page = await doc.getPage(pagina);
      try {
        const {items} = await page.getTextContent();
        const candidato = trechoQueCorresponde(items.map(i=>i.str||"").join(" "),palavras,buscaFreeTime);
        if (candidato && (!melhor || candidato.relevancia > melhor.relevancia)) melhor={...candidato,pagina};
        if (melhor?.relevancia === (buscaFreeTime ? 2 : palavras.length)) break;
      } finally {page.cleanup();}
    }
    return melhor;
  } finally {await pdf.destroy();}
}

function respostaFreeTime(fontes) {
  if (!fontes.length) return "Não encontrei menção a free time nas fontes consultadas.";
  const comPrazo = fontes.filter(f=>f.prazosFreeTime?.length);
  const prazos = [...new Set(comPrazo.flatMap(f=>f.prazosFreeTime))].sort((a,b)=>a-b);
  if (!prazos.length) return "Encontrei menções a free time, mas os trechos consultados não indicam um prazo em dias.";
  const [principal,...outras] = comPrazo;
  const origem = f=>{
    const tipo = f.tipo==="PDF" ? "no PDF" : f.tipo==="Mensagem HeadCargo" ? "na mensagem do HeadCargo" : `na fonte ${f.tipo}`;
    return `${tipo} “${f.titulo}”${f.pagina ? `, página ${f.pagina}` : ""}`;
  };
  const dias = n=>`${n} ${n===1 ? "dia" : "dias"}`;
  if (prazos.length>1) {
    const registros = prazos.map(n=>`${dias(n)} ${origem(comPrazo.find(f=>f.prazosFreeTime.includes(n)))}`);
    return `Encontrei mais de um prazo de free time. ${registros.join(" · ")}. Os trechos não permitem confirmar qual se aplica ao embarque.`;
  }
  const confirmacoes = outras.length ? ` O mesmo prazo aparece em ${outras.length===1 ? "outra fonte vinculada" : `outras ${outras.length} fontes vinculadas`}.` : "";
  return `O free time de ${dias(prazos[0])} aparece ${origem(principal)}.${confirmacoes}`;
}

async function buscarFontes(pool,pedido,ctx,processo) {
  const buscaFreeTime = termoFreeTime.test(String(pedido.termo ?? ""));
  const palavras = [...new Set(normalizarBusca(pedido.termo).match(/[a-z0-9-]{2,}/g) || [])]
    .filter(p=>!["onde","ficou","esta","combinado","processo","qual","que","para","com","dos","das","este","esse","como","foi","por","uma","nos","nas","no","na","do","da","de","em","um"].includes(p)).slice(0,8);
  if (!palavras.length) throw new FalhaPonte("Informe um termo, como free time, booking ou packing list.");
  const req = () => pool.request().input("projeto",sql.Int,processo.IdProjeto_Atividade);
  const mostrarOferta = processo.IdOferta_Frete && !ctx.recorte?.semComercial;
  const leituras = await Promise.allSettled([
    req().query(`SELECT TOP 100 A.IdAcompanhamento AS id,A.Titulo AS titulo,A.Data AS data,
      CONCAT(CONVERT(nvarchar(max),A.Descricao),' ',CONVERT(nvarchar(max),A.Observacao)) AS conteudo
      FROM mov_Acompanhamento A WHERE A.IdProjeto_Atividade=@projeto ORDER BY A.Data DESC,A.IdAcompanhamento DESC`),
    req().query(`SELECT TOP 60 M.IdMensagem AS id,M.Assunto AS titulo,M.Data_Envio AS data,
      CASE WHEN DATALENGTH(M.Corpo_Mensagem)<=131072 THEN CONVERT(varbinary(max),M.Corpo_Mensagem) END AS conteudo FROM mov_Projeto_Atividade_Mensagem L
      JOIN mov_Mensagem M ON M.IdMensagem=L.IdMensagem WHERE L.IdProjeto_Atividade=@projeto
      AND ISNULL(M.Excluida,0)=0 ORDER BY M.Data_Envio DESC,M.IdMensagem DESC`),
    mostrarOferta ? pool.request().input("oferta",sql.Int,processo.IdOferta_Frete).query(`
      SELECT O.IdOferta_Frete AS id,CONCAT(P.Numero_Proposta,' · ',O.Numero_Oferta) AS titulo,
        CONCAT(CONVERT(nvarchar(max),O.Observacao),' ',CONVERT(nvarchar(max),O.Remarks),' ',
          CONVERT(nvarchar(max),O.Remarks_Free_Time),' ',CONVERT(nvarchar(max),O.Instrucoes_Operacional),' ',
          F.conteudo) AS conteudo
      FROM mov_Oferta_Frete O LEFT JOIN mov_Proposta_Frete P ON P.IdProposta_Frete=O.IdProposta_Frete
      OUTER APPLY (SELECT STRING_AGG(CONVERT(nvarchar(max),CONCAT(
        'Free time master origem ',X.Master_Origem,', house origem ',X.House_Origem,
        ', master destino ',X.Master_Destino,', house destino ',X.House_Destino,' ',X.Observacao)),' ') AS conteudo
        FROM mov_Oferta_Frete_Free_Time X WHERE X.IdOferta_Frete=O.IdOferta_Frete) F
      WHERE O.IdOferta_Frete=@oferta`) : {recordset:[]},
    documentosDe(pool,pedido,ctx,3),
    typeof pedido.gmailToken === "string" && pedido.gmailToken
      ? mensagensDaConsulta(pedido.gmailToken,`"${processo.Numero_Processo}" {${palavras.map(p=>`"${p}"`).join(" ")}}`,8) : [],
  ]);
  const [acompanhamentos,mensagens,oferta,docs,emails] = leituras.map(r=>r.status==="fulfilled"?r.value:null);
  const fontes = [];
  function incluir(linha,tipo,elo={}) {
    const achado = trechoQueCorresponde(linha.conteudo || linha.titulo,palavras,buscaFreeTime) || trechoQueCorresponde(linha.titulo,palavras,buscaFreeTime);
    if (achado) fontes.push({id:`${tipo}-${linha.id}`,tipo,titulo:linha.titulo || tipo,data:linha.data,...achado,...elo});
  }
  acompanhamentos?.recordset.forEach(r=>incluir(r,"Acompanhamento"));
  mensagens?.recordset.forEach(r=>incluir({...r,conteudo:textoMensagemHeadcargo(r.conteudo)},"Mensagem HeadCargo"));
  oferta?.recordset.forEach(r=>incluir(r,"Oferta vinculada"));
  emails?.forEach(r=>incluir({id:r.id,titulo:r.assunto,data:r.data,conteudo:r.trecho},"Gmail",
    /^[\w-]+$/.test(r.id)?{url:`https://mail.google.com/mail/u/0/#all/${r.id}`}:{}));
  const arquivos = docs?.arquivos || [];
  arquivos.forEach(a=>incluir({id:a.id,titulo:a.nome,data:a.criadoEm,conteudo:a.descricao},"Anexo · cadastro",
    a.disponivel?{arquivo:a.id}:{}));
  let pdfsIndisponiveis = 0;
  const pdfs = arquivos.filter(a=>a.disponivel&&Number(a.tamanho)>0&&Number(a.tamanho)<=5*1024*1024&&/\.pdf$/i.test(a.nome)).slice(0,5);
  for (const a of pdfs) {
    try {
      const {conteudo,tipo}=await arquivosProcesso(pool,{acao:"conteudo",numero:pedido.numero,arquivo:a.id},ctx);
      if (tipo!=="application/pdf" || conteudo.length>5*1024*1024) continue;
      const achado=await buscarEmPdf(conteudo,palavras,buscaFreeTime);
      if (achado) fontes.push({id:`pdf-${a.id}`,tipo:"PDF",titulo:a.nome,data:a.criadoEm,arquivo:a.id,...achado});
    } catch {pdfsIndisponiveis++;}
  }
  fontes.sort((a,b)=>b.relevancia-a.relevancia || Number(b.tipo==="PDF")-Number(a.tipo==="PDF"));
  const parciais = leituras.some(r=>r.status==="rejected") || pdfsIndisponiveis>0;
  const resultado = fontes.slice(0,30);
  return {titulo:"Busca com fontes",fontes:resultado,...(buscaFreeTime ? {resposta:respostaFreeTime(resultado)} : {}),nota:
    "Pesquisa nos registros vinculados ao processo e em até cinco PDFs de até 5 MB nas primeiras 20 páginas com texto."+
    (pedido.gmailToken?" Gmail pesquisado na conta conectada.":"")+
    (parciais?" Algumas fontes não puderam ser consultadas.":"")};
}

async function custos(pool,processo,ctx) {
  if (!ctx.admin && !ctx.recorte?.financeiro) throw new FalhaPonte("A conferência de custos exige acesso financeiro.",403);
  const req = () => pool.request().input("house",sql.Int,processo.IdLogistica_House);
  const [taxas,faturas] = await Promise.all([
    req().input("oferta",sql.Int,processo.IdOferta_Frete ?? null).query(`
      WITH Lancadas AS (
        SELECT T.*,COUNT(*) OVER(PARTITION BY T.IdOferta_Frete_Taxa) AS Vinculos,
          COUNT(*) OVER(PARTITION BY T.IdTaxa_Logistica_Exibicao,T.IdMoeda_Pagamento,T.IdMoeda_Recebimento,
            T.IdPessoa_Pagamento,T.IdPessoa_Recebimento,T.Valor_Pagamento_Total,T.Valor_Recebimento_Total) AS Ocorrencias
        FROM mov_Logistica_Taxa T WHERE T.IdLogistica_House=@house
      ), Cotadas AS (
        SELECT O.* FROM mov_Oferta_Frete_Taxa O WHERE O.IdOferta_Frete=@oferta AND ISNULL(O.Restrita,0)=0
      )
      SELECT COALESCE(E.Nome,'Taxa sem descrição') AS Taxa,
      T.IdLogistica_Taxa AS lancamento,O.IdOferta_Frete_Taxa AS cotacao,T.Vinculos AS vinculos,
      OP.Sigla AS moedaCustoOferta,ORC.Sigla AS moedaCobrancaOferta,
      O.Valor_Pagamento_Total AS custoOferta,O.Valor_Recebimento_Total AS cobrancaOferta,
      MP.Sigla AS [Moeda de custo],MR.Sigla AS [Moeda da cobrança],
      CASE WHEN T.IdMoeda_Pagamento=O.IdMoeda_Pagamento THEN O.Valor_Pagamento_Total END AS [Custo cotado],
      T.Valor_Pagamento_Total AS [Custo no processo],
      CASE WHEN T.IdMoeda_Pagamento=O.IdMoeda_Pagamento THEN T.Valor_Pagamento_Total-O.Valor_Pagamento_Total END AS [Diferença de custo],
      CASE WHEN T.IdMoeda_Recebimento=O.IdMoeda_Recebimento THEN O.Valor_Recebimento_Total END AS [Cobrança cotada],
      T.Valor_Recebimento_Total AS [Cobrança no processo],
      CASE WHEN T.IdMoeda_Recebimento=O.IdMoeda_Recebimento THEN T.Valor_Recebimento_Total-O.Valor_Recebimento_Total END AS [Diferença de cobrança],
      R.Numero AS [Fatura vinculada à cobrança],
      T.Ocorrencias AS [Ocorrências iguais]
      FROM Lancadas T FULL JOIN Cotadas O ON O.IdOferta_Frete_Taxa=T.IdOferta_Frete_Taxa
      LEFT JOIN cad_Taxa_Logistica_Exibicao E ON E.IdTaxa_Logistica_Exibicao=COALESCE(T.IdTaxa_Logistica_Exibicao,O.IdTaxa_Logistica_Exibicao)
      LEFT JOIN cad_Moeda OP ON OP.IdMoeda=O.IdMoeda_Pagamento LEFT JOIN cad_Moeda ORC ON ORC.IdMoeda=O.IdMoeda_Recebimento
      LEFT JOIN cad_Moeda MP ON MP.IdMoeda=T.IdMoeda_Pagamento LEFT JOIN cad_Moeda MR ON MR.IdMoeda=T.IdMoeda_Recebimento
      LEFT JOIN mov_Registro_Financeiro R ON R.IdRegistro_Financeiro=T.IdRegistro_Recebimento
        AND EXISTS (SELECT 1 FROM mov_Logistica_Fatura F WHERE F.IdLogistica_House=@house AND F.IdRegistro_Financeiro=R.IdRegistro_Financeiro)
      ORDER BY E.Nome,T.IdLogistica_Taxa,O.IdOferta_Frete_Taxa`),
    req().query(`SELECT DISTINCT TOP 60 R.Numero AS Fatura,F.Data_Faturamento AS [Data de faturamento],
      M.Sigla AS Moeda,R.Valor_Total AS [Total da fatura]
      FROM mov_Logistica_Fatura F JOIN mov_Registro_Financeiro R ON R.IdRegistro_Financeiro=F.IdRegistro_Financeiro
      LEFT JOIN cad_Moeda M ON M.IdMoeda=R.IdMoeda WHERE F.IdLogistica_House=@house
      ORDER BY [Data de faturamento] DESC,Fatura`),
  ]);
  const {resposta,revisoes,detalhes} = conferirTaxas(taxas.recordset,processo);
  return {titulo:"Conferência antes de faturar",resposta,nota:"Comparação das taxas visíveis pelo vínculo com a oferta. A conferência verifica valores e moedas. A emissão da fatura segue o fluxo do Financeiro.",
    tabelas:[...(revisoes.length ? [{titulo:"O que revisar antes de faturar",linhas:revisoes}] : []),
      {titulo:"Taxas do processo e da oferta",linhas:detalhes},
      {titulo:"Faturas vinculadas ao processo",linhas:faturas.recordset,limite:60}]};
}

async function conferirDraft(pool,pedido,ctx,processo) {
  const {arquivos,limitado} = await documentosDe(pool,pedido,ctx,10);
  const candidatos = arquivos.filter(a => a.ativo !== false && a.disponivel && /\.pdf$/i.test(a.nome) &&
    (pedido.referencia ? a.nome.toLowerCase() === pedido.referencia.toLowerCase() : /\bdraft\b/i.test(a.nome+" "+a.descricao)));
  if (!candidatos.length) return {resposta:"Não localizei um draft PDF disponível nos anexos consultados. Informe o nome do PDF vinculado ao processo.",nota:limitado?"Foram consultados até 300 anexos.":""};
  if (candidatos.length > 1) return {resposta:"Encontrei mais de um draft. Informe o nome entre aspas e o número do processo.",
    linhas:candidatos.map(a=>({PDF:a.nome}))};
  const [anexo] = candidatos;
  if (Number(anexo.tamanho) > 5*1024*1024) throw new FalhaPonte("O draft excede o limite de 5 MB.");
  const {conteudo,tipo} = await arquivosProcesso(pool,{acao:"conteudo",numero:pedido.numero,arquivo:anexo.id},ctx);
  if (tipo!=="application/pdf" || conteudo.length>5*1024*1024) throw new FalhaPonte("Selecione um PDF de até 5 MB.");
  const {getDocument} = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const pdf = getDocument({data:new Uint8Array(conteudo),isEvalSupported:false,useSystemFonts:false,verbosity:0});
  const paginas = [];
  try {
    const doc = await pdf.promise;
    for (let pagina=1;pagina<=Math.min(doc.numPages,20);pagina++) {
      const page = await doc.getPage(pagina);
      try {paginas.push((await page.getTextContent()).items.map(i=>(i.str||"")+(i.hasEOL?"\n":" ")).join(""));}
      finally {page.cleanup();}
    }
  } finally {await pdf.destroy();}
  const req = () => pool.request().input("house",sql.Int,processo.IdLogistica_House);
  const {recordset:[cadastro]} = await req().query(`SELECT H.Consignee,H.Quantidade_Volumes,O.Nome AS Origem,D.Nome AS Destino
    FROM mov_Logistica_House H LEFT JOIN mov_Logistica_Master M ON M.IdLogistica_Master=H.IdLogistica_Master
    LEFT JOIN cad_Origem_Destino O ON O.IdOrigem_Destino=M.IdOrigem
    LEFT JOIN cad_Origem_Destino D ON D.IdOrigem_Destino=M.IdDestino WHERE H.IdLogistica_House=@house`);
  const containers = /^[IE]M/i.test(pedido.numero) ? (await req().query(`SELECT DISTINCT C.Number AS Numero
    FROM mov_Logistica_Maritima_Container C WHERE C.IdLogistica_House=@house`)).recordset.map(c=>c.Numero) : [];
  const campos = [
    ["Consignatário",cadastro?.Consignee,/\b(?:consignee|consignat[aá]rio)\s*:\s*([^\n]{1,140})/i],
    ["Porto de origem",cadastro?.Origem,/\b(?:port of loading|porto de embarque|porto de origem|pol)\s*:\s*([^\n]{1,100})/i],
    ["Porto de destino",cadastro?.Destino,/\b(?:port of discharge|porto de desembarque|porto de destino|pod)\s*:\s*([^\n]{1,100})/i],
    ["Volumes",cadastro?.Quantidade_Volumes,/\b(?:total (?:packages|volumes)|quantidade de volumes|n[uú]mero de volumes)\s*:\s*(\d+(?![\d.,]))/i],
  ];
  const normalizar = v=>normalizarBusca(limparTexto(v)).replace(/[^a-z0-9]+/g," ").trim();
  function comparar(campo,valor,fonte,pagina) {
    const a = normalizar(valor), b = normalizar(fonte);
    return {Campo:campo,Draft:fonte || "Sem trecho identificado",Cadastro:limparTexto(valor) || "Sem valor cadastrado",
      Página:pagina || null,Situação:a && b ? a===b ? "Coincide" : "Revisar diferença" : "Conferência pendente"};
  }
  const linhas = campos.map(([campo,valor,regra])=>{
    const pagina = paginas.findIndex(p=>regra.test(p));
    return comparar(campo,valor,paginas[pagina]?.match(regra)?.[1]?.trim(),pagina+1);
  });
  if (/^[IE]M/i.test(pedido.numero)) {
    const encontrados = paginas.flatMap((p,i)=>[...p.matchAll(/\b[A-Z]{4}\s?\d{7}\b/g)].map(m=>[m[0].replace(/\s/g,""),i+1]));
    const ordenar = itens=>[...new Set(itens.map(x=>String(x??"").replace(/\s/g,"").toUpperCase()).filter(Boolean))].sort().join(", ");
    linhas.push(comparar("Contêineres",ordenar(containers),ordenar(encontrados.map(([n])=>n)),[...new Set(encontrados.map(([,p])=>p))].join(", ")));
  }
  return {resposta:`Conferência do draft ${anexo.nome} com o processo ${processo.Numero_Processo}.`,linhas,
    nota:"A leitura considera o texto das primeiras 20 páginas. Campos ilegíveis, sem rótulo ou sem cadastro ficam pendentes de conferência."};
}

async function retornoEntrega(pool,processo) {
  const {recordset:[dados]} = await pool.request().input("house",sql.Int,processo.IdLogistica_House).query(`
    SELECT H.Data_Previsao_Entrega AS Previsao,H.Data_Entrega AS Entrega,A.Titulo AS Motivo
    FROM mov_Logistica_House H OUTER APPLY (
      SELECT TOP 1 X.Titulo FROM mov_Acompanhamento X WHERE X.IdProjeto_Atividade=H.IdProjeto_Atividade
      AND X.Titulo COLLATE Latin1_General_CI_AI LIKE '%motivo do atraso%entrega%'
      ORDER BY X.Data DESC,X.IdAcompanhamento DESC) A WHERE H.IdLogistica_House=@house`);
  const data = valor => valor ? new Date(valor).toISOString().slice(0,10).split("-").reverse().join("/") : "";
  const motivo = normalizarBusca(dados?.Motivo);
  const categorias = [["condicoes climaticas","condições climáticas"],["congestionamento portuario","congestionamento no porto"],
    ["indisponibilidade de transporte","indisponibilidade de transporte"],["inspecao aduaneira","inspeção aduaneira"]];
  const afirmativo = !/\b(?:nao|talvez|hipotese|possivel|a confirmar|em apuracao)\b/.test(motivo);
  const causa = afirmativo ? categorias.find(([termo])=>motivo.includes(termo))?.[1] : undefined;
  const situacao = dados?.Entrega ? `A entrega consta como realizada em ${data(dados.Entrega)}.`
    : dados?.Previsao ? `A previsão de entrega registrada é ${data(dados.Previsao)}.` : "Ainda estamos confirmando uma nova previsão de entrega.";
  const explicacao = causa ? `O motivo informado para o atraso foi ${causa}.` : "O motivo do atraso ainda está em apuração.";
  return {resposta:`Rascunho para revisar\n\nOlá! Segue uma atualização sobre o embarque ${processo.Numero_Processo}. ${situacao} ${explicacao}\n\nFico à disposição.`};
}

async function origemDoAcompanhamento(pool, pedido, processo) {
  const referencia = String(pedido.referencia ?? "").trim().slice(0, 240);
  const data = /^\d{2}\/\d{2}(?:\/\d{4})?$/.test(pedido.data) ? pedido.data : "";
  const recente = pedido.recente === true;
  const metadados = await pool.request().query("SELECT COL_LENGTH('dbo.mov_Acompanhamento', 'IdAtividade') AS TemAtividade");
  const temAtividade = metadados.recordset[0]?.TemAtividade > 0;
  // O catálogo conhecido vincula a nota ao projeto. Só relacione uma atividade se existir o vínculo direto nesta base.
  const vinculo = temAtividade
    ? `LEFT JOIN dbo.mov_Atividade Ati ON Ati.IdAtividade = A.IdAtividade AND Ati.IdProjeto_Atividade = A.IdProjeto_Atividade
       LEFT JOIN dbo.cad_Tarefa Tar ON Tar.IdTarefa = Ati.IdTarefa`
    : "";
  const { recordset: notas } = await pool.request()
    .input("projeto", sql.Int, processo.IdProjeto_Atividade)
    .input("data", sql.VarChar(10), data)
    .input("referencia", sql.NVarChar(240), referencia)
    .query(`
      SELECT TOP ${recente ? 1 : 2} A.Data, A.Titulo
        ${temAtividade ? ", Tar.Codigo, Tar.Descricao AS Atividade" : ""}
      FROM dbo.mov_Acompanhamento A
      ${vinculo}
      WHERE A.IdProjeto_Atividade = @projeto
        AND (@data = '' OR LEFT(CONVERT(char(10), A.Data, 103), LEN(@data)) = @data)
        AND (@referencia = '' OR CHARINDEX(@referencia, CONVERT(nvarchar(max), A.Descricao)) > 0
          OR CHARINDEX(@referencia, A.Titulo) > 0)
      ORDER BY A.Data DESC, A.IdAcompanhamento DESC`);
  const identificacao = `no processo **${processo.Numero_Processo}**`;
  if (!notas.length) return { resposta: `Não encontrei esse acompanhamento ${identificacao}. Pode informar a data ou copiar um trecho da nota?` };
  if (notas.length > 1) return { resposta: `Há mais de um acompanhamento que pode ser o citado ${identificacao}. Informe a data ou cole um trecho da nota entre aspas.` };
  const nota = notas[0];
  const dia = nota.Data instanceof Date ? nota.Data.toISOString().slice(0, 10).split("-").reverse().join("/") : "";
  const titulo = limparTexto(nota.Titulo).slice(0, 150);
  const acompanhamento = [titulo ? `“${titulo}”` : "", dia ? `de ${dia}` : ""].filter(Boolean).join(" ");
  const trecho = acompanhamento ? ` ${acompanhamento}` : "";
  const atividade = limparTexto(nota.Atividade);
  if (!atividade) return { resposta: `Encontrei o acompanhamento${trecho} ${identificacao}. O HeadCargo não registra um vínculo com a atividade que gerou essa nota.` };
  const codigo = String(nota.Codigo ?? "").trim();
  return { resposta: `A atividade registrada para o acompanhamento${trecho} ${identificacao} é **${[codigo, atividade].filter(Boolean).join(" · ")}**.` };
}

export async function consultarInteligencia(pool,pedido,ctx) {
  if (pedido.acao === "armadores_rota") return consultarArmadoresDaRota(pool,pedido,ctx);
  if (lista.includes(pedido.acao)) return consultarAnalise(pool,pedido,ctx);
  if (pedido.acao === "plantao") return passagemPlantao(pool,pedido,ctx);
  if (pedido.acao==="documentos" && pedido.modo==="filaChegadas") return filaDocumentalChegadas(pool,pedido,ctx);
  if (pedido.acao === "mapa_carteira") return consultarCarteiraMapa(pool,pedido,ctx);
  if (pedido.acao === "devolucoes" || pedido.acao === "janelas") {
    const processo=pedido.numero ? await processoAutorizado(pool,pedido.numero,ctx) : null;
    const consultar=pedido.acao==="devolucoes" ? consultarDevolucoes : consultarJanelas;
    return consultar(pool,pedido,ctx,processo);
  }
  if (acoesCarga.includes(pedido.acao)) {
    const processo=await processoAutorizado(pool,pedido.numero,ctx);
    return consultarCarga(pool,pedido.acao,processo,ctx);
  }
  if (!["fontes","simulador","documentos","custos","mapa","mapa_ais","mapa_rotas_destino"].includes(pedido.acao)) throw new FalhaPonte("Ferramenta desconhecida.");
  const processo=await processoAutorizado(pool,pedido.numero,ctx);
  if (pedido.acao==="mapa_ais") return consultarAisDoProcesso(pool,processo,pedido);
  if (pedido.acao==="mapa_rotas_destino") return consultarRotasDoDestino(pool,processo,pedido.trecho,ctx);
  if (pedido.acao==="fontes") {
    if (pedido.modo==="origemAcompanhamento") return origemDoAcompanhamento(pool,pedido,processo);
    return pedido.modo==="retornoEntrega" ? retornoEntrega(pool,processo) : buscarFontes(pool,pedido,ctx,processo);
  }
  if (pedido.acao==="documentos") return pedido.modo==="draft" ? conferirDraft(pool,pedido,ctx,processo) : checklist(pool,pedido,ctx);
  if (pedido.acao==="custos") return custos(pool,processo,ctx);
  const mapa=await consultarMapaEmbarque(pool,pedido.numero,ctx,processo,pedido.acao==="mapa");
  if (pedido.acao==="mapa") return mapa;
  const atividades=await pool.request().input("projeto",sql.Int,processo.IdProjeto_Atividade).query(prazoAtividade);
  const previsao=await pool.request().input("house",sql.Int,processo.IdLogistica_House).query(
    "SELECT Data_Previsao_Entrega AS Prazo FROM mov_Logistica_House WHERE IdLogistica_House=@house");
  const marcos = [...atividades.recordset];
  if (!ctx.recorte?.semOperacional && previsao.recordset[0]?.Prazo) marcos.push({Marco:"Previsão de entrega",Prazo:previsao.recordset[0].Prazo});
  const r=simularPrazos(mapa.trechos,marcos,pedido.dias);
  return {titulo:"Simulador de atraso",...r,nota:r.base
    ? `Chegada de referência ${r.base.split("-").reverse().join("/")}. Na simulação, ${r.simulada.split("-").reverse().join("/")}. A folga indica a diferença em dias corridos entre a chegada e cada prazo.`
    : "Nenhum trecho em aberto tem chegada prevista para esta simulação."};
}
