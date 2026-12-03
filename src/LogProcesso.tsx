import { useEffect, useId, useRef, useState } from "react";
import { explicarLog, LogCard, type LogPainel } from "./PainelTi";
import type { LogPdf } from "./PdfHistorico";
import { camposDoResultado, filtrarResultado, usuariosDoResultado } from "./filtrosResultado";
import { acoesDoEvento, rotuloCampo } from "./relatorio";
import type { EventoLog } from "./types";

const dataBrasil = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" });
const dataDoEvento = (evento: EventoLog) => Date.parse(evento.data || evento.dataInicioTransacao || evento.dataTerminoTransacao);
const isoDoPeriodo = (dia = "") => /^\d{2}\/\d{2}\/\d{4}$/.test(dia) ? dia.split("/").reverse().join("-") : "";
export const referenciaEventoLog = (evento: EventoLog) => encodeURIComponent(JSON.stringify([evento.numeroProcesso, evento.tabela, evento.id]));

export function recortarHistorico(log: LogPdf, {campo, usuario, inicio, fim}: {campo: string; usuario: string; inicio: string; fim: string}): LogPdf {
  const [de, ate] = log.periodo.split(" a ");
  const primeiroDia = [isoDoPeriodo(de), inicio].sort().at(-1) ?? "";
  const ultimoDia = [isoDoPeriodo(ate), fim].filter(Boolean).sort()[0] ?? "";
  const eventos = filtrarResultado(log.eventos, "", { campo, usuario, tipo: 0 }).flatMap((evento) => {
    if (inicio || fim) {
      const data = dataDoEvento(evento);
      if (!Number.isFinite(data)) return [];
      const dia = dataBrasil.format(data);
      if ((primeiroDia && dia < primeiroDia) || (ultimoDia && dia > ultimoDia)) return [];
    }
    return [campo ? { ...evento, campos: evento.campos.filter((item) => item.nome === campo) } : evento];
  });
  const br = (dia: string) => dia.split("-").reverse().join("/");
  return { ...log, eventos, campo: campo || undefined, periodo: inicio || fim ? `${br(primeiroDia) || de || "—"} a ${br(ultimoDia) || ate || "—"}` : log.periodo };
}

export function compararHistorico(eventos: EventoLog[]) {
  const linhas = new Map<string, {processo: string; campo: string; antes: string; depois: string; total: number; evento: string}>();
  const ordenados = [...eventos].filter((evento) => Number.isFinite(dataDoEvento(evento)))
    .sort((a, b) => dataDoEvento(a) - dataDoEvento(b) || a.indice - b.indice);
  for (const evento of ordenados) {
    if (!evento.numeroProcesso || !/^mov_logistica_(?:house|master)$/i.test(evento.tabela)) continue;
    for (const acao of acoesDoEvento(evento)) {
      if (/^(?:IdLogistica_(?:House|Master)|IdProjeto_Atividade|Numero_Processo|Data_Alteracao)$/i.test(acao.nome)) continue;
      const chave = JSON.stringify([evento.numeroProcesso, evento.tabela, acao.nome]);
      const linha = linhas.get(chave);
      const valorAnterior = evento.tipo === 3 && evento.campos.find((campo) => campo.nome === acao.nome)?.valorAnterior === undefined
        ? "Não registrado" : acao.antes;
      linhas.set(chave, { processo: evento.numeroProcesso, campo: rotuloCampo(acao.nome), antes: linha?.antes ?? valorAnterior,
        depois: acao.depois, total: (linha?.total ?? 0) + 1, evento: referenciaEventoLog(evento) });
    }
  }
  return [...linhas].map(([chave, linha]) => ({ chave, ...linha }));
}

export function agruparTransacoes(eventos: EventoLog[]) {
  const grupos = new Map<string | symbol, EventoLog[]>();
  for (const evento of eventos) {
    const chave = evento.transacao ? JSON.stringify([evento.transacao, evento.numeroProcesso, evento.tabela, evento.tipo]) : Symbol();
    const grupo = grupos.get(chave) ?? [];
    grupo.push(evento);
    grupos.set(chave, grupo);
  }
  return [...grupos.values()];
}

export type AlertaCampoLog = { processo: string; campo: string; rotulo: string; quando: string; id: string; anterior?: string; atual?: string };

const iconesLog = {
  filtros: "M4 6h16M4 12h16M4 18h16M8 4v4m8 2v4m-6 2v4",
  seta: "m6 9 6 6 6-6",
  comparar: "M4 8h15m-4-4 4 4-4 4m5 4H5m4-4-4 4 4 4",
  historico: "M4 11a8 8 0 1 1 2 6m-2-2v-4H2m10-4v5l3 2",
  alerta: "M18 8a6 6 0 0 0-12 0c0 6-2 6-2 8h16c0-2-2-2-2-8m-8 11a2 2 0 0 0 4 0",
  imprimir: "M6 9V3h12v6M6 18H4a1 1 0 0 1-1-1v-6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v6a1 1 0 0 1-1 1h-2M6 14h12v7H6zM17 12h1",
};

function IconeLog({ nome }: { nome: keyof typeof iconesLog }) {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={iconesLog[nome]} /></svg>;
}

export function ResumoLogTexto({ log }: { log: LogPainel }) {
  const { paragrafos, texto } = explicarLog(log);
  return <div data-resumo-log={texto}>{paragrafos.map((paragrafo, indice) => (
    <p key={indice}>{paragrafo.map((trecho, posicao) => typeof trecho === "string" ? trecho : (
      <mark className="chat-log-pessoa" key={posicao}>{trecho.pessoa}</mark>
    ))}</p>
  ))}</div>;
}

export function LogProcesso({ log, montarCartao, onImprimir, api, permiteAlertas, onAlertas, comparar, configurar, ocultarLinha }: {
  log: LogPdf;
  montarCartao: (log: LogPdf) => LogPainel;
  onImprimir?: (log: LogPdf) => void;
  api: string;
  permiteAlertas: boolean;
  onAlertas: () => void;
  comparar: boolean;
  configurar: boolean;
  ocultarLinha: boolean;
}) {
  const id = useId();
  const [usuario, setUsuario] = useState("");
  const [campo, setCampo] = useState(log.campo ?? "");
  const [inicio, setInicio] = useState("");
  const [fim, setFim] = useState("");
  const [comparacao, setComparacao] = useState(comparar);
  const [alertas, setAlertas] = useState(configurar);
  const [mostrarLinha, setMostrarLinha] = useState(!ocultarLinha);
  const [alvo, setAlvo] = useState<{ evento: string; vez: number }>();
  const linhaRef = useRef<HTMLDivElement>(null);
  const campos = camposDoResultado(log.eventos);
  const usuarios = usuariosDoResultado(log.eventos);
  const processo = log.titulo.match(/\b[A-Z]{1,4}\d{2,6}-\d{2}(?: teste\b)?/g);
  const numero = processo?.length === 1 && !processo[0].endsWith(" teste") ? processo[0] : "";
  const filtrado = recortarHistorico(log, { usuario, campo, inicio, fim });
  const compararCampos = comparacao ? compararHistorico(filtrado.eventos) : [];
  const card = mostrarLinha ? montarCartao(filtrado) : null;
  const [inicioLog, fimLog] = log.periodo.split(" a ").map(isoDoPeriodo);
  const selecaoInvalida = Boolean((inicio && fim && inicio > fim) || (inicio && fimLog && inicio > fimLog) || (fim && inicioLog && fim < inicioLog));
  const filtrosAtivos = Number(Boolean(campo)) + Number(Boolean(usuario)) + Number(Boolean(inicio || fim));
  const painelAlertas = alertas && permiteAlertas && numero ? <CamposAcompanhados api={api} processo={numero} onSalvar={onAlertas} /> : null;

  useEffect(() => {
    if (!alvo) return;
    const elemento = [...(linhaRef.current?.querySelectorAll<HTMLElement>("[data-eventos-log]") ?? [])]
      .find((item) => item.dataset.eventosLog?.split(" ").includes(alvo.evento));
    elemento?.focus({ preventScroll: true });
    elemento?.scrollIntoView({ block: "nearest" });
  }, [alvo]);

  function verAlteracao(evento: string) {
    setMostrarLinha(true);
    setAlvo((atual) => ({ evento, vez: (atual?.vez ?? 0) + 1 }));
  }

  return <section className="chat-log-acoes" aria-label="Opções do histórico">
    {ocultarLinha && !selecaoInvalida && <ResumoLogTexto log={montarCartao(filtrado)} />}
    {configurar && painelAlertas}
    <details className="chat-log-painel-filtros" open={comparar || undefined}>
      <summary className="chat-log-titulo-filtros">
        <span className="chat-log-icone"><IconeLog nome="filtros" /></span>
        <span>Filtros e ações do log</span>
        {filtrosAtivos > 0 && <span className="chat-log-filtro-count">{filtrosAtivos} {filtrosAtivos === 1 ? "ativo" : "ativos"}</span>}
        <span className="chat-log-chevron"><IconeLog nome="seta" /></span>
      </summary>
      <div className="chat-log-painel-corpo">
      <div className="chat-log-filtros">
        <label>Campo<select value={campo} onChange={(e) => setCampo(e.target.value)}>
          {!log.campo && <option value="">Todos</option>}
          {log.campo && !campos.some((item) => item.nome === log.campo) && <option value={log.campo}>{rotuloCampo(log.campo)}</option>}
          {campos.map((item) => <option key={item.nome} value={item.nome}>{item.rotulo}</option>)}
        </select></label>
        <label>Alterado por<select value={usuario} onChange={(e) => setUsuario(e.target.value)}>
          <option value="">Todos</option>{usuarios.map((nome) => <option key={nome}>{nome}</option>)}
        </select></label>
        <label>Data inicial<input type="date" min={inicioLog || undefined} max={fimLog || undefined} value={inicio} onChange={(e) => setInicio(e.target.value)} /></label>
        <label>Data final<input type="date" min={inicioLog || undefined} max={fimLog || undefined} value={fim} onChange={(e) => setFim(e.target.value)} /></label>
      </div>
      {selecaoInvalida && <p role="alert">Informe datas em ordem dentro do período consultado.</p>}
      {log.limitado && <p>O resultado pode estar parcial. Consulte um período menor para comparar com mais precisão.</p>}
      <div className="chat-log-botoes">
        <button type="button" className="chat-log-botao" aria-pressed={comparacao} onClick={() => setComparacao(!comparacao)}><IconeLog nome="comparar" />Comparar alterações</button>
        {ocultarLinha && <button type="button" className="chat-log-botao" aria-controls={id} onClick={() => setMostrarLinha(!mostrarLinha)}><IconeLog nome="historico" />{mostrarLinha ? "Ocultar linha do tempo" : "Ver alterações"}</button>}
        {permiteAlertas && numero && <button type="button" className="chat-log-botao" aria-expanded={alertas} onClick={() => setAlertas(!alertas)}><IconeLog nome="alerta" />Acompanhar campos</button>}
      </div>
      </div>
    </details>
    {!configurar && painelAlertas}
    {comparacao && !selecaoInvalida && <div className="chat-log-comparacao">
      <p>Primeiro e último valor registrados no recorte{usuario ? ` nas alterações de ${usuario}` : ""}.</p>
      {compararCampos.length ? <table>
        <thead><tr><th>Campo</th><th>Antes</th><th>Depois</th><th>Histórico</th></tr></thead>
        <tbody>{compararCampos.map((linha) => <tr key={linha.chave}>
          <th scope="row">{linha.campo}{!numero && <small>{linha.processo}</small>}</th><td>{linha.antes}</td><td>{linha.depois}</td>
          <td><button type="button" className="chat-ver-consulta" onClick={() => verAlteracao(linha.evento)}>Ver alteração</button>
            {linha.total > 1 && <small>{linha.total} mudanças</small>}</td>
        </tr>)}</tbody>
      </table> : <p>Nenhuma mudança comparável neste recorte.</p>}
    </div>}
    {!mostrarLinha && filtrado.eventos.length > 0 && !selecaoInvalida && <button className="chat-log-botao" type="button"
      onClick={() => verAlteracao(referenciaEventoLog(filtrado.eventos[0]))}><IconeLog nome="historico" />Ver alteração</button>}
    {card && !selecaoInvalida && <div id={id} ref={linhaRef}><LogCard log={card} /></div>}
    {onImprimir && filtrado.eventos.length > 0 && !selecaoInvalida && <button className="chat-log-botao" type="button" onClick={() => onImprimir(filtrado)}><IconeLog nome="imprimir" />Imprimir histórico</button>}
  </section>;
}

function CamposAcompanhados({ api, processo, onSalvar }: { api: string; processo: string; onSalvar: () => void }) {
  const titulo = useId();
  const [opcoes, setOpcoes] = useState<{nome: string; rotulo: string}[]>([]);
  const [selecionados, setSelecionados] = useState<string[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [mensagem, setMensagem] = useState("");

  useEffect(() => {
    const controle = new AbortController();
    void fetch(`${api}/api/log/alertas?processo=${encodeURIComponent(processo)}`, { signal: controle.signal }).then(async (resp) => {
      const dados = await resp.json();
      if (!resp.ok) throw new Error(dados.erro);
      setOpcoes(dados.opcoes);
      setSelecionados(dados.campos);
    }).catch((erro) => { if (!controle.signal.aborted) setMensagem(erro.message || "Não foi possível carregar os campos."); })
      .finally(() => { if (!controle.signal.aborted) setCarregando(false); });
    return () => controle.abort();
  }, [api, processo]);

  async function salvar() {
    setCarregando(true);
    setMensagem("");
    try {
      const resp = await fetch(`${api}/api/log/alertas`, { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ processo, campos: selecionados }) });
      const dados = await resp.json();
      if (!resp.ok) throw new Error(dados.erro);
      setMensagem(selecionados.length ? "Acompanhamento salvo. As mudanças aparecem nos avisos do Log." : "Avisos desativados para este processo.");
      onSalvar();
    } catch (erro) {
      setMensagem(erro instanceof Error && erro.message || "Não foi possível salvar o acompanhamento.");
    } finally {
      setCarregando(false);
    }
  }

  return <section className="chat-log-monitoramento" aria-labelledby={titulo} aria-busy={carregando}>
    <header className="chat-log-monitoramento-topo">
      <span className="chat-log-icone"><IconeLog nome="alerta" /></span>
      <h3 id={titulo}>Acompanhar campos</h3>
      <span className="chat-log-processo">{processo}</span>
    </header>
    {opcoes.length > 0 && (
      <fieldset className="chat-log-campos-alerta" aria-label="Campos para receber avisos" disabled={carregando}>
        {opcoes.map(({ nome, rotulo }) => <label key={nome}>
          <input type="checkbox" checked={selecionados.includes(nome)}
            onChange={(e) => setSelecionados((atuais) => e.target.checked ? [...atuais, nome] : atuais.filter((item) => item !== nome))} />
          <span>{rotulo}</span>
        </label>)}
      </fieldset>
    )}
    <footer className="chat-log-monitoramento-rodape">
      <span role="status">{carregando ? "Carregando…" : mensagem || `${selecionados.length} ${selecionados.length === 1 ? "campo selecionado" : "campos selecionados"}`}</span>
      {opcoes.length > 0 && <button className="chat-log-botao chat-log-botao-primario" type="button" disabled={carregando}
        onClick={() => void salvar()}>Salvar alertas</button>}
    </footer>
  </section>;
}
