const normalizar = valor => String(valor ?? "").normalize("NFD").replace(/\p{M}/gu,"")
  .trim().replace(/\s+/g," ").toUpperCase();

export function equipeAtiva(equipe) {
  const nome=normalizar(equipe.nome);
  return nome && normalizar(equipe.codigo)!=="INATIVO" && nome!=="INATIVO";
}

function setorDaEquipe(equipe) {
  const nome=normalizar(equipe.nome);
  if (!equipeAtiva(equipe) || /^(META |SIRIUS)/.test(nome)) return "";
  if (/^(PRICINGS?|COORDENACAO DE PRICING)\b/.test(nome)) return "pricing";
  if (nome==="INSIDE SALES") return "inside";
  if (/^(SALES EXECUTIVE|COORDENACAO COMERCIAL|GERENCIA COMERCIAL|DIRETORIA COMERCIAL)$/.test(nome)) return "comercial";
  if (/^DOCUMENTAL\b/.test(nome)) return "documental";
  if (/^(?:(?:EQUIPE|GESTAO|COORDENACAO|GERENCIA) (?:DA |DE )?)?QUALIDADE\b/.test(nome)) return "qualidade";
  if (/^(ANALISTA (?:IA|EA|IM|EM|TN)|GERENCIA OPERACIONAL)\b/.test(nome)) return "operacional";
  if (/^(ASSISTENTE FINANCEIRO|CONTAS (?:A PAGAR|A RECEBER|NO EXTERIOR)|GERENCIA FINANCEIRO|DEMURRAGE|DETENTION)$/.test(nome)) return "financeiro";
  return "";
}

export function perfilDaEquipe(equipes, setorCargo) {
  const reconhecidas=equipes.map(equipe=>({equipe,setor:setorDaEquipe(equipe)})).filter(item=>item.setor);
  const setores=new Set(reconhecidas.map(item=>item.setor));
  const setorDaEquipeUnico=setores.size===1?[...setores][0]:"";
  const setor=setorCargo==="gerencia"?setorCargo:setorDaEquipeUnico||setorCargo;
  const fontes=reconhecidas.filter(item=>item.setor===setor);
  const modalidades=new Set(fontes.flatMap(({equipe})=>normalizar(equipe.nome).match(/\b(?:IA|EA|IM|EM)\b/g)??[]));
  return {
    setor,
    fonteSetor:setorDaEquipeUnico&&setor===setorDaEquipeUnico?"equipe":setorCargo==="geral"?"padrao":"cargo",
    conflitoEquipes:setores.size>1,
    modalidadeEquipe:modalidades.size===1?[...modalidades][0]:"",
    equipeComModalidade:modalidades.size>0,
  };
}
