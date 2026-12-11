import { useEffect, useId, useRef, type ReactNode } from "react";

export type TipoNotificacao = "acompanhamentos" | "email" | "pessoal" | "log" | "consulta";
export type GrupoNotificacoes = {
  id: TipoNotificacao;
  titulo: string;
  total: number;
  previa: string;
  conteudo: ReactNode;
};
export type EstadoCentralNotificacoes = { grupo?: TipoNotificacao | null } | null;

export function CentralNotificacoes({ grupos, estado, aoMudar }: {
  grupos: GrupoNotificacoes[];
  estado: EstadoCentralNotificacoes;
  aoMudar: (estado: EstadoCentralNotificacoes) => void;
}) {
  const painelId = useId();
  const base = useRef<HTMLDivElement>(null);
  const sino = useRef<HTMLButtonElement>(null);
  const aberta = estado !== null;
  const total = grupos.reduce((soma, grupo) => soma + grupo.total, 0);
  const contagem = total === 1 ? "1 notificação" : `${total} notificações`;
  const solicitada = grupos.find(grupo => grupo.id === estado?.grupo)?.id;
  const ativa = estado?.grupo === null ? null : solicitada ?? (grupos.length === 1 ? grupos[0].id : undefined);

  useEffect(() => {
    if (!aberta) return;
    function fecharFora(evento: PointerEvent) {
      if (evento.target instanceof Node && !base.current?.contains(evento.target)) aoMudar(null);
    }
    document.addEventListener("pointerdown", fecharFora);
    return () => document.removeEventListener("pointerdown", fecharFora);
  }, [aberta, aoMudar]);

  return <div ref={base} className="chat-notificacoes" onKeyDown={evento => {
    if (!aberta || evento.key !== "Escape") return;
    evento.stopPropagation();
    aoMudar(null);
    sino.current?.focus();
  }} onBlur={evento => {
    if (evento.relatedTarget && !evento.currentTarget.contains(evento.relatedTarget)) aoMudar(null);
  }}>
    <button ref={sino} type="button" className="chat-notificacoes-sino"
      aria-label={total ? `Notificações (${contagem})` : "Notificações"} title="Notificações"
      aria-expanded={aberta} aria-controls={painelId} onClick={() => aoMudar(aberta ? null : {})}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
      </svg>
      {total > 0 && <b aria-hidden="true">{total > 99 ? "99+" : total}</b>}
    </button>
    <section className="chat-notificacoes-painel" id={painelId} aria-label="Notificações" hidden={!aberta}>
      <header className="chat-notificacoes-topo">
        <h2>Notificações</h2>
        <span role="status">{total > 0 ? contagem : ""}</span>
      </header>
      {total ? <div className="chat-notificacoes-grupos">
        {grupos.map(grupo => <details className="chat-notificacoes-grupo" key={grupo.id} open={ativa === grupo.id}>
          <summary onClick={evento => {
            evento.preventDefault();
            aoMudar({ grupo: ativa === grupo.id ? null : grupo.id });
          }}>
            <strong>{grupo.titulo}</strong>
            <span className="chat-notificacoes-contagem" aria-label={grupo.total === 1 ? "1 aviso" : `${grupo.total} avisos`}>{grupo.total}</span>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
            {grupo.previa && <span className="chat-notificacoes-previa">{grupo.previa}</span>}
          </summary>
          {grupo.conteudo}
        </details>)}
      </div> : <p className="chat-notificacoes-vazio">Nenhuma notificação no momento.</p>}
    </section>
  </div>;
}
