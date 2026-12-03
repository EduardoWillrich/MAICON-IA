import { useEffect, useRef, useState } from "react";
import type { ModoAssistentePdf, SugestaoImpressao, TesteSelectImpressao } from "./htmlModeloImpressao";

const pedidos = [
  { rotulo: "Montar a partir do modelo", dica: "Recria o corpo no padrão Maicon", modo: "montar", texto: "Monte o documento no padrão Maicon. Preserve o conteúdo do modelo e use os campos disponíveis para os dados variáveis." },
  { rotulo: "Padronizar o visual", dica: "Organiza o rascunho em seções", modo: "ajustar", texto: "Ajuste o layout atual ao padrão visual do Maicon. Organize as informações em seções e preserve as cláusulas e variáveis existentes." },
  { rotulo: "Revisar campos", dica: "Confere campos e monta o SELECT", modo: "ajustar", texto: "Revise os campos do modelo. Identifique o que está disponível no HeadCargo e proponha o SELECT dos campos pertinentes." },
] as const;

const modos: { valor: ModoAssistentePdf; rotulo: string; dica: string }[] = [
  { valor: "montar", rotulo: "Montar", dica: "Gera o corpo do documento a partir do modelo." },
  { valor: "ajustar", rotulo: "Ajustar rascunho", dica: "Altera o rascunho atual e devolve o layout completo." },
];

type AbaProposta = "campos" | "consulta" | "resultado";

export function AssistenteLayoutImpressao({ comProcesso, bloqueado, sugerir, testar, mostrarProposta, erroProposta, propostaAplicada, camposDisponiveis }: {
  comProcesso: boolean;
  bloqueado: boolean;
  sugerir: (objetivo: string, modo: ModoAssistentePdf, sinal: AbortSignal) => Promise<SugestaoImpressao>;
  testar: (campos: string[], sinal: AbortSignal) => Promise<TesteSelectImpressao>;
  mostrarProposta: (html: string, focar?: boolean) => void;
  erroProposta: string;
  propostaAplicada: boolean;
  camposDisponiveis: { nome: string; rotulo: string }[];
}) {
  const [objetivo, setObjetivo] = useState("");
  const [modo, setModo] = useState<ModoAssistentePdf>("montar");
  const [sugestao, setSugestao] = useState<SugestaoImpressao | null>(null);
  const [resultado, setResultado] = useState<TesteSelectImpressao | null>(null);
  const [aba, setAba] = useState<AbaProposta>("campos");
  const [ocupado, setOcupado] = useState("");
  const [erro, setErro] = useState("");
  const [inicio, setInicio] = useState(0);
  const [agora, setAgora] = useState(0);
  const [duracao, setDuracao] = useState(0);
  const requisicao = useRef<AbortController | null>(null);
  useEffect(() => () => requisicao.current?.abort(), []);
  useEffect(() => {
    if (!ocupado) return;
    const relogio = window.setInterval(() => setAgora(Date.now()), 1000);
    return () => window.clearInterval(relogio);
  }, [ocupado]);

  function rotuloDoCampo(nome: string) {
    const chave = nome.toLowerCase();
    return camposDisponiveis.find(c => c.nome.toLowerCase() === chave || c.nome.toLowerCase().endsWith("." + chave))?.rotulo
      ?? (nome.split(".").at(-1) ?? nome).replaceAll("_", " ");
  }

  async function executar(mensagem: string, acao: (sinal: AbortSignal) => Promise<void>) {
    const controle = new AbortController();
    requisicao.current = controle;
    const comeco = Date.now();
    setInicio(comeco);
    setAgora(comeco);
    setOcupado(mensagem);
    setErro("");
    try {
      await acao(controle.signal);
      if (!controle.signal.aborted) setDuracao(Date.now() - comeco);
    } catch (e) {
      if (controle.signal.aborted) return;
      setErro(e instanceof DOMException && e.name === "TimeoutError"
        ? "A IA demorou demais para responder. Tente um pedido mais específico."
        : e instanceof Error ? e.message : "Não foi possível concluir o pedido.");
    } finally {
      if (requisicao.current === controle) setOcupado("");
    }
  }

  function cancelar() {
    requisicao.current?.abort();
    requisicao.current = null;
    setOcupado("");
  }

  function gerar() {
    if (bloqueado || ocupado || !objetivo.trim()) return;
    void executar(comProcesso ? "Montando a proposta e consultando os campos" : "Montando a proposta", async sinal => {
      const proxima = await sugerir(objetivo.trim(), modo, sinal);
      if (sinal.aborted) return;
      setSugestao(proxima);
      setResultado(proxima.teste ?? null);
      setAba(proxima.campos.length ? "campos" : "consulta");
      if (proxima.html) {
        mostrarProposta(proxima.html);
        setModo("ajustar");
      }
    });
  }

  function testarConsulta() {
    if (!sugestao?.select || !comProcesso || bloqueado || ocupado) return;
    void executar("Testando a consulta no HeadCargo", async sinal => {
      const dados = await testar(sugestao.campos, sinal);
      if (sinal.aborted) return;
      setResultado(dados);
      setAba("resultado");
    });
  }

  const linhas = Object.entries(resultado?.linha ?? {});
  const segundos = Math.max(0, Math.round((agora - inicio) / 1000));

  return <section className="chat-print-assistente" aria-labelledby="chat-print-assistente-titulo">
    <header>
      <h3 id="chat-print-assistente-titulo">Monte o modelo com a IA</h3>
      <p>Escolha uma ideia ou descreva o documento. A IA usa o padrão Maicon e os campos do HeadCargo.</p>
    </header>
    <div className="chat-print-atalhos-ia" role="group" aria-label="Ideias para começar">
      {pedidos.map(item => <button type="button" key={item.rotulo} disabled={bloqueado || !!ocupado}
        aria-pressed={objetivo === item.texto} onClick={() => { setObjetivo(item.texto); setModo(item.modo); }}>
        <strong>{item.rotulo}</strong><span>{item.dica}</span>
      </button>)}
    </div>
    <form onSubmit={e => { e.preventDefault(); gerar(); }}>
      <label className="chat-print-campo">O que você quer montar?
        <textarea value={objetivo} onChange={e => setObjetivo(e.target.value)} rows={3} maxLength={2000} required
          disabled={bloqueado || !!ocupado}
          onKeyDown={e => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); gerar(); } }}
          placeholder="Ex. Monte um aviso de chegada com cliente, origem, destino e previsão de chegada."/>
      </label>
      <div className="chat-print-comandos-ia">
        <div className="chat-print-modos-ia" role="radiogroup" aria-label="Tipo de trabalho">
          {modos.map(item => <button type="button" role="radio" key={item.valor} aria-checked={modo === item.valor}
            title={item.dica} disabled={bloqueado || !!ocupado} onClick={() => setModo(item.valor)}>{item.rotulo}</button>)}
        </div>
        <small title="Ctrl+Enter para gerar">{objetivo.length}/2000</small>
        <button className="chat-print-primario" type="submit" disabled={bloqueado || !!ocupado || !objetivo.trim()}>Gerar proposta</button>
      </div>
    </form>
    {ocupado && <div className="chat-print-progresso-ia" role="status" aria-live="polite">
      <span className="chat-print-giro" aria-hidden="true" />
      <p><strong>{ocupado}…</strong><span>{segundos}s{segundos >= 20 ? " · documentos longos levam até um minuto" : ""}</span></p>
      <button type="button" onClick={cancelar}>Cancelar</button>
    </div>}
    {erro && <p className="chat-print-error" role="alert">{erro}</p>}
    {sugestao && <section className="chat-print-proposta-ia" aria-label="Resultado da IA">
      <header className="chat-print-proposta-topo">
        <h4>Proposta da IA {duracao > 0 && <small>{Math.max(1, Math.round(duracao / 1000))}s</small>}</h4>
        {sugestao.html && <button type="button" onClick={() => mostrarProposta(sugestao.html, true)}>Ver na prévia</button>}
      </header>
      {sugestao.explicacao && <p>{sugestao.explicacao}</p>}
      {sugestao.avisoConsulta && <p role="status">{sugestao.avisoConsulta}</p>}
      {erroProposta && <p className="chat-print-error" role="status">{erroProposta}</p>}
      {propostaAplicada && <p className="chat-print-sucesso" role="status">Proposta aplicada ao rascunho.</p>}
      {(sugestao.campos.length > 0 || sugestao.select) && <div className="chat-print-dados-proposta">
        <nav className="chat-print-abas-proposta" aria-label="Dados da proposta">
          {sugestao.campos.length > 0 && <button type="button" aria-pressed={aba === "campos"} onClick={() => setAba("campos")}>
            Campos <span>{sugestao.campos.length}</span>
          </button>}
          {sugestao.select && <button type="button" aria-pressed={aba === "consulta"} onClick={() => setAba("consulta")}>Consulta</button>}
          {resultado && <button type="button" aria-pressed={aba === "resultado"} onClick={() => setAba("resultado")}>Valores no HeadCargo</button>}
        </nav>
        {aba === "campos" && <ul className="chat-print-lista-dados">
          {sugestao.campos.map(campo => <li key={campo}><strong>{rotuloDoCampo(campo)}</strong><code>{campo}</code></li>)}
        </ul>}
        {aba === "consulta" && <section className="chat-print-consulta-proposta" aria-label="Consulta HeadCargo">
          <div className="chat-print-consulta-topo">
            <p>{resultado ? "Consulta validada no processo da prévia." : comProcesso ? "Consulte os valores dos campos no processo da prévia." : "Carregue um processo nos dados da prévia para testar a consulta."}</p>
            <button className="chat-print-primario" type="button" disabled={bloqueado || !!ocupado || !comProcesso}
              onClick={testarConsulta}>Testar no HeadCargo</button>
          </div>
          <details className="chat-print-codigo-consulta">
            <summary>Ver código SQL</summary>
            <pre>{resultado?.select ?? sugestao.select}</pre>
          </details>
        </section>}
        {aba === "resultado" && resultado && <section className="chat-print-consulta-proposta" aria-label="Valores retornados">
          <div className="chat-print-consulta-topo">
            <p role="status">{linhas.length} {linhas.length === 1 ? "campo retornado" : "campos retornados"}</p>
            <button type="button" disabled={bloqueado || !!ocupado || !comProcesso} onClick={testarConsulta}>Testar novamente</button>
          </div>
          <dl className="chat-print-select-resultado">
            {linhas.map(([nome, valor]) => <div key={nome}><dt>{rotuloDoCampo(nome)}</dt>
              <dd>{valor == null || valor === "" ? <span className="chat-print-valor-vazio">Sem valor</span> : String(valor)}</dd>
            </div>)}
          </dl>
        </section>}
      </div>}
    </section>}
  </section>;
}
