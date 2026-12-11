import { useState } from "react";
import { formatarValorNovo } from "./legendas";

type Item = { nome: string; valor: number };
type Painel = {
  titulo: string;
  sub: string;
  banco: string;
  transacoes: number;
  usuarios: number;
  amostra: number;
  chips: { valor: number; rotulo: string }[];
  rankings: { titulo: string; itens: Item[] }[];
};

function milhar(valor: number) {
  return valor.toLocaleString("pt-BR");
}

function numero(texto: string) {
  return Number(texto.replace(/\./g, "")) || 0;
}

export function painelDoTexto(texto: string): Painel | null {
  const limpo = texto.trim();
  const bloco = limpo.match(/```painel\s*([\s\S]*?)```/i);
  if (bloco) {
    try {
      const dados = JSON.parse(bloco[1]) as Painel;
      if (dados?.titulo && dados.banco) return dados;
    } catch {
      return null;
    }
  }
  if (!/^##\s+Painel do TI/m.test(limpo)) return null;
  const banco = limpo.match(/\*\*Banco:\*\*\s*(.+)/)?.[1]?.trim();
  const transacoes = limpo.match(/\*\*Transações de log:\*\*\s*([\d.]+)/);
  const usuarios = limpo.match(/\*\*Usuários que gravaram log:\*\*\s*([\d.]+)/);
  const tipos = limpo.match(/(\d[\d.]*)\s+inclusões,\s*(\d[\d.]*)\s+exclusões,\s*(\d[\d.]*)\s+atualizações/i);
  if (!banco || !transacoes || !usuarios) return null;
  const rankings: Painel["rankings"] = [];
  for (const parte of limpo.split(/^###\s+/m).slice(1)) {
    const [titulo, ...resto] = parte.split("\n");
    const itens = resto
      .map((linha) => linha.match(/^[-*]\s+(.+?)\s+·\s+([\d.]+)\s*$/))
      .filter((item): item is RegExpMatchArray => Boolean(item))
      .map((item) => ({ nome: item[1].trim(), valor: numero(item[2]) }));
    if (titulo.trim() && itens.length) rankings.push({ titulo: titulo.trim(), itens });
  }
  const horas = limpo.match(/últimas\s+(\d+)\s+horas/i)?.[1] ?? "24";
  return {
    titulo: `Painel do TI — últimas ${horas} horas`,
    sub: "Atividade de gravação no banco de dados",
    banco,
    transacoes: numero(transacoes[1]),
    usuarios: numero(usuarios[1]),
    amostra: 0,
    chips: tipos
      ? [
          { valor: numero(tipos[1]), rotulo: "inclusões" },
          { valor: numero(tipos[2]), rotulo: "exclusões" },
          { valor: numero(tipos[3]), rotulo: "atualizações" },
        ]
      : [],
    rankings,
  };
}

function Ranking({ titulo, itens }: { titulo: string; itens: Item[] }) {
  const maior = Math.max(1, ...itens.map((item) => item.valor));
  return (
    <>
      <h2>{titulo}</h2>
      <ol className="painel-rank">
        {itens.map((item, indice) => (
          <li key={`${item.nome}-${item.valor}`} style={{ ["--w" as string]: `${Math.max(8, Math.round((item.valor / maior) * 100))}%` }}>
            <span className="pos">{indice + 1}</span>
            <span className="name">{item.nome}</span>
            <span className="val">{milhar(item.valor)}</span>
          </li>
        ))}
      </ol>
    </>
  );
}

export type MudancaLog = { campo: string; de: string; para: string };

export type EventoLog = {
  eventos?: string[];
  hora: string;
  dia?: string;
  tabela: string;
  tipo: "add" | "upd" | "del" | string;
  rotulo: string;
  quem: string;
  windows?: string;
  computador?: string;
  detalhe?: string;
  processo?: string;
  mudancas?: MudancaLog[];
};

function tomDoNome(nome: string) {
  let valor = 0;
  for (const letra of nome) valor = (valor * 33 + letra.charCodeAt(0)) % 360;
  return valor;
}

function textoDoCampo(nome: string, valor: string) {
  const bruto = valor.replace(/&#(?:x0*[ad]|0*1[03]);/gi, (codigo) => /(?:d|13);$/i.test(codigo) ? "\r" : "\n")
    .replace(/\r\n?/g, "\n").trim();
  if (!bruto || bruto === "vazio") return "";
  const texto = formatarValorNovo(nome.replace(/ /g, "_"), bruto);
  return !texto || texto === "vazio" ? "" : texto;
}

function codigoInterno(nome: string) {
  const campo = nome.replace(/\s+/g, "_");
  return /^Id(_|$)/i.test(campo) || /(^|_)Id[A-Z_]/.test(campo);
}

function iniciais(nome: string) {
  const partes = nome.split(/[.\s_]+/).filter((parte) => parte.length > 1);
  const a = (partes[0]?.[0] ?? nome[0] ?? "?").toUpperCase();
  const b = (partes[1]?.[0] ?? "").toUpperCase();
  return `${a}${b}`;
}

export type LogPainel = { titulo: string; sub: string; itens: EventoLog[]; total?: number; aviso?: string };

const camposDoResumo: Record<string, string> = {
  cliente: "Cliente",
  importador: "Importador",
  vendedor: "Vendedor responsável",
  consignee: "Destinatário",
  "instrucoes cliente": "Instruções do cliente",
  "instrucoes operacional cliente": "Instruções operacionais do cliente",
};
const listaDeCampos = new Intl.ListFormat("pt-BR", { style: "long", type: "conjunction" });

type TrechoLog = string | { pessoa: string };

function paragrafosDoLog(log: LogPainel): TrechoLog[][] {
  const processos = [...new Set(log.itens.flatMap((item) => item.processo ? [item.processo] : []))];
  if (!processos.length) processos.push(...new Set(log.titulo.match(/\b[A-Z]{1,4}\d{2,6}-\d{2}(?: teste\b)?/g) ?? []));
  const assunto = processos.length ? `${processos.length === 1 ? "do processo" : "dos processos"} ${listaDeCampos.format(processos)}` :
    /^log de /i.test(log.titulo) ? log.titulo.replace(/^log /i, "") : "consultado";
  const periodo = log.sub ? ` no período consultado (${log.sub})` : "";
  if (!log.itens.length) return [[`Não houve alterações no histórico ${assunto}${periodo}.`]];

  const total = log.total ?? log.itens.length;
  const inicio = `O histórico ${assunto} registra ${total} ${total === 1 ? "alteração" : "alterações"}${periodo}.`;
  const detalhes = log.itens.map((item) => {
    const quem = item.quem?.trim();
    const quando = [item.dia && `Em ${item.dia}`, /^\d{2}:\d{2}$/.test(item.hora) && `às ${item.hora}`].filter(Boolean).join(", ");
    const operacao = item.tipo === "add" ? "incluiu" : item.tipo === "del" ? "excluiu" : "atualizou";
    const registro = processos.length > 1 && item.processo ? `o processo ${item.processo}` : "o registro";
    const acao = `${registro} foi ${operacao === "incluiu" ? "incluído" : operacao === "excluiu" ? "excluído" : "atualizado"}`;
    const frase: TrechoLog[] = quem
      ? [quando ? `${quando}, ` : "", { pessoa: quem }, ` ${operacao} ${registro}.`]
      : [quando ? `${quando}, ${acao}.` : `${acao.charAt(0).toUpperCase()}${acao.slice(1)}.`];

    const campos = (item.mudancas ?? []).flatMap(({ campo, de, para }) => {
      const chave = campo.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
      if (codigoInterno(campo) || /^(?:numero do processo|processo|data (?:da|de) alteracao)$/.test(chave)) return [];
      const antes = textoDoCampo(campo, de);
      const depois = textoDoCampo(campo, para);
      if (antes === depois) return [];
      const label = camposDoResumo[chave] ?? campo;
      const pessoa = /^(?:vendedor(?: responsavel)?|responsavel(?: original)?|analista|operador)$/.test(chave);
      return [{ label, antes, depois, pessoa, curto: !/instru|destinatario|consignee|observa/.test(chave) &&
        antes.length <= 95 && depois.length <= 95 && !/\n/.test(antes + depois) }];
    });
    const iguais = new Map<string, { labels: string[]; antes: string; depois: string; pessoa: boolean }>();
    for (const { label, antes, depois, pessoa } of campos.filter((campo) => campo.curto).slice(0, 5)) {
      const chave = JSON.stringify([antes, depois, pessoa]);
      const grupo = iguais.get(chave) ?? { labels: [], antes, depois, pessoa };
      grupo.labels.push(`“${label}”`);
      iguais.set(chave, grupo);
    }
    const mudancas = [...iguais.values()].map<TrechoLog[]>(({ labels, antes, depois, pessoa }) => {
      const campos = listaDeCampos.format(labels);
      const plural = labels.length > 1;
      const valor = (texto: string): TrechoLog => pessoa && /\p{L}/u.test(texto) && !/^(?:sem|n[aã]o|vazio|indefinid[oa])\b/i.test(texto)
        ? { pessoa: texto } : texto;
      if (!antes) return [`${campos} ${plural ? "passaram" : "passou"} a constar como “`, valor(depois), "”."];
      if (!depois) return [`${campos} ${plural ? "deixaram" : "deixou"} de constar no registro.`];
      return [`${campos} ${plural ? "mudaram" : "mudou"} de “`, valor(antes), "” para “", valor(depois), "”."];
    });
    const textos = campos.filter((campo) => !campo.curto);
    const grupos = [
      { campos: textos.filter((campo) => campo.depois && campo.antes), acao: "atualizado" },
      { campos: textos.filter((campo) => campo.depois && !campo.antes), acao: "preenchido" },
      { campos: textos.filter((campo) => !campo.depois), acao: "limpo" },
    ];
    for (const { campos, acao } of grupos) {
      if (!campos.length) continue;
      const plural = campos.length > 1;
      const nomes = listaDeCampos.format(campos.slice(0, 4).map(({ label }) => `“${label}”`));
      mudancas.push([`${plural ? "Os campos" : "O campo"} ${nomes} ${plural ? `foram ${acao}s` : `foi ${acao}`}.`]);
    }
    return { trechos: [...frase, ...mudancas.flatMap((mudanca) => [" ", ...mudanca])], relevante: mudancas.length > 0 || item.tipo !== "upd" };
  });
  const relevantes = detalhes.filter((item) => item.relevante);
  return [[inicio], ...(relevantes.length ? relevantes : detalhes).slice(0, 3).map((item) => item.trechos)];
}

export function explicarLog(log: LogPainel) {
  const paragrafos = paragrafosDoLog(log);
  const texto = paragrafos.map((paragrafo) => paragrafo.map((trecho) => typeof trecho === "string" ? trecho : trecho.pessoa).join("")).join("\n\n");
  return { paragrafos, texto };
}

export function logDoTexto(texto: string): LogPainel | null {
  const bloco = texto.trim().match(/```log\s*([\s\S]*?)```/i);
  if (bloco) {
    try {
      const dados = JSON.parse(bloco[1]) as LogPainel;
      if (dados?.titulo && Array.isArray(dados.itens)) return dados;
    } catch {
      return null;
    }
  }
  if (!/^Log recente\b/m.test(texto)) return null;
  const itens: EventoLog[] = [];
  for (const linha of texto.split("\n")) {
    const achado = linha.match(/^[-*]\s+(\d{2}\/\d{2}\/\d{4})\s+(\d{2}:\d{2})\s+·\s+(inclusão|exclusão|atualização|operação)\s+·\s+([^·]+?)(?:\s+·\s+(.*))?$/i);
    if (!achado) continue;
    const rotulo = achado[3].toLowerCase();
    itens.push({
      dia: achado[1],
      hora: achado[2],
      rotulo,
      tipo: rotulo.startsWith("exc") ? "del" : rotulo.startsWith("atu") ? "upd" : "add",
      tabela: achado[4].trim(),
      quem: (achado[5] ?? "").split("·")[0]?.trim() ?? "",
      windows: (achado[5] ?? "").split("·")[1]?.trim() ?? "",
      computador: (achado[5] ?? "").split("·").slice(2).join("·").trim(),
    });
  }
  if (!itens.length) return null;
  const sub = texto.match(/^Log recente\s*\(([^)]+)\)/m)?.[1] ?? "Últimas 24 horas";
  return { titulo: "Log recente", sub: `${sub} · ${itens[0].dia ?? ""}`.replace(/\s+·\s*$/, ""), itens };
}

const LIMITE_MUDANCAS = 4;

function rotuloDoDia(dia: string) {
  const [d, m, a] = dia.split("/").map(Number);
  const data = new Date(a, (m || 1) - 1, d || 1);
  if (Number.isNaN(data.getTime())) return dia;
  const semana = data.toLocaleDateString("pt-BR", { weekday: "long" });
  return `${semana.charAt(0).toUpperCase()}${semana.slice(1)}, ${dia.slice(0, 5)}`;
}

function ItemLog({ item, referencia }: { item: EventoLog; referencia: string }) {
  const [todas, setTodas] = useState(false);
  const mudancas = (item.mudancas ?? [])
    .map((mudanca) => ({ ...mudanca, de: textoDoCampo(mudanca.campo, mudanca.de), para: textoDoCampo(mudanca.campo, mudanca.para) }))
    .filter((mudanca) => !codigoInterno(mudanca.campo))
    .filter((mudanca) => {
      if (!mudanca.de && !mudanca.para) return false;
      if (/^n[uú]mero do processo|^processo$/i.test(mudanca.campo) && referencia && (mudanca.para === referencia || mudanca.de === referencia)) return false;
      return true;
    });
  const tabela = item.tabela.replace(/^(mov|cad|sys)_/i, "").replaceAll("_", " ").replace(/\bLogistica\b/g, "Logística");
  const processo = !referencia && item.processo ? item.processo : "";
  const visiveis = todas ? mudancas : mudancas.slice(0, LIMITE_MUDANCAS);
  const ocultas = mudancas.length - visiveis.length;
  return (
    <li className="hl-item" data-tipo={item.tipo} tabIndex={item.eventos ? -1 : undefined} data-eventos-log={item.eventos?.join(" ")}>
      <time title={item.dia}>{item.hora}</time>
      <span className="hl-trilho" />
      <div className="hl-card">
        <div className="hl-quem">
          <span className="hl-avatar" style={{ ["--h" as string]: tomDoNome(item.quem || item.tabela) }}>{iniciais(item.quem || item.tabela)}</span>
          <span className="hl-identidade">
            <span className="hl-autor">{item.quem || "Usuário"}</span>
            <span className="hl-onde">
              {tabela && <span className="hl-tabela">{tabela}</span>}
              {processo && <span className="hl-processo">{processo}</span>}
              {item.computador && <span className="hl-computador" title="Computador">{item.computador}</span>}
            </span>
          </span>
          <span className="hl-tipo">{item.rotulo}</span>
        </div>
        {mudancas.length ? (
          <ul className="hl-mudancas">
            {visiveis.map((mudanca, posicao) => (
              <li key={`${mudanca.campo}-${posicao}`}>
                <span className="hl-campo">{mudanca.campo}</span>
                <span className="hl-valores">
                  {item.tipo === "add" ? (
                    <span className="hl-depois">{mudanca.para || "sem valor"}</span>
                  ) : item.tipo === "del" ? (
                    <span className="hl-antes">{mudanca.de}</span>
                  ) : (
                    <>
                      <span className={mudanca.de ? "hl-antes" : "hl-antes hl-vazio"}>{mudanca.de || "sem valor"}</span>
                      <svg className="hl-seta" viewBox="0 0 16 16" aria-label="para"><path d="M3 8h9.5M9 4.5 12.5 8 9 11.5" /></svg>
                      <span className={mudanca.para ? "hl-depois" : "hl-depois hl-vazio"}>{mudanca.para || "sem valor"}</span>
                    </>
                  )}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
        {mudancas.length > LIMITE_MUDANCAS && (
          <button type="button" className="hl-mais" aria-expanded={todas} onClick={() => setTodas((atual) => !atual)}>
            {todas ? "Mostrar menos" : ocultas === 1 ? "Ver mais 1 campo" : `Ver mais ${ocultas} campos`}
          </button>
        )}
      </div>
    </li>
  );
}

export function LogCard({ log }: { log: LogPainel }) {
  const processos = [...new Set(log.itens.map((item) => item.processo).filter(Boolean))];
  const total = log.total ?? log.itens.length;
  const variosDias = new Set(log.itens.map((item) => item.dia).filter(Boolean)).size > 1;
  const ref =
    processos.length === 1
      ? processos[0]
      : processos.length === 0
        ? (log.titulo.match(/\b[A-Z]{1,4}\d{2,6}-\d{2}\b/)?.[0] ?? "")
        : "";
  const titulo = ref && log.titulo.includes(ref) ? log.titulo.replace(ref, "").replace(/[·-]\s*$/, "").trim() : log.titulo;
  return (
    <article className="hl-root">
      <div className="hl-painel">
        <header className="hl-topo">
          <div>
            <div className="hl-titulo">
              <h2>
                <span>{titulo || "Log"}</span>
                {ref ? <span className="hl-ref">{ref}</span> : null}
              </h2>
              <ul className="hl-legenda" aria-label="Legenda das cores">
                <li data-tipo="add">Inclusão</li>
                <li data-tipo="upd">Atualização</li>
                <li data-tipo="del">Exclusão</li>
              </ul>
            </div>
            {log.sub && <p className="hl-periodo">{log.sub}</p>}
          </div>
          <span className="hl-contagem">{total} {total === 1 ? "alteração" : "alterações"}</span>
        </header>
        {log.itens.length ? (
          <ol className="hl-lista">
            {log.itens.flatMap((item, indice) => {
              const novoDia = variosDias && item.dia && item.dia !== log.itens[indice - 1]?.dia;
              const linha = <ItemLog key={`${item.hora}-${item.quem}-${indice}`} item={item} referencia={ref ?? ""} />;
              return novoDia ? [<li key={`dia-${item.dia}-${indice}`} className="hl-dia"><span>{rotuloDoDia(item.dia!)}</span></li>, linha] : [linha];
            })}
          </ol>
        ) : (
          <p className="hl-contagem">{log.aviso || "Nenhum evento nesse recorte."}</p>
        )}
        {log.itens.length && log.aviso ? <p className="hl-contagem hl-aviso">{log.aviso}</p> : null}
      </div>
    </article>
  );
}

export type ItemDia = {
  idAtividade?: number;
  codigo?: string;
  atividade: string;
  processo: string;
  cliente: string;
  quando: string;
  rel: string;
  motivo: string;
};

export type DiaPainel = {
  titulo: string;
  nome: string;
  sub: string;
  chips: { id: string; rotulo: string; valor: number }[];
  grupos: { id: string; titulo: string; itens: ItemDia[]; ocultos: number }[];
  vazio: string;
};

export function diaDoTexto(texto: string): DiaPainel | null {
  const bloco = texto.trim().match(/```dia\s*([\s\S]*?)```/i);
  if (!bloco) return null;
  try {
    const dados = JSON.parse(bloco[1]) as DiaPainel;
    if (dados?.titulo === "Meu dia" && Array.isArray(dados.chips) && Array.isArray(dados.grupos)) return dados;
  } catch {
    return null;
  }
  return null;
}

export { DiaCard } from "./DiaResumo";

export function PainelTiCard({ painel }: { painel: Painel }) {
  return (
    <article className="painel-ti">
      <h1>{painel.titulo}</h1>
      <p className="sub">{painel.sub}</p>
      <div className="grid">
        <div className="stat wide">
          <small>Banco</small>
          <strong className="db">{painel.banco}</strong>
        </div>
        <div className="stat">
          <small>Transações de log</small>
          <strong>{milhar(painel.transacoes)}</strong>
        </div>
        <div className="stat">
          <small>Usuários que gravaram log</small>
          <strong>{milhar(painel.usuarios)}</strong>
        </div>
      </div>
      {painel.chips.length ? (
        <>
          <h2>{painel.amostra > 0 ? `Nas ${painel.amostra} transações mais recentes` : "No período inteiro"}</h2>
          <div className="chips">
            {painel.chips.map((chip) => (
              <span key={chip.rotulo} className="chip">
                <b>{milhar(chip.valor)}</b>
                {chip.rotulo}
              </span>
            ))}
          </div>
        </>
      ) : null}
      {painel.rankings.map((grupo) => (
        <Ranking key={grupo.titulo} titulo={grupo.titulo} itens={grupo.itens} />
      ))}
    </article>
  );
}
