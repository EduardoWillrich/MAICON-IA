import { useEffect, useState, type CSSProperties } from "react";
import "./estilos/agente-maicon.css";

export type EstadoAgente = "idle" | "thinking" | "speaking" | "intro";

export const PARTES_LOGO_MAICON = {
  dia: "M227.5 8 L278 56 L227.5 104 L177 56 Z",
  wing: "M14 214 L122 119 L333 119 L441 214 L392 266 L227.5 120 L63 266 Z",
  chev: "M100 312 L188 227 L267 227 L355 312 L309 358 L227.5 284 L146 358 Z",
};

export function AgenteMaicon({ estado = "idle", tamanho, className }: {
  estado?: EstadoAgente; tamanho?: number | string; className?: string;
}) {
  const [entrando, setEntrando] = useState(true);
  useEffect(() => {
    const fim = window.setTimeout(() => setEntrando(false), 1500);
    return () => window.clearTimeout(fim);
  }, []);
  const estilo = tamanho === undefined ? undefined
    : { "--s": typeof tamanho === "number" ? `${tamanho}px` : tamanho } as CSSProperties;
  return <span className={className ? `agent ${className}` : "agent"} data-state={entrando ? "intro" : estado} style={estilo} aria-hidden="true">
    <span className="halo" />
    <span className="core chat-marca" />
    <span className="ring" />
    <span className="wave" />
    <span className="wave w2" />
    <span className="logo">
      {(["wing", "chev", "dia"] as const).map(parte => <svg key={parte} className={parte} viewBox="-30 -46 515 515">
        <path d={PARTES_LOGO_MAICON[parte]} />
      </svg>)}
    </span>
  </span>;
}
