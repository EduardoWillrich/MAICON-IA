import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { camposDoLayout, exportarHtmlImpressao, montarSugestaoMaicon, padraoModeloImpressao, prepararHtmlImpressao, type ModeloImpressaoDados, type ModoAssistentePdf, type SugestaoImpressao, type TesteSelectImpressao } from "./htmlModeloImpressao";
import { AssistenteLayoutImpressao } from "./AssistenteLayoutImpressao";
import { EstruturaModeloPdf } from "./EstruturaModeloPdf";
import { alterarBlocosPdf } from "./estruturaEditorPdf";

const limiteHtml = 250_000;

export function PreviaHtmlImpressao({ documento, editor = false, incompleta = false, topo, avisos }: {
  documento: string; editor?: boolean; incompleta?: boolean; topo?: ReactNode; avisos?: ReactNode;
}) {
  const iframe = useRef<HTMLIFrameElement>(null);
  const rolagem = useRef(0);
  const [carregado, setCarregado] = useState("");
  const quadro = <iframe ref={iframe} title="Prévia do layout HTML" sandbox="allow-same-origin allow-modals"
    srcDoc={documento} onLoad={() => {
      const janela = iframe.current?.contentWindow;
      if (janela) {
        janela.scrollTo(0, rolagem.current);
        janela.addEventListener("scroll", () => { rolagem.current = janela.scrollY; }, { passive: true });
      }
      setCarregado(documento);
    }} />;
  return (
    <section className="chat-print-preview" aria-label="Prévia do layout HTML">
      <div className="chat-print-actions">
        {topo}
        <button type="button" disabled={incompleta || carregado !== documento} onClick={() => iframe.current?.contentWindow?.print()}>
          {editor ? "Imprimir / PDF" : "Imprimir / salvar PDF"}
        </button>
      </div>
      {avisos}
      {editor ? <div className="chat-print-folha">{quadro}</div> : quadro}
    </section>
  );
}

export function EditorModeloImpressao({ dados, salvar, consultarProcesso, sugerirLayout, testarSelect, trocarModelo, aoVoltar, informarRascunho }: {
  dados: ModeloImpressaoDados;
  salvar: (html: string | null, versao: number, sinal: AbortSignal, origem: ModeloImpressaoDados) => Promise<ModeloImpressaoDados["layout"]>;
  consultarProcesso: (numero: string, sinal: AbortSignal) => Promise<ModeloImpressaoDados>;
  sugerirLayout: (origem: ModeloImpressaoDados, objetivo: string, html: string, modo: ModoAssistentePdf, sinal: AbortSignal) => Promise<SugestaoImpressao>;
  testarSelect: (origem: ModeloImpressaoDados, campos: string[], sinal: AbortSignal) => Promise<TesteSelectImpressao>;
  trocarModelo?: (template: string) => void;
  aoVoltar: () => void;
  informarRascunho: (alterado: boolean) => void;
}) {
  const textarea = useRef<HTMLTextAreaElement>(null);
  const painelPrevia = useRef<HTMLElement>(null);
  const importarHtml = useRef<HTMLInputElement>(null);
  const operacao = useRef<AbortController | null>(null);
  const revisaoRascunho = useRef(0);
  const historico = useRef({ anteriores: [] as string[], proximos: [] as string[], ultimaEdicao: 0 });
  const [layout, setLayout] = useState(dados.layout);
  const padrao = padraoModeloImpressao(dados);
  const [html, setHtml] = useState(dados.layout.html ?? padrao);
  const [aba, setAba] = useState<"ia" | "estrutura" | "html">("ia");
  const [proposta, setProposta] = useState<string | null>(null);
  const [revisaoDaProposta, setRevisaoDaProposta] = useState<number | null>(null);
  const [verProposta, setVerProposta] = useState(false);
  const [modo, setModo] = useState<"lado a lado" | "edição" | "prévia">("lado a lado");
  const [campo, setCampo] = useState("");
  const [buscaCampo, setBuscaCampo] = useState("");
  const [erro, setErro] = useState("");
  const [numero, setNumero] = useState(dados.exemplo ? "" : dados.numero);
  const [origemReal, setOrigemReal] = useState<ModeloImpressaoDados | null>(null);
  const [consultando, setConsultando] = useState(false);
  const [erroProcesso, setErroProcesso] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [salvo, setSalvo] = useState(false);
  const [htmlPrevia, setHtmlPrevia] = useState(html);
  const origem = origemReal ?? dados;
  const { documento, desconhecidos, camposUsados } = useMemo(() => prepararHtmlImpressao(htmlPrevia, origem), [htmlPrevia, origem]);
  const previaProposta = useMemo(() => proposta ? prepararHtmlImpressao(proposta, origem) : null, [proposta, origem]);
  const campos = useMemo(() => camposDoLayout(origem), [origem]);
  const camposIndisponiveis = campos.headCargo.filter(campo => {
    const nome = campo.nome.toLowerCase();
    return campo.mapeado === false && previaProposta?.camposUsados.includes(nome) && !camposUsados.includes(nome);
  }).map(campo => campo.nome);
  const variaveisInvalidas = [...(previaProposta?.desconhecidos ?? []), ...camposIndisponiveis];
  const erroProposta = variaveisInvalidas.length ? `Campos indisponíveis para esta proposta: ${variaveisInvalidas.join(", ")}.` : "";
  const propostaDesatualizada = proposta !== null && proposta !== html && revisaoDaProposta !== revisaoRascunho.current;
  const selecionado = campos.headCargo.find(item => item.nome === campo) ?? campos.layout.find(item => item.nome === campo);
  const normalizar = (texto: string) => texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const termo = normalizar(buscaCampo.trim());
  const gruposCampos = [
    { titulo: "Campos do HeadCargo", opcoes: campos.headCargo.map(({ nome, rotulo }) => ({
      nome,
      rotulo: campos.headCargo.some(item => item.nome !== nome && item.rotulo === rotulo) ? `${rotulo} · ${nome}` : rotulo,
    })) },
    { titulo: "Variáveis do layout", opcoes: campos.layout.map(({ nome }) => ({ nome, rotulo: nome })) },
    { titulo: "Tabelas e seções", opcoes: campos.tabelas.map(nome => ({ nome, rotulo: nome })) },
  ].map(grupo => ({ ...grupo, opcoes: grupo.opcoes.filter(({ nome, rotulo }) => normalizar(`${rotulo} ${nome}`).includes(termo)) }))
    .filter(grupo => grupo.opcoes.length);
  const alterado = html !== (layout.html ?? padrao);
  const podeSalvar = alterado && !salvando && !consultando && Boolean(html.trim()) && !desconhecidos.length;
  const camposSemValor = campos.headCargo.filter(c => camposUsados.includes(c.nome.toLowerCase()) && (!c.valor.trim() || c.valor.trim() === "—"));
  const estado = salvando ? "salvando" : alterado ? "pendente" : salvo ? "salvo" : "limpo";

  useEffect(() => () => {
    operacao.current?.abort();
    revisaoRascunho.current++;
  }, []);
  useEffect(() => { informarRascunho(alterado); }, [alterado, informarRascunho]);
  useEffect(() => () => informarRascunho(false), [informarRascunho]);
  useEffect(() => {
    const espera = window.setTimeout(() => setHtmlPrevia(html), historico.current.ultimaEdicao ? 350 : 0);
    return () => window.clearTimeout(espera);
  }, [html]);

  function atualizar(novo: string, digitando = false) {
    if (novo === html || salvando) return false;
    if (novo.length > limiteHtml) {
      setErro("O HTML excede o limite de 250.000 caracteres.");
      return false;
    }
    const h = historico.current;
    const agora = Date.now();
    if (!digitando || !h.ultimaEdicao || agora - h.ultimaEdicao > 650) {
      h.anteriores = [...h.anteriores, html].slice(-24);
    }
    h.ultimaEdicao = digitando ? agora : 0;
    h.proximos = [];
    revisaoRascunho.current++;
    setHtml(novo);
    setErro("");
    setSalvo(false);
    return true;
  }

  function restaurarHistorico(direcao: "desfazer" | "refazer") {
    if (salvando) return;
    const h = historico.current;
    const origem = direcao === "desfazer" ? h.anteriores : h.proximos;
    const outro = direcao === "desfazer" ? h.proximos : h.anteriores;
    const proximo = origem.pop();
    if (proximo === undefined) return;
    outro.push(html);
    h.ultimaEdicao = 0;
    revisaoRascunho.current++;
    setHtml(proximo);
    setErro("");
    setSalvo(false);
  }

  function inserir(texto: string) {
    const elemento = textarea.current;
    if (!elemento || aba === "estrutura") {
      atualizar(alterarBlocosPdf(html, { tipo: "adicionar", html: `<div>${texto}</div>` }));
      return;
    }
    const { selectionStart, selectionEnd } = elemento;
    if (atualizar(html.slice(0, selectionStart) + texto + html.slice(selectionEnd))) {
      requestAnimationFrame(() => {
        elemento.focus();
        elemento.setSelectionRange(selectionStart + texto.length, selectionStart + texto.length);
      });
    }
  }

  function baixarHtml() {
    const endereco = URL.createObjectURL(new Blob([exportarHtmlImpressao(html)], { type: "text/html;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = endereco;
    link.download = dados.arquivo.replace(/\.pdf$/i, "") + ".html";
    link.click();
    setTimeout(() => URL.revokeObjectURL(endereco), 1000);
  }

  async function gravar() {
    if (!podeSalvar) return;
    const pendentes = prepararHtmlImpressao(html, origem).desconhecidos;
    if (pendentes.length) {
      setErro(`Corrija as variáveis desconhecidas antes de salvar: ${pendentes.join(", ")}.`);
      return;
    }
    revisaoRascunho.current++;
    const controle = new AbortController();
    operacao.current = controle;
    setSalvando(true);
    setErro("");
    setSalvo(false);
    try {
      const proximo = await salvar(html === padrao ? null : html, layout.versao, controle.signal, origem);
      if (!controle.signal.aborted) { setLayout(proximo); setSalvo(true); }
    } catch (e) {
      if (!controle.signal.aborted) setErro(e instanceof Error ? e.message : "Não foi possível salvar o layout.");
    } finally {
      if (!controle.signal.aborted) setSalvando(false);
    }
  }

  async function carregarProcesso() {
    const controle = new AbortController();
    operacao.current?.abort();
    operacao.current = controle;
    setConsultando(true);
    setErroProcesso("");
    try {
      const real = await consultarProcesso(numero.trim(), controle.signal);
      if (!controle.signal.aborted) {
        setOrigemReal(real);
        setNumero(real.numero);
        setProposta(null);
        setRevisaoDaProposta(null);
        setVerProposta(false);
      }
    } catch (e) {
      if (!controle.signal.aborted) setErroProcesso(e instanceof Error ? e.message : "Não foi possível consultar o processo.");
    } finally {
      if (!controle.signal.aborted) setConsultando(false);
    }
  }

  return (
    <section className="chat-print-editor" aria-label="Editor de modelos de PDF" onKeyDown={e => {
      if (!e.ctrlKey && !e.metaKey) return;
      const tecla = e.key.toLowerCase();
      if (tecla === "s") {
        e.preventDefault();
        void gravar();
      } else if ((tecla === "z" || tecla === "y") && e.target instanceof HTMLTextAreaElement &&
        e.target.matches("#chat-print-html, .chat-print-texto-bloco textarea")) {
        e.preventDefault();
        restaurarHistorico(tecla === "y" || e.shiftKey ? "refazer" : "desfazer");
      }
    }}>
      <header className="chat-print-editor-top">
        <div className="chat-print-editor-titulo">
          <h3>{dados.tituloDocumento ?? dados.relatorio.titulo}</h3>
          <p className="chat-print-editor-meta">
            <span>{dados.descricao}</span><span>{dados.variante}</span><span>Revisão {layout.versao}</span>
          </p>
        </div>
        <div className="chat-print-editor-top-acoes">
          <span className="chat-print-estado" data-estado={estado} role="status">{
            estado === "salvando" ? "Salvando…" : estado === "salvo" ? "Salvo" : estado === "pendente" ? "Não salvo" : "Sem alterações"
          }</span>
          <button type="button" onClick={aoVoltar} disabled={salvando}>{dados.exemplo ? "Voltar ao catálogo" : "Voltar ao modelo"}</button>
        </div>
      </header>
      <div className="chat-print-editor-barra">
        <div className="chat-print-editor-contexto">
          {trocarModelo && dados.modelosNativos && dados.modelosNativos.length > 1 && <label className="chat-print-campo chat-print-modelo-editor">
            <select aria-label="Modelo do HeadCargo" value={dados.template} disabled={alterado || salvando || consultando}
              onChange={e => trocarModelo(e.target.value)}
              title={alterado ? "Salve ou descarte as alterações para trocar de modelo." : "Modelo do HeadCargo"}>
              {dados.modelosNativos.map(modelo => <option key={modelo.id} value={modelo.id}>{modelo.nome}</option>)}
            </select>
          </label>}
          <form className="chat-print-editor-origem" onSubmit={e => { e.preventDefault(); void carregarProcesso(); }}>
            <input aria-label="Processo para a prévia" value={numero} onChange={e => { setNumero(e.target.value); setErroProcesso(""); }}
              placeholder="Processo para a prévia, ex. IM6656-26" autoComplete="off" spellCheck={false} required maxLength={40}
              disabled={consultando || salvando} />
            <button type="submit" disabled={consultando || salvando || !numero.trim()}>
              {consultando ? "Consultando…" : "Carregar"}
            </button>
          </form>
          <span className="chat-print-origem-selo" data-exemplo={origem.exemplo ? "" : undefined} role="status">
            {origem.exemplo ? "Dados de exemplo" : `Dados de ${origem.numero}`}
          </span>
        </div>
        <div className="chat-print-editor-ferramentas">
          <div className="chat-print-segmentado" role="group" aria-label="Exibição do editor">
            {(["lado a lado", "edição", "prévia"] as const).map(opcao => <button type="button" key={opcao}
              aria-pressed={modo === opcao} onClick={() => setModo(opcao)}>{opcao === "lado a lado" ? "Dividido" : opcao === "edição" ? "Edição" : "Prévia"}</button>)}
          </div>
          <div className="chat-print-historico" role="group" aria-label="Histórico de edição">
            <button type="button" title="Desfazer (Ctrl+Z)" aria-label="Desfazer" disabled={salvando || !historico.current.anteriores.length}
              onClick={() => restaurarHistorico("desfazer")}>↶</button>
            <button type="button" title="Refazer (Ctrl+Y)" aria-label="Refazer" disabled={salvando || !historico.current.proximos.length}
              onClick={() => restaurarHistorico("refazer")}>↷</button>
          </div>
        </div>
        {erroProcesso && <p className="chat-print-error" role="alert">{erroProcesso}</p>}
      </div>
      <div className="chat-print-editor-grid" data-modo={modo}>
        <div className="chat-print-editor-conteudo" hidden={modo === "prévia"}>
          <nav className="chat-print-segmentado chat-print-editor-abas" aria-label="Ferramentas de edição">
            <button type="button" aria-pressed={aba === "ia"} onClick={() => setAba("ia")}>Criar com IA</button>
            <button type="button" aria-pressed={aba === "estrutura"} onClick={() => setAba("estrutura")}>Estrutura</button>
            <button type="button" aria-pressed={aba === "html"} onClick={() => setAba("html")}>HTML</button>
          </nav>
          <div hidden={aba !== "ia"}>
            <AssistenteLayoutImpressao key={origem.numero} comProcesso={!origem.exemplo} bloqueado={salvando || consultando}
              camposDisponiveis={campos.headCargo}
              sugerir={async (objetivo, tipo, sinal) => {
                const revisao = revisaoRascunho.current;
                const base = tipo === "ajustar" && proposta && !propostaDesatualizada && !erroProposta ? proposta : html;
                const resposta = await sugerirLayout(origem, objetivo, base, tipo, sinal);
                if (!sinal.aborted && revisao !== revisaoRascunho.current) {
                  throw new Error("O rascunho foi editado durante a consulta. Gere a proposta novamente para incluir as alterações.");
                }
                return tipo === "montar" && resposta.html
                  ? { ...resposta, html: montarSugestaoMaicon(resposta.html, origem) } : resposta;
              }}
              testar={(campos, sinal) => testarSelect(origem, campos, sinal)}
              mostrarProposta={(nova, focar) => {
                if (!focar) {
                  setProposta(nova);
                  setRevisaoDaProposta(revisaoRascunho.current);
                }
                setVerProposta(true);
                setModo(atual => atual === "edição" ? "lado a lado" : atual);
                if (focar) requestAnimationFrame(() => {
                  painelPrevia.current?.scrollIntoView({ block: "nearest" });
                  painelPrevia.current?.focus({ preventScroll: true });
                });
              }}
              erroProposta={erroProposta}
              propostaAplicada={proposta === html} />
          </div>
          {aba !== "ia" && <>
          <details className="chat-print-painel chat-print-campos-editor">
            <summary>Inserir campos e variáveis</summary>
            <div className="chat-print-campos-editor-corpo">
            <label className="chat-print-campo">Buscar campos
              <input type="search" placeholder="Ex. cliente, destino, volumes" value={buscaCampo}
                onChange={e => { setBuscaCampo(e.target.value); setCampo(""); }} />
            </label>
            <div className="chat-print-variaveis">
              <label className="chat-print-campo">Campo do relatório
                <select disabled={!gruposCampos.length} value={campo} onChange={e => setCampo(e.target.value)}>
                  <option value="">{gruposCampos.length ? "Selecione um campo" : "Nenhum campo encontrado"}</option>
                  {gruposCampos.map(grupo => <optgroup key={grupo.titulo} label={grupo.titulo}>
                    {grupo.opcoes.map(({ nome, rotulo }) => <option key={nome} value={nome}>{rotulo}</option>)}
                  </optgroup>)}
                </select>
              </label>
              <button type="button" disabled={!campo || salvando} onClick={() => inserir(`{{${campo}}}`)}>Inserir campo</button>
            </div>
            {selecionado && <p className="chat-print-editor-valor"><code>{`{{${selecionado.nome}}}`}</code><span>{selecionado.valor}</span></p>}
            </div>
          </details>
          <div className="chat-print-editor-ferramentas chat-print-arquivo-html" role="group" aria-label="Arquivo HTML">
            <button type="button" disabled={salvando} onClick={() => importarHtml.current?.click()}>Importar HTML</button>
            <button type="button" disabled={!html.trim()} onClick={baixarHtml}>Baixar HTML</button>
            <input type="file" ref={importarHtml} accept=".html,.htm,text/html" hidden onChange={e => {
              const arquivo = e.currentTarget.files?.[0];
              e.currentTarget.value = "";
              if (!arquivo) return;
              if (arquivo.size > limiteHtml * 4) { setErro("O arquivo excede o limite do editor."); return; }
              const revisao = ++revisaoRascunho.current;
              void arquivo.text().then(texto => {
                if (revisao !== revisaoRascunho.current) return;
                if (atualizar(texto)) setAba("html");
              }).catch(() => {
                if (revisao === revisaoRascunho.current) setErro("Não foi possível ler o arquivo HTML.");
              });
            }} />
          </div>
          {aba === "estrutura" ? <EstruturaModeloPdf html={html} atualizar={atualizar} bloqueado={salvando} /> : <>
          <div className="chat-print-codigo-topo">
            <label className="chat-print-rotulo" htmlFor="chat-print-html">HTML do modelo</label>
            <small>{html.length.toLocaleString("pt-BR")} / {limiteHtml.toLocaleString("pt-BR")} caracteres</small>
          </div>
          <p>Cole código HTML ou conteúdo formatado. A prévia acompanha a digitação.</p>
          <textarea id="chat-print-html" ref={textarea} value={html} maxLength={limiteHtml} spellCheck={false}
            disabled={salvando} onChange={e => atualizar(e.target.value, true)}
            onPaste={e => {
              const puro = e.clipboardData.getData("text/plain");
              const formatado = e.clipboardData.getData("text/html");
              if (!formatado || /^\s*</.test(puro)) return;
              e.preventDefault();
              inserir(formatado);
            }} />
          </>}
          </>}
        </div>
        {modo !== "edição" && <section ref={painelPrevia} tabIndex={-1}
          className="chat-print-editor-visualizacao" aria-label="Visualização do documento">
          <PreviaHtmlImpressao documento={verProposta && previaProposta ? previaProposta.documento : documento} editor
            incompleta={verProposta && previaProposta ? !!erroProposta :
              !!desconhecidos.length || (html === padrao && !!origem.pendenciasNativas?.length)}
            topo={<div className="chat-print-visualizacao-topo">
              <h3>Prévia {htmlPrevia !== html && <small role="status">Atualizando…</small>}</h3>
              {previaProposta && <div className="chat-print-segmentado" role="group" aria-label="Versão em prévia">
                <button type="button" aria-pressed={!verProposta} onClick={() => setVerProposta(false)}>Rascunho</button>
                <button type="button" aria-pressed={verProposta} onClick={() => setVerProposta(true)}>Proposta da IA</button>
              </div>}
            </div>}
            avisos={<>
              {verProposta && proposta && <div className="chat-print-aplicar-proposta">
                <p>{proposta === html ? "Esta proposta já está no rascunho." : propostaDesatualizada
                  ? "O rascunho foi editado depois desta proposta. Gere um novo ajuste para usar a versão atual."
                  : "Os próximos ajustes partem desta proposta. O rascunho só muda ao aplicar."}</p>
                <button className="chat-print-primario" type="button"
                  disabled={salvando || consultando || !!erroProposta || propostaDesatualizada || proposta === html}
                  onClick={() => { if (atualizar(proposta)) setVerProposta(false); }}>
                  Aplicar ao rascunho
                </button>
              </div>}
              {desconhecidos.length > 0 && <p className="chat-print-error" role="status">Variáveis desconhecidas: {desconhecidos.join(", ")}.</p>}
              {html === padrao && !!origem.pendenciasNativas?.length && <details className="chat-print-aviso">
                <summary>{origem.pendenciasNativas.length} {origem.pendenciasNativas.length === 1 ? "recurso nativo pendente" : "recursos nativos pendentes"} para impressão</summary>
                <ul>{origem.pendenciasNativas.map(item => <li key={item}>{item}</li>)}</ul>
              </details>}
              {camposSemValor.length > 0 && <details className="chat-print-aviso chat-print-campos-sem-valor">
                <summary>{camposSemValor.length} {camposSemValor.length === 1 ? "campo sem valor na prévia" : "campos sem valor na prévia"}</summary>
                <ul>{camposSemValor.map(item => <li key={item.nome}>{item.rotulo}</li>)}</ul>
              </details>}
            </>} />
        </section>}
      </div>
      {modo === "edição" && desconhecidos.length > 0 && <p className="chat-print-error" role="status">Variáveis desconhecidas: {desconhecidos.join(", ")}.</p>}
      {erro && <p className="chat-print-error" role="alert">{erro}</p>}
      <div className="chat-print-editor-rodape">
        <p>
          <span className="chat-print-estado-ponto" data-estado={estado} aria-hidden="true" />
          {salvo && !alterado ? "Layout salvo para esta variante." : alterado ? "Alterações pendentes" : "Layout atualizado"}
          <kbd>Ctrl+S</kbd> salva
        </p>
        <div className="chat-print-actions">
          <button type="button" disabled={salvando || html === padrao} onClick={() => atualizar(padrao)}>Carregar padrão</button>
          <button className="chat-print-primario" type="button" disabled={!podeSalvar}
            onClick={() => void gravar()}>{salvando ? "Salvando…" : "Salvar layout"}</button>
        </div>
      </div>
    </section>
  );
}
