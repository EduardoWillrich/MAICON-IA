import { useEffect, useRef, useState } from "react";
import { nomesDosAgentes, type AgenteIa } from "../shared/agentesIa.js";
import "./estilos/cerebro-ia.css";

type Regra = { termo: string; tabela: string; campo: string; observacao: string };
type DadosCerebro = {
  atualizado: string;
  provedor: string | null;
  modelo: string | null;
  headcargoConfigurado: boolean;
  botEmHomologacao: boolean;
  memoria: Regra[];
  preferencias: Regra[];
  glossario: { termo: string; significado: string }[];
  correcoes: { pergunta: string; correcao: string }[];
  observacoes: { licao: string; atualizado: string }[];
  receitas: { vezes: number; atualizado: string; ferramentas: string[] }[];
  setores: { visao: string; tipo: string; total: number }[];
  agentes?: { agente: AgenteIa; foco: string; ferramentas: string[] }[];
  etapasAgentes: { agente: AgenteIa; fonte: string; etapa: string; criado: string }[];
  conversas?: { titulo: string; atualizado: string }[];
};

const nucleo = { id: "maicon", nome: "Maicon IA", cor: "modelo" } as const;
const nosExternos = [
  { id: "headcargo", nome: "HeadCargo", cor: "dados", x: -380, y: -170, z: 60 },
  { id: "documentos", nome: "Documentos e anexos", cor: "dados", x: -410, y: -60, z: -90 },
  { id: "gmail", nome: "Gmail", cor: "dados", x: -420, y: 50, z: 80 },
  { id: "bot", nome: "Bot HeadCargo", cor: "dados", x: -380, y: 160, z: -60 },
  { id: "modelo", nome: "Modelo de linguagem", cor: "modelo", x: 0, y: -255, z: 120 },
  { id: "memoria", nome: "Memória", cor: "aprendizado", x: 380, y: -170, z: 80 },
  { id: "receitas", nome: "Receitas", cor: "aprendizado", x: 410, y: -40, z: -100 },
  { id: "correcoes", nome: "Correções e lições", cor: "aprendizado", x: 380, y: 110, z: 70 },
  { id: "operacional", nome: "Operacional", cor: "agentes", x: -270, y: 250, z: 100 },
  { id: "comercial", nome: "Comercial", cor: "agentes", x: -130, y: 285, z: -100 },
  { id: "pricing", nome: "Pricing", cor: "agentes", x: 0, y: 268, z: 110 },
  { id: "documental", nome: "Documental", cor: "agentes", x: 130, y: 285, z: -100 },
  { id: "financeiro", nome: "Financeiro", cor: "agentes", x: 270, y: 250, z: 100 },
  { id: "qualidade", nome: "Qualidade", cor: "agentes", x: -175, y: -245, z: -70 },
] as const;

type NoId = typeof nucleo.id | typeof nosExternos[number]["id"];
type CorNo = typeof nosExternos[number]["cor"];
const nos = [nucleo, ...nosExternos];

const RGB: Record<CorNo, readonly [number, number, number]> = {
  dados: [77, 163, 255],
  modelo: [246, 184, 75],
  aprendizado: [139, 140, 248],
  agentes: [45, 212, 191],
};
const NOME_GRUPO: Record<CorNo, string> = {
  dados: "Integração",
  modelo: "IA",
  aprendizado: "Aprendizado",
  agentes: "Agente setorial",
};
const rgba = (cor: ArrayLike<number>, alfa: number) => `rgba(${cor[0]},${cor[1]},${cor[2]},${alfa})`;
const RGB_CLARO: Record<CorNo, readonly [number, number, number]> = {
  dados: [29, 111, 214],
  modelo: [196, 124, 10],
  aprendizado: [84, 86, 214],
  agentes: [13, 148, 136],
};
const VERMELHO_NUCLEO = [229, 57, 53];
const VERMELHO_NUCLEO_CLARO = [198, 40, 40];
const temaClaro = () => document.documentElement.classList.contains("tema-claro");
const LOGO_MAICON = [
  "M227.5 8 L278 56 L227.5 104 L177 56 Z",
  "M14 214 L122 119 L333 119 L441 214 L392 266 L227.5 120 L63 266 Z",
  "M100 312 L188 227 L267 227 L355 312 L309 358 L227.5 284 L146 358 Z",
].join(" ");

type Lembranca = { tipo: string; titulo: string; texto: string };
type PontoRede = { x: number; y: number; z: number; ph: number; sx: number; sy: number; s: number; z2: number; fog: number };
type NoRede = PontoRede & {
  id: NoId | null; area: NoId; info: Lembranca | null; k: "core" | "L" | "n"; label: string; g: CorNo; c: number[]; cc: number[]; adj: NoRede[];
};

const LIMITE_POR_AREA = 90;
const AREA_DA_FONTE: Record<string, NoId> = {
  HeadCargo: "headcargo",
  "Consulta armazenada": "headcargo",
  "Modelo de linguagem": "modelo",
  Inteligência: "maicon",
};

function lembrancasPorArea(dados: DadosCerebro) {
  const mapa = new Map<NoId, Lembranca[]>(nos.map(no => [no.id, []]));
  const guardar = (area: NoId, item: Lembranca) => {
    const lista = mapa.get(area);
    if (lista && lista.length < LIMITE_POR_AREA) lista.push(item);
  };
  const completar = (area: NoId, tipo: string, total: number) => {
    const faltam = total - (mapa.get(area)?.length ?? 0);
    for (let i = 0; i < faltam; i += 1) guardar(area, { tipo, titulo: `${tipo} registrada`, texto: "Detalhes disponíveis na visão do setor que registrou." });
  };
  for (const conversa of dados.conversas ?? []) {
    guardar("maicon", { tipo: "Conversa", titulo: conversa.titulo || "Conversa sem título", texto: formatarData(conversa.atualizado) });
  }
  for (const etapa of dados.etapasAgentes ?? []) {
    const area = AREA_DA_FONTE[etapa.fonte] ?? (nos.some(no => no.id === etapa.agente) ? etapa.agente as NoId : "maicon");
    guardar(area, {
      tipo: `Execução · ${nomesDosAgentes[etapa.agente] ?? etapa.agente}`,
      titulo: etapa.etapa.replaceAll("_", " "),
      texto: `${etapa.fonte} · ${formatarData(etapa.criado)}`,
    });
  }
  for (const perfil of dados.agentes ?? []) {
    for (const ferramenta of perfil.ferramentas) {
      guardar(perfil.agente as NoId, { tipo: "Ferramenta", titulo: ferramenta.replaceAll("_", " "), texto: `Disponível para o agente ${nomesDosAgentes[perfil.agente]}` });
    }
  }
  for (const item of dados.memoria) guardar("memoria", { tipo: "Regra de memória", titulo: item.termo || "Regra geral", texto: [item.tabela, item.campo, item.observacao].filter(Boolean).join(" · ") });
  for (const item of dados.preferencias) guardar("memoria", { tipo: "Sua preferência", titulo: item.termo, texto: [item.tabela, item.campo, item.observacao].filter(Boolean).join(" · ") });
  for (const item of dados.glossario) guardar("memoria", { tipo: "Termo do glossário", titulo: item.termo, texto: item.significado });
  for (const item of dados.receitas) {
    guardar("receitas", {
      tipo: "Receita",
      titulo: item.ferramentas.map(nome => nome.replaceAll("_", " ")).join(" → ") || "Receita registrada",
      texto: `${item.vezes} ${item.vezes === 1 ? "uso" : "usos"} · ${formatarData(item.atualizado)}`,
    });
  }
  completar("receitas", "Receita", totalDe(dados, "receitas"));
  for (const item of dados.correcoes) guardar("correcoes", { tipo: "Correção", titulo: item.pergunta, texto: item.correcao });
  for (const item of dados.observacoes) guardar("correcoes", { tipo: "Lição do TI", titulo: item.licao, texto: formatarData(item.atualizado) });
  completar("correcoes", "Correção", totalDe(dados, "correções") + totalDe(dados, "observações"));
  return mapa;
}
type ArestaRede = { a: NoRede; b: NoRede; destaque: boolean };
type PulsoRede = { a: NoRede; b: NoRede; tinta: NoRede; hop: number; velocidade: number; grande: boolean; t: number };

function montarRede(lembrancas: Map<NoId, Lembranca[]>) {
  const arestas: ArestaRede[] = [];
  const vistas = new Set<string>();
  const ordem = new Map<NoRede, number>();
  let proximo = 0;
  const criar = (parcial: Omit<NoRede, "ph" | "sx" | "sy" | "s" | "z2" | "fog" | "adj">): NoRede => {
    const no: NoRede = { ...parcial, ph: Math.random() * Math.PI * 2, sx: 0, sy: 0, s: 1, z2: 0, fog: 1, adj: [] };
    ordem.set(no, proximo);
    proximo += 1;
    return no;
  };
  const ligar = (a: NoRede, b: NoRede, destaque: boolean) => {
    const ia = ordem.get(a) ?? 0;
    const ib = ordem.get(b) ?? 0;
    const chave = ia < ib ? `${ia}-${ib}` : `${ib}-${ia}`;
    if (vistas.has(chave)) return;
    vistas.add(chave);
    arestas.push({ a, b, destaque });
    a.adj.push(b);
    b.adj.push(a);
  };
  const proximos = (origem: NoRede, lista: NoRede[], quantidade: number) => lista
    .filter(item => item !== origem)
    .map(item => ({ item, distancia: (origem.x - item.x) ** 2 + (origem.y - item.y) ** 2 + (origem.z - item.z) ** 2 }))
    .sort((a, b) => a.distancia - b.distancia)
    .slice(0, quantidade)
    .map(entrada => entrada.item);
  const centro = criar({ id: "maicon", area: "maicon", info: null, x: 0, y: 0, z: 0, k: "core", label: nucleo.nome, g: "modelo", c: [...VERMELHO_NUCLEO], cc: [...VERMELHO_NUCLEO_CLARO] });
  const rotulos = nosExternos.map(no => criar({
    id: no.id, area: no.id, info: null, x: no.x, y: no.y, z: no.z, k: "L", label: no.nome, g: no.cor, c: [...RGB[no.cor]], cc: [...RGB_CLARO[no.cor]],
  }));
  const neuronios: NoRede[] = [];
  const luz = [190, 205, 255];
  const sombra = [110, 120, 150];
  const unitario = () => {
    let x = 0;
    let y = 0;
    let z = 0;
    let tamanho = 0;
    do {
      x = Math.random() * 2 - 1;
      y = Math.random() * 2 - 1;
      z = Math.random() * 2 - 1;
      tamanho = x * x + y * y + z * z;
    } while (tamanho > 1 || tamanho < 0.02);
    tamanho = Math.sqrt(tamanho);
    return [x / tamanho, y / tamanho, z / tamanho];
  };
  for (const dono of [centro, ...rotulos]) {
    for (const info of lembrancas.get(dono.area) ?? []) {
      let direcao = unitario();
      let raio = 0.12 + 0.33 * Math.random() ** 0.7;
      if (dono !== centro) {
        const tamanho = Math.hypot(dono.x, dono.y, dono.z);
        const mistura = direcao.map((valor, i) => [dono.x, dono.y, dono.z][i] / tamanho * 0.85 + valor * 0.55);
        const total = Math.hypot(...mistura);
        direcao = mistura.map(valor => valor / total);
        raio = 0.48 + 0.52 * Math.random() ** 0.6;
      }
      const x = direcao[0] * 230 * raio;
      const y = direcao[1] * (direcao[1] > 0 ? 125 : 165) * raio;
      const z = direcao[2] * 150 * raio;
      const c = dono.c.map((valor, indice) => Math.round(valor * 0.62 + luz[indice] * 0.38));
      const cc = dono.cc.map((valor, indice) => Math.round(valor * 0.8 + sombra[indice] * 0.2));
      neuronios.push(criar({ id: null, area: dono.area, info, x, y, z, k: "n", label: "", g: dono.g, c, cc }));
    }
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

function detalhes(dados: DadosCerebro, id: NoId): { estado: string; descricao: string; registros?: { titulo: string; texto: string }[] } {
  const etapas = (agente?: AgenteIa) => (dados.etapasAgentes ?? []).filter(item => !agente || item.agente === agente).map(item => ({
    titulo: `${agente ? "" : `${nomesDosAgentes[item.agente]} · `}${item.fonte}`,
    texto: `${item.etapa.replaceAll("_", " ")} · ${formatarData(item.criado)}`,
  }));
  switch (id) {
    case "maicon": return { estado: "Atividade recente dos agentes", descricao: "O Maicon encaminha consultas e edições de modelos aos agentes especializados. Aqui aparecem as etapas registradas pelo servidor.", registros: etapas().slice(0, 40) };
    case "operacional": return { estado: "Processos · embarques · carteira", descricao: "Cruza processos, prazos, rotas e atividades da conta. Use o chat para perguntar quais processos da sua carteira têm atrasos.", registros: etapas(id) };
    case "comercial": return { estado: "Clientes · propostas · relacionamento", descricao: "Consulta carteira comercial e ficha de cliente, propostas e acompanhamento. Consulta valores conforme as permissões da conta.", registros: etapas(id) };
    case "pricing": return { estado: "Ofertas · taxas · free time", descricao: "Consulta ofertas, vencimentos e diferenças entre oferta e embarque na carteira autorizada.", registros: etapas(id) };
    case "documental": return { estado: "CE Mercante · draft · requisitos", descricao: "Confere documentos, atividades e condições de liberação no processo autorizado.", registros: etapas(id) };
    case "financeiro": return { estado: "Custos · faturas · pagamentos", descricao: "Consulta taxas do processo, contas a receber e diferenças antes de faturar de acordo com a visão da conta.", registros: etapas(id) };
    case "qualidade": return { estado: "Maicon Procedimentos · Sirius · SQLite", descricao: "Busca e lê procedimentos conforme o vínculo individual no Sirius. O SQLite registra as etapas da consulta.", registros: etapas(id) };
    case "headcargo": return { estado: dados.headcargoConfigurado ? "Configurado · somente leitura" : "Configuração incompleta", descricao: "Fonte de processos, atividades, embarques e campos reais dos modelos de impressão. A consulta respeita o escopo da conta." };
    case "documentos": return { estado: "Anexos e modelos", descricao: "O Maicon consulta anexos autorizados, compara documentos do processo e preenche modelos PDF com campos mapeados do HeadCargo." };
    case "gmail": return { estado: "Mediante autorização da conta", descricao: "Quando a conta autoriza o Gmail, o Maicon pode consultar mensagens e trazer evidências para as ferramentas que usam essa integração." };
    case "modelo": return { estado: dados.provedor ?? "Provedor não configurado", descricao: dados.modelo ? `${dados.modelo} recebe o contexto e os resultados das ferramentas necessários para redigir a resposta.` : "O provedor será exibido quando houver uma configuração ativa no servidor." };
    case "bot": return { estado: dados.botEmHomologacao ? "Homologação" : "Ambiente principal", descricao: "A integração com o HeadCargo desktop acompanha a execução de ações permitidas. O ambiente exibido vem da configuração atual." };
    case "memoria": return { estado: `${dados.memoria.length} regras gerais · ${dados.glossario.length} termos`, descricao: "A memória relaciona termos do negócio a tabelas e campos. As preferências pessoais exibidas pertencem à conta conectada.", registros: [
      ...dados.memoria.map(item => ({ titulo: item.termo || "Regra geral", texto: [item.tabela, item.campo, item.observacao].filter(Boolean).join(" · ") })),
      ...dados.preferencias.map(item => ({ titulo: `Sua preferência · ${item.termo}`, texto: [item.tabela, item.campo, item.observacao].filter(Boolean).join(" · ") })),
      ...dados.glossario.map(item => ({ titulo: item.termo, texto: item.significado })),
    ] };
    case "receitas": return { estado: `${totalDe(dados, "receitas")} receitas registradas`, descricao: "Receitas guardam a sequência de ferramentas de consultas anteriores para reaproveitar em pedidos semelhantes. Veja as mais recentes da visão TI.", registros: dados.receitas.map(item => ({ titulo: item.ferramentas.join(" → ") || "Receita registrada", texto: `${item.vezes} ${item.vezes === 1 ? "registro" : "registros"} · ${formatarData(item.atualizado)}` })) };
    case "correcoes": return { estado: `${totalDe(dados, "correções")} correções · ${totalDe(dados, "observações")} observações`, descricao: "Aqui aparecem suas correções recentes e as lições registradas na visão TI. Esses registros podem orientar respostas futuras quando relevantes.", registros: [
      ...dados.correcoes.map(item => ({ titulo: item.pergunta, texto: item.correcao })),
      ...dados.observacoes.map(item => ({ titulo: `Lição do TI · ${formatarData(item.atualizado)}`, texto: item.licao })),
    ] };
  }
}

const DICA_PADRAO = "Cada ponto é um registro · role para ampliar · arraste o fundo para navegar";
const AMPLIACAO_MAXIMA = 10;

function MapaCerebro({ dados, selecionado, pausado, onSelecionar }: { dados: DadosCerebro; selecionado: NoId; pausado: boolean; onSelecionar: (id: NoId) => void }) {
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
  const pausadoRef = useRef(pausado);
  selecionadoRef.current = selecionado;
  pausadoRef.current = pausado;

  useEffect(() => {
    const cv = canvasRef.current;
    const ctx = cv?.getContext("2d");
    if (!cv || !ctx) return;
    const rede = montarRede(lembrancasPorArea(dados));
    const pulsos: PulsoRede[] = [];
    let pontoSob: NoRede | null = null;
    let cliquePonto: { ponto: NoRede; x: number; y: number; ponteiro: number } | null = null;
    const foco = 1700;
    const logo = new Path2D(LOGO_MAICON);
    const margemTopo = 20;
    const margemBase = 52;
    let largura = 0;
    let altura = 0;
    let centroX = 0;
    let centroY = 0;
    let zoom = 1;
    let tempo = 0;
    let ultimo = performance.now();
    let relogioRotulo = 0;
    let relogioCentro = 0;
    let relogioNeuronio = 0;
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
    };
    const projetar = (ponto: PontoRede, cosYaw: number, sinYaw: number, cosPit: number, sinPit: number) => {
      const x1 = ponto.x * cosYaw + ponto.z * sinYaw;
      const z1 = -ponto.x * sinYaw + ponto.z * cosYaw;
      const y1 = ponto.y * cosPit - z1 * sinPit;
      const z2 = ponto.y * sinPit + z1 * cosPit;
      const escala = foco / (foco + z2);
      ponto.sx = centroX + panX + x1 * escala * zoom * amp;
      ponto.sy = centroY + panY + y1 * escala * zoom * amp;
      ponto.s = escala;
      ponto.z2 = z2;
      ponto.fog = 0.15 + 0.85 * Math.min(1, Math.max(0, 0.5 - z2 / 700));
    };
    const limitarPan = () => {
      const folgaX = (alvoAmp - 1) * largura * 0.5;
      const folgaY = (alvoAmp - 1) * altura * 0.5;
      alvoPanX = Math.min(folgaX, Math.max(-folgaX, alvoPanX));
      alvoPanY = Math.min(folgaY, Math.max(-folgaY, alvoPanY));
    };
    const ampliarEm = (fator: number, mx: number, my: number) => {
      const nova = Math.min(AMPLIACAO_MAXIMA, Math.max(1, alvoAmp * fator));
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
    const emitir = (a: NoRede, b: NoRede, tinta: NoRede, hop: number, velocidade: number, grande: boolean) => {
      if (pulsos.length < 130) pulsos.push({ a, b, tinta, hop, velocidade, grande, t: 0 });
    };
    const desenharRotulo = (no: NoRede, realcar: boolean) => {
      const crescimento = 1 + 0.14 * (realce.get(no) ?? 0);
      const escala = Math.min(1.15, Math.max(0.8, no.s * zoom)) * crescimento;
      const eNucleo = no.k === "core";
      const raio = (eNucleo ? 27 : 11) * escala;
      const fonte = Math.round((eNucleo ? 13.5 : 12) * escala);
      ctx.font = `${eNucleo || realcar ? 600 : 500} ${fonte}px Inter, system-ui, sans-serif`;
      const texto = ctx.measureText(no.label).width;
      const vao = (eNucleo ? 10 : 8) * escala;
      const meiaLargura = Math.max(raio, texto / 2) + 4;
      const h = raio * 2 + vao + fonte + 4;
      const solto = Math.min(1, Math.max(0, (amp - 1) / 0.35));
      const presoX = Math.min(Math.max(no.sx, meiaLargura + 12), largura - meiaLargura - 12);
      const presoY = Math.min(Math.max(no.sy, raio + margemTopo), altura - (h - raio) - margemBase);
      no.sx = presoX + (no.sx - presoX) * solto;
      no.sy = presoY + (no.sy - presoY) * solto;
      if (no.sx < -meiaLargura || no.sx > largura + meiaLargura || no.sy < -h || no.sy > altura + raio) return null;
      const alfa = eNucleo || realcar ? 1 : 0.6 + 0.4 * no.fog;
      const tom = cor(no);
      ctx.save();
      ctx.globalAlpha = alfa;
      if (eNucleo) {
        ctx.shadowColor = rgba(tom, claro ? 0.2 : 0.25);
        ctx.shadowBlur = 18;
      } else if (realcar) {
        ctx.beginPath();
        ctx.arc(no.sx, no.sy, raio + 6 * escala, 0, Math.PI * 2);
        ctx.strokeStyle = rgba(tom, 0.25);
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.shadowColor = rgba(tom, claro ? 0.35 : 0.55);
        ctx.shadowBlur = 18;
      }
      ctx.beginPath();
      ctx.arc(no.sx, no.sy, raio, 0, Math.PI * 2);
      ctx.fillStyle = claro ? "#ffffff" : "#0c0e13";
      ctx.fill();
      ctx.shadowBlur = 0;
      if (eNucleo) {
        ctx.fillStyle = "#000";
      } else {
        const preenchimento = ctx.createRadialGradient(no.sx - raio * 0.35, no.sy - raio * 0.4, raio * 0.1, no.sx, no.sy, raio);
        preenchimento.addColorStop(0, rgba(tom, claro ? (realcar ? 0.3 : 0.2) : realcar ? 0.45 : 0.3));
        preenchimento.addColorStop(1, rgba(tom, claro ? 0.05 : 0.08));
        ctx.fillStyle = preenchimento;
      }
      ctx.fill();
      ctx.lineWidth = eNucleo ? 1 : 1.3;
      ctx.strokeStyle = eNucleo ? rgba(tom, 0.3) : rgba(tom, realcar ? 1 : 0.75);
      ctx.stroke();
      if (eNucleo) {
        const lado = raio * 1.12;
        ctx.save();
        ctx.translate(no.sx, no.sy + raio * 0.03);
        ctx.scale(lado / 515, lado / 515);
        ctx.translate(-227.5, -211.5);
        ctx.fillStyle = "#fff";
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 14;
        ctx.lineJoin = "round";
        ctx.fill(logo);
        ctx.stroke(logo);
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(no.sx, no.sy, raio * 0.34, 0, Math.PI * 2);
        ctx.fillStyle = claro ? rgba(tom, 1) : rgba(tom.map(valor => Math.min(255, valor + 50)), 1);
        ctx.fill();
      }
      ctx.fillStyle = claro ? (eNucleo || realcar ? "#161a24" : "#4b5263") : eNucleo || realcar ? "#f4f5f8" : "#b9bdc8";
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.shadowColor = claro ? "rgba(255,255,255,.95)" : "rgba(0,0,0,.9)";
      ctx.shadowBlur = 6;
      ctx.fillText(no.label, no.sx, no.sy + raio + vao);
      ctx.restore();
      return { x: no.sx - meiaLargura, y: no.sy - raio, w: meiaLargura * 2, h };
    };

    const desenhar = (agora: number) => {
      if (!vivo) return;
      quadro = requestAnimationFrame(desenhar);
      if (largura < 2 || altura < 2) return;
      const dt = Math.min(0.05, (agora - ultimo) / 1000);
      ultimo = agora;
      if (!pausadoRef.current) {
        tempo += dt;
        relogioRotulo += dt;
        relogioCentro += dt;
        relogioNeuronio += dt;
        if (relogioRotulo > 0.45) {
          relogioRotulo = 0;
          const rotulo = rede.rotulos[Math.random() * rede.rotulos.length | 0];
          emitir(rotulo, rede.centro, rotulo, 0, 0.75, true);
        }
        if (relogioCentro > 1.1) {
          relogioCentro = 0;
          const rotulo = rede.rotulos[Math.random() * rede.rotulos.length | 0];
          emitir(rede.centro, rotulo, rotulo, 0, 0.65, true);
        }
        if (relogioNeuronio > 0.1 && rede.neuronios.length) {
          relogioNeuronio = 0;
          const neuronio = rede.neuronios[Math.random() * rede.neuronios.length | 0];
          const vizinho = neuronio.adj[Math.random() * neuronio.adj.length | 0];
          if (vizinho) emitir(neuronio, vizinho, neuronio, 0, 1.6, false);
        }
      }
      const suavizar = 1 - Math.exp(-dt * 6);
      yaw += (alvoYaw - yaw) * suavizar;
      pit += (alvoPit - pit) * suavizar;
      const aproximar = 1 - Math.exp(-dt * 12);
      amp += (alvoAmp - amp) * aproximar;
      panX += (alvoPanX - panX) * aproximar;
      panY += (alvoPanY - panY) * aproximar;
      const tamanho = Math.sqrt(amp);
      const textoAmp = `${Math.round(alvoAmp * 100)}%`;
      if (textoAmp !== ampMostrada && indicadorZoom.current) {
        ampMostrada = textoAmp;
        indicadorZoom.current.textContent = textoAmp;
        const controles = indicadorZoom.current.parentElement;
        const menos = controles?.querySelector<HTMLButtonElement>("[data-zoom='menos']");
        const mais = controles?.querySelector<HTMLButtonElement>("[data-zoom='mais']");
        const ajustar = controles?.querySelector<HTMLButtonElement>("[data-zoom='ajustar']");
        if (menos) menos.disabled = alvoAmp <= 1.01;
        if (ajustar) ajustar.disabled = alvoAmp <= 1.01;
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
      for (const grao of rede.poeira) projetar(grao, cosYaw, sinYaw, cosPit, sinPit);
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
      for (const aresta of rede.arestas) {
        const { a, b } = aresta;
        const realcada = alvo !== null && (a.id === alvo || b.id === alvo);
        ctx.strokeStyle = rgba(cor(aresta.destaque && a.k === "n" ? b : a), Math.min(1, Math.min(a.fog, b.fog) * (realcada ? 0.6 : aresta.destaque ? 0.16 : 0.08) * intensidade));
        ctx.lineWidth = (realcada ? 1.4 : aresta.destaque ? 0.9 : 0.6) * Math.min(a.s, b.s) * zoom * tamanho;
        ctx.beginPath();
        ctx.moveTo(a.sx, a.sy);
        ctx.lineTo(b.sx, b.sy);
        ctx.stroke();
      }
      const areaEmFoco = pontoSob?.area ?? alvo;
      for (const neuronio of rede.neuronios) {
        const daArea = areaEmFoco !== null && neuronio.area === areaEmFoco;
        const brilho = daArea ? 1 : areaEmFoco !== null ? 0.55 : 0.7 + 0.3 * Math.sin(tempo * 1.6 + neuronio.ph);
        ctx.fillStyle = rgba(cor(neuronio), Math.min(1, neuronio.fog * (claro ? 0.7 : 0.6) * brilho * (daArea ? 1.4 : 1)));
        ctx.beginPath();
        ctx.arc(neuronio.sx, neuronio.sy, (daArea ? 1.2 : 0.9) * (1 + neuronio.s * 1.1) * zoom * tamanho, 0, Math.PI * 2);
        ctx.fill();
      }
      if (pontoSob) {
        const raio = (3.2 + pontoSob.s * 1.6) * zoom * tamanho;
        ctx.globalCompositeOperation = "source-over";
        ctx.beginPath();
        ctx.arc(pontoSob.sx, pontoSob.sy, raio, 0, Math.PI * 2);
        ctx.fillStyle = rgba(cor(pontoSob), 1);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(pontoSob.sx, pontoSob.sy, raio + 4 * zoom, 0, Math.PI * 2);
        ctx.strokeStyle = rgba(cor(pontoSob), 0.45);
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.globalCompositeOperation = claro ? "source-over" : "lighter";
      }
      for (let i = pulsos.length - 1; i >= 0; i -= 1) {
        const pulso = pulsos[i];
        if (!pausadoRef.current) pulso.t += dt * pulso.velocidade;
        if (pulso.t >= 1) {
          pulsos.splice(i, 1);
          if (pulso.b.k === "core") {
            for (let k = 0; k < 2; k += 1) {
              const vizinho = pulso.b.adj[Math.random() * pulso.b.adj.length | 0];
              if (vizinho) emitir(pulso.b, vizinho, pulso.tinta, 2, 1.1, false);
            }
          } else if (pulso.hop < 7 && Math.random() < 0.88) {
            const opcoes = pulso.b.adj.filter(item => item !== pulso.a);
            const vizinho = opcoes[Math.random() * opcoes.length | 0];
            if (vizinho) emitir(pulso.b, vizinho, pulso.tinta, pulso.hop + 1, 1.5, false);
          }
          continue;
        }
        const t0 = Math.max(0, pulso.t - 0.14);
        const x = pulso.a.sx + (pulso.b.sx - pulso.a.sx) * pulso.t;
        const y = pulso.a.sy + (pulso.b.sy - pulso.a.sy) * pulso.t;
        const x0 = pulso.a.sx + (pulso.b.sx - pulso.a.sx) * t0;
        const y0 = pulso.a.sy + (pulso.b.sy - pulso.a.sy) * t0;
        const destinoX = x === x0 && y === y0 ? x + 0.01 : x;
        const destinoY = x === x0 && y === y0 ? y + 0.01 : y;
        const forca = Math.min(0.85, Math.min(pulso.a.fog, pulso.b.fog) + 0.1);
        const raio = Math.max(0.4, (pulso.grande ? 2.4 : 1.4) * zoom * tamanho * (pulso.a.s + pulso.b.s) / 2);
        const tinta = cor(pulso.tinta);
        const trilha = ctx.createLinearGradient(x0, y0, destinoX, destinoY);
        trilha.addColorStop(0, rgba(tinta, 0));
        trilha.addColorStop(1, rgba(tinta, forca));
        ctx.strokeStyle = trilha;
        ctx.lineWidth = raio * 0.9;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x, y);
        ctx.stroke();
        const halo = ctx.createRadialGradient(x, y, 0, x, y, raio * 2.6);
        halo.addColorStop(0, claro ? rgba(tinta, forca) : rgba(tinta.map(valor => Math.min(255, valor + 60)), forca));
        halo.addColorStop(1, rgba(tinta, 0));
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(x, y, raio * 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
      const alcance = Math.max(1, 150 * rede.centro.s * zoom * amp);
      const haloNucleo = ctx.createRadialGradient(rede.centro.sx, rede.centro.sy, 0, rede.centro.sx, rede.centro.sy, alcance);
      haloNucleo.addColorStop(0, rgba(cor(rede.centro), claro ? 0.1 : 0.2));
      haloNucleo.addColorStop(0.5, rgba(cor(rede.centro), claro ? 0.03 : 0.05));
      haloNucleo.addColorStop(1, rgba(cor(rede.centro), 0));
      ctx.fillStyle = haloNucleo;
      ctx.fillRect(rede.centro.sx - alcance, rede.centro.sy - alcance, alcance * 2, alcance * 2);
      ctx.globalCompositeOperation = "source-over";
      [rede.centro, ...rede.rotulos].sort((a, b) => b.z2 - a.z2).forEach((no, indice) => {
        const caixa = desenharRotulo(no, no.id !== null && no.k === "L" && (no.id === mouse || no.id === selecionadoRef.current || arraste?.no === no));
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
      balao.dataset.cor = ponto.area === "maicon" ? "nucleo" : ponto.g;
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
        alvoYaw = YAW_BASE + (mx / Math.max(1, largura) - 0.5) * 0.22 / alvoAmp;
        alvoPit = PIT_BASE + (my / Math.max(1, altura) - 0.5) * 0.12 / alvoAmp;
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
      if (mx > 30 && mx < largura - 30) no.x += dx / (fator * Math.cos(yaw));
      if (my > 30 && my < altura - margemBase - 10) no.y += dy / (fator * Math.cos(pit));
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
      if (!no) return;
      arrastou.current = false;
      arraste = { no, botao, x: evento.clientX, y: evento.clientY, distancia: 0, ponteiro: evento.pointerId };
      botao.setPointerCapture(evento.pointerId);
      tela?.setAttribute("data-arrastando", "true");
    };
    const aoSoltar = (evento: PointerEvent) => {
      if (cliquePonto && evento.pointerId === cliquePonto.ponteiro) {
        const parado = Math.abs(evento.clientX - cliquePonto.x) + Math.abs(evento.clientY - cliquePonto.y) < 6;
        if (parado && evento.type === "pointerup") selecionarRef.current(cliquePonto.ponto.area);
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
    dica.textContent = no ? `${no.nome} · ${NOME_GRUPO[no.cor]}` : DICA_PADRAO;
  };

  return <>
    <canvas ref={canvasRef} className="ma-cerebro-canvas" aria-hidden="true" />
    <nav className="ma-cerebro-nos" aria-label="Mapa de conexões do Maicon">
      {nos.map(no => <button key={no.id} type="button" className="ma-cerebro-no" data-cor={no.cor} data-no={no.id} aria-pressed={selecionado === no.id}
        ref={elemento => { if (elemento) botoes.current.set(no.id, elemento); else botoes.current.delete(no.id); }}
        onPointerEnter={() => mostrarDica(no)}
        onPointerLeave={() => { if (destaque.current === no.id) mostrarDica(null); }}
        onClick={() => {
          if (arrastou.current) {
            arrastou.current = false;
            return;
          }
          onSelecionar(no.id);
        }}>{no.nome}</button>)}
    </nav>
    <div className="ma-cerebro-zoom" role="group" aria-label="Zoom do mapa">
      <button type="button" data-zoom="mais" aria-label="Ampliar" title="Ampliar" onClick={() => camera.current?.ampliar(1.6)}>
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3.5v9M3.5 8h9" /></svg>
      </button>
      <span ref={indicadorZoom} aria-live="polite">100%</span>
      <button type="button" data-zoom="menos" aria-label="Reduzir" title="Reduzir" disabled onClick={() => camera.current?.ampliar(1 / 1.6)}>
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8h9" /></svg>
      </button>
      <button type="button" data-zoom="ajustar" aria-label="Ajustar à tela" title="Ajustar à tela" disabled onClick={() => camera.current?.ajustar()}>
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10" /></svg>
      </button>
    </div>
    <div ref={balaoRef} className="ma-cerebro-balao" aria-hidden="true" hidden>
      <span className="ma-cerebro-balao-tipo" />
      <strong />
      <p />
      <small />
    </div>
    <p ref={dicaRef} className="ma-cerebro-dica" aria-hidden="true">{DICA_PADRAO}</p>
  </>;
}

export function CerebroIa({ onFechar }: { onFechar: () => void }) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const [dados, setDados] = useState<DadosCerebro | null>(null);
  const [erro, setErro] = useState("");
  const [tentativa, setTentativa] = useState(0);
  const [selecionado, setSelecionado] = useState<NoId>("maicon");
  const [pausado, setPausado] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  useEffect(() => {
    const elemento = dialogo.current;
    elemento?.showModal();
    return () => elemento?.close();
  }, []);

  useEffect(() => {
    const controle = new AbortController();
    void (async () => {
      try {
        const resposta = await fetch("/api/ia/cerebro?visao=ti", { signal: AbortSignal.any([controle.signal, AbortSignal.timeout(20000)]), cache: "no-store" });
        const retorno = await resposta.json();
        if (!resposta.ok) throw new Error(retorno.erro || "Não foi possível carregar o Cérebro da IA.");
        if (!controle.signal.aborted) setDados(retorno);
      } catch (e) {
        if (!controle.signal.aborted) setErro(e instanceof Error && e.name !== "TimeoutError" ? e.message : "O servidor demorou para responder.");
      }
    })();
    return () => controle.abort();
  }, [tentativa]);

  const info = dados && detalhes(dados, selecionado);
  const perfil = dados?.agentes?.find(item => item.agente === selecionado);
  const noAtual = nos.find(no => no.id === selecionado) ?? nucleo;
  const indicadores = dados ? [
    { rotulo: "Agentes setoriais", valor: Object.keys(nomesDosAgentes).length.toLocaleString("pt-BR") },
    { rotulo: "Receitas", valor: totalDe(dados, "receitas").toLocaleString("pt-BR") },
    { rotulo: "Correções e observações", valor: (totalDe(dados, "correções") + totalDe(dados, "observações")).toLocaleString("pt-BR") },
    { rotulo: dados.provedor ?? "Modelo", valor: dados.modelo ?? "—" },
  ] : [];
  return <dialog ref={dialogo} className="ma-cerebro" aria-labelledby="ma-cerebro-titulo" onCancel={e => { e.preventDefault(); onFechar(); }}>
    <header className="ma-cerebro-topo">
      <div className="ma-cerebro-marca">
        <span className="ma-cerebro-selo"><IconeCerebro tamanho={18} /></span>
        <div>
          <h2 id="ma-cerebro-titulo">Cérebro da IA</h2>
          <p>{dados ? `Atualizado em ${formatarData(dados.atualizado)}` : "Agentes, integrações e memória do Maicon"}</p>
        </div>
      </div>
      {dados && <dl className="ma-cerebro-indicadores">
        {indicadores.map(item => <div key={item.rotulo}><dt>{item.rotulo}</dt><dd>{item.valor}</dd></div>)}
      </dl>}
      <div className="ma-cerebro-acoes">
        {dados && <button className="ma-cerebro-pausar" type="button" aria-pressed={pausado} onClick={() => setPausado(p => !p)}>
          <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" fill="currentColor">
            {pausado ? <path d="M4.5 2.8v10.4L13 8z" /> : <path d="M4 3h3v10H4zM9 3h3v10H9z" />}
          </svg>
          {pausado ? "Retomar" : "Pausar"}
        </button>}
        <button className="ma-cerebro-fechar" type="button" aria-label="Fechar" title="Fechar" onClick={onFechar}>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
            <path d="M4 4l8 8M12 4l-8 8" />
          </svg>
        </button>
      </div>
    </header>
    {erro ? <div className="ma-cerebro-mensagem"><p role="alert">{erro}</p><button type="button" onClick={() => { setErro(""); setTentativa(n => n + 1); }}>Tentar novamente</button></div>
      : !dados || !info ? <p className="ma-cerebro-mensagem" role="status">Carregando conexões e aprendizados…</p>
      : <div className="ma-cerebro-corpo" data-pausado={pausado}>
        <div className="ma-cerebro-tela">
          <MapaCerebro dados={dados} selecionado={selecionado} pausado={pausado} onSelecionar={setSelecionado} />
          <div className="ma-cerebro-legenda" aria-label="Legenda">
            <span data-cor="agentes">Agentes</span><span data-cor="dados">Integrações</span><span data-cor="modelo">IA</span><span data-cor="aprendizado">Aprendizado</span>
          </div>
        </div>
        <aside className="ma-cerebro-detalhes" data-cor={selecionado === "maicon" ? "nucleo" : noAtual.cor} aria-live="polite" aria-label="Detalhes da conexão">
          <header>
            <span className="ma-cerebro-grupo">{selecionado === "maicon" ? "Núcleo" : NOME_GRUPO[noAtual.cor]}</span>
            <h3>{noAtual.nome}</h3>
            <p className="ma-cerebro-estado">{info.estado}</p>
          </header>
          <p className="ma-cerebro-descricao">{info.descricao}</p>
          {perfil && <details className="ma-cerebro-ferramentas">
            <summary><span>Ferramentas de consulta</span><span className="ma-cerebro-contagem">{perfil.ferramentas.length}</span></summary>
            <p>A disponibilidade de cada ferramenta depende das permissões da conta.</p>
            <div>{perfil.ferramentas.map(ferramenta => <code key={ferramenta}>{ferramenta.replaceAll("_", " ")}</code>)}</div>
          </details>}
          {info.registros && <section className="ma-cerebro-registros">
            <h4><span>{perfil || selecionado === "maicon" ? "Execuções recentes" : "Registros"}</span><span className="ma-cerebro-contagem">{info.registros.length}</span></h4>
            {info.registros.length ? <ul>{info.registros.map((item, i) => <li key={i}><strong>{item.titulo}</strong><p>{item.texto}</p></li>)}</ul>
              : <p className="ma-cerebro-vazio">Sem registros para exibir.</p>}
          </section>}
        </aside>
      </div>}
  </dialog>;
}
