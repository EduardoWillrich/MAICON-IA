const RESTRICOES = {
  verLog:false, verMemoria:false, verConsulta:false, fazerLog:false, fazerMemoria:false, fazerSql:false, fazerExcel:false,
};
const NIVEIS = {
  consulta: {...RESTRICOES,verChat:true,verPendencias:true,verInteligencia:true,fazerRelatorio:false},
  analise: {...RESTRICOES,verChat:true,verPendencias:true,verInteligencia:true,fazerRelatorio:true},
  bloqueado: {...RESTRICOES,verChat:false,verPessoal:false,verPendencias:false,verInteligencia:false,fazerRelatorio:false},
};

export function nivelIaDe(nivel) {
  return Object.hasOwn(NIVEIS,nivel)?nivel:"personalizado";
}

export function acessoNoSetor(acesso, setor) {
  if (acesso.papel === "admin" || setor !== "qualidade") return acesso;
  return { ...acesso, ...RESTRICOES, verPessoal: false, verPendencias: false, verInteligencia: false, fazerRelatorio: false };
}

export function acessoEfetivoIa(acesso) {
  if (acesso.removida) return {...acesso,...NIVEIS.bloqueado};
  if (acesso.papel==="admin") return {...acesso,nivelIa:"administrador",verChat:true,verPessoal:acesso.adminFixo || acesso.verPessoal!==false,verLog:true,verMemoria:true,
    verPendencias:true,verInteligencia:true,verConsulta:true,fazerLog:true,fazerMemoria:true,fazerSql:true,fazerRelatorio:true};
  const nivelIa=nivelIaDe(acesso.nivelIa);
  const efetivo = {...acesso,...NIVEIS[nivelIa],nivelIa};
  return acessoNoSetor({...efetivo, verPessoal: efetivo.verChat === true && efetivo.verPessoal !== false}, efetivo.setorManual);
}

export function permissaoDaFerramenta(acesso,nome) {
  if (!acesso || acesso.papel==="admin") return true;
  if (["consultar_log","resultado_atual","o_que_mudou","explicar_campo_livre","explicar_itens_carga","log_recente",
    "monitoramentos_alterados","painel_ti"].includes(nome)) return acesso.verLog && acesso.fazerLog;
  if (nome==="consultar_dados") return acesso.verConsulta;
  if (nome==="executar_sql") return acesso.fazerSql;
  if (["lembrar_preferencia","esquecer_preferencia"].includes(nome)) return acesso.fazerMemoria;
  if (["meu_dia","pendencias","atividades_pendentes"].includes(nome)) return acesso.verPendencias;
  return true;
}

export function permissaoDaRotaIa(acesso, caminho, metodo, acao) {
  if (["/sessao","/acesso","/conexao/teste"].includes(caminho)) return true;
  if (acesso.removida || acesso.nivelIa==="bloqueado") return false;
  if (/^\/pessoal(?:\/|$)/.test(caminho)) return acesso.verPessoal === true;
  if (acesso.papel==="admin") return true;
  if (caminho==="/gmail/leitura/autorizacao") return acesso.verChat === true;
  if (caminho==="/modelos-impressao") return acesso.verChat && acesso.fazerRelatorio;
  if (/^\/(chat$|procedimentos$|ia\/funcoes$|conversas(?:\/|$)|receitas$)/.test(caminho)) return acesso.verChat;
  if (caminho==="/consulta" || caminho==="/log/alertas") return acesso.verLog && acesso.fazerLog;
  if (caminho==="/dados") return acesso.verConsulta;
  if (caminho==="/sql") return acesso.fazerSql;
  if (caminho==="/inicio") return acesso.verPendencias;
  if (caminho==="/inicio/acompanhamentos/avisos") return acesso.verChat || acesso.verPendencias;
  if (caminho==="/memoria") return metodo==="GET" ? acesso.verMemoria : acao==="uso" ? acesso.verChat : acesso.fazerMemoria;
  return true;
}

export function rotaForaDoChatDaQualidade(caminho) {
  return /^\/(?:inicio|inteligencia|pessoal|modelos-impressao)(?:\/|$)/.test(caminho);
}

export function podeEditarModelosPdf(acesso, recorte) {
  if (acesso.removida || acesso.nivelIa === "bloqueado" || !acesso.verChat || !acesso.fazerRelatorio) return false;
  return acessoAoTi(acesso, recorte);
}

function acessoAoTi(acesso, { visao, setorCadastro }) {
  return acesso.papel === "admin" ? visao === "ti" : setorCadastro === "ti";
}

export function podeVerCerebroIa(acesso, recorte) {
  return !acesso.removida && acesso.nivelIa !== "bloqueado" && acesso.verInteligencia === true && acessoAoTi(acesso, recorte);
}

export function capacidadesNoEscopo(acessoOriginal, soVinculados, setor) {
  const acesso = acessoNoSetor(acessoOriginal, setor);
  const log=Boolean(acesso.verLog&&acesso.fazerLog&&!soVinculados);
  return {...acesso,verLog:log,fazerLog:log,
    verConsulta:Boolean(acesso.verConsulta&&!soVinculados),
    fazerSql:Boolean(acesso.fazerSql&&!soVinculados),
    fazerExcel:Boolean(acesso.fazerExcel&&acesso.fazerRelatorio)};
}
