import { useEffect, useId, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { SymbolLoader } from "./Loader";
import { FilaAtividades } from "./FilaAtividades";

type Mudanca = { tipo: "inserido" | "atualizado"; rotulo: string; quando: string; texto: string };
type Item = { titulo: string; detalhe: string; texto?: string; quando?: string; marca?: string; processo?: string; pergunta?: string; partes?: { texto: string; tom: string }[]; mudancas?: Mudanca[] };
type Bloco = { titulo: string; itens: Item[]; vazio: string; pergunta?: string };
type Ranking = { titulo: string; detalhe: string; vazio: string; itens: { nome: string; qtd: number }[] };
type Encarte = {
  nome: string;
  nivel: string;
  classificacao: string;
  pagamento: string;
  pagamentoTexto: string;
  detalhe: string;
  pergunta: string;
};
type Resumo = {
  rotulo: string;
  frase: string;
  kpis: { rotulo: string; valor: string; detalhe: string; atencao?: boolean; tom?: string }[];
  principal: Bloco;
  aviso?: Bloco | null;
  secundarios: Bloco[];
  ranking?: Ranking | null;
  relacionamento?: Encarte[] | null;
  favoritos?: Bloco | null;
  placar?: { visao: string; boas: number; ruins: number }[] | null;
};

type Kpi = Resumo["kpis"][number];

const GRUPOS_KPI = [
  { id: "movimento", titulo: "Movimento", rotulos: ["Abertos", "Novos no mês", "Movimentados no mês"] },
  { id: "atencao", titulo: "Precisa de atenção", rotulos: ["Sem proposta", "Atividades atrasadas", "Parados", "Prazos em 7 dias"] },
  { id: "resultado", titulo: "Resultado", rotulos: ["Comissão do mês"] },
];

const ICONE_PASTA = "M3 17V6a2 2 0 0 1 2-2h4l2 3h7a2 2 0 0 1 2 2v2M3 17l2-5a2 2 0 0 1 2-1h13a2 2 0 0 1 2 2l-2 5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-3Z";
const ICONE_RELOGIO = "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9-5v5l3 2";
const ICONE_CALENDARIO = "M3 10h18M8 3v4m8-4v4M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z";
const ICONE_LISTA = "M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01";

const ICONES_INICIO = new Map([
  ["Abertos", ICONE_PASTA],
  ["Novos no mês", "M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9l-6-6v6h6m-8 3v6m-3-3h6"],
  ["Movimentados no mês", "M3 8h18m-4-4 4 4-4 4m4 4H3m4-4-4 4 4 4"],
  ["Sem proposta", "M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9l-6-6v6h6M9 15h6"],
  ["Atividades atrasadas", ICONE_RELOGIO],
  ["Parados", "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-11-3v6m4-6v6"],
  ["Prazos em 7 dias", ICONE_CALENDARIO],
  ["Comissão do mês", "M12 2v20m5-15H9.5a2.5 2.5 0 0 0 0 5h5a2.5 2.5 0 0 1 0 5H7"],
  ["Alterações", "M4 7h16M4 17h16M8 4v6m8 4v6"],
  ["Inclusões", "M12 5v14M5 12h14"],
  ["Atualizações", "M20 4v5h-5M4 20v-5h5M20 9A8 8 0 0 0 6 7M4 15a8 8 0 0 0 14 2"],
  ["Exclusões", "M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"],
  ["Pagamento", "M12 16V4m-4 4 4-4 4 4M4 16v4h16v-4"],
  ["Recebimento", "M12 4v12m-4-4 4 4 4-4M4 16v4h16v-4"],
  ["Saldo", "M20 8V5H6a2 2 0 0 0 0 4h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H6a2 2 0 0 1-2-2V7m17 6h-5a1.5 1.5 0 0 0 0 3h5"],
  ["Fila do CE", ICONE_LISTA],
  ["Fila do IM", ICONE_LISTA],
  ["Sem CE liberado", "M6 10h12v10H6zM8 10V7a4 4 0 0 1 8 0v3m-4 4v2"],
  ["Na amostra", "M10 3H3v7m11-7h7v7M3 14v7h7m11-7v7h-7m-6-9h8"],
  ["Atrasadas", ICONE_RELOGIO],
  ["Para hoje", `${ICONE_CALENDARIO}M8 15l2 2 5-5`],
  ["Com você", "M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z"],
  ["Na semana", ICONE_CALENDARIO],
  ["Ofertas recentes", ICONE_LISTA],
  ["Ofertas a vencer", ICONE_CALENDARIO],
  ["Processos vinculados", ICONE_PASTA],
]);

function IconeInicio({ rotulo }: { rotulo: string }) {
  return (
    <span className="inicio-cartao-icone" aria-hidden="true">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <path d={ICONES_INICIO.get(rotulo) ?? ICONE_LISTA} />
      </svg>
    </span>
  );
}

function gruposDeKpis(kpis: Kpi[]) {
  const usados = new Set<string>();
  const grupos = GRUPOS_KPI.map((grupo) => {
    const itens = grupo.rotulos.flatMap((rotulo) => {
      const item = kpis.find((atual) => atual.rotulo === rotulo);
      if (!item) return [];
      usados.add(item.rotulo);
      return [item];
    });
    return { ...grupo, itens };
  }).filter((grupo) => grupo.itens.length);
  const resto = kpis.filter((item) => !usados.has(item.rotulo));
  if (resto.length) grupos.push({ id: "outros", titulo: "Outros", rotulos: [], itens: resto });
  return grupos.length > 1 ? grupos : null;
}

function ConteudoKpi({ item }: { item: Kpi }) {
  return (
    <>
      <IconeInicio rotulo={item.rotulo} />
      <span>{item.rotulo}</span>
      <strong>{item.valor}</strong>
      <small>{item.detalhe}</small>
    </>
  );
}

function CartaoGrupo({ grupo }: { grupo: { id: string; titulo: string; itens: Kpi[] } }) {
  return (
    <article className={`inicio-grupo ${grupo.id}`}>
      <h3>{grupo.titulo}</h3>
      <ul>
        {grupo.itens.map((item) => (
          <li key={item.rotulo} className={item.atencao ? "atencao" : ""}>
            <ConteudoKpi item={item} />
          </li>
        ))}
      </ul>
    </article>
  );
}

function quantidade(detalhe: string) {
  const achado = detalhe.trim().match(/^(\d[\d.]*)/);
  if (!achado) return null;
  const valor = Number(achado[1].replace(/\./g, ""));
  return Number.isFinite(valor) ? valor : null;
}

function Lista({ bloco, onPerguntar, limite, mostrarIcone }: { bloco: Bloco; onPerguntar: (pergunta: string) => void; limite?: number; mostrarIcone?: boolean }) {
  const [expandida, setExpandida] = useState(false);
  const listaId = useId();
  const itens = expandida || limite === undefined ? bloco.itens : bloco.itens.slice(0, limite);
  const podeExpandir = limite !== undefined && bloco.itens.length > limite;
  const valores = bloco.itens.map((item) => (item.partes?.length ? null : quantidade(item.detalhe)));
  const maior = Math.max(0, ...valores.filter((valor): valor is number => valor != null));
  return (
    <section className="inicio-bloco">
      <header>
        <h3 className={mostrarIcone ? "inicio-bloco-titulo-com-icone" : undefined}>
          {mostrarIcone && <IconeInicio rotulo={bloco.titulo} />}
          {bloco.titulo}
        </h3>
        {bloco.pergunta ? (
          <button type="button" onClick={() => onPerguntar(bloco.pergunta || "")}>
            Abrir no chat
          </button>
        ) : null}
      </header>
      {bloco.vazio ? <p className="inicio-vazio">{bloco.vazio}</p> : null}
      <ul id={listaId}>
        {itens.map((item, indice) => {
          const valor = valores[indice];
          const largura = valor != null && maior > 0 ? Math.max(6, Math.round((valor / maior) * 100)) : 0;
          return (
            <li key={`${bloco.titulo}-${item.titulo}-${item.detalhe}`} className={item.marca === "Não lido" ? "nao-lida" : ""}>
              {item.processo || item.marca ? (
                <span className="inicio-canto">
                  {item.processo ? <em className="processo">{item.processo}</em> : null}
                  {item.marca ? <em className={item.marca === "Atrasada" ? "atrasada" : item.marca === "Hoje" ? "hoje" : ""}>{item.marca}</em> : null}
                </span>
              ) : null}
              {item.pergunta ? (
                <button type="button" className="inicio-cliente" onClick={() => onPerguntar(item.pergunta || "")}>
                  {item.titulo}
                </button>
              ) : (
                <strong>{item.titulo}</strong>
              )}
              {item.partes?.length ? (
                <small className="inicio-partes">
                  {item.partes.map((parte) => (
                    <span key={parte.tom} className={`inicio-tom-${parte.tom}`}>{parte.texto}</span>
                  ))}
                </small>
              ) : item.detalhe ? <small>{item.detalhe}</small> : null}
              {item.texto ? <p>{item.texto}</p> : null}
              {largura ? (
                <span className="barra" aria-hidden="true">
                  <i style={{ "--w": `${largura}%` } as CSSProperties} />
                </span>
              ) : null}
            </li>
          );
        })}
      </ul>
      {podeExpandir && (
        <footer className="inicio-lista-rodape">
          <button type="button" aria-controls={listaId} aria-expanded={expandida} onClick={() => setExpandida((atual) => !atual)}>
            {expandida ? `Mostrar ${limite} mais recentes` : `Mostrar todas (${bloco.itens.length})`}
          </button>
        </footer>
      )}
    </section>
  );
}

function Encartes({ itens, onPerguntar }: { itens: Encarte[]; onPerguntar: (pergunta: string) => void }) {
  if (!itens.length) return null;
  return (
    <section className="inicio-encartes" aria-label="Relacionamento com o cliente">
      <header>
        <h3>Relacionamento</h3>
        <span>Ouro, prata ou bronze, e se paga em dia</span>
      </header>
      <ul>
        {itens.map((item) => (
          <li key={item.nome} className={item.nivel ? `nivel-${item.nivel}` : ""}>
            <button type="button" className="encarte" onClick={() => onPerguntar(item.pergunta)}>
              <em>{item.classificacao}</em>
              <strong>{item.nome}</strong>
              <small className={item.pagamento}>{item.pagamentoTexto}</small>
              {item.detalhe ? <span>{item.detalhe}</span> : null}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function RankingFechamentos({ ranking }: { ranking: Ranking }) {
  const [ampliado, setAmpliado] = useState(false);
  const visiveis = ampliado ? ranking.itens : ranking.itens.slice(0, 6);
  const maior = Math.max(1, ...ranking.itens.map((item) => item.qtd));
  return (
    <section className="inicio-bloco inicio-ranking" aria-label={ranking.titulo}>
      <header>
        <h3>{ranking.titulo}</h3>
        <span>{ranking.detalhe}</span>
      </header>
      {ranking.itens.length ? (
        <ol>
          {visiveis.map((item, indice) => (
            <li key={item.nome}>
              <em>{indice + 1}</em>
              <strong title={item.nome}>{item.nome}</strong>
              <i aria-hidden="true" style={{ "--w": `${(item.qtd / maior) * 100}%` } as CSSProperties} />
              <span className="inicio-ranking-total">{item.qtd.toLocaleString("pt-BR")}</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="inicio-vazio">{ranking.vazio}</p>
      )}
      {ranking.itens.length > 6 && (
        <footer>
          <button type="button" aria-expanded={ampliado} onClick={() => setAmpliado((atual) => !atual)}>
            {ampliado ? "Mostrar os 6 primeiros" : `Mostrar todos (${ranking.itens.length})`}
          </button>
        </footer>
      )}
    </section>
  );
}

type AtividadeFila = { codigo: string; atividade: string; processo: string; marca?: string; quando?: string };

function agruparFila(atividades: AtividadeFila[], ocultas: string[]) {
  const grupos: {
    chave: string;
    codigo: string;
    atividade: string;
    processos: { processo: string; chaves: string[]; marca: string; quando: string }[];
  }[] = [];
  for (const item of atividades) {
    const chaveItem = `${item.processo}|${item.codigo}|${item.atividade}`;
    if (ocultas.includes(chaveItem)) continue;
    const atividade = item.atividade || "Atividade";
    const codigo = item.codigo || "";
    const chave = `${codigo}|${atividade}`;
    let grupo = grupos.find((atual) => atual.chave === chave);
    if (!grupo) {
      grupo = { chave, codigo, atividade, processos: [] };
      grupos.push(grupo);
    }
    const processo = item.processo || "Sem processo";
    let linha = grupo.processos.find((atual) => atual.processo === processo);
    if (!linha) {
      linha = { processo, chaves: [], marca: item.marca || "", quando: item.quando || "" };
      grupo.processos.push(linha);
    }
    linha.chaves.push(chaveItem);
  }
  return grupos;
}

function FilaInicio({
  api,
  email,
  onPerguntar,
}: {
  api: string;
  email: string;
  onPerguntar: (pergunta: string) => void;
}) {
  const [atividades, setAtividades] = useState<AtividadeFila[] | null>(null);
  const [ocultas, setOcultas] = useState<string[]>([]);

  useEffect(() => {
    try {
      const salvas = JSON.parse(sessionStorage.getItem(`maicon-pendencias:${email}`) || "[]");
      setOcultas(Array.isArray(salvas) ? salvas.map(String) : []);
    } catch {
      setOcultas([]);
    }
  }, [email]);

  useEffect(() => {
    let ativo = true;
    void fetch(`${api}/api/inicio`)
      .then(async (resp) => {
        const dados = (await resp.json()) as { encontrado?: boolean; atividades?: AtividadeFila[] };
        if (ativo && resp.ok && dados.encontrado) setAtividades(Array.isArray(dados.atividades) ? dados.atividades : []);
      })
      .catch(() => {
        if (ativo) setAtividades([]);
      });
    return () => {
      ativo = false;
    };
  }, [api, email]);

  if (!atividades) return null;
  const grupos = agruparFila(atividades, ocultas);
  if (!grupos.length) return null;

  function dispensar(chaves: string[]) {
    setOcultas((atual) => {
      const proximas = [...atual];
      for (const chave of chaves) {
        if (!proximas.includes(chave)) proximas.push(chave);
      }
      sessionStorage.setItem(`maicon-pendencias:${email}`, JSON.stringify(proximas));
      return proximas;
    });
  }

  return <FilaAtividades grupos={grupos} onConsultar={onPerguntar} onDispensar={dispensar} />;
}

function MarcarProcesso({ api, onMarcado }: { api: string; onMarcado: (processo: string) => void }) {
  const [numero, setNumero] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function marcar(event: FormEvent) {
    event.preventDefault();
    const processo = numero.trim().toUpperCase();
    if (!/^[A-Z]{1,4}\d{2,6}-\d{2}$/.test(processo)) {
      setErro("Use o número do processo, como IM5223-26.");
      return;
    }
    setEnviando(true);
    setErro("");
    try {
      const resp = await fetch(`${api}/api/favoritos`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ processo }),
      });
      const texto = await resp.text();
      let dados: { erro?: string } = {};
      try {
        dados = texto ? (JSON.parse(texto) as { erro?: string }) : {};
      } catch {
        dados = {};
      }
      if (!resp.ok) {
        setErro(dados.erro || "Não marquei o processo.");
        return;
      }
      setNumero("");
      onMarcado(processo);
    } catch {
      setErro("Não marquei o processo.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form className="pa-form" onSubmit={(event) => void marcar(event)}>
      <input
        className="pa-input"
        value={numero}
        onChange={(event) => setNumero(event.target.value.toUpperCase())}
        placeholder="IM5328-26"
        aria-label="Número do processo para acompanhar"
      />
      <button className="pa-btn-primary" type="submit" disabled={enviando}>{enviando ? "Acompanhando" : "Acompanhar"}</button>
      {erro ? <small className="pa-erro">{erro}</small> : null}
    </form>
  );
}

function perguntaDoProcesso(numero: string) {
  return `Quais os acompanhamentos do processo ${numero}?`;
}

function perguntaDeTodos(itens: Item[]) {
  const numeros = itens.map((item) => item.processo || item.titulo).filter(Boolean);
  if (numeros.length <= 1) return perguntaDoProcesso(numeros[0] || "");
  const ultimo = numeros[numeros.length - 1];
  const antes = numeros.slice(0, -1).join(", ");
  return `Monte o acompanhamento dos processos ${antes} e ${ultimo}.`;
}

function empresaDoAcompanhado(detalhe: string) {
  return detalhe
    .replace(/\s*·\s*mudou desde ontem/i, "")
    .replace(/\s*·\s*sem novidade desde ontem/i, "")
    .replace(/^acompanhando$/i, "")
    .trim();
}

function ProcessosAcompanhados({
  bloco,
  onPerguntar,
  onMarcado,
  onRemover,
  api,
}: {
  bloco: Bloco;
  onPerguntar: (pergunta: string) => void;
  onMarcado: (processo: string) => void;
  onRemover: (processo: string) => void;
  api: string;
}) {
  const painelId = useId();
  const tituloId = useId();
  const [aberto, setAberto] = useState(false);
  const [permissaoAvisos, setPermissaoAvisos] = useState(() => typeof Notification === "undefined" ? "indisponivel" : Notification.permission);
  const base = useRef<HTMLDivElement>(null);
  const gatilho = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!aberto) return;
    function fecharFora(evento: PointerEvent) {
      if (evento.target instanceof Node && !base.current?.contains(evento.target)) setAberto(false);
    }
    document.addEventListener("pointerdown", fecharFora);
    return () => document.removeEventListener("pointerdown", fecharFora);
  }, [aberto]);

  const titulo = bloco.titulo || "Processos acompanhados";
  return (
    <div className="inicio-acompanhados" ref={base} onKeyDown={(evento) => {
      if (evento.key !== "Escape" || !aberto) return;
      evento.stopPropagation();
      setAberto(false);
      gatilho.current?.focus();
    }}>
      <button className="pa-gatilho" type="button" ref={gatilho} aria-expanded={aberto} aria-controls={painelId}
        onClick={() => setAberto((atual) => !atual)}>
        {titulo}
        {bloco.itens.length > 0 && <span className="pa-count">{bloco.itens.length}</span>}
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      <section className="pa-card" id={painelId} aria-labelledby={tituloId} hidden={!aberto}>
        {aberto && <>
          <header className="pa-header">
            <h3 className="pa-title" id={tituloId}>{titulo}</h3>
            {bloco.itens.length > 0 && (
              <div className="pa-acoes">
                {permissaoAvisos === "default" && <button type="button" className="pa-btn-chat"
                  onClick={() => void Notification.requestPermission().then(setPermissaoAvisos).catch(() => {})}>Ativar notificações</button>}
                <button type="button" className="pa-btn-chat" onClick={() => onPerguntar(perguntaDeTodos(bloco.itens))}>
                  Levar ao chat
                </button>
              </div>
            )}
          </header>
          <MarcarProcesso api={api} onMarcado={onMarcado} />
          {bloco.vazio && <p className="pa-vazio">{bloco.vazio}</p>}
          {bloco.itens.length > 0 ? (
            <ul className="pa-list">
              {bloco.itens.map((item) => {
                const empresa = empresaDoAcompanhado(item.detalhe);
                const mudou = /mudou desde ontem/i.test(item.detalhe);
                return (
                  <li key={`${item.processo || item.titulo}-${item.detalhe}`} className="pa-item">
                    <button
                      type="button"
                      className="pa-main"
                      onClick={() => onPerguntar(perguntaDoProcesso(item.processo || item.titulo))}
                    >
                      <span className="pa-code">{item.titulo}</span>
                      {empresa ? (
                        <span className="pa-company">
                          {empresa}
                          {mudou ? <span className="pa-changed">mudou desde ontem</span> : null}
                        </span>
                      ) : null}
                      {item.texto ? (
                        <span className="pa-note">
                          {item.quando ? <span className="pa-note-quando">{item.quando}</span> : null}
                          <span className="pa-note-texto">{item.texto}</span>
                        </span>
                      ) : null}
                    </button>
                    <div className="pa-side">
                      <span className="pa-tags">
                        {item.processo ? <span className="pa-tag pa-tag--danger">{item.processo}</span> : null}
                        {item.texto ? <span className="pa-tag pa-tag--danger">Nota</span> : null}
                      </span>
                      {item.processo ? (
                        <button type="button" className="pa-btn-remove" onClick={() => onRemover(item.processo || "")}>
                          Tirar
                        </button>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </>}
      </section>
    </div>
  );
}

function PlacarIa({ itens }: { itens: { visao: string; boas: number; ruins: number }[] }) {
  if (!itens.length) return null;
  return (
    <section className="inicio-bloco inicio-placar">
      <header>
        <h3>Avaliações da semana</h3>
      </header>
      <ul>
        {itens.map((item) => (
          <li key={item.visao}>
            <strong>{item.visao || "geral"}</strong>
            <small>{Number(item.boas) || 0} úteis · {Number(item.ruins) || 0} para corrigir</small>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function InicioPainel({
  api,
  email,
  nome,
  visao,
  mostrarFila = true,
  onPerguntar,
}: {
  api: string;
  email: string;
  nome: string;
  visao: string;
  mostrarFila?: boolean;
  onPerguntar: (pergunta: string) => void;
}) {
  const [resumo, setResumo] = useState<Resumo | null>(null);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(true);
  const [tentativa, setTentativa] = useState(0);
  const [marcados, setMarcados] = useState<string[]>([]);
  const [ocultos, setOcultos] = useState<string[]>([]);
  useEffect(() => {
    let ativo = true;
    setResumo(null);
    setMarcados([]);
    setOcultos([]);
    setCarregando(true);
    setErro("");
    const pedir = async () => {
      const resp = await fetch(`${api}/api/inicio/resumo`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, nome, visao }),
      });
      const texto = await resp.text();
      if (!texto.trim()) throw new Error("vazio");
      let dados: Resumo & { erro?: string };
      try {
        dados = JSON.parse(texto) as Resumo & { erro?: string };
      } catch {
        throw new Error("vazio");
      }
      if (!resp.ok) throw new Error(dados.erro || "Não carregou o início.");
      return dados;
    };
    void (async () => {
      let ultima: unknown = null;
      for (let vez = 0; vez < 4; vez += 1) {
        if (!ativo) return;
        try {
          const dados = await pedir();
          if (ativo) setResumo(dados);
          ultima = null;
          break;
        } catch (falha) {
          ultima = falha;
          const mensagem = falha instanceof Error ? falha.message : "";
          const transitória = !mensagem || mensagem === "vazio";
          if (!transitória || vez === 3) break;
          await new Promise((resolver) => setTimeout(resolver, 1200 * (vez + 1)));
        }
      }
      if (!ativo) return;
      if (ultima) {
        const mensagem = ultima instanceof Error ? ultima.message : "";
        setErro(!mensagem || mensagem === "vazio" ? "Não carregou o início." : mensagem);
      }
      setCarregando(false);
    })();
    return () => {
      ativo = false;
    };
  }, [api, email, nome, visao, tentativa]);

  const primeiro = nome.trim().split(" ")[0];
  const favoritosBase = resumo?.favoritos ?? { titulo: "Processos acompanhados", itens: [], vazio: "Nenhum processo marcado.", pergunta: "" };
  const jaMarcados = new Set(favoritosBase.itens.map((item) => (item.processo || item.titulo).toUpperCase()));
  const favoritos = {
    ...favoritosBase,
    itens: [
      ...marcados.filter((processo) => !jaMarcados.has(processo)).map((processo) => ({
        titulo: processo,
        detalhe: "acompanhando",
        texto: "",
        processo,
        pergunta: `Quais os acompanhamentos do processo ${processo}?`,
      })),
      ...favoritosBase.itens,
    ]
      .filter((item) => !ocultos.includes((item.processo || item.titulo).toUpperCase())),
    vazio: "",
  };
  if (!favoritos.itens.length) favoritos.vazio = favoritosBase.vazio || "Nenhum processo marcado.";
  const grupos = resumo && visao === "gerencia" ? gruposDeKpis(resumo.kpis) : null;
  return (
    <main className="inicio-tela">
      <div className="inicio">
        <header className="inicio-topo">
          <div>
            <h2>{primeiro ? `Olá, ${primeiro}` : "Início"}</h2>
            <p>{carregando ? "Buscando o resumo do seu setor." : resumo?.frase}</p>
          </div>
          {resumo && !carregando && (
            <div className="inicio-topo-acoes">
              <ProcessosAcompanhados
                api={api}
                bloco={favoritos}
                onPerguntar={onPerguntar}
                onMarcado={(processo) => {
                  const alvo = processo.toUpperCase();
                  setOcultos((atual) => atual.filter((item) => item !== alvo));
                  setMarcados((atual) => atual.includes(alvo) ? atual : [alvo, ...atual]);
                }}
                onRemover={(processo) => {
                  const alvo = processo.toUpperCase();
                  setOcultos((atual) => atual.includes(alvo) ? atual : [...atual, alvo]);
                  setMarcados((atual) => atual.filter((item) => item.toUpperCase() !== alvo));
                  void fetch(`${api}/api/favoritos`, {
                    method: "DELETE",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ processo: alvo }),
                  });
                }}
              />
            </div>
          )}
        </header>

        {carregando ? (
          <div className="inicio-carregando">
            <SymbolLoader className="cl-loader--inline" label="Carregando os indicadores" />
          </div>
        ) : null}
        {erro && !carregando ? (
          <p className="chat-erro">
            {erro}{" "}
            <button type="button" onClick={() => setTentativa((atual) => atual + 1)}>
              Tentar de novo
            </button>
          </p>
        ) : null}

        {!carregando && resumo?.kpis ? (
          <div className="inicio-conteudo">
            {grupos ? (
              <section className="inicio-grupos" aria-label="Indicadores">
                {grupos.map((grupo) => <CartaoGrupo key={grupo.id} grupo={grupo} />)}
              </section>
            ) : resumo.kpis.length > 0 ? (
              <section className="inicio-kpis" aria-label="Indicadores">
                {resumo.kpis.map((item) => (
                  <article key={item.rotulo} className={`inicio-kpi${item.atencao ? " atencao" : ""}${item.tom ? ` ${item.tom}` : ""}`}>
                    <ConteudoKpi item={item} />
                  </article>
                ))}
              </section>
            ) : null}
            {resumo.ranking && <RankingFechamentos ranking={resumo.ranking} />}
            {mostrarFila && <FilaInicio api={api} email={email} onPerguntar={onPerguntar} />}
            {visao === "ti" && resumo.aviso ? (
              <div className="inicio-operacao">
                <Lista bloco={resumo.principal} limite={8} onPerguntar={onPerguntar} />
                <div className="inicio-operacao-resumo">
                  <Lista bloco={resumo.aviso} onPerguntar={onPerguntar} />
                  {(resumo.secundarios ?? []).map((bloco) => (
                    <Lista key={bloco.titulo} bloco={bloco} onPerguntar={onPerguntar} />
                  ))}
                </div>
              </div>
            ) : (
              <div className="inicio-grade">
                {[resumo.principal, ...(resumo.aviso ? [resumo.aviso] : []), ...(resumo.secundarios ?? [])].map((bloco) => (
                  <Lista key={bloco.titulo} bloco={bloco} onPerguntar={onPerguntar} mostrarIcone={!resumo.kpis.length} />
                ))}
              </div>
            )}
            {(visao === "ti" || visao === "gerencia") && resumo.placar?.length ? <PlacarIa itens={resumo.placar} /> : null}
            {visao !== "comercial" && visao !== "inside" && visao !== "financeiro" && resumo.relacionamento?.length ? (
              <Encartes itens={resumo.relacionamento} onPerguntar={onPerguntar} />
            ) : null}
          </div>
        ) : null}
      </div>
    </main>
  );
}
