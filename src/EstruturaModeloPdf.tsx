import { useMemo, useState } from "react";
import { alterarBlocosPdf, blocosEditorPdf, listarBlocosPdf } from "./estruturaEditorPdf";

export function EstruturaModeloPdf({ html, bloqueado, atualizar }: {
  html: string;
  bloqueado: boolean;
  atualizar: (html: string, digitando?: boolean) => boolean;
}) {
  const blocos = useMemo(() => listarBlocosPdf(html), [html]);
  const [indice, setIndice] = useState(0);
  const ativo = Math.max(0, Math.min(indice, blocos.length - 1));
  const bloco = blocos[ativo];

  function mover(direcao: -1 | 1) {
    if (atualizar(alterarBlocosPdf(html, { tipo: "mover", indice: ativo, direcao }))) setIndice(ativo + direcao);
  }

  return <section className="chat-print-estrutura" aria-label="Estrutura do documento">
    <div className="chat-print-adicionar-bloco" role="group" aria-label="Adicionar bloco">
      <span>Adicionar</span>
      {Object.values(blocosEditorPdf).map(item => <button type="button" key={item.rotulo} disabled={bloqueado}
        onClick={() => {
          if (atualizar(alterarBlocosPdf(html, { tipo: "adicionar", html: item.html }))) setIndice(blocos.length);
        }}>+ {item.rotulo}</button>)}
    </div>
    {blocos.length ? <>
      <div className="chat-print-estrutura-topo">
        <strong>{blocos.length} {blocos.length === 1 ? "bloco" : "blocos"}</strong>
        <div className="chat-print-editor-ferramentas" role="group" aria-label="Organizar bloco selecionado">
          <button type="button" title="Subir bloco" disabled={bloqueado || ativo === 0} onClick={() => mover(-1)}>↑ Subir</button>
          <button type="button" title="Descer bloco" disabled={bloqueado || ativo === blocos.length - 1} onClick={() => mover(1)}>↓ Descer</button>
          <button type="button" className="chat-print-perigo" disabled={bloqueado}
            onClick={() => atualizar(alterarBlocosPdf(html, { tipo: "remover", indice: ativo }))}>Remover</button>
        </div>
      </div>
      <ol className="chat-print-lista-blocos">
        {blocos.map((item, i) => <li key={i}><button type="button" aria-pressed={i === ativo} onClick={() => setIndice(i)}>
          <b aria-hidden="true">{i + 1}</b>
          <strong>{item.rotulo}</strong>{item.resumo && <span>{item.resumo}</span>}
        </button></li>)}
      </ol>
      {!!bloco?.textos.length && <div className="chat-print-textos-bloco">{bloco.textos.map((item, campo) =>
        <label className="chat-print-campo chat-print-texto-bloco" key={campo}>{item.rotulo}
          <textarea rows={item.rotulo === "Parágrafo" ? 3 : 2} value={item.valor} disabled={bloqueado} onChange={e =>
            atualizar(alterarBlocosPdf(html, { tipo: "editar", indice: ativo, campo, texto: e.target.value }), true)} />
        </label>)}</div>}
    </> : <p>Adicione um bloco para começar.</p>}
  </section>;
}
