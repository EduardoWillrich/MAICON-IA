import { useId, useLayoutEffect, useRef, useState, type RefObject } from "react";
import "./estilos/tour-maicon.css";

export type PassoTourMaicon = { seletor: string; titulo: string; descricao: string };
type Posicao = { left: number; top: number };
type Destaque = Posicao & { width: number; height: number };

const margem = 12;
const distancia = 14;
const limitar = (valor: number, maximo: number) => Math.max(margem, Math.min(valor, maximo - margem));

function posicionarCartao(alvo: Destaque | null, cartao: DOMRect, largura: number, altura: number): Posicao {
  let left = (largura - cartao.width) / 2;
  let top = (altura - cartao.height) / 2;
  if (alvo) {
    const direita = alvo.left + alvo.width + distancia;
    const esquerda = alvo.left - distancia - cartao.width;
    if (direita + cartao.width + margem <= largura || esquerda >= margem) {
      left = direita + cartao.width + margem <= largura ? direita : esquerda;
      top = alvo.top + (alvo.height - cartao.height) / 2;
    } else {
      left = alvo.left + (alvo.width - cartao.width) / 2;
      const abaixo = alvo.top + alvo.height + distancia;
      const acima = alvo.top - distancia - cartao.height;
      top = abaixo + cartao.height + margem <= altura || altura - abaixo >= alvo.top ? abaixo : acima;
    }
  }
  return { left: limitar(left, largura - cartao.width), top: limitar(top, altura - cartao.height) };
}

export function TourMaicon({ area, passos, aoFechar }: {
  area: RefObject<HTMLDivElement | null>;
  passos: PassoTourMaicon[];
  aoFechar: () => void;
}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const cartao = useRef<HTMLElement>(null);
  const titulo = useRef<HTMLHeadingElement>(null);
  const tituloId = useId();
  const descricaoId = useId();
  const [indice, setIndice] = useState(0);
  const [layout, setLayout] = useState<{ alvo: Destaque | null; cartao: Posicao }>();
  const etapa = Math.min(indice, passos.length - 1);
  const passo = passos[etapa];
  const ultimaEtapa = etapa === passos.length - 1;

  useLayoutEffect(() => {
    const modal = dialogo.current;
    modal?.showModal();
    return () => modal?.close();
  }, []);

  useLayoutEffect(() => {
    titulo.current?.focus({ preventScroll: true });
  }, [etapa]);

  useLayoutEffect(() => {
    const modal = dialogo.current;
    const painel = cartao.current;
    if (!modal || !painel || !passo) return;
    const elemento = area.current?.querySelector<HTMLElement>(passo.seletor);
    const medir = () => {
      const largura = modal.clientWidth;
      const altura = modal.clientHeight;
      const limites = elemento?.getBoundingClientRect();
      let alvo: Destaque | null = null;
      if (limites && limites.width > 0 && limites.height > 0 &&
          limites.right > 0 && limites.bottom > 0 && limites.left < largura && limites.top < altura) {
        const espaco = 4;
        const left = Math.max(0, limites.left - espaco);
        const top = Math.max(0, limites.top - espaco);
        alvo = { left, top, width: Math.min(largura, limites.right + espaco) - left, height: Math.min(altura, limites.bottom + espaco) - top };
      }
      setLayout({ alvo, cartao: posicionarCartao(alvo, painel.getBoundingClientRect(), largura, altura) });
    };
    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(painel);
    if (elemento) observador.observe(elemento);
    window.addEventListener("resize", medir);
    return () => {
      observador.disconnect();
      window.removeEventListener("resize", medir);
    };
  }, [area, passo]);

  if (!passo) return null;

  return <dialog ref={dialogo} className="chat-tour" aria-labelledby={tituloId} aria-describedby={descricaoId}
    onCancel={evento => { evento.preventDefault(); aoFechar(); }}
    onKeyDown={evento => {
      if (evento.key !== "Escape") return;
      evento.stopPropagation();
      evento.preventDefault();
      aoFechar();
    }}>
    {layout?.alvo ? <div className="chat-tour-destaque" aria-hidden="true" style={layout.alvo} />
      : <div className="chat-tour-sombra" aria-hidden="true" />}
    <section ref={cartao} className="chat-tour-cartao" style={layout?.cartao}>
      <div className="chat-tour-topo">
        <small>Etapa {etapa + 1} de {passos.length}</small>
        <button type="button" className="chat-tour-fechar" aria-label="Fechar tour" title="Fechar tour" onClick={aoFechar}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
        </button>
      </div>
      <h2 id={tituloId} ref={titulo} tabIndex={-1}>{passo.titulo}</h2>
      <p id={descricaoId}>{passo.descricao}</p>
      <div className="chat-tour-acoes">
        {etapa > 0 && <button type="button" onClick={() => setIndice(etapa - 1)}>Voltar</button>}
        <button type="button" className="chat-tour-avancar" onClick={() => ultimaEtapa ? aoFechar() : setIndice(etapa + 1)}>
          {ultimaEtapa ? "Concluir" : "Próximo"}
          {!ultimaEtapa && <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6" /></svg>}
        </button>
      </div>
    </section>
  </dialog>;
}
