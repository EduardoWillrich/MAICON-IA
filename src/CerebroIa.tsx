import { useEffect, useRef, useState, type CSSProperties } from "react";
import { nomesDosAgentes, type AgenteIa } from "../shared/agentesIa.js";
import logoMaicon from "./assets/maicon-logo.svg";
import { EmailOriginal } from "./EmailOriginal";
import "./estilos/cerebro-ia.css";

type Regra = { termo: string; tabela: string; campo: string; observacao: string };
type Saude = { estado: "ok" | "aviso" | "erro" | "inativo"; detalhe: string };
type ConsultaMind = { id: number; origem: string; criado: string; conversaId: string | null; conversaTitulo: string | null; pessoal?: number };
type TarefaMind = { id: number; titulo: string; prazo: string | null; conversaId: string | null; emailId: string | null; processo: string | null; chamado: string | null; concluida: number };
type DadosCerebro = {
  atualizado: string;
  provedor: string | null;
  modelo: string | null;
  headcargoConfigurado: boolean;
  botEmHomologacao: boolean;
  saude?: Partial<Record<"headcargo" | "bot" | "gmail" | "modelo", Saude>>;
  memoria: Regra[];
  preferencias: Regra[];
  glossario: { termo: string; significado: string }[];
  correcoes: { visao?: string; pergunta: string; correcao: string; criado?: string }[];
  observacoes: { visao?: string; licao: string; atualizado: string }[];
  receitas: { visao?: string; chave?: string; vezes: number; atualizado: string; ferramentas: string[] }[];
  setores: { visao: string; tipo: string; total: number }[];
  agentes?: { agente: AgenteIa; foco: string; ferramentas: string[] }[];
  catalogoHeadcargo?: {
    estado: "inativo" | "aguardando" | "ok" | "erro";
    intervaloMinutos: number; verificado: string | null; tabelas: number; colunas: number; relacoes: number;
    mudancas: { tipo: string; nome: string; detalhe: string; quando: string }[];
    exemplos: { origem: string; destino: string; campos: string[] }[];
  };
  etapasAgentes: { agente: AgenteIa; fonte: string; etapa: string; criado: string }[];
  contagemAgentes?: { agente: AgenteIa; fonte: string; total: number }[];
  totalConversas?: number;
  totalConversasPessoais?: number;
  conversas?: { id?: string; titulo: string; atualizado: string }[];
  conversasPessoais?: DadosCerebro["conversas"];
  caminhos?: { id: string; titulo: string; atualizado: string; pergunta: string; resposta: string; falhou: boolean; passos: { nome: string; detalhe: string; erro: boolean }[] }[];
  caminhosPessoais?: DadosCerebro["caminhos"];
  tarefasPessoais?: TarefaMind[];
  consultas?: ConsultaMind[];
};

const nucleo = { id: "maicon", nome: "Maicon IA", cor: "modelo" } as const;
const nosExternos = [
  { id: "headcargo", nome: "HeadCargo", cor: "dados", x: -380, y: -170, z: 60 },
  { id: "documentos", nome: "Documentos e anexos", cor: "dados", x: -410, y: -60, z: -90 },
  { id: "gmail", nome: "Gmail", cor: "dados", x: -420, y: 50, z: 80 },
  { id: "bot", nome: "Bot HeadCargo", cor: "dados", x: -380, y: 160, z: -60 },
  { id: "modelo", nome: "Modelo de linguagem", cor: "modelo", x: 0, y: -255, z: 120 },
  { id: "pessoal", nome: "Maicon Pessoal", cor: "pessoal", x: 182, y: -260, z: -85 },
  { id: "memoria", nome: "Memória", cor: "aprendizado", x: 380, y: -170, z: 80 },
  { id: "receitas", nome: "Receitas", cor: "aprendizado", x: 410, y: -40, z: -100 },
  { id: "correcoes", nome: "Correções e lições", cor: "aprendizado", x: 380, y: 110, z: 70 },
  { id: "operacional", nome: "Operacional", cor: "agentes", x: -270, y: 250, z: 100 },
  { id: "comercial", nome: "Comercial", cor: "agentes", x: -130, y: 285, z: -100 },
  { id: "pricing", nome: "Pricing", cor: "agentes", x: 0, y: 268, z: 110 },
  { id: "documental", nome: "Documental", cor: "agentes", x: 130, y: 285, z: -100 },
  { id: "financeiro", nome: "Financeiro", cor: "agentes", x: 270, y: 250, z: 100 },
  { id: "qualidade", nome: "Qualidade", cor: "agentes", x: -175, y: -245, z: -70 },
  { id: "catalogo", nome: "Catálogo HeadCargo", cor: "aprendizado", x: -310, y: -258, z: 30 },
] as const;

type NoId = typeof nucleo.id | typeof nosExternos[number]["id"];
type CorNo = typeof nosExternos[number]["cor"];
const nos = [nucleo, ...nosExternos];
const nosVisiveis = (dados: DadosCerebro) => nos.filter(no => no.id !== "pessoal" || dados.conversasPessoais !== undefined);

const NOME_GRUPO: Record<CorNo, string> = {
  dados: "Integração",
  modelo: "IA",
  aprendizado: "Aprendizado",
  agentes: "Agente setorial",
  pessoal: "Agente pessoal",
};
const rgba = (cor: ArrayLike<number>, alfa: number) => `rgba(${cor[0]},${cor[1]},${cor[2]},${alfa})`;
type Rgb = readonly [number, number, number];
const COR_AREA: Record<NoId, { escuro: Rgb; claro: Rgb }> = {
  maicon: { escuro: [229, 57, 53], claro: [198, 40, 40] },
  pessoal: { escuro: [255, 177, 151], claro: [180, 74, 50] },
  correcoes: { escuro: [251, 146, 60], claro: [234, 88, 12] },
  modelo: { escuro: [251, 191, 36], claro: [217, 119, 6] },
  documental: { escuro: [250, 224, 70], claro: [202, 138, 4] },
  pricing: { escuro: [163, 230, 53], claro: [101, 163, 13] },
  comercial: { escuro: [74, 222, 128], claro: [22, 163, 74] },
  operacional: { escuro: [45, 212, 191], claro: [13, 148, 136] },
  documentos: { escuro: [56, 189, 248], claro: [2, 132, 199] },
  headcargo: { escuro: [96, 165, 250], claro: [37, 99, 235] },
  financeiro: { escuro: [129, 140, 248], claro: [79, 70, 229] },
  memoria: { escuro: [167, 139, 250], claro: [124, 58, 237] },
  receitas: { escuro: [232, 121, 249], claro: [192, 38, 211] },
  gmail: { escuro: [244, 114, 182], claro: [219, 39, 119] },
  qualidade: { escuro: [251, 113, 133], claro: [225, 29, 72] },
  bot: { escuro: [148, 163, 184], claro: [100, 116, 139] },
  catalogo: { escuro: [94, 234, 212], claro: [13, 116, 111] },
};
const estiloArea = (id: NoId) => ({
  "--cor-area-escuro": `rgb(${COR_AREA[id].escuro.join(",")})`,
  "--cor-area-claro": `rgb(${COR_AREA[id].claro.join(",")})`,
}) as CSSProperties;
const temaClaro = () => document.documentElement.classList.contains("tema-claro");
const LOGO_MAICON = [
  "M227.5 8 L278 56 L227.5 104 L177 56 Z",
  "M14 214 L122 119 L333 119 L441 214 L392 266 L227.5 120 L63 266 Z",
  "M100 312 L188 227 L267 227 L355 312 L309 358 L227.5 284 L146 358 Z",
].join(" ");

type AcaoRegistro = { tipo: "conversa"; id: string } | { tipo: "preferencia"; termo: string } | { tipo: "glossario"; termo: string };
type PassoCaminho = { nome: string; detalhe: string; erro: boolean };
type Lembranca = {
  tipo: string; titulo: string; texto: string; corpo?: string; campos?: [string, string][]; acao?: AcaoRegistro; destaque?: boolean;
  passos?: PassoCaminho[]; falha?: boolean;
  origemConversa?: "conversa" | "caminho" | "consulta" | "tarefa";
  consultaId?: number;
  emailId?: string;
  processo?: string;
};
const diaEmSaoPaulo = (valor: string | Date) => new Date(valor).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
const conversasDeHoje = (dados: DadosCerebro) => {
  const hoje = diaEmSaoPaulo(new Date());
  return (dados.conversas ?? []).filter(item => diaEmSaoPaulo(item.atualizado) === hoje);
};
type ResumoArea = { total: number; sub: string; saude: Saude | null };
type PontoRede = { x: number; y: number; z: number; ph: number; sx: number; sy: number; s: number; z2: number; fog: number };
type NoRede = PontoRede & {
  id: NoId | null; area: NoId; info: Lembranca | null; k: "core" | "L" | "n"; label: string; g: CorNo; c: number[]; cc: number[]; adj: NoRede[];
  total: number; sub: string; saude: Saude | null;
  orbita?: { raio: number; seno: number; cosseno: number; angulo: number; velocidade: number; oscilacao?: number };
};

const LIMITE_POR_AREA = 90;
const AREA_DA_FONTE: Record<string, NoId> = {
  HeadCargo: "headcargo",
  "Catálogo HeadCargo": "catalogo",
  "Consulta armazenada": "headcargo",
  "Modelo de linguagem": "modelo",
  Inteligência: "maicon",
};
const COR_SAUDE: Record<Saude["estado"], string> = { ok: "#22c55e", aviso: "#f59e0b", erro: "#ef4444", inativo: "#7b8190" };
const NOME_SAUDE: Record<Saude["estado"], string> = { ok: "Funcionando", aviso: "Atenção", erro: "Com problema", inativo: "Inativo" };
const FALHA_ETAPA = /recusad|falh|erro|negad|indispon/i;
const semSublinhado = (texto: string) => texto.replaceAll("_", " ");
const nomeDaVisao = (visao?: string) => visao ? visao.toUpperCase() === "TI" ? "TI" : visao.charAt(0).toUpperCase() + visao.slice(1) : "Geral";
const areaDaEtapa = (etapa: { agente: string; fonte: string }) =>
  AREA_DA_FONTE[etapa.fonte] ?? (nos.some(no => no.id === etapa.agente) ? etapa.agente as NoId : "maicon");

type Etapa = DadosCerebro["etapasAgentes"][number];
const camposRegra = (item: Regra): [string, string][] =>
  ([["Tabela", item.tabela], ["Campo", item.campo], ["Observação", item.observacao]] as [string, string][]).filter(([, valor]) => valor);
const textoRegra = (item: Regra) => [item.tabela, item.campo, item.observacao].filter(Boolean).join(" · ");
const lembrar = {
  tarefa: (item: TarefaMind): Lembranca => ({
    tipo: item.prazo ? "Lembrete pessoal" : "Tarefa pessoal", titulo: item.titulo,
    texto: item.concluida ? "Concluída" : item.prazo ? formatarData(item.prazo) : "Pendente",
    campos: [["Estado", item.concluida ? "Concluída" : "Pendente"],
      ...(item.prazo ? [["Prazo", formatarData(item.prazo)] as [string, string]] : []),
      ...(item.chamado ? [["Chamado Sirius", item.chamado] as [string, string]] : [])],
    acao: item.conversaId ? { tipo: "conversa", id: item.conversaId } : undefined,
    origemConversa: "tarefa", emailId: item.emailId || undefined, processo: item.processo || undefined,
  }),
  conversa: (item: NonNullable<DadosCerebro["conversas"]>[number]): Lembranca => {
    const deHoje = diaEmSaoPaulo(item.atualizado) === diaEmSaoPaulo(new Date());
    return {
      tipo: deHoje ? "Conversa de hoje" : "Conversa",
      titulo: item.titulo || "Conversa sem título",
      texto: `Atualizada em ${formatarData(item.atualizado)}`,
      acao: item.id ? { tipo: "conversa", id: item.id } : undefined,
      origemConversa: "conversa",
      destaque: deHoje,
    };
  },
  etapa: (item: Etapa): Lembranca => {
    const agente = nomesDosAgentes[item.agente] ?? item.agente;
    return {
      tipo: `Execução · ${agente}`,
      titulo: semSublinhado(item.etapa),
      texto: `${item.fonte} · ${formatarData(item.criado)}`,
      campos: [["Agente", agente], ["Fonte", item.fonte], ["Registrada em", formatarData(item.criado)]],
    };
  },
  regra: (item: Regra): Lembranca => ({ tipo: "Regra de memória", titulo: item.termo || "Regra geral", texto: textoRegra(item), campos: camposRegra(item) }),
  preferencia: (item: Regra): Lembranca => ({
    tipo: "Sua preferência", titulo: item.termo || "Preferência", texto: textoRegra(item), campos: camposRegra(item),
    acao: { tipo: "preferencia", termo: item.termo || item.observacao },
  }),
  termo: (item: DadosCerebro["glossario"][number]): Lembranca => ({
    tipo: "Termo do glossário", titulo: item.termo, texto: item.significado, corpo: item.significado, acao: { tipo: "glossario", termo: item.termo },
  }),
  receita: (item: DadosCerebro["receitas"][number]): Lembranca => {
    const passos = item.ferramentas.map(semSublinhado).join(" → ");
    return {
      tipo: `Receita · ${nomeDaVisao(item.visao)}`,
      titulo: item.chave || passos || "Receita registrada",
      texto: `${passos || "Sem etapas legíveis"} · ${item.vezes} ${item.vezes === 1 ? "uso" : "usos"}`,
      campos: [
        ["Visão", nomeDaVisao(item.visao)],
        ["Ferramentas", passos || "—"],
        ["Reaproveitada", `${item.vezes} ${item.vezes === 1 ? "vez" : "vezes"}`],
        ["Atualizada em", formatarData(item.atualizado)],
      ],
    };
  },
  correcao: (item: DadosCerebro["correcoes"][number]): Lembranca => ({
    tipo: "Sua correção", titulo: item.pergunta, texto: item.correcao, corpo: item.correcao,
    campos: [["Visão", nomeDaVisao(item.visao)], ...(item.criado ? [["Registrada em", formatarData(item.criado)] as [string, string]] : [])],
  }),
  caminho: (item: NonNullable<DadosCerebro["caminhos"]>[number]): Lembranca => ({
    tipo: item.falhou ? "Caminho com erro" : "Caminho da resposta",
    titulo: item.pergunta || item.titulo,
    texto: item.passos.map(passo => semSublinhado(passo.nome)).join(" → ") || "Resposta direta, sem ferramentas",
    corpo: item.resposta || undefined,
    passos: item.passos,
    falha: item.falhou,
    acao: item.id ? { tipo: "conversa", id: item.id } : undefined,
    origemConversa: "caminho",
    campos: [["Conversa", item.titulo], ["Registrado em", formatarData(item.atualizado)]],
  }),
  consulta: (item: ConsultaMind): Lembranca => {
    const ferramenta = semSublinhado(item.origem);
    return {
      tipo: "Consulta realizada",
      titulo: item.conversaTitulo || ferramenta,
      texto: `${ferramenta} · ${formatarData(item.criado)}`,
      campos: [["Ferramenta", ferramenta], ["Registrada em", formatarData(item.criado)]],
      acao: item.conversaId ? { tipo: "conversa", id: item.conversaId } : undefined,
      origemConversa: "consulta",
      consultaId: item.id,
    };
  },
  licao: (item: DadosCerebro["observacoes"][number]): Lembranca => ({
    tipo: `Lição · ${nomeDaVisao(item.visao)}`, titulo: item.licao, texto: formatarData(item.atualizado),
    campos: [["Visão", nomeDaVisao(item.visao)], ["Atualizada em", formatarData(item.atualizado)]],
  }),
};

function idDaConversa(registro: Lembranca | null): string | undefined {
  return registro?.acao?.tipo === "conversa" ? registro.acao.id : undefined;
}

function idDaConversaSelecionada(registro: Lembranca | null): string | undefined {
  return registro?.origemConversa === "conversa" ? idDaConversa(registro) : undefined;
}

function vinculoDaConversa(dados: DadosCerebro, registro: Lembranca, pessoal: boolean): { area: NoId; info: Lembranca; rotulo: string } | undefined {
  const id = idDaConversa(registro);
  if (!id) return;
  if (registro.origemConversa === "conversa") {
    const caminho = (pessoal ? dados.caminhosPessoais : dados.caminhos)?.find(item => item.id === id);
    if (caminho) return { area: pessoal ? "pessoal" : "modelo", info: lembrar.caminho(caminho), rotulo: "Caminho da resposta" };
  }
  if (registro.origemConversa === "caminho" || registro.origemConversa === "consulta" || registro.origemConversa === "tarefa") {
    const conversa = (pessoal ? dados.conversasPessoais : dados.conversas)?.find(item => item.id === id);
    if (conversa) return { area: pessoal ? "pessoal" : "maicon", info: lembrar.conversa(conversa), rotulo: "Conversa de origem" };
  }
}

function lembrancasPorArea(dados: DadosCerebro) {
  const mapa = new Map<NoId, Lembranca[]>(nos.map(no => [no.id, []]));
  const guardar = (area: NoId, item: Lembranca) => {
    const lista = mapa.get(area);
    if (lista && lista.length < LIMITE_POR_AREA) lista.push(item);
  };
  for (const item of dados.conversas ?? []) guardar("maicon", lembrar.conversa(item));
  for (const item of dados.caminhos ?? []) guardar("modelo", lembrar.caminho(item));
  for (const item of dados.caminhosPessoais ?? []) guardar("pessoal", lembrar.caminho(item));
  for (const item of dados.tarefasPessoais ?? []) guardar("pessoal", lembrar.tarefa(item));
  for (const item of dados.conversasPessoais ?? []) guardar("pessoal", lembrar.conversa(item));
  for (const item of dados.consultas ?? []) guardar(item.pessoal ? "pessoal" : "headcargo", lembrar.consulta(item));
  for (const item of dados.etapasAgentes ?? []) guardar(areaDaEtapa(item), lembrar.etapa(item));
  for (const item of dados.catalogoHeadcargo?.mudancas ?? []) {
    guardar("catalogo", { tipo: item.tipo, titulo: item.nome, texto: item.detalhe });
  }
  for (const perfil of dados.agentes ?? []) {
    for (const ferramenta of perfil.ferramentas) {
      guardar(perfil.agente as NoId, { tipo: "Ferramenta", titulo: semSublinhado(ferramenta), texto: `Disponível para o agente ${nomesDosAgentes[perfil.agente]}` });
    }
  }
  for (const item of dados.memoria) guardar("memoria", lembrar.regra(item));
  for (const item of dados.preferencias) guardar("memoria", lembrar.preferencia(item));
  for (const item of dados.glossario) guardar("memoria", lembrar.termo(item));
  for (const item of dados.receitas) guardar("receitas", lembrar.receita(item));
  for (const item of dados.correcoes) guardar("correcoes", lembrar.correcao(item));
  for (const item of dados.observacoes) guardar("correcoes", lembrar.licao(item));
  return mapa;
}

function resumoPorArea(dados: DadosCerebro) {
  const contagem = dados.contagemAgentes ?? [];
  const somar = (filtro: (item: { agente: string; fonte: string }) => boolean) => contagem.filter(filtro).reduce((total, item) => total + item.total, 0);
  const plural = (total: number, um: string, varios: string) => `${total.toLocaleString("pt-BR")} ${total === 1 ? um : varios}`;
  const mapa = new Map<NoId, ResumoArea>();
  const saude = dados.saude ?? {};
  const totalConversas = dados.totalConversas ?? dados.conversas?.length ?? 0;
  const hoje = conversasDeHoje(dados).length;
  mapa.set("maicon", { total: totalConversas, sub: plural(totalConversas, "conversa", "conversas") + (hoje ? ` · ${hoje} hoje` : ""), saude: null });
  if (dados.conversasPessoais) {
    const total = dados.totalConversasPessoais ?? dados.conversasPessoais.length;
    mapa.set("pessoal", { total, sub: plural(total, "conversa pessoal", "conversas pessoais"), saude: null });
  }
  const consultas = dados.consultas?.filter(item => !item.pessoal).length ?? somar(item => areaDaEtapa(item) === "headcargo");
  mapa.set("headcargo", { total: consultas, sub: consultas ? plural(consultas, "consulta recente", "consultas recentes") : "sem consultas ainda", saude: saude.headcargo ?? null });
  const chamadas = somar(item => areaDaEtapa(item) === "modelo");
  mapa.set("modelo", { total: chamadas, sub: chamadas ? plural(chamadas, "chamada", "chamadas") : dados.modelo ?? "sem chamadas ainda", saude: saude.modelo ?? null });
  mapa.set("documentos", { total: 0, sub: "sem registros ainda", saude: null });
  mapa.set("gmail", { total: 0, sub: "sem registros ainda", saude: saude.gmail ?? null });
  mapa.set("bot", { total: 0, sub: "sem registros ainda", saude: saude.bot ?? null });
  const memoria = dados.memoria.length + dados.preferencias.length + dados.glossario.length;
  mapa.set("memoria", { total: memoria, sub: memoria ? plural(memoria, "item", "itens") : "sem registros ainda", saude: null });
  const receitas = totalDe(dados, "receitas");
  mapa.set("receitas", { total: receitas, sub: receitas ? plural(receitas, "receita", "receitas") : "sem registros ainda", saude: null });
  const correcoes = totalDe(dados, "correções") + totalDe(dados, "observações");
  mapa.set("correcoes", { total: correcoes, sub: correcoes ? plural(correcoes, "registro", "registros") : "sem registros ainda", saude: null });
  for (const perfil of dados.agentes ?? []) {
    const total = somar(item => item.agente === perfil.agente);
    const recentes = (dados.etapasAgentes ?? []).filter(item => item.agente === perfil.agente).slice(0, 20);
    const falhas = recentes.filter(item => FALHA_ETAPA.test(item.etapa)).length;
    mapa.set(perfil.agente as NoId, {
      total,
      sub: total ? plural(total, "execução", "execuções") : "sem execuções ainda",
      saude: recentes.length >= 3 && falhas / recentes.length >= 0.4
        ? { estado: "aviso", detalhe: `${falhas} de ${recentes.length} etapas recentes terminaram com recusa ou falha.` }
        : null,
    });
  }
  const catalogo = dados.catalogoHeadcargo;
  if (catalogo) mapa.set("catalogo", {
    total: catalogo.tabelas,
    sub: catalogo.verificado ? plural(catalogo.tabelas, "tabela", "tabelas") : "Aguardando a primeira leitura",
    saude: catalogo.estado === "erro" ? { estado: "erro", detalhe: "Falha na leitura da estrutura do HeadCargo." } : null,
  });
  return mapa;
}
type ArestaRede = { a: NoRede; b: NoRede; destaque: boolean; conversaId?: string };
function montarRede(lembrancas: Map<NoId, Lembranca[]>, resumo: Map<NoId, ResumoArea>) {
  const arestas: ArestaRede[] = [];
  const vistas = new Set<string>();
  const ordem = new Map<NoRede, number>();
  let proximo = 0;
  const criar = (parcial: Omit<NoRede, "ph" | "sx" | "sy" | "s" | "z2" | "fog" | "adj" | "total" | "sub" | "saude">): NoRede => {
    const area = parcial.id ? resumo.get(parcial.id) : undefined;
    const no: NoRede = {
      ...parcial, ph: Math.random() * Math.PI * 2, sx: 0, sy: 0, s: 1, z2: 0, fog: 1, adj: [],
      total: area?.total ?? 0, sub: area?.sub ?? "", saude: area?.saude ?? null,
    };
    ordem.set(no, proximo);
    proximo += 1;
    return no;
  };
  const ligar = (a: NoRede, b: NoRede, destaque: boolean, conversaId?: string) => {
    const ia = ordem.get(a) ?? 0;
    const ib = ordem.get(b) ?? 0;
    const chave = ia < ib ? `${ia}-${ib}` : `${ib}-${ia}`;
    if (vistas.has(chave)) return;
    vistas.add(chave);
    arestas.push({ a, b, destaque, conversaId });
    a.adj.push(b);
    b.adj.push(a);
  };
  const proximos = (origem: NoRede, lista: NoRede[], quantidade: number) => lista
    .filter(item => item !== origem)
    .map(item => ({ item, distancia: (origem.x - item.x) ** 2 + (origem.y - item.y) ** 2 + (origem.z - item.z) ** 2 }))
    .sort((a, b) => a.distancia - b.distancia)
    .slice(0, quantidade)
    .map(entrada => entrada.item);
  const centro = criar({ id: "maicon", area: "maicon", info: null, x: 0, y: 0, z: 0, k: "core", label: nucleo.nome, g: "modelo", c: [...COR_AREA.maicon.escuro], cc: [...COR_AREA.maicon.claro] });
  const rotulos = nosExternos.filter(no => no.id !== "pessoal" || resumo.has("pessoal")).map(no => criar({
    id: no.id, area: no.id, info: null, x: no.x, y: no.y, z: no.z, k: "L", label: no.nome, g: no.cor, c: [...COR_AREA[no.id].escuro], cc: [...COR_AREA[no.id].claro],
  }));
  rotulos.forEach((rotulo, indice) => {
    const seno = [-0.42, 0.08, 0.46, -0.12, 0.3][indice % 5];
    rotulo.orbita = {
      raio: RAIO_COMPACTO * 1.28,
      seno,
      cosseno: Math.sqrt(1 - seno * seno),
      angulo: indice / rotulos.length * Math.PI * 2,
      velocidade: 0.035,
    };
  });
  const neuronios: NoRede[] = [];
  const conversas = new Map<string, NoRede>();
  const caminhos = new Map<string, NoRede>();
  const tarefas = new Map<string, NoRede[]>();
  const luz = [190, 205, 255];
  const sombra = [110, 120, 150];
  for (const dono of [centro, ...rotulos]) {
    const orbitaDono = dono.orbita;
    const distanciaDono = Math.hypot(dono.x, dono.y, dono.z);
    for (const info of lembrancas.get(dono.area) ?? []) {
      const latitude = Math.random() * 2 - 1;
      const azimute = Math.random() * Math.PI * 2;
      const anel = Math.sqrt(1 - latitude ** 2);
      let direcao = [anel * Math.cos(azimute), latitude, anel * Math.sin(azimute)];
      let raio = 0.15 + 0.5 * Math.random() ** 0.7;
      if (distanciaDono) {
        const orientacao = [dono.x, dono.y, dono.z];
        const mistura = direcao.map((valor, i) => orientacao[i] / distanciaDono + valor * 0.9);
        const total = Math.hypot(...mistura);
        direcao = mistura.map(valor => valor / total);
        raio = 0.35 + 0.8 * Math.random() ** 0.8;
      }
      const x = direcao[0] * 300 * raio;
      const y = direcao[1] * (direcao[1] > 0 ? 170 : 210) * raio;
      const z = direcao[2] * 210 * raio;
      const c = dono.c.map((valor, i) => Math.round(valor * 0.9 + luz[i] * 0.1));
      const cc = dono.cc.map((valor, i) => Math.round(valor * 0.95 + sombra[i] * 0.05));
      const neuronio = criar({ id: null, area: dono.area, info, x, y, z, k: "n", label: "", g: dono.g, c, cc });
      const relativo = Math.cbrt(0.03 + 0.97 * Math.random());
      const latitudeOrbita = Math.random() * 2 - 1;
      const seno = orbitaDono ? latitudeOrbita * 0.75 + orbitaDono.seno * 0.25 : latitudeOrbita;
      neuronio.orbita = {
        raio: RAIO_COMPACTO * relativo,
        seno,
        cosseno: Math.sqrt(1 - seno ** 2),
        angulo: orbitaDono ? orbitaDono.angulo + (Math.random() + Math.random() - 1) * Math.PI : Math.random() * Math.PI * 2,
        velocidade: orbitaDono?.velocidade ?? (0.05 + 0.1 * (1 - relativo) + 0.04 * Math.random()),
        oscilacao: orbitaDono ? 0.2 + 0.15 * Math.random() : undefined,
      };
      neuronios.push(neuronio);
      const conversaId = idDaConversa(info);
      if (conversaId && info.origemConversa === "conversa") conversas.set(conversaId, neuronio);
      if (conversaId && info.origemConversa === "caminho") caminhos.set(conversaId, neuronio);
      if (conversaId && info.origemConversa === "tarefa") tarefas.set(conversaId, [...(tarefas.get(conversaId) ?? []), neuronio]);
    }
  }
  for (const [id, caminho] of caminhos) {
    const conversa = conversas.get(id);
    if (conversa) ligar(conversa, caminho, true, id);
  }
  for (const [id, pontos] of tarefas) {
    const conversa = conversas.get(id);
    if (conversa) for (const ponto of pontos) ligar(conversa, ponto, true, id);
  }
  for (const neuronio of neuronios) proximos(neuronio, neuronios, 3).forEach(vizinho => ligar(neuronio, vizinho, false));
  for (const rotulo of rotulos) {
    ligar(rotulo, centro, true);
    proximos(rotulo, neuronios, 3).forEach(vizinho => ligar(rotulo, vizinho, true));
  }
  proximos(centro, neuronios, 8).forEach(vizinho => ligar(centro, vizinho, true));
  const poeira = Array.from({ length: 110 }, (): PontoRede => ({
    x: (Math.random() * 2 - 1) * 900,
    y: (Math.random() * 2 - 1) * 600,
    z: (Math.random() * 2 - 1) * 800,
    ph: Math.random() * Math.PI * 2,
    sx: 0, sy: 0, s: 1, z2: 0, fog: 1,
  }));
  return { centro, rotulos, neuronios, arestas, poeira };
}

const totalDe = (dados: DadosCerebro, tipo: string) => dados.setores.filter(item => item.tipo === tipo).reduce((total, item) => total + item.total, 0);
const formatarData = (valor: string) => new Date(valor).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });

export function IconeCerebro({ tamanho = 16, className }: { tamanho?: number; className?: string }) {
  return <svg className={className} width={tamanho} height={tamanho} viewBox="0 0 100 100" aria-hidden="true"
    fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
    <path d="M50 10C50 5 46 2 41 2S32 6 32 11C24 7 16 15 18 23C10 27 9 39 16 45C4 52 4 67 16 73C14 80 19 87 27 89C30 96 36 99 42 97C47 96 50 92 50 87C50 94 55 98 62 98C68 98 72 94 73 89C81 87 85 80 84 73C95 68 97 52 84 45C91 39 90 28 82 23C85 14 75 7 68 11C68 5 64 2 59 2S50 5 50 10Z" />
    <path d="M50 10V41m0 9v.1m0 9V87M44 20h6M35 34h15M18 24h7l4 7M16 46h13l4 6M7 59h8m24 0 3 6h8M16 73h16l4 7M57 22c4 3 8 3 12 0m1 16c-3 3-3 8 0 12m-8 15c-3 1-5 4-5 8M68 11l-5 4m19 8-5 6m7 16-3-1m3 29c-4 2-7 2-10 1m-1 15c-2 0-4 0-6-1" />
    <circle cx="39" cy="20" r="4" />
    <circle cx="31" cy="34" r="4" />
    <circle cx="35" cy="56" r="4" />
    <circle cx="19" cy="59" r="4" />
    <circle cx="38" cy="83" r="4" />
  </svg>;
}

type RegistroPainel = { info: Lembranca; sub: string; quando?: string };
const registroDeConsulta = (item: ConsultaMind): RegistroPainel => ({
  info: lembrar.consulta(item), sub: semSublinhado(item.origem), quando: item.criado,
});
type DetalhesArea = {
  estado: string; descricao: string; tituloLista?: string; nota?: string; registros?: RegistroPainel[];
  destaques?: { titulo: string; registros: RegistroPainel[] };
  caminhos?: RegistroPainel[];
  consultas?: RegistroPainel[];
  tarefas?: RegistroPainel[];
};

const tempoRelativo = (valor?: string) => {
  if (!valor) return "";
  const data = new Date(valor);
  const minutos = Math.round((Date.now() - data.getTime()) / 60000);
  if (!Number.isFinite(minutos)) return "";
  if (minutos < 1) return "agora";
  if (minutos < 60) return `há ${minutos} min`;
  if (minutos < 24 * 60) return `há ${Math.round(minutos / 60)} h`;
  if (minutos < 48 * 60) return "ontem";
  return data.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit" });
};

function detalhes(dados: DadosCerebro, id: NoId): DetalhesArea {
  const etapas = (agente?: AgenteIa): RegistroPainel[] => (dados.etapasAgentes ?? []).filter(item => !agente || item.agente === agente).map(item => ({
    info: lembrar.etapa(item),
    sub: agente ? item.fonte : `${nomesDosAgentes[item.agente] ?? item.agente} · ${item.fonte}`,
    quando: item.criado,
  }));
  const execucoes = (agente: AgenteIa, estado: string, descricao: string): DetalhesArea => ({ estado, descricao, tituloLista: "Execuções recentes", registros: etapas(agente) });
  const nota = (mostrando: number, total: number) => total > mostrando ? `Mostrando os ${mostrando} mais recentes de ${total.toLocaleString("pt-BR")}.` : undefined;
  const caminhos = (id === "pessoal" ? dados.caminhosPessoais ?? [] : dados.caminhos ?? []).map(item => ({
    info: lembrar.caminho(item),
    sub: item.passos.map(passo => semSublinhado(passo.nome)).join(" → ") || "Resposta direta",
    quando: item.atualizado,
  }));
  switch (id) {
    case "maicon": {
      const hoje = conversasDeHoje(dados);
      return {
        estado: "Atividade recente dos agentes",
        descricao: "O Maicon encaminha consultas e edições de modelos aos agentes especializados. Cada ponto perto do núcleo é uma das suas conversas. Os caminhos mostram as ferramentas, os erros e a resposta da última pergunta de cada conversa recente.",
        caminhos,
        consultas: (dados.consultas ?? []).filter(item => !item.pessoal).map(registroDeConsulta),
        destaques: hoje.length ? {
          titulo: "Conversas de hoje",
          registros: hoje.map(item => ({ info: lembrar.conversa(item), sub: "Conversa", quando: item.atualizado })),
        } : undefined,
        tituloLista: "Execuções recentes",
        registros: etapas().slice(0, 40),
      };
    }
    case "pessoal": return {
      estado: "Tarefas · lembretes · Gmail",
      descricao: "Suas conversas com o Maicon Pessoal e os caminhos usados para responder.",
      caminhos,
      consultas: (dados.consultas ?? []).filter(item => item.pessoal).map(registroDeConsulta),
      tituloLista: "Conversas pessoais",
      tarefas: (dados.tarefasPessoais ?? []).map(item => { const info = lembrar.tarefa(item); return { info, sub: info.texto }; }),
      nota: nota(dados.conversasPessoais?.length ?? 0, dados.totalConversasPessoais ?? 0),
      registros: (dados.conversasPessoais ?? []).map(item => ({ info: lembrar.conversa(item), sub: "Conversa pessoal", quando: item.atualizado })),
    };
    case "operacional": return execucoes(id, "Processos · embarques · carteira", "Cruza processos, prazos, rotas e atividades da conta. Use o chat para perguntar quais processos da sua carteira têm atrasos.");
    case "comercial": return execucoes(id, "Clientes · propostas · relacionamento", "Consulta carteira comercial e ficha de cliente, propostas e acompanhamento. Consulta valores conforme as permissões da conta.");
    case "pricing": return execucoes(id, "Ofertas · taxas · free time", "Consulta ofertas, vencimentos e diferenças entre oferta e embarque na carteira autorizada.");
    case "documental": return execucoes(id, "CE Mercante · draft · requisitos", "Confere documentos, atividades e condições de liberação no processo autorizado.");
    case "financeiro": return execucoes(id, "Custos · faturas · pagamentos", "Consulta taxas do processo, contas a receber e diferenças antes de faturar de acordo com a visão da conta.");
    case "qualidade": return execucoes(id, "Maicon Procedimentos · Sirius · SQLite", "Busca e lê procedimentos conforme o vínculo individual no Sirius. O SQLite registra as etapas da consulta.");
    case "catalogo": {
      const catalogo = dados.catalogoHeadcargo;
      const estado = catalogo?.estado === "inativo" ? "HeadCargo sem configuração"
        : catalogo?.verificado ? `${catalogo.tabelas.toLocaleString("pt-BR")} tabelas · ${catalogo.colunas.toLocaleString("pt-BR")} colunas · ${catalogo.relacoes.toLocaleString("pt-BR")} chaves verificadas`
          : "Aguardando a primeira leitura";
      const ultima = catalogo?.verificado ? ` Última leitura em ${formatarData(catalogo.verificado)}.` : "";
      return {
        estado,
        descricao: `Verifica a estrutura do HeadCargo a cada ${catalogo?.intervaloMinutos ?? 15} minutos. As relações válidas ajudam o Maicon a escolher tabelas e colunas ao consultar dados.${ultima}`,
        destaques: catalogo?.exemplos.length ? {
          titulo: "Chaves estrangeiras verificadas",
          registros: catalogo.exemplos.map(item => ({
            info: { tipo: "Chave estrangeira", titulo: `${item.origem} → ${item.destino}`, texto: item.campos.join(" e ") },
            sub: item.campos.join(" e "),
          })),
        } : undefined,
        tituloLista: "Alterações na estrutura",
        registros: (catalogo?.mudancas ?? []).map(item => ({
          info: { tipo: item.tipo, titulo: item.nome, texto: item.detalhe },
          sub: `${item.tipo} · ${item.detalhe}`, quando: item.quando,
        })),
      };
    }
    case "headcargo": return {
      estado: dados.headcargoConfigurado ? "Configurado · somente leitura" : "Configuração incompleta",
      descricao: "Fonte de processos, atividades, embarques e campos reais dos modelos de impressão. A consulta respeita o escopo da conta.",
      consultas: (dados.consultas ?? []).filter(item => !item.pessoal).map(registroDeConsulta),
      tituloLista: "Execuções recentes",
      registros: (dados.etapasAgentes ?? []).filter(item => areaDaEtapa(item) === "headcargo")
        .map(item => ({ info: lembrar.etapa(item), sub: `${nomesDosAgentes[item.agente] ?? item.agente} · ${item.fonte}`, quando: item.criado })),
    };
    case "documentos": return { estado: "Anexos e modelos", descricao: "O Maicon consulta anexos autorizados, compara documentos do processo e preenche modelos PDF com campos mapeados do HeadCargo." };
    case "gmail": return { estado: "Mediante autorização da conta", descricao: "Quando a conta autoriza o Gmail, o Maicon pode consultar mensagens e trazer evidências para as ferramentas que usam essa integração." };
    case "modelo": return {
      estado: dados.provedor ?? "Provedor não configurado",
      descricao: dados.modelo ? `${dados.modelo} recebe o contexto e os resultados das ferramentas necessários para redigir a resposta. Abaixo está o caminho da última pergunta de cada conversa recente.` : "O provedor será exibido quando houver uma configuração ativa no servidor.",
      caminhos,
      tituloLista: "Chamadas recentes",
      registros: (dados.etapasAgentes ?? []).filter(item => areaDaEtapa(item) === "modelo")
        .map(item => ({ info: lembrar.etapa(item), sub: nomesDosAgentes[item.agente] ?? item.agente, quando: item.criado })),
    };
    case "bot": return { estado: dados.botEmHomologacao ? "Homologação" : "Ambiente principal", descricao: "A integração com o HeadCargo desktop acompanha a execução de ações permitidas. O ambiente exibido vem da configuração atual." };
    case "memoria": return {
      estado: `${dados.memoria.length} regras gerais · ${dados.glossario.length} termos`,
      descricao: "A memória relaciona termos do negócio a tabelas e campos. As preferências pessoais exibidas pertencem à conta conectada.",
      tituloLista: "Itens da memória",
      registros: [
        ...dados.preferencias.map(item => ({ info: lembrar.preferencia(item), sub: `Sua preferência${textoRegra(item) ? ` · ${textoRegra(item)}` : ""}` })),
        ...dados.memoria.map(item => ({ info: lembrar.regra(item), sub: textoRegra(item) || "Regra geral" })),
        ...dados.glossario.map(item => ({ info: lembrar.termo(item), sub: item.significado })),
      ],
    };
    case "receitas": return {
      estado: `${totalDe(dados, "receitas").toLocaleString("pt-BR")} receitas registradas`,
      descricao: "Receitas guardam a sequência de ferramentas de consultas anteriores para reaproveitar em pedidos semelhantes.",
      tituloLista: "Receitas recentes",
      nota: nota(dados.receitas.length, totalDe(dados, "receitas")),
      registros: dados.receitas.map(item => {
        const info = lembrar.receita(item);
        return { info, sub: `${nomeDaVisao(item.visao)} · ${item.vezes} ${item.vezes === 1 ? "uso" : "usos"}`, quando: item.atualizado };
      }),
    };
    case "correcoes": {
      const total = totalDe(dados, "correções") + totalDe(dados, "observações");
      return {
        estado: `${totalDe(dados, "correções").toLocaleString("pt-BR")} correções · ${totalDe(dados, "observações").toLocaleString("pt-BR")} observações`,
        descricao: "Suas correções e as lições aprendidas pelo Maicon em todas as visões. Esses registros orientam respostas futuras quando relevantes.",
        tituloLista: "Registros recentes",
        nota: nota(dados.correcoes.length + dados.observacoes.length, total),
        registros: [
          ...dados.correcoes.map(item => ({ info: lembrar.correcao(item), sub: item.correcao, quando: item.criado })),
          ...dados.observacoes.map(item => ({ info: lembrar.licao(item), sub: `Lição · ${nomeDaVisao(item.visao)}`, quando: item.atualizado })),
        ],
      };
    }
  }
}

const DICA_PADRAO = "Cada ponto é um registro · role para ampliar · arraste o fundo para navegar";
export const NOME_MAICON_MIND = "Maicon Mind";
const DICA_COMPACTO = "Clique no Maicon para expandir o universo";
const RAIO_COMPACTO = 235;
const AMPLIACAO_MAXIMA = 10;
const AMPLIACAO_MINIMA = 0.4;

function MapaCerebro({ dados, selecionado, conversaSelecionada, pausado, onSelecionar, onAbrirRegistro }: {
  dados: DadosCerebro; selecionado: NoId; conversaSelecionada?: string; pausado: boolean;
  onSelecionar: (id: NoId) => void; onAbrirRegistro: (area: NoId, info: Lembranca) => void;
}) {
  const abrirRegistroRef = useRef(onAbrirRegistro);
  abrirRegistroRef.current = onAbrirRegistro;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dicaRef = useRef<HTMLParagraphElement>(null);
  const balaoRef = useRef<HTMLDivElement>(null);
  const indicadorZoom = useRef<HTMLSpanElement>(null);
  const camera = useRef<{ ampliar: (fator: number) => void; ajustar: () => void } | null>(null);
  const selecionarRef = useRef(onSelecionar);
  selecionarRef.current = onSelecionar;
  const botoes = useRef(new Map<NoId, HTMLButtonElement>());
  const destaque = useRef<NoId | null>(null);
  const arrastou = useRef(false);
  const selecionadoRef = useRef(selecionado);
  const conversaSelecionadaRef = useRef(conversaSelecionada);
  const pausadoRef = useRef(pausado);
  selecionadoRef.current = selecionado;
  conversaSelecionadaRef.current = conversaSelecionada;
  pausadoRef.current = pausado;
  const [expandido, setExpandido] = useState(false);
  const expandidoRef = useRef(expandido);
  expandidoRef.current = expandido;

  useEffect(() => {
    const dica = dicaRef.current;
    if (!dica) return;
    if (destaque.current === "maicon") dica.textContent = expandido ? "Clique para compactar o universo" : DICA_COMPACTO;
    else if (!destaque.current) dica.textContent = expandido ? DICA_PADRAO : DICA_COMPACTO;
  }, [expandido]);

  useEffect(() => {
    const cv = canvasRef.current;
    const ctx = cv?.getContext("2d");
    if (!cv || !ctx) return;
    const rede = montarRede(lembrancasPorArea(dados), resumoPorArea(dados));
    let pontoSob: NoRede | null = null;
    let cliquePonto: { ponto: NoRede; x: number; y: number; ponteiro: number } | null = null;
    const foco = 1700;
    const margemTopo = 20;
    const margemBase = 52;
    let largura = 0;
    let altura = 0;
    let centroX = 0;
    let centroY = 0;
    let zoom = 1;
    let esticarX = 1.18;
    const ESTICAR_Y = 1.14;
    const ESPALHAR_PONTOS = 1.18;
    let tempo = 0;
    let ultimo = performance.now();
    let vivo = true;
    let quadro = 0;
    const YAW_BASE = -0.18;
    const PIT_BASE = -0.12;
    let yaw = YAW_BASE;
    let pit = PIT_BASE;
    let alvoYaw = YAW_BASE;
    let alvoPit = PIT_BASE;
    let amp = 1;
    let alvoAmp = 1;
    let panX = 0;
    let panY = 0;
    let alvoPanX = 0;
    let alvoPanY = 0;
    let ampMostrada = "";
    let abertura = expandidoRef.current ? 1 : 0;
    let aberto = abertura;
    let visivel = abertura;
    const realce = new Map<NoRede, number>();
    const tela = cv.parentElement;
    let arraste: { no: NoRede; botao: HTMLElement; x: number; y: number; distancia: number; ponteiro: number } | null = null;
    let navegacao: { ponteiro: number; x: number; y: number } | null = null;
    const toques = new Map<number, { x: number; y: number }>();
    let claro = temaClaro();
    const observadorTema = new MutationObserver(() => { claro = temaClaro(); });
    observadorTema.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    const cor = (no: NoRede) => claro ? no.cc : no.c;

    const medir = () => {
      const retangulo = cv.getBoundingClientRect();
      const dpr = Math.min(devicePixelRatio || 1, 2);
      largura = retangulo.width;
      altura = retangulo.height;
      cv.width = Math.max(1, Math.round(largura * dpr));
      cv.height = Math.max(1, Math.round(altura * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      centroX = largura / 2;
      centroY = altura / 2 - 6;
      zoom = Math.max(0.4, Math.min(largura / 1120, altura / 700));
      esticarX = 1.18 * Math.min(1.5, Math.max(1, largura / Math.max(1, altura) / 1.6));
    };
    const projetar = (ponto: PontoRede & { orbita?: NoRede["orbita"]; k?: NoRede["k"] }, cosYaw: number, sinYaw: number, cosPit: number, sinPit: number, comprimir = true) => {
      let { x, y, z } = ponto;
      if (comprimir) {
        const espalhar = ponto.k === "n" ? ESPALHAR_PONTOS : 1;
        x *= espalhar * esticarX;
        y *= espalhar * ESTICAR_Y;
        z *= espalhar;
      }
      if (comprimir && aberto < 1) {
        let cx = 0;
        let cy = 0;
        let cz = 0;
        const orbita = ponto.orbita;
        if (orbita) {
          const angulo = orbita.angulo + orbita.velocidade * tempo + (orbita.oscilacao ?? 0) * Math.sin(tempo * 0.5 + ponto.ph);
          const anel = orbita.raio * orbita.cosseno;
          cx = anel * Math.cos(angulo);
          cy = orbita.raio * orbita.seno;
          cz = anel * Math.sin(angulo);
        } else {
          const raio = Math.hypot(x, y, z);
          const fator = raio > 1 ? RAIO_COMPACTO / raio : 0;
          cx = x * fator;
          cy = y * fator;
          cz = z * fator;
        }
        x = cx + (x - cx) * aberto;
        y = cy + (y - cy) * aberto;
        z = cz + (z - cz) * aberto;
      }
      const x1 = x * cosYaw + z * sinYaw;
      const z1 = -x * sinYaw + z * cosYaw;
      const y1 = y * cosPit - z1 * sinPit;
      const z2 = y * sinPit + z1 * cosPit;
      const escala = foco / (foco + z2);
      ponto.sx = centroX + panX + x1 * escala * zoom * amp;
      ponto.sy = centroY + panY + y1 * escala * zoom * amp;
      ponto.s = escala;
      ponto.z2 = z2;
      ponto.fog = 0.15 + 0.85 * Math.min(1, Math.max(0, 0.5 - z2 / 700));
    };
    const limitarPan = () => {
      const folgaX = Math.max(0, alvoAmp - 1) * largura * 0.5;
      const folgaY = Math.max(0, alvoAmp - 1) * altura * 0.5;
      alvoPanX = Math.min(folgaX, Math.max(-folgaX, alvoPanX));
      alvoPanY = Math.min(folgaY, Math.max(-folgaY, alvoPanY));
    };
    const ampliarEm = (fator: number, mx: number, my: number) => {
      const nova = Math.min(AMPLIACAO_MAXIMA, Math.max(AMPLIACAO_MINIMA, alvoAmp * fator));
      const dx = mx - centroX;
      const dy = my - centroY;
      alvoPanX = dx - (dx - alvoPanX) * nova / alvoAmp;
      alvoPanY = dy - (dy - alvoPanY) * nova / alvoAmp;
      alvoAmp = nova;
      limitarPan();
      tela?.toggleAttribute("data-ampliado", alvoAmp > 1.01);
    };
    camera.current = {
      ampliar: fator => ampliarEm(fator, centroX, centroY),
      ajustar: () => ampliarEm(1 / alvoAmp, centroX, centroY),
    };
    const desenharVidro = (x: number, y: number, raio: number, escala: number, tom: number[], realcar: boolean) => {
      const forte = claro ? tom : tom.map(valor => Math.min(255, valor + 35));
      if (realcar) {
        ctx.beginPath();
        ctx.arc(x, y, raio + 5 * escala, 0, Math.PI * 2);
        ctx.strokeStyle = rgba(tom, claro ? 0.45 : 0.4);
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(x, y, raio, 0, Math.PI * 2);
      ctx.fillStyle = claro ? "rgba(255,255,255,.78)" : "rgba(12,14,19,.62)";
      ctx.fill();
      const reflexo = ctx.createLinearGradient(x, y - raio, x, y + raio);
      reflexo.addColorStop(0, claro ? "rgba(255,255,255,.9)" : "rgba(255,255,255,.11)");
      reflexo.addColorStop(0.55, claro ? "rgba(255,255,255,.3)" : "rgba(255,255,255,.025)");
      reflexo.addColorStop(1, claro ? "rgba(20,30,60,.04)" : "rgba(255,255,255,0)");
      ctx.fillStyle = reflexo;
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = realcar ? rgba(tom, 0.9) : claro ? "rgba(20,30,60,.16)" : "rgba(255,255,255,.16)";
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, raio - 0.5, Math.PI * 1.15, Math.PI * 1.85);
      ctx.strokeStyle = claro ? "rgba(255,255,255,1)" : "rgba(255,255,255,.38)";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, raio * 0.44, 0, Math.PI * 2);
      ctx.fillStyle = rgba(forte, 1);
      ctx.fill();
    };
    const desenharRotulo = (no: NoRede, realcar: boolean) => {
      const crescimento = 1 + 0.14 * (realce.get(no) ?? 0);
      const escala = Math.min(1.15, Math.max(0.8, no.s * zoom)) * crescimento;
      const eNucleo = no.k === "core";
      const vazio = !eNucleo && no.total === 0;
      const sub = eNucleo ? (expandidoRef.current ? no.sub : "Clique para expandir") : visivel > 0.5 ? no.sub : "";
      const raio = eNucleo ? 28 : (9.5 + Math.min(8.5, 2.7 * Math.log10(1 + no.total))) * escala;
      const fonte = Math.round((eNucleo ? 13.5 : 12) * escala);
      const fonteSub = Math.max(9, Math.round(10.5 * escala));
      const fonteTitulo = `${eNucleo || realcar ? 600 : 500} ${fonte}px Inter, system-ui, sans-serif`;
      const fonteDetalhe = `500 ${fonteSub}px Inter, system-ui, sans-serif`;
      ctx.font = fonteDetalhe;
      const larguraSub = sub ? ctx.measureText(sub).width : 0;
      ctx.font = fonteTitulo;
      const texto = Math.max(ctx.measureText(no.label).width, larguraSub);
      const vao = (eNucleo ? 10 : 8) * escala;
      const meiaLargura = Math.max(raio, texto / 2) + 4;
      const h = raio * 2 + vao + fonte + (sub ? fonteSub + 3 : 0) + 4;
      const solto = Math.min(1, Math.max(0, (amp - 1) / 0.35));
      const presoX = Math.min(Math.max(no.sx, meiaLargura + 12), largura - meiaLargura - 12);
      const presoY = Math.min(Math.max(no.sy, raio + margemTopo), altura - (h - raio) - margemBase);
      no.sx = presoX + (no.sx - presoX) * solto;
      no.sy = presoY + (no.sy - presoY) * solto;
      if (no.sx < -meiaLargura || no.sx > largura + meiaLargura || no.sy < -h || no.sy > altura + raio) return null;
      const alfa = eNucleo || realcar ? 1 : (0.6 + 0.4 * no.fog) * (vazio ? 0.7 : 1);
      const tom = cor(no);
      ctx.save();
      ctx.globalAlpha = alfa;
      if (!eNucleo && !vazio) {
        desenharVidro(no.sx, no.sy, raio, escala, tom, realcar);
      } else if (vazio) {
        if (realcar) {
          ctx.beginPath();
          ctx.arc(no.sx, no.sy, raio + 6 * escala, 0, Math.PI * 2);
          ctx.strokeStyle = rgba(tom, 0.25);
          ctx.lineWidth = 1;
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(no.sx, no.sy, raio, 0, Math.PI * 2);
        ctx.fillStyle = claro ? "#ffffff" : "#0c0e13";
        ctx.fill();
        ctx.fillStyle = rgba(tom, claro ? 0.04 : 0.05);
        ctx.fill();
        ctx.lineWidth = 1.3;
        ctx.strokeStyle = rgba(tom, realcar ? 1 : 0.6);
        ctx.setLineDash([2.5 * escala, 2.5 * escala]);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(no.sx, no.sy, 2.4 * escala, 0, Math.PI * 2);
        ctx.fillStyle = rgba(tom, 0.55);
        ctx.fill();
      }
      if (no.saude) {
        const angulo = -Math.PI / 4;
        const px = no.sx + Math.cos(angulo) * raio;
        const py = no.sy + Math.sin(angulo) * raio;
        const raioSaude = 3.4 * escala;
        ctx.beginPath();
        ctx.arc(px, py, raioSaude + 1.6, 0, Math.PI * 2);
        ctx.fillStyle = claro ? "#ffffff" : "#0a0b0f";
        ctx.fill();
        ctx.beginPath();
        ctx.arc(px, py, raioSaude, 0, Math.PI * 2);
        ctx.fillStyle = COR_SAUDE[no.saude.estado];
        ctx.fill();
      }
      ctx.fillStyle = claro ? (eNucleo || realcar ? "#161a24" : "#4b5263") : eNucleo || realcar ? "#f4f5f8" : "#b9bdc8";
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.font = fonteTitulo;
      ctx.shadowColor = claro ? "rgba(255,255,255,.95)" : "rgba(0,0,0,.9)";
      ctx.shadowBlur = 6;
      ctx.fillText(no.label, no.sx, no.sy + raio + vao);
      if (sub) {
        ctx.font = fonteDetalhe;
        ctx.fillStyle = claro ? (vazio ? "#8b93a3" : "#6b7280") : vazio ? "#5f6472" : "#7d8291";
        ctx.fillText(sub, no.sx, no.sy + raio + vao + fonte + 3);
      }
      ctx.restore();
      return { x: no.sx - meiaLargura, y: no.sy - raio, w: meiaLargura * 2, h };
    };

    const desenhar = (agora: number) => {
      if (!vivo) return;
      quadro = requestAnimationFrame(desenhar);
      if (largura < 2 || altura < 2) return;
      const dt = Math.min(0.05, (agora - ultimo) / 1000);
      ultimo = agora;
      if (!pausadoRef.current) tempo += dt;
      const suavizar = 1 - Math.exp(-dt * 6);
      yaw += (alvoYaw - yaw) * suavizar;
      pit += (alvoPit - pit) * suavizar;
      const aproximar = 1 - Math.exp(-dt * 12);
      amp += (alvoAmp - amp) * aproximar;
      panX += (alvoPanX - panX) * aproximar;
      panY += (alvoPanY - panY) * aproximar;
      const tamanho = Math.sqrt(amp);
      const abrir = expandidoRef.current;
      abertura += ((abrir ? 1 : 0) - abertura) * (1 - Math.exp(-dt * (abrir ? 3.2 : 4.5)));
      if (Math.abs((abrir ? 1 : 0) - abertura) < 0.001) abertura = abrir ? 1 : 0;
      aberto = abertura * abertura * (3 - 2 * abertura);
      visivel = Math.min(1, Math.max(0, (aberto - 0.45) / 0.55));      const textoAmp = `${Math.round(alvoAmp * 100)}%`;
      if (textoAmp !== ampMostrada && indicadorZoom.current) {
        ampMostrada = textoAmp;
        indicadorZoom.current.textContent = textoAmp;
        const controles = indicadorZoom.current.parentElement;
        const menos = controles?.querySelector<HTMLButtonElement>("[data-zoom='menos']");
        const mais = controles?.querySelector<HTMLButtonElement>("[data-zoom='mais']");
        const ajustar = controles?.querySelector<HTMLButtonElement>("[data-zoom='ajustar']");
        if (menos) menos.disabled = alvoAmp <= AMPLIACAO_MINIMA + 0.01;
        if (ajustar) ajustar.disabled = Math.abs(alvoAmp - 1) < 0.01;
        if (mais) mais.disabled = alvoAmp >= AMPLIACAO_MAXIMA - 0.01;
      }
      for (const no of [rede.centro, ...rede.rotulos]) {
        const alvo = no.id === destaque.current || arraste?.no === no ? 1 : 0;
        const atual = realce.get(no) ?? 0;
        realce.set(no, atual + (alvo - atual) * (1 - Math.exp(-dt * 12)));
      }
      const cosYaw = Math.cos(yaw);
      const sinYaw = Math.sin(yaw);
      const cosPit = Math.cos(pit);
      const sinPit = Math.sin(pit);
      for (const no of [rede.centro, ...rede.rotulos, ...rede.neuronios]) projetar(no, cosYaw, sinYaw, cosPit, sinPit);
      for (const grao of rede.poeira) projetar(grao, cosYaw, sinYaw, cosPit, sinPit, false);
      ctx.clearRect(0, 0, largura, altura);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = claro ? "source-over" : "lighter";
      const intensidade = claro ? 1.6 : 1;
      for (const grao of rede.poeira) {
        ctx.fillStyle = claro
          ? `rgba(70,80,110,${grao.fog * 0.14 * (0.6 + 0.4 * Math.sin(tempo * 1.2 + grao.ph))})`
          : `rgba(200,210,235,${grao.fog * 0.16 * (0.6 + 0.4 * Math.sin(tempo * 1.2 + grao.ph))})`;
        ctx.beginPath();
        ctx.arc(grao.sx, grao.sy, 0.5 + grao.s * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
      const mouse = destaque.current;
      const alvo = mouse ?? (selecionadoRef.current === "maicon" ? null : selecionadoRef.current);
      const conversaAtiva = conversaSelecionadaRef.current;
      let vinculoSelecionado: ArestaRede | undefined;
      for (const aresta of rede.arestas) {
        const { a, b, conversaId, destaque } = aresta;
        if (conversaId) {
          if (conversaId === conversaAtiva) vinculoSelecionado = aresta;
          continue;
        }
        if (visivel < 0.02) continue;
        const realcada = alvo !== null && (a.id === alvo || b.id === alvo);
        const opacidade = realcada ? 0.6 : destaque ? 0.16 : 0.08;
        ctx.strokeStyle = rgba(cor(destaque && a.k === "n" ? b : a), Math.min(1, Math.min(a.fog, b.fog) * opacidade * intensidade * visivel));
        ctx.lineWidth = (realcada ? 1.4 : destaque ? 0.9 : 0.6) * Math.min(a.s, b.s) * zoom * tamanho;
        ctx.beginPath();
        ctx.moveTo(a.sx, a.sy);
        ctx.lineTo(b.sx, b.sy);
        ctx.stroke();
      }
      const areaEmFoco = pontoSob?.area ?? alvo;
      for (const neuronio of rede.neuronios) {
        if (neuronio.info?.destaque) continue;
        const daArea = areaEmFoco !== null && neuronio.area === areaEmFoco;
        const brilho = daArea ? 1 : areaEmFoco !== null ? 0.55 : 0.7 + 0.3 * Math.sin(tempo * 1.6 + neuronio.ph);
        ctx.fillStyle = rgba(cor(neuronio), Math.min(1, neuronio.fog * (claro ? 0.7 : 0.6) * brilho * (daArea ? 1.4 : 1)));
        ctx.beginPath();
        ctx.arc(neuronio.sx, neuronio.sy, (daArea ? 1.2 : 0.9) * (1 + neuronio.s * 1.1) * zoom * tamanho, 0, Math.PI * 2);
        ctx.fill();
      }
      for (const neuronio of rede.neuronios) {
        if (!neuronio.info?.destaque) continue;
        const ciclo = (tempo * 0.4 + neuronio.ph / (Math.PI * 2)) % 1;
        const batida = Math.exp(-ciclo * 5);
        const raio = (1.2 + neuronio.s * 1.1) * zoom * tamanho;
        const tom = cor(neuronio);
        ctx.beginPath();
        ctx.arc(neuronio.sx, neuronio.sy, raio + ciclo * 8 * zoom * tamanho, 0, Math.PI * 2);
        ctx.strokeStyle = rgba(tom, (1 - ciclo) ** 2 * (claro ? 0.35 : 0.25));
        ctx.lineWidth = 0.8;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(neuronio.sx, neuronio.sy, raio * (1 + 0.2 * batida), 0, Math.PI * 2);
        ctx.fillStyle = rgba(tom, Math.min(1, neuronio.fog * 0.5 + 0.3 + 0.2 * batida));
        ctx.fill();
        if (!claro) {
          ctx.beginPath();
          ctx.arc(neuronio.sx, neuronio.sy, raio * 0.45, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255,255,255,${0.12 + 0.25 * batida})`;
          ctx.fill();
        }
      }
      if (pontoSob) {
        const ponto = pontoSob;
        const raio = (3.2 + ponto.s * 1.6) * zoom * tamanho;
        ctx.globalCompositeOperation = "source-over";
        ctx.beginPath();
        ctx.arc(ponto.sx, ponto.sy, raio, 0, Math.PI * 2);
        ctx.fillStyle = rgba(cor(ponto), 1);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(ponto.sx, ponto.sy, raio + 4 * zoom, 0, Math.PI * 2);
        ctx.strokeStyle = rgba(cor(ponto), 0.45);
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.globalCompositeOperation = claro ? "source-over" : "lighter";
      }
      ctx.globalCompositeOperation = "source-over";
      [rede.centro, ...rede.rotulos].sort((a, b) => b.z2 - a.z2).forEach((no, indice) => {
        const caixa = desenharRotulo(no, no.k === "L" && (no.id === mouse || no.id === selecionadoRef.current || arraste?.no === no));
        const botao = no.id && botoes.current.get(no.id);
        if (!botao) return;
        botao.style.visibility = caixa ? "visible" : "hidden";
        if (!caixa) return;
        botao.style.left = `${caixa.x}px`;
        botao.style.top = `${caixa.y}px`;
        botao.style.width = `${caixa.w}px`;
        botao.style.height = `${caixa.h}px`;
        botao.style.zIndex = String(indice + 1);
      });
      // Desenhe por último para que os rótulos do mapa não interrompam a ligação.
      if (vinculoSelecionado) {
        const { a, b } = vinculoSelecionado;
        ctx.beginPath();
        ctx.moveTo(a.sx, a.sy);
        ctx.lineTo(b.sx, b.sy);
        ctx.strokeStyle = rgba(cor(b), claro ? 0.72 : 0.58);
        ctx.lineWidth = 1.2;
        ctx.stroke();
        for (const ponto of [a, b]) {
          ctx.beginPath();
          ctx.arc(ponto.sx, ponto.sy, 2.4, 0, Math.PI * 2);
          ctx.fillStyle = rgba(cor(ponto), 0.95);
          ctx.fill();
        }
      }
      const balao = balaoRef.current;
      if (balao && pontoSob) {
        const esquerda = pontoSob.sx + 14 + balao.offsetWidth > largura - 8;
        const x = esquerda ? pontoSob.sx - 14 - balao.offsetWidth : pontoSob.sx + 14;
        const y = Math.min(Math.max(8, pontoSob.sy - balao.offsetHeight / 2), altura - balao.offsetHeight - 8);
        balao.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
      }
    };

    const nomeDaArea = new Map(nos.map(no => [no.id, no.nome]));
    const mostrarPonto = (ponto: NoRede | null) => {
      if (ponto === pontoSob) return;
      pontoSob = ponto;
      const balao = balaoRef.current;
      if (tela) tela.style.cursor = ponto ? "pointer" : "";
      if (!balao) return;
      balao.hidden = !ponto?.info;
      if (!ponto?.info) return;
      const [tipo, titulo, texto, area] = balao.children as unknown as HTMLElement[];
      tipo.textContent = ponto.info.tipo;
      titulo.textContent = ponto.info.titulo;
      texto.textContent = ponto.info.texto;
      texto.hidden = !ponto.info.texto;
      area.textContent = nomeDaArea.get(ponto.area) ?? "";
      for (const [nome, valor] of Object.entries(estiloArea(ponto.area))) balao.style.setProperty(nome, String(valor));
    };
    const pontoProximo = (mx: number, my: number) => {
      let melhor: NoRede | null = null;
      let menor = 10 * 10;
      for (const neuronio of rede.neuronios) {
        const distancia = (neuronio.sx - mx) ** 2 + (neuronio.sy - my) ** 2;
        if (distancia < menor) {
          menor = distancia;
          melhor = neuronio;
        }
      }
      return melhor;
    };

    const porId = new Map([rede.centro, ...rede.rotulos].map(no => [no.id, no]));
    const posicao = (evento: { clientX: number; clientY: number }) => {
      const retangulo = cv.getBoundingClientRect();
      return { mx: evento.clientX - retangulo.left, my: evento.clientY - retangulo.top };
    };
    const emControle = (evento: Event) => !!(evento.target as HTMLElement).closest(".ma-cerebro-zoom");
    const pinca = () => {
      const [a, b] = [...toques.values()];
      return { distancia: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    };
    const aoMover = (evento: PointerEvent) => {
      const { mx, my } = posicao(evento);
      if (toques.has(evento.pointerId)) {
        const antes = toques.size === 2 ? pinca() : null;
        toques.set(evento.pointerId, { x: evento.clientX, y: evento.clientY });
        if (antes && toques.size === 2) {
          const agora = pinca();
          const { mx: px, my: py } = posicao({ clientX: agora.x, clientY: agora.y });
          ampliarEm(agora.distancia / Math.max(1, antes.distancia), px, py);
          alvoPanX += agora.x - antes.x;
          alvoPanY += agora.y - antes.y;
          limitarPan();
          amp = alvoAmp;
          panX = alvoPanX;
          panY = alvoPanY;
          return;
        }
      }
      if (navegacao && evento.pointerId === navegacao.ponteiro) {
        alvoPanX += evento.clientX - navegacao.x;
        alvoPanY += evento.clientY - navegacao.y;
        navegacao.x = evento.clientX;
        navegacao.y = evento.clientY;
        limitarPan();
        panX = alvoPanX;
        panY = alvoPanY;
        if (cliquePonto && Math.abs(evento.clientX - cliquePonto.x) + Math.abs(evento.clientY - cliquePonto.y) >= 6) mostrarPonto(null);
        return;
      }
      if (!arraste) {
        alvoYaw = YAW_BASE + (mx / Math.max(1, largura) - 0.5) * 0.22 / Math.max(1, alvoAmp);
        alvoPit = PIT_BASE + (my / Math.max(1, altura) - 0.5) * 0.12 / Math.max(1, alvoAmp);
        const sobreInterface = (evento.target as HTMLElement).closest("button.ma-cerebro-no, .ma-cerebro-zoom");
        mostrarPonto(sobreInterface ? null : pontoProximo(mx, my));
        return;
      }
      if (evento.pointerId !== arraste.ponteiro) return;
      const dx = evento.clientX - arraste.x;
      const dy = evento.clientY - arraste.y;
      arraste.x = evento.clientX;
      arraste.y = evento.clientY;
      arraste.distancia += Math.abs(dx) + Math.abs(dy);
      const no = arraste.no;
      const fator = Math.max(0.05, no.s * zoom * amp);
      if (mx > 30 && mx < largura - 30) no.x += dx / (fator * esticarX * Math.cos(yaw));
      if (my > 30 && my < altura - margemBase - 10) no.y += dy / (fator * ESTICAR_Y * Math.cos(pit));
    };
    const aoPressionar = (evento: PointerEvent) => {
      if (evento.button !== 0 || emControle(evento)) return;
      const botao = (evento.target as HTMLElement).closest<HTMLElement>("button.ma-cerebro-no");
      const no = botao && porId.get((botao.dataset.no ?? "") as NoId);
      if (!botao) {
        if (pontoSob) cliquePonto = { ponto: pontoSob, x: evento.clientX, y: evento.clientY, ponteiro: evento.pointerId };
        toques.set(evento.pointerId, { x: evento.clientX, y: evento.clientY });
        navegacao = toques.size === 1 ? { ponteiro: evento.pointerId, x: evento.clientX, y: evento.clientY } : null;
        if (toques.size > 1) cliquePonto = null;
        tela?.setPointerCapture(evento.pointerId);
        if (navegacao && alvoAmp > 1.01) tela?.setAttribute("data-arrastando", "true");
        return;
      }
      if (!no || !expandidoRef.current) return;
      arrastou.current = false;
      arraste = { no, botao, x: evento.clientX, y: evento.clientY, distancia: 0, ponteiro: evento.pointerId };
      botao.setPointerCapture(evento.pointerId);
      tela?.setAttribute("data-arrastando", "true");
    };
    const aoSoltar = (evento: PointerEvent) => {
      if (cliquePonto && evento.pointerId === cliquePonto.ponteiro) {
        const parado = Math.abs(evento.clientX - cliquePonto.x) + Math.abs(evento.clientY - cliquePonto.y) < 6;
        if (parado && evento.type === "pointerup") {
          const { area, info } = cliquePonto.ponto;
          if (info) abrirRegistroRef.current(area, info);
          else selecionarRef.current(area);
        }
        cliquePonto = null;
      }
      if (toques.delete(evento.pointerId)) {
        if (tela?.hasPointerCapture(evento.pointerId)) tela.releasePointerCapture(evento.pointerId);
        const restante = [...toques.entries()][0];
        navegacao = restante ? { ponteiro: restante[0], x: restante[1].x, y: restante[1].y } : null;
        if (!navegacao) tela?.removeAttribute("data-arrastando");
        return;
      }
      if (!arraste || evento.pointerId !== arraste.ponteiro) return;
      arrastou.current = arraste.distancia > 4;
      if (arraste.botao.hasPointerCapture(evento.pointerId)) arraste.botao.releasePointerCapture(evento.pointerId);
      arraste = null;
      tela?.removeAttribute("data-arrastando");
    };
    const aoSair = () => {
      mostrarPonto(null);
      if (arraste || navegacao) return;
      alvoYaw = YAW_BASE;
      alvoPit = PIT_BASE;
    };
    const aoRolar = (evento: WheelEvent) => {
      if (emControle(evento)) return;
      evento.preventDefault();
      const { mx, my } = posicao(evento);
      const passo = evento.deltaY * (evento.deltaMode === 1 ? 16 : 1) * (evento.ctrlKey ? 0.01 : 0.0015);
      ampliarEm(Math.exp(-Math.max(-0.5, Math.min(0.5, passo))), mx, my);
    };
    const aoClicarDuasVezes = (evento: MouseEvent) => {
      if (emControle(evento) || (evento.target as HTMLElement).closest("button.ma-cerebro-no")) return;
      const { mx, my } = posicao(evento);
      ampliarEm(evento.shiftKey ? 0.5 : 2, mx, my);
    };
    tela?.addEventListener("wheel", aoRolar, { passive: false });
    tela?.addEventListener("dblclick", aoClicarDuasVezes);
    tela?.addEventListener("pointermove", aoMover);
    tela?.addEventListener("pointerdown", aoPressionar);
    tela?.addEventListener("pointerup", aoSoltar);
    tela?.addEventListener("pointercancel", aoSoltar);
    tela?.addEventListener("pointerleave", aoSair);

    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(cv);
    quadro = requestAnimationFrame(desenhar);
    return () => {
      vivo = false;
      cancelAnimationFrame(quadro);
      observador.disconnect();
      observadorTema.disconnect();
      tela?.removeEventListener("pointermove", aoMover);
      tela?.removeEventListener("pointerdown", aoPressionar);
      tela?.removeEventListener("pointerup", aoSoltar);
      tela?.removeEventListener("pointercancel", aoSoltar);
      tela?.removeEventListener("pointerleave", aoSair);
      tela?.removeEventListener("wheel", aoRolar);
      tela?.removeEventListener("dblclick", aoClicarDuasVezes);
      tela?.removeAttribute("data-ampliado");
      camera.current = null;
      if (tela) tela.style.cursor = "";
    };
  }, [dados]);

  const mostrarDica = (no: (typeof nos)[number] | null) => {
    destaque.current = no?.id ?? null;
    const dica = dicaRef.current;
    if (!dica) return;
    dica.classList.toggle("ma-cerebro-dica-ativa", !!no);
    dica.textContent = no?.id === "maicon" ? (expandidoRef.current ? "Clique para compactar o universo" : DICA_COMPACTO)
      : no ? `${no.nome} · ${NOME_GRUPO[no.cor]}` : expandidoRef.current ? DICA_PADRAO : DICA_COMPACTO;
  };

  return <>
    <canvas ref={canvasRef} className="ma-cerebro-canvas" aria-hidden="true" />
    <nav className="ma-cerebro-nos" data-pausado={pausado || undefined} aria-label="Mapa de conexões do Maicon">
      {nosVisiveis(dados).map(no => <button key={no.id} type="button" className="ma-cerebro-no" data-area style={estiloArea(no.id)} data-no={no.id} aria-pressed={selecionado === no.id}
        ref={elemento => { if (elemento) botoes.current.set(no.id, elemento); else botoes.current.delete(no.id); }}
        onPointerEnter={() => mostrarDica(no)}
        onPointerLeave={() => { if (destaque.current === no.id) mostrarDica(null); }}
        onClick={() => {
          if (arrastou.current) {
            arrastou.current = false;
            return;
          }
          if (no.id === "maicon") setExpandido(aberto => !aberto);
          onSelecionar(no.id);
        }}
        aria-expanded={no.id === "maicon" ? expandido : undefined}>
        {no.id === "maicon" && <span className="chat-marca ma-cerebro-nucleo-marca" aria-hidden="true"><img src={logoMaicon} alt="" /></span>}
        {no.nome}
      </button>)}
    </nav>
    <div className="ma-cerebro-zoom" role="group" aria-label="Zoom do mapa">
      <button type="button" data-zoom="mais" aria-label="Ampliar" title="Ampliar" onClick={() => camera.current?.ampliar(1.6)}>
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3.5v9M3.5 8h9" /></svg>
      </button>
      <span ref={indicadorZoom} aria-live="polite">100%</span>
      <button type="button" data-zoom="menos" aria-label="Afastar" title="Afastar" onClick={() => camera.current?.ampliar(1 / 1.6)}>
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8h9" /></svg>
      </button>
      <button type="button" data-zoom="ajustar" aria-label="Ajustar à tela" title="Ajustar à tela" disabled onClick={() => camera.current?.ajustar()}>
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10" /></svg>
      </button>
    </div>
    <div ref={balaoRef} className="ma-cerebro-balao" data-area aria-hidden="true" hidden>
      <span className="ma-cerebro-balao-tipo" />
      <strong />
      <p />
      <small />
    </div>
    <p ref={dicaRef} className="ma-cerebro-dica" aria-hidden="true">{DICA_COMPACTO}</p>
  </>;
}

const CHAVE_PAINEL = "maicon-cerebro-painel";
const ORDEM_SAUDE: Saude["estado"][] = ["erro", "aviso", "inativo", "ok"];

function Icone({ nome }: { nome: "pausar" | "retomar" | "atualizar" | "painel" | "fechar" | "recolher" | "abrir" }) {
  const caminhos = {
    pausar: "M5.5 3.5v9M10.5 3.5v9",
    retomar: "M5 3.2v9.6L12.5 8z",
    atualizar: "M13 8a5 5 0 1 1-1.5-3.6M13 2.8v2.6h-2.6",
    painel: "M2.5 3.5h11v9h-11zM10 3.5v9",
    fechar: "M4 4l8 8M12 4l-8 8",
    recolher: "M6.5 4.5 10 8l-3.5 3.5",
    abrir: "M9.5 4.5 6 8l3.5 3.5",
  };
  return <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d={caminhos[nome]} />
  </svg>;
}

const SERVIDOR_INDISPONIVEL = "O servidor da IA estava reiniciando. Tente novamente.";

async function buscarCerebro(sinal: AbortSignal): Promise<DadosCerebro> {
  const inicio = performance.now();
  let aviso = SERVIDOR_INDISPONIVEL;
  for (let tentativa = 0; tentativa < 8 && performance.now() - inicio < 12000; tentativa += 1) {
    if (sinal.aborted) throw new DOMException("The operation was aborted.", "AbortError");
    try {
      const resposta = await fetch("/api/ia/cerebro?visao=ti", { signal: AbortSignal.any([sinal, AbortSignal.timeout(20000)]), cache: "no-store" });
      const texto = await resposta.text();
      let retorno: (DadosCerebro & { erro?: string }) | null = null;
      try { retorno = texto ? JSON.parse(texto) : null; } catch { retorno = null; }
      if (resposta.ok && retorno) return retorno;
      aviso = retorno?.erro || SERVIDOR_INDISPONIVEL;
    } catch (e) {
      if (sinal.aborted || (e instanceof DOMException && (e.name === "AbortError" || e.name === "TimeoutError"))) throw e;
      aviso = SERVIDOR_INDISPONIVEL;
    }
    await new Promise(resolver => window.setTimeout(resolver, 800));
  }
  throw new Error(aviso);
}

export function CerebroIa({ email, onFechar, onAbrirConversa }: { email: string; onFechar: () => void; onAbrirConversa?: (id: string, titulo: string) => void }) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const [dados, setDados] = useState<DadosCerebro | null>(null);
  const [erro, setErro] = useState("");
  const [tentativa, setTentativa] = useState(0);
  const [carregando, setCarregando] = useState(true);
  const [selecionado, setSelecionado] = useState<NoId>("maicon");
  const [registro, setRegistro] = useState<{ area: NoId; info: Lembranca } | null>(null);
  const [acao, setAcao] = useState<{ ocupado: boolean; erro: string }>({ ocupado: false, erro: "" });
  const [painelAberto, setPainelAberto] = useState(() => localStorage.getItem(CHAVE_PAINEL) !== "fechado");
  const [pausado, setPausado] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  useEffect(() => {
    const elemento = dialogo.current;
    elemento?.showModal();
    return () => elemento?.close();
  }, []);

  useEffect(() => { localStorage.setItem(CHAVE_PAINEL, painelAberto ? "aberto" : "fechado"); }, [painelAberto]);

  useEffect(() => {
    const controle = new AbortController();
    setCarregando(true);
    void (async () => {
      try {
        const retorno = await buscarCerebro(controle.signal);
        if (!controle.signal.aborted) {
          setDados(retorno);
          if (!retorno.conversasPessoais) {
            setSelecionado(atual => atual === "pessoal" ? "maicon" : atual);
            setRegistro(atual => atual?.area === "pessoal" ? null : atual);
          }
        }
      } catch (e) {
        if (!controle.signal.aborted) setErro(e instanceof Error && e.name !== "TimeoutError" ? e.message : "O servidor demorou para responder.");
      } finally {
        if (!controle.signal.aborted) setCarregando(false);
      }
    })();
    return () => controle.abort();
  }, [tentativa]);

  const selecionar = (id: NoId) => {
    setSelecionado(id);
    setRegistro(null);
    setAcao({ ocupado: false, erro: "" });
  };
  const abrirRegistro = (area: NoId, info: Lembranca) => {
    setSelecionado(area);
    setRegistro({ area, info });
    setAcao({ ocupado: false, erro: "" });
    setPainelAberto(true);
  };
  const executarAcao = async (pedido: AcaoRegistro) => {
    if (pedido.tipo === "conversa") {
      onAbrirConversa?.(pedido.id, registro?.info.titulo ?? "");
      return;
    }
    const pergunta = pedido.tipo === "preferencia" ? `Esquecer a preferência “${pedido.termo}”?` : `Excluir o termo “${pedido.termo}” do glossário?`;
    if (!window.confirm(pergunta)) return;
    setAcao({ ocupado: true, erro: "" });
    try {
      const resposta = pedido.tipo === "preferencia"
        ? await fetch("/api/memoria", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ acao: "esquecer", termo: pedido.termo }) })
        : await fetch(`/api/glossario?termo=${encodeURIComponent(pedido.termo)}`, { method: "DELETE" });
      const retorno = await resposta.json().catch(() => ({}));
      if (!resposta.ok) throw new Error(retorno.erro || "Não foi possível concluir a ação.");
      setRegistro(null);
      setAcao({ ocupado: false, erro: "" });
      setTentativa(n => n + 1);
    } catch (e) {
      setAcao({ ocupado: false, erro: e instanceof Error ? e.message : "Não foi possível concluir a ação." });
    }
  };

  const info = dados && detalhes(dados, selecionado);
  const perfil = dados?.agentes?.find(item => item.agente === selecionado);
  const noAtual = nos.find(no => no.id === selecionado) ?? nucleo;
  const resumos = dados ? resumoPorArea(dados) : null;
  const saudeAtual = resumos?.get(selecionado)?.saude ?? null;
  const comSaude = nos.flatMap(no => {
    const saude = resumos?.get(no.id)?.saude;
    return saude ? [{ no, saude }] : [];
  }).sort((a, b) => ORDEM_SAUDE.indexOf(a.saude.estado) - ORDEM_SAUDE.indexOf(b.saude.estado));
  const pior = comSaude[0];
  const problemas = comSaude.filter(item => item.saude.estado === "erro" || item.saude.estado === "aviso");
  const textoSaude = !comSaude.length ? "" : problemas.length
    ? problemas.map(item => item.no.nome).slice(0, 2).join(" e ") + (problemas.length > 2 ? ` +${problemas.length - 2}` : "") + (problemas.length === 1 ? " pede atenção" : " pedem atenção")
    : "Integrações funcionando";
  const indicadores = dados ? [
    { area: "operacional" as NoId, valor: (dados.agentes?.length ?? nosExternos.filter(item => item.cor === "agentes").length).toLocaleString("pt-BR"), rotulo: "agentes" },
    { area: "receitas" as NoId, valor: totalDe(dados, "receitas").toLocaleString("pt-BR"), rotulo: "receitas" },
    { area: "correcoes" as NoId, valor: (totalDe(dados, "correções") + totalDe(dados, "observações")).toLocaleString("pt-BR"), rotulo: "correções e lições" },
    { area: "modelo" as NoId, valor: dados.modelo ?? "—", rotulo: dados.provedor ?? "modelo" },
  ] : [];
  const registroAtual = registro && registro.area === selecionado ? registro.info : null;
  const vinculo = dados && registroAtual ? vinculoDaConversa(dados, registroAtual, selecionado === "pessoal") : undefined;
  const listaRegistros = (lista: RegistroPainel[], area = selecionado) => <ul>{lista.map((item, i) => <li key={item.info.consultaId ?? i}>
    <button type="button" className="ma-cerebro-item" aria-current={(item.info.consultaId !== undefined ? registroAtual?.consultaId === item.info.consultaId : registroAtual?.titulo === item.info.titulo && registroAtual?.tipo === item.info.tipo) || undefined}
      data-falha={item.info.falha || FALHA_ETAPA.test(item.info.titulo) || undefined} data-hoje={item.info.destaque || undefined} onClick={() => abrirRegistro(area, item.info)}>
      <span className="ma-cerebro-item-texto"><strong>{item.info.titulo}</strong><span>{item.sub}</span></span>
      {item.quando && <time dateTime={item.quando} title={formatarData(item.quando)}>{tempoRelativo(item.quando)}</time>}
    </button>
  </li>)}</ul>;
  const conversaSelecionada = idDaConversaSelecionada(registroAtual);
  const consultasDaConversa = conversaSelecionada
    ? (dados?.consultas ?? []).filter(item => item.conversaId === conversaSelecionada).map(registroDeConsulta)
    : [];
  const consultasPainel = conversaSelecionada ? consultasDaConversa : info?.consultas;
  const nomeAcao = (pedido: AcaoRegistro) => pedido.tipo === "conversa" ? "Abrir conversa" : pedido.tipo === "preferencia" ? "Esquecer preferência" : "Excluir termo";

  return <dialog ref={dialogo} className="ma-cerebro" aria-labelledby="ma-cerebro-titulo" onCancel={e => { e.preventDefault(); onFechar(); }}>
    <header className="ma-cerebro-topo">
      <div className="ma-cerebro-marca">
        <svg className="ma-cerebro-selo" viewBox="-30 -46 515 515" aria-hidden="true">
          <path d={LOGO_MAICON} fill="currentColor" stroke="currentColor" strokeWidth="14" strokeLinejoin="round" />
        </svg>
        <div className="ma-cerebro-identidade">
          <h2 id="ma-cerebro-titulo">{NOME_MAICON_MIND}</h2>
          {dados
            ? <time className="ma-cerebro-atualizacao" dateTime={dados.atualizado} title={formatarData(dados.atualizado)}>Atualizado {tempoRelativo(dados.atualizado)}</time>
            : <p className="ma-cerebro-atualizacao">Agentes, integrações e memória</p>}
        </div>
      </div>
      {dados && <ul className="ma-cerebro-indicadores" aria-label="Resumo do universo">
        {indicadores.map(item => <li key={item.rotulo} data-area style={estiloArea(item.area)}><strong>{item.valor}</strong><span>{item.rotulo}</span></li>)}
      </ul>}
      {pior && <button type="button" className="ma-cerebro-saude-resumo" data-estado={pior.saude.estado} title={pior.saude.detalhe}
        onClick={() => selecionar(pior.no.id)}><span>{textoSaude}</span><Icone nome="recolher" /></button>}
      <div className="ma-cerebro-acoes">
        {dados && <>
          <button className="ma-cerebro-icone ma-cerebro-pausar" type="button" aria-pressed={pausado} aria-label={pausado ? "Retomar animação" : "Pausar animação"}
            title={pausado ? "Retomar animação" : "Pausar animação"} onClick={() => setPausado(p => !p)}><Icone nome={pausado ? "retomar" : "pausar"} /></button>
          <button className="ma-cerebro-icone" type="button" aria-label="Atualizar dados" title="Atualizar dados" data-carregando={carregando}
            disabled={carregando} onClick={() => setTentativa(n => n + 1)}><Icone nome="atualizar" /></button>
          <button className="ma-cerebro-icone" type="button" aria-pressed={painelAberto} aria-label={painelAberto ? "Recolher painel" : "Abrir painel"}
            title={painelAberto ? "Recolher painel" : "Abrir painel"} onClick={() => setPainelAberto(aberto => !aberto)}><Icone nome="painel" /></button>
        </>}
        <button className="ma-cerebro-icone" type="button" aria-label="Fechar" title="Fechar" onClick={onFechar}><Icone nome="fechar" /></button>
      </div>
    </header>
    {erro && !dados ? <div className="ma-cerebro-mensagem"><p role="alert">{erro}</p><button type="button" onClick={() => { setErro(""); setTentativa(n => n + 1); }}>Tentar novamente</button></div>
      : !dados || !info ? <p className="ma-cerebro-mensagem" role="status">Carregando conexões e aprendizados…</p>
      : <div className="ma-cerebro-corpo" data-pausado={pausado} data-painel={painelAberto ? "aberto" : "fechado"}>
        <div className="ma-cerebro-tela">
          <MapaCerebro dados={dados} selecionado={selecionado} conversaSelecionada={conversaSelecionada}
            pausado={pausado} onSelecionar={selecionar} onAbrirRegistro={abrirRegistro} />
        </div>
        <aside className="ma-cerebro-detalhes" data-area style={estiloArea(selecionado)} aria-label="Detalhes da conexão">
          {!painelAberto ? <button type="button" className="ma-cerebro-trilho" aria-label={`Abrir detalhes de ${noAtual.nome}`} title="Abrir painel"
            onClick={() => setPainelAberto(true)}>
            <Icone nome="abrir" />
            <span className="ma-cerebro-trilho-ponto" />
            <span className="ma-cerebro-trilho-nome">{noAtual.nome}</span>
            {saudeAtual && <span className="ma-cerebro-trilho-saude" data-estado={saudeAtual.estado} />}
          </button>
          : <div className="ma-cerebro-painel" aria-live="polite">
            <header>
              <div className="ma-cerebro-painel-linha">
                <span className="ma-cerebro-grupo">{selecionado === "maicon" ? "Núcleo" : selecionado === "catalogo" ? "Agente de monitoramento" : NOME_GRUPO[noAtual.cor]}</span>
                <button type="button" className="ma-cerebro-icone ma-cerebro-recolher" aria-label="Recolher painel" title="Recolher painel"
                  onClick={() => setPainelAberto(false)}><Icone nome="recolher" /></button>
              </div>
              <h3>{noAtual.nome}</h3>
              <div className="ma-cerebro-etiquetas">
                <span className="ma-cerebro-estado">{info.estado}</span>
                {saudeAtual && <span className="ma-cerebro-saude" data-estado={saudeAtual.estado}>{NOME_SAUDE[saudeAtual.estado]}</span>}
              </div>
              {saudeAtual && <p className="ma-cerebro-saude-detalhe">{saudeAtual.detalhe}</p>}
            </header>
            {registroAtual && <section className="ma-cerebro-registro" aria-label="Registro selecionado">
              <div className="ma-cerebro-painel-linha">
                <span className="ma-cerebro-registro-tipo">{registroAtual.tipo}</span>
                <button type="button" className="ma-cerebro-icone" aria-label="Fechar registro" title="Fechar registro" onClick={() => setRegistro(null)}>
                  <Icone nome="fechar" />
                </button>
              </div>
              <h4>{registroAtual.titulo}</h4>
              {!!registroAtual.passos?.length && <ol className="ma-cerebro-caminho">
                {registroAtual.passos.map((passo, indice) => <li key={indice} data-erro={passo.erro || undefined}>
                  <strong>{passo.erro ? "Erro · " : `${indice + 1}. `}{semSublinhado(passo.nome)}</strong>
                  {passo.detalhe && <span>{passo.detalhe}</span>}
                </li>)}
              </ol>}
              {registroAtual.corpo && <p>{registroAtual.corpo}</p>}
              {!!registroAtual.campos?.length && <dl>
                {registroAtual.campos.map(([rotulo, valor]) => <div key={rotulo}><dt>{rotulo}</dt><dd>{valor}</dd></div>)}
              </dl>}
              {vinculo && <div className="ma-cerebro-registro-vinculo">
                <h5>{vinculo.rotulo}</h5>
                <button type="button" onClick={() => abrirRegistro(vinculo.area, vinculo.info)}>{vinculo.info.titulo}</button>
              </div>}
              {(registroAtual.emailId || registroAtual.processo) && <div className="ma-cerebro-registro-vinculo">
                {registroAtual.emailId && <EmailOriginal email={email} id={registroAtual.emailId}>E-mail de origem</EmailOriginal>}
                {registroAtual.processo && <a href={`/inteligencia?ferramenta=mapa&processo=${encodeURIComponent(registroAtual.processo)}`}>Processo {registroAtual.processo}</a>}
              </div>}
              {registroAtual.acao && (registroAtual.acao.tipo !== "conversa" || onAbrirConversa) && <div className="ma-cerebro-registro-acoes">
                <button type="button" data-perigo={registroAtual.acao.tipo !== "conversa" || undefined} disabled={acao.ocupado}
                  onClick={() => registroAtual.acao && void executarAcao(registroAtual.acao)}>{nomeAcao(registroAtual.acao)}</button>
              </div>}
              {acao.erro && <p className="ma-cerebro-registro-erro" role="alert">{acao.erro}</p>}
            </section>}
            <p className="ma-cerebro-descricao">{info.descricao}</p>
            {!!info.tarefas?.length && <section className="ma-cerebro-registros">
              <h4><span>Tarefas e lembretes</span><span className="ma-cerebro-contagem">{info.tarefas.length}</span></h4>
              {listaRegistros(info.tarefas)}
            </section>}
            {consultasPainel && <section className="ma-cerebro-registros">
              <h4><span>{conversaSelecionada ? "Consultas recentes desta conversa" : "Minhas consultas recentes"}</span><span className="ma-cerebro-contagem">{consultasPainel.length}</span></h4>
              {consultasPainel.length ? listaRegistros(consultasPainel, selecionado === "pessoal" ? "pessoal" : "headcargo") : <p className="ma-cerebro-vazio">{dados.consultas === undefined
                ? "Atualize o servidor do Maicon para carregar o histórico de consultas."
                : "Sem consultas recentes registradas."}</p>}
            </section>}
            {perfil && <details className="ma-cerebro-ferramentas">
              <summary><span>Ferramentas de consulta</span><span className="ma-cerebro-contagem">{perfil.ferramentas.length}</span></summary>
              <p>A disponibilidade de cada ferramenta depende das permissões da conta.</p>
              <div>{perfil.ferramentas.map(ferramenta => <code key={ferramenta}>{semSublinhado(ferramenta)}</code>)}</div>
            </details>}
            {!!info.caminhos?.length && <section className="ma-cerebro-registros ma-cerebro-caminhos">
              <h4><span>Caminhos até a resposta</span><span className="ma-cerebro-contagem">{info.caminhos.length}</span></h4>
              {listaRegistros(info.caminhos)}
            </section>}
            {info.destaques && <section className="ma-cerebro-registros ma-cerebro-destaques">
              <h4><span>{info.destaques.titulo}</span><span className="ma-cerebro-contagem">{info.destaques.registros.length}</span></h4>
              {listaRegistros(info.destaques.registros)}
            </section>}
            {info.registros && <section className="ma-cerebro-registros">
              <h4><span>{info.tituloLista ?? "Registros"}</span><span className="ma-cerebro-contagem">{info.registros.length}</span></h4>
              {info.nota && <p className="ma-cerebro-nota">{info.nota}</p>}
              {info.registros.length ? listaRegistros(info.registros) : <p className="ma-cerebro-vazio">Sem registros para exibir.</p>}
            </section>}
            {!info.registros && <p className="ma-cerebro-vazio ma-cerebro-vazio-area">Esta área ainda não guarda registros. Os pontos aparecem aqui conforme o Maicon usar a integração.</p>}
          </div>}
        </aside>
      </div>}
  </dialog>;
}
