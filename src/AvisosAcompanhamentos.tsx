import { useEffect, useRef, useState } from "react";
import { formatarDataHora } from "./datas";
import logoMaiconPng from "./assets/maicon-logo.png";

type AvisoAcompanhamento = {
  chave: string; processo: string; cliente: string; responsavel: string; quando: string; titulo: string; trecho: string;
};

type Registro = { desde: string; anunciados: string[]; lidos: string[] };
const limite = 250;
const tituloPadrao = "Novo acompanhamento";

function lerRegistro(chave: string, fallback: Registro): Registro {
  try {
    const salvo = JSON.parse(localStorage.getItem(chave) || "null");
    if (typeof salvo?.desde === "string" && Number.isFinite(Date.parse(salvo.desde)) && Array.isArray(salvo.anunciados) && Array.isArray(salvo.lidos)) return salvo;
  } catch { /* mantém os avisos enquanto a aba estiver aberta */ }
  return fallback;
}

function guardarRegistro(chave: string, registro: Registro) {
  try { localStorage.setItem(chave, JSON.stringify(registro)); }
  catch { /* o navegador pode desativar o armazenamento */ }
}

export function useAvisosAcompanhamentos({api,email,ativo,aoAbrir}:{api:string;email:string;ativo:boolean;aoAbrir:()=>void}) {
  const [caixa,setCaixa] = useState<{email:string;avisos:AvisoAcompanhamento[]}>();
  const registroRef = useRef<{email:string;dados:Registro} | undefined>(undefined);
  const abrirRef = useRef(aoAbrir);
  abrirRef.current = aoAbrir;
  const chave = `maicon-acompanhamentos-avisos:${email}`;

  useEffect(() => {
    if (!ativo || !email) return;
    const controle = new AbortController();
    const notificacoes = new Set<Notification>();
    const inicial = { desde:new Date().toISOString(), anunciados:[], lidos:[] };
    const registroAtual = () => lerRegistro(chave, registroRef.current?.email === email ? registroRef.current.dados : inicial);
    function guardar(dados: Registro) {
      registroRef.current = { email, dados };
      guardarRegistro(chave,dados);
    }
    guardar(registroAtual());
    let consultando = false;

    function apresentar(avisos:AvisoAcompanhamento[]) {
      if (controle.signal.aborted) return;
      const atual = registroAtual();
      const anunciados = new Set(atual.anunciados);
      const lidos = new Set(atual.lidos);
      const novos = avisos.filter(aviso => !lidos.has(aviso.chave) && !anunciados.has(aviso.chave));
      if (novos.length) guardar({ ...atual, anunciados:[...atual.anunciados, ...novos.slice().reverse().map(aviso=>aviso.chave)].slice(-limite) });
      setCaixa({email,avisos:avisos.filter(aviso=>!lidos.has(aviso.chave))});
      if (!("Notification" in window) || Notification.permission !== "granted") return;
      for (const aviso of novos.slice().reverse()) {
        try {
          const nota = new Notification(`${aviso.processo} · Novo acompanhamento`, {
            body:[aviso.cliente, aviso.responsavel, aviso.titulo === tituloPadrao ? "" : aviso.titulo, aviso.trecho].filter(Boolean).join(" · ").slice(0, 220),
            icon:logoMaiconPng, tag:`maicon-acompanhamento:${aviso.chave}`,
          });
          notificacoes.add(nota);
          nota.onclose = () => notificacoes.delete(nota);
          nota.onclick = () => {
            if (!controle.signal.aborted) { window.focus(); abrirRef.current(); }
            nota.close();
          };
        } catch { /* a notificação continua disponível no Maicon */ }
      }
    }

    async function consultar() {
      if (consultando || controle.signal.aborted) return;
      consultando = true;
      try {
        const params = new URLSearchParams({desde:registroAtual().desde});
        const resp = await fetch(`${api}/api/inicio/acompanhamentos/avisos?${params}`, { signal:controle.signal, cache:"no-store" });
        if (!resp.ok) return;
        const dados = await resp.json();
        if (!Array.isArray(dados.avisos)) return;
        if (navigator.locks) await navigator.locks.request(chave, () => apresentar(dados.avisos));
        else apresentar(dados.avisos);
      } catch { /* tenta de novo no próximo ciclo */ }
      finally { consultando = false; }
    }

    function aoVoltar() { if (!document.hidden) void consultar(); }
    void consultar();
    const timer = window.setInterval(consultar, 45_000);
    document.addEventListener("visibilitychange", aoVoltar);
    return () => {
      controle.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", aoVoltar);
      for (const nota of notificacoes) nota.close();
    };
  }, [api, email, ativo, chave]);

  async function dispensar(aviso: AvisoAcompanhamento) {
    function marcar() {
      const estado = registroRef.current;
      if (!estado || estado.email !== email) return;
      const atual = lerRegistro(chave, estado.dados);
      const dados = { ...atual, lidos:[...new Set([...atual.lidos, aviso.chave])].slice(-limite) };
      registroRef.current = { email, dados };
      guardarRegistro(chave,dados);
      setCaixa(atual=>atual?.email===email ? {email,avisos:atual.avisos.filter(item=>item.chave!==aviso.chave)} : atual);
    }
    if (navigator.locks) await navigator.locks.request(chave, marcar);
    else marcar();
  }

  return { avisos: ativo && caixa?.email === email ? caixa.avisos : [], dispensar };
}

export function AvisosAcompanhamentos({ avisos, aoDispensar, aoConsultar }: {
  avisos: AvisoAcompanhamento[];
  aoDispensar: (aviso: AvisoAcompanhamento) => void;
  aoConsultar?: (processo: string) => void;
}) {
  return <ul className="chat-acompanhamentos-lista" aria-label="Atualizações dos processos acompanhados">
      {avisos.map(aviso => <li key={aviso.chave} className="chat-acompanhamentos-item">
        <div className="chat-acompanhamentos-titulo">
          <strong>{aviso.processo}</strong>
          <time dateTime={aviso.quando}>{formatarDataHora(aviso.quando).replace(/:\d{2}$/, "")}</time>
        </div>
        {aviso.cliente && <p className="chat-acompanhamentos-cliente">{aviso.cliente}</p>}
        {(aviso.titulo !== tituloPadrao || aviso.trecho) && <div className="chat-acompanhamentos-nota">
          {aviso.titulo !== tituloPadrao && <strong>{aviso.titulo}</strong>}
          {aviso.trecho && <p>{aviso.trecho}</p>}
        </div>}
        {aviso.responsavel && <small className="chat-acompanhamentos-responsavel">Responsável <span>{aviso.responsavel}</span></small>}
        <div className="chat-acompanhamentos-acoes chat-acompanhamentos-acoes-aviso">
          {aoConsultar && <button className="chat-acompanhamentos-consultar" type="button" onClick={() => {
            aoDispensar(aviso);
            aoConsultar(aviso.processo);
          }}>
            Ver acompanhamentos
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6" /></svg>
          </button>}
          <button className="chat-acompanhamentos-lido" type="button" onClick={() => aoDispensar(aviso)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4L19 6" /></svg>
            Marcar como lido
          </button>
        </div>
      </li>)}
  </ul>;
}
