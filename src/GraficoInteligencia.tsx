import { useId, useState, type CSSProperties } from "react";
import type { ResultadoGrafico } from "./graficosInteligencia";

const estilos = [
  { id: "barras", nome: "Barras", icone: "M4 5h11M4 9h7M4 13h9" },
  { id: "colunas", nome: "Colunas", icone: "M5 13V8m4 5V4m4 9V6" },
  { id: "linhas", nome: "Linhas", icone: "M3 13c3 0 3-6 6-6s3 3 6-3" },
] as const;

const valorFormatado = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 6 });
const escalaFormatada = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 2 });

function calcularEscala(valores: number[], teto?: number) {
  const menor = Math.min(0, ...valores);
  if (teto && menor === 0 && valores.every(valor => valor <= teto)) {
    return { minimo: 0, maximo: teto, divisoes: 4, marcas: [0, teto / 4, teto / 2, teto * .75, teto] };
  }
  const maior = Math.max(0, ...valores);
  if (menor === maior) return { minimo: 0, maximo: 0, divisoes: 0, marcas: [0] };

  const intervalo = (maior - menor) / 4;
  const magnitude = 10 ** Math.floor(Math.log10(intervalo));
  const unidade = ([1, 2, 2.5, 5].find(fator => fator * magnitude >= intervalo) ?? 10) * magnitude;
  const inicio = Math.floor(menor / unidade);
  const fim = Math.ceil(maior / unidade);
  return {
    minimo: inicio * unidade,
    maximo: fim * unidade,
    divisoes: fim - inicio,
    marcas: Array.from({ length: fim - inicio + 1 }, (_, i) => (inicio + i) * unidade),
  };
}

function tracarSerie(valores: (number | null)[], posicao: (valor: number) => number) {
  const trechos: { x: number; y: number }[][] = [];
  let trecho: { x: number; y: number }[] = [];
  for (const [indice, valor] of valores.entries()) {
    if (valor === null) {
      trecho = [];
      continue;
    }
    if (!trecho.length) trechos.push(trecho);
    trecho.push({ x: 50 + 100 * indice, y: 100 - posicao(valor) });
  }
  const base = 100 - posicao(0);
  const desenho = trechos.map(([primeiro, ...restantes]) => {
    if (!restantes.length) return { linha: `M ${primeiro.x - 8} ${primeiro.y} h 16`, area: "" };
    const linha = restantes.reduce((d, ponto, i) => {
      const anterior = i ? restantes[i - 1] : primeiro;
      const meio = ponto.x - 50;
      return `${d} C ${meio} ${anterior.y}, ${meio} ${ponto.y}, ${ponto.x} ${ponto.y}`;
    }, `M ${primeiro.x} ${primeiro.y}`);
    return { linha, area: `${linha} V ${base} H ${primeiro.x} Z` };
  });
  return { linha: desenho.map(t => t.linha).join(" "), area: desenho.map(t => t.area).join(" ") };
}

export function GraficoInteligencia({ dados }: { dados: ResultadoGrafico }) {
  const titulo = useId();
  const gradiente = useId();
  const [visao, selecionarVisao] = useState(0);
  const [estiloPreferido, selecionarEstilo] = useState("barras");
  const [grupoPreferido, selecionarGrupo] = useState("");
  const { visoes, filtro } = dados;
  const { nome, series, grupos, unidade, teto, contagem, linhas } = visoes[visao];
  const estilo = estiloPreferido === "linhas" && !linhas ? "barras" : estiloPreferido;
  const vertical = estilo !== "barras";
  const grupo = grupos.find(opcao => opcao.nome === grupoPreferido) ?? grupos[0];
  const itens = grupo?.itens ?? [];
  const valores = itens.flatMap(item => item.valores).filter(valor => valor !== null);
  const { minimo, maximo, divisoes, marcas } = calcularEscala(valores, teto);
  const larguraValor = Math.max(5, ...valores.map(valor => valorFormatado.format(valor).length));
  const posicao = (valor: number) => 100 * (valor - minimo) / (maximo - minimo || 1);
  const zero = posicao(0);
  const curvas = estilo === "linhas" ? series.map((serie, i) => ({
    serie, indice: i, ...tracarSerie(itens.map(item => item.valores[i]), posicao),
  })).reverse() : [];
  const contexto = [unidade, contagem && `${itens.length} ${contagem[itens.length === 1 ? 0 : 1]}`]
    .filter(Boolean).join(" · ");
  const eixo = <div className="ma-int-grafico-eixo" aria-hidden="true">
    {marcas.map(valor => <span key={valor} data-zero={valor === 0}
      title={valorFormatado.format(valor)}
      style={{ "--posicao": `${posicao(valor)}%` } as CSSProperties}>
      {Math.abs(valor) < 1000 ? valorFormatado.format(valor) : escalaFormatada.format(valor)}
    </span>)}
  </div>;

  return <section className="ma-int-graficos" data-estilo={estilo} aria-labelledby={titulo}>
    <header className="ma-int-grafico-cabecalho">
      <div className="ma-int-grafico-topo">
        <div className="ma-int-grafico-titulo">
          <span className="ma-int-grafico-icone" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="1.6"
              strokeLinecap="round" strokeLinejoin="round"><path d="M4 18h16M6 14v-3m4 3V7m4 7V9m4 5V4"/></svg>
          </span>
          <h3 id={titulo}>{dados.titulo}</h3>
        </div>
        <div className="ma-int-grafico-formatos" role="group" aria-label="Estilo do gráfico">
          {estilos.filter(opcao => opcao.id !== "linhas" || linhas).map(opcao => <button key={opcao.id} type="button" aria-pressed={estilo === opcao.id}
            onClick={() => selecionarEstilo(opcao.id)}>
            <svg viewBox="0 0 18 18" width="17" height="17" fill="none" stroke="currentColor"
              strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><path d={opcao.icone}/></svg>
            {opcao.nome}
          </button>)}
        </div>
      </div>
      {(visoes.length > 1 || filtro) && <div className="ma-int-grafico-opcoes">
        {visoes.length > 4 ? <label className="ma-int-grafico-filtro">
          <span>Métrica</span>
          <select value={visao} onChange={e => selecionarVisao(Number(e.target.value))}>
            {visoes.map((opcao, i) => <option key={opcao.nome} value={i}>{opcao.nome}</option>)}
          </select>
        </label> : visoes.length > 1 && <div className="ma-int-grafico-metricas" role="group" aria-label="Dados para comparar">
          {visoes.map((opcao, i) => <button key={opcao.nome} type="button" aria-pressed={visao === i}
            onClick={() => selecionarVisao(i)}>{opcao.nome}</button>)}
        </div>}
          {filtro && <label className={`ma-int-grafico-filtro${filtro === "Moeda" ? " ma-int-grafico-moeda" : ""}`}>
            <span>{filtro}</span>
            <select value={grupo?.nome ?? ""} disabled={!grupos.length} onChange={e => selecionarGrupo(e.target.value)}>
              {!grupos.length && <option value="">Sem dados</option>}
              {grupos.map(opcao => <option key={opcao.nome}>{opcao.nome}</option>)}
            </select>
          </label>}
      </div>}
    </header>
    {itens.length ? <div className="ma-int-grafico-canvas">
      <div className="ma-int-grafico-metadados">
        <ul className="ma-int-grafico-legenda" aria-label="Legenda">
          {series.map((serie, i) => <li key={serie} data-serie={i}>{serie}</li>)}
        </ul>
        {contexto && <span className="ma-int-grafico-contexto">{contexto}</span>}
      </div>
      <div className={`ma-int-grafico-quadro ma-int-grafico-${estilo}${vertical ? " ma-int-grafico-vertical" : ""}`} style={{
        "--zero": `${zero}%`,
        "--zero-topo": 1 - zero / 100,
        "--largura-valor": `${larguraValor}ch`,
        "--passo": `${divisoes ? 100 / divisoes : 100}%`,
        "--largura-plot": `${100 * itens.length}px`,
      } as CSSProperties}>
        {vertical && eixo}
        <div key={`${visao}-${grupo?.nome}-${estilo}`} className="ma-int-grafico-area"
          role="region" tabIndex={0} aria-label={[nome, grupo?.nome, unidade].filter(Boolean).join(" · ")}>
          {!vertical && <div className="ma-int-grafico-escala">{eixo}</div>}
          <div className="ma-int-grafico-plot">
            {curvas.length > 0 && <svg className="ma-int-grafico-curvas" viewBox={`0 0 ${100 * itens.length} 100`}
              preserveAspectRatio="none" aria-hidden="true">
              <defs><linearGradient id={gradiente} x2="0" y2="100%">
                <stop offset="0%" stopColor="var(--grafico-acento)" stopOpacity=".20"/>
                <stop offset="100%" stopColor="var(--grafico-acento)" stopOpacity="0"/>
              </linearGradient></defs>
              {curvas[0].area && <path className="ma-int-grafico-preenchimento" fill={`url(#${gradiente})`} d={curvas[0].area}/>}
              {curvas.map(curva => <path key={curva.serie} className="ma-int-grafico-curva" data-serie={curva.indice}
                data-principal={curva === curvas[0]} vectorEffect="non-scaling-stroke" d={curva.linha}/>)}
            </svg>}
            <ul className="ma-int-grafico-itens">
              {itens.map((item, i) => <li className="ma-int-grafico-item" key={i}>
                <strong>{item.rotulo}{item.detalhe && <small>{item.detalhe}</small>}</strong>
                <ul className="ma-int-grafico-series">
                  {item.valores.map((valor, j) => {
                    const pos = valor === null ? zero : posicao(valor);
                    const texto = valor === null ? "—" : valorFormatado.format(valor);
                    return <li key={series[j]} data-serie={j}>
                      <span className="ma-int-grafico-trilho" aria-hidden="true">
                        {estilo !== "linhas" && valor !== null && <span className="ma-int-grafico-marca" data-zero={valor === 0} style={{
                          "--inicio": `${Math.min(pos, zero)}%`,
                          "--tamanho": `${Math.abs(pos - zero)}%`,
                        } as CSSProperties}/>}
                      </span>
                      <span className="ma-int-grafico-valor" data-ausente={valor === null} title={`${series[j]} · ${texto}`}>
                        <span className="ma-int-grafico-sr">{series[j]} · {valor === null && "Sem valor"}</span>
                        <span aria-hidden={valor === null || undefined}>{texto}</span>
                      </span>
                    </li>;
                  })}
                </ul>
              </li>)}
            </ul>
          </div>
        </div>
      </div>
    </div> : <p className="ma-int-grafico-vazio" role="status">{filtro === "Moeda"
      ? "Nenhum valor com moeda identificada para exibir neste gráfico."
      : "Nenhum valor disponível para exibir neste gráfico."}</p>}
    {dados.nota && <p className="ma-int-grafico-nota">{dados.nota}</p>}
  </section>;
}
