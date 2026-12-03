import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { bytesDoPdf } from "./pdfRelatorio";
import { EditorModeloImpressao, PreviaHtmlImpressao } from "./EditorModeloImpressao";
import { padraoModeloImpressao, prepararHtmlImpressao, type ModeloImpressaoDados, type ModoAssistentePdf, type SugestaoImpressao, type TesteSelectImpressao } from "./htmlModeloImpressao";
import "./estilos/modelosImpressao.css";

type Modelo = {
  id: string;
  nome: string;
  categoria: string;
  descricao: string;
  variante: string;
};
type ModeloNativo = {
  id: string;
  codigo: string;
  nomeHeadCargo: string;
  categoria: string;
  chamadas: string[];
  temLayout: boolean;
  disponivel: boolean;
  variantes: string[];
};

async function criarPdf(dados: ModeloImpressaoDados, sinal: AbortSignal) {
  const bytes = await bytesDoPdf(dados.relatorio, "", dados);
  sinal.throwIfAborted();
  return URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: "application/pdf" }));
}

async function consultar<T>(acao: string, corpo: object, sinal: AbortSignal): Promise<T> {
  const resposta = await fetch("/api/modelos-impressao", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...corpo, acao }),
    signal: AbortSignal.any([sinal, AbortSignal.timeout(acao === "assistir-layout" ? 100_000 : 45_000)]),
  });
  const dados = await resposta.json().catch(() => null);
  if (!resposta.ok || !dados) throw new Error(dados?.erro || "Não foi possível consultar os modelos de impressão.");
  return dados as T;
}

export function ModelosImpressao({ numeroInicial = "", gerarAviso = false, modoEditor = false, visao, aoFechar }: {
  numeroInicial?: string;
  gerarAviso?: boolean;
  modoEditor?: boolean;
  visao: string;
  aoFechar: () => void;
}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const consulta = useRef<AbortController | null>(null);
  const retornoEditor = useRef<{ rolagem: number; rolagemCatalogo: number; botao?: string } | null>(null);
  const [numero, setNumero] = useState(numeroInicial);
  const [numeroConsultado, setNumeroConsultado] = useState("");
  const [modelos, setModelos] = useState<Modelo[] | null>(null);
  const [previa, setPrevia] = useState<{ dados: ModeloImpressaoDados; url?: string } | null>(null);
  const [editando, setEditando] = useState(false);
  const [rascunhoAlterado, setRascunhoAlterado] = useState(false);
  const [exibirCatalogo, setExibirCatalogo] = useState(modoEditor);
  const [catalogo, setCatalogo] = useState<ModeloNativo[] | null>(null);
  const [busca, setBusca] = useState("");
  const [ocupado, setOcupado] = useState("");
  const [erro, setErro] = useState("");

  useLayoutEffect(() => {
    const janela = dialogo.current;
    if (!janela || !retornoEditor.current) return;
    if (editando) {
      janela.scrollTop = 0;
      janela.querySelector<HTMLElement>("#chat-print-title")?.focus({ preventScroll: true });
      return;
    }
    const { rolagem, rolagemCatalogo, botao } = retornoEditor.current;
    retornoEditor.current = null;
    janela.scrollTop = rolagem;
    const tabela = janela.querySelector(".chat-print-catalogo-tabela");
    if (tabela) tabela.scrollTop = rolagemCatalogo;
    const anterior = [...janela.querySelectorAll<HTMLButtonElement>("[data-volta-editor]")]
      .find(elemento => elemento.dataset.voltaEditor === botao);
    (anterior ?? janela.querySelector<HTMLElement>("#chat-print-title"))?.focus({ preventScroll: true });
  }, [editando]);

  useEffect(() => {
    const elemento = dialogo.current;
    elemento?.showModal();
    if (modoEditor) void abrirCatalogo();
    else if (numeroInicial) void listar(numeroInicial, gerarAviso);
    return () => {
      consulta.current?.abort();
      elemento?.close();
    };
  }, [numeroInicial, gerarAviso, modoEditor, visao]);

  useEffect(() => {
    const url = previa?.url;
    if (url) return () => URL.revokeObjectURL(url);
  }, [previa?.url]);

  function iniciar(mensagem: string) {
    consulta.current?.abort();
    const controle = new AbortController();
    consulta.current = controle;
    setOcupado(mensagem);
    setErro("");
    return controle.signal;
  }

  async function listar(processo: string, abrirAviso = false) {
    processo = processo.trim().replace(/^([a-z]+\d+-\d+)/i, numero => numero.toUpperCase());
    const sinal = iniciar("Consultando modelos disponíveis…");
    setModelos(null);
    setPrevia(null);
    setEditando(false);
    try {
      const dados = await consultar<{ modelos: Modelo[] }>("modelos-impressao", { numero: processo, visao }, sinal);
      if (sinal.aborted) return;
      setNumeroConsultado(processo);
      setModelos(dados.modelos);
      const aviso = abrirAviso ? dados.modelos.find(modelo => modelo.categoria === "Aviso de chegada") : undefined;
      if (aviso) void gerar(aviso, processo);
    } catch (e) {
      if (!sinal.aborted) setErro(e instanceof Error ? e.message : "Não foi possível carregar a biblioteca.");
    } finally {
      if (!sinal.aborted) setOcupado("");
    }
  }

  async function gerar(modelo: Pick<Modelo, "id">, processo: string, template?: string) {
    const sinal = iniciar("Gerando prévia do documento…");
    setPrevia(null);
    setEditando(false);
    try {
      const dados = await consultar<ModeloImpressaoDados>("previa-impressao", { numero: processo, modelo: modelo.id, template, visao }, sinal);
      if (sinal.aborted) return;
      const url = (dados.layout.html || dados.conteudoPadrao !== undefined) ? undefined : await criarPdf(dados, sinal);
      setPrevia({ url, dados });
    } catch (e) {
      if (!sinal.aborted) setErro(e instanceof Error ? e.message : "Não foi possível gerar a prévia.");
    } finally {
      if (!sinal.aborted) setOcupado("");
    }
  }

  async function abrirCatalogo() {
    setExibirCatalogo(true);
    setErro("");
    if (catalogo) return;
    const sinal = iniciar("Carregando catálogo do HeadCargo…");
    try {
      const dados = await consultar<{ modelos: ModeloNativo[] }>("catalogo-impressao", {}, sinal);
      if (!sinal.aborted) setCatalogo(dados.modelos);
    } catch (e) {
      if (!sinal.aborted) setErro(e instanceof Error ? e.message : "Não foi possível carregar o catálogo.");
    } finally {
      if (!sinal.aborted) setOcupado("");
    }
  }

  async function salvarLayout(html: string | null, versao: number, sinal: AbortSignal, origem: ModeloImpressaoDados) {
    if (!previa) throw new Error("Abra a prévia de um modelo.");
    const { layout } = await consultar<{ layout: ModeloImpressaoDados["layout"] }>(
      "salvar-layout", { numero: origem.numero, modelo: origem.modelo, template: origem.template, variante: origem.variante, exemplo: origem.exemplo, visao, html, versao }, sinal,
    );
    sinal.throwIfAborted();
    setPrevia({ dados: { ...previa.dados, layout }, url: layout.html ? undefined : previa.url });
    return layout;
  }

  function consultarDadosDoLayout(numero: string, sinal: AbortSignal) {
    if (!previa) throw new Error("Abra a prévia de um modelo.");
    const { modelo, variante, template } = previa.dados;
    return consultar<ModeloImpressaoDados>("dados-layout", { numero, modelo, variante, template, visao }, sinal);
  }

  function sugerirLayout(origem: ModeloImpressaoDados, objetivo: string, html: string, modo: ModoAssistentePdf, sinal: AbortSignal) {
    return consultar<SugestaoImpressao>("assistir-layout", {
      numero: origem.numero, modelo: origem.modelo, template: origem.template, variante: origem.variante, exemplo: origem.exemplo, visao, objetivo, html, modo,
    }, sinal);
  }

  function testarSelect(origem: ModeloImpressaoDados, campos: string[], sinal: AbortSignal) {
    return consultar<TesteSelectImpressao>("testar-select-layout", {
      numero: origem.numero, modelo: origem.modelo, template: origem.template, variante: origem.variante, visao, campos,
    }, sinal);
  }

  function entrarNoEditor(botao?: string) {
    const janela = dialogo.current;
    retornoEditor.current = {
      rolagem: janela?.scrollTop ?? 0,
      rolagemCatalogo: janela?.querySelector(".chat-print-catalogo-tabela")?.scrollTop ?? 0,
      botao,
    };
    setEditando(true);
  }

  async function abrirEditor(modelo: Pick<ModeloNativo, "id">, variante: string, template?: string) {
    const sinal = iniciar("Carregando o editor…");
    try {
      const dados = await consultar<ModeloImpressaoDados>("abrir-layout", { modelo: modelo.id, variante, template, visao }, sinal);
      if (sinal.aborted) return;
      setPrevia({ dados });
      if (!editando) entrarNoEditor(`${modelo.id}:${variante}`);
    } catch (e) {
      if (!sinal.aborted) setErro(e instanceof Error ? e.message : "Não foi possível abrir o editor.");
    } finally {
      if (!sinal.aborted) setOcupado("");
    }
  }

  async function voltarAoModelo() {
    setEditando(false);
    if (modoEditor) { setPrevia(null); return; }
    if (!previa || previa.dados.layout.html || previa.dados.conteudoPadrao !== undefined || previa.url) return;
    const sinal = iniciar("Gerando o PDF padrão…");
    try {
      setPrevia({ ...previa, url: await criarPdf(previa.dados, sinal) });
    } catch (e) {
      if (!sinal.aborted) setErro(e instanceof Error ? e.message : "Não foi possível gerar o PDF.");
    } finally {
      if (!sinal.aborted) setOcupado("");
    }
  }

  const normalizar = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
  const catalogoVisivel = catalogo?.filter(m => (!modoEditor || m.disponivel) &&
    normalizar([m.nomeHeadCargo, m.codigo, m.categoria, ...m.chamadas].join(" ")).includes(normalizar(busca)));
  const categorias = [...new Set(modelos?.map(m => m.categoria))];
  const previaHtml = useMemo(() => {
    if (!previa || (!previa.dados.layout.html && previa.dados.conteudoPadrao === undefined)) return null;
    return prepararHtmlImpressao(previa.dados.layout.html ?? padraoModeloImpressao(previa.dados), previa.dados).documento;
  }, [previa]);
  function confirmarSaida(acao: () => void) {
    if (!rascunhoAlterado || window.confirm("Descartar as alterações que ainda não foram salvas?")) acao();
  }
  return (
    <dialog
      ref={dialogo}
      className={editando ? "chat-print-dialog com-editor" : "chat-print-dialog"}
      aria-labelledby="chat-print-title"
      onCancel={e => { e.preventDefault(); confirmarSaida(editando ? () => void voltarAoModelo() : aoFechar); }}
    >
      <header className="chat-print-header">
        <h2 id="chat-print-title" tabIndex={-1}>{editando || modoEditor ? "Editor de modelos PDF" : "Modelos de impressão"}</h2>
        <button type="button" aria-label={editando ? "Fechar editor" : "Fechar biblioteca"} onClick={() => confirmarSaida(aoFechar)}>×</button>
      </header>
      <div className="chat-print-body">
        {editando && previa ? <><EditorModeloImpressao key={previa.dados.template} dados={previa.dados} salvar={salvarLayout}
          consultarProcesso={consultarDadosDoLayout} sugerirLayout={sugerirLayout} testarSelect={testarSelect}
          trocarModelo={modoEditor ? template => void abrirEditor({ id: previa.dados.modelo }, previa.dados.variante, template) : undefined}
          informarRascunho={setRascunhoAlterado} aoVoltar={() => confirmarSaida(() => void voltarAoModelo())} />
          {ocupado && <p role="status">{ocupado}</p>}
          {erro && <p className="chat-print-error" role="alert">{erro}</p>}</> : <>
        {!modoEditor && <nav className="chat-print-tabs" aria-label="Biblioteca de modelos">
          <button type="button" aria-pressed={!exibirCatalogo} onClick={() => { setExibirCatalogo(false); setErro(""); }} disabled={!!ocupado}>Por processo</button>
          <button type="button" aria-pressed={exibirCatalogo} onClick={() => void abrirCatalogo()} disabled={!!ocupado}>Catálogo HeadCargo</button>
        </nav>}
        {exibirCatalogo ? <section className="chat-print-catalogo" aria-label="Catálogo HeadCargo">
          {modoEditor && <p>Escolha um modelo e uma variante para editar com dados de exemplo.</p>}
          <div className="chat-print-painel chat-print-filtro">
            <label className="chat-print-campo">Buscar no catálogo
              <input type="search" placeholder="Nome, código ou categoria" value={busca} onChange={e => setBusca(e.target.value)} />
            </label>
            {catalogoVisivel && <p className="chat-print-contagem" role="status">{catalogoVisivel.length} de {catalogo?.filter(m => !modoEditor || m.disponivel).length} modelos</p>}
          </div>
          {catalogoVisivel && catalogoVisivel.length > 0 && <div className="chat-print-catalogo-tabela"><table>
            <thead><tr><th>Modelo</th><th>Categoria</th><th>{modoEditor ? "Editar variante" : "Disponibilidade"}</th></tr></thead>
            <tbody>{catalogoVisivel.map(m => <tr key={m.id}>
              <td><strong>{m.nomeHeadCargo}</strong><span>{m.codigo}</span></td>
              <td>{m.categoria === "Outros" ? m.chamadas.join(" · ") || "Outros" : m.categoria}</td>
              <td>{modoEditor ? <div className="chat-print-variantes">
                {m.variantes.map(variante => <button key={variante} type="button" disabled={!!ocupado}
                  data-volta-editor={`${m.id}:${variante}`} aria-label={`Editar ${m.nomeHeadCargo} · ${variante}`}
                  onClick={() => void abrirEditor(m, variante)}>{variante}</button>)}
              </div> : m.disponivel ? "Gerável por processo" : m.temLayout ? "Em catálogo" : "Sem layout cadastrado"}</td>
            </tr>)}</tbody>
          </table></div>}
          {catalogoVisivel?.length === 0 && <p>Nenhum modelo encontrado.</p>}
        </section> : <>
        <form className="chat-print-form chat-print-painel" onSubmit={e => { e.preventDefault(); void listar(numero, gerarAviso); }}>
          <label className="chat-print-campo">
            Número do processo
            <input value={numero} onChange={e => {
              setNumero(e.target.value);
              setModelos(null);
              setPrevia(null);
              setErro("");
            }} placeholder="Ex. IM1234-26" autoComplete="off" spellCheck={false} required maxLength={40} disabled={!!ocupado} autoFocus={!numeroInicial} />
          </label>
          <button className="chat-print-primario" type="submit" disabled={!!ocupado || !numero.trim()}>{gerarAviso ? "Gerar aviso" : "Consultar modelos"}</button>
        </form>
        <section className="chat-print-grupos" aria-label="Modelos disponíveis">
          {categorias.map(categoria => <section key={categoria} aria-label={categoria}>
            <h3>{categoria}</h3>
            <div className="chat-print-models">{modelos?.filter(modelo => modelo.categoria === categoria).map(modelo => (
              <button key={modelo.id} type="button" disabled={!!ocupado} onClick={() => void gerar(modelo, numeroConsultado)}>
                <strong>{modelo.nome}</strong>
                <span>{modelo.descricao} · {modelo.variante}</span>
                <span>Gerar prévia</span>
              </button>
            ))}</div>
          </section>)}
          {modelos?.length === 0 && <p>Nenhum modelo disponível para a modalidade deste processo.</p>}
        </section>
        {previa && (
          <section className="chat-print-preview" aria-label="Prévia do PDF">
            <div className="chat-print-acoes-previa">
              {previa.dados.modelosNativos && previa.dados.modelosNativos.length > 1 && <label className="chat-print-campo">
                Modelo do HeadCargo
                <select value={previa.dados.template} disabled={!!ocupado}
                  onChange={e => void gerar({ id: previa.dados.modelo }, numeroConsultado, e.target.value)}>
                  {previa.dados.modelosNativos.map(modelo => <option key={modelo.id} value={modelo.id}>{modelo.nome}</option>)}
                </select>
              </label>}
              <div className="chat-print-actions">
                {previa.dados.editar && <button type="button" data-volta-editor="editar-layout" onClick={() => entrarNoEditor("editar-layout")}>Editar layout</button>}
                {previa.url && <>
                  <a href={previa.url} target="_blank" rel="noopener noreferrer">Abrir para imprimir</a>
                  <a href={previa.url} download={previa.dados.arquivo}>Baixar PDF</a>
                </>}
              </div>
            </div>
            {!previa.dados.layout.html && !!previa.dados.pendenciasNativas?.length &&
              <p role="status">Prévia parcial. A impressão deste modelo depende de campos ou recursos do HeadCargo ainda em validação.</p>}
            {previaHtml && <PreviaHtmlImpressao documento={previaHtml}
              incompleta={!previa.dados.layout.html && !!previa.dados.pendenciasNativas?.length} />}
            {previa.url && <iframe title={`Prévia · ${previa.dados.relatorio.titulo}`} src={previa.url} />}
          </section>
        )}
        </>}
        {ocupado && <p className="chat-print-status" role="status">{ocupado}</p>}
        {erro && <p className="chat-print-error" role="alert">{erro}</p>}
        </>}
      </div>
    </dialog>
  );
}
