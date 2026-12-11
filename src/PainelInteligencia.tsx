import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { CabecalhoResposta } from "./RespostaTexto";
import { lerTokenGmailValido } from "./sessao";
import { MapaEmbarque, type MapaEmbarqueDados } from "./MapaEmbarque";
import { MapaCarteira } from "./MapaCarteira";
import { AnexoInteligencia, type EvidenciaDocumental } from "./AnexoInteligencia";
import { consultaInteligencia } from "./consultaInteligencia";
import { AcoesCotacaoMaritima } from "./CotacaoMaritima";
import type { ArmadorParaCotacao, PedidoCotacaoMaritima, RotaMaritima } from "./modeloCotacaoMaritima";
import { GraficoInteligencia } from "./GraficoInteligencia";
import { graficosDoResultado, type ResultadoGrafico } from "./graficosInteligencia";
import "./estilos/inteligencia.css";

type Celula = string | number | boolean | null;
type Tabela = {titulo:string;linhas:Record<string,Celula>[];limite?:number};
type Fonte = {id:string;tipo:string;titulo:string;trecho:string;data?:string;pagina?:number;arquivo?:number;url?:string};
type CampoPorto = "origem" | "destino";
type Porto = {valor:string;rotulo:string};
type Resultado = {titulo?:string;resposta?:string;nota?:string;linhas?:Tabela["linhas"];limite?:number;tabelas?:Tabela[];fontes?:Fonte[];periodo?:{de:string;ate:string};evidencias?:Record<string,EvidenciaDocumental[]>;portos?:Record<CampoPorto,Porto[]>;rota?:RotaMaritima;destinatarios?:string[];armadores?:ArmadorParaCotacao[]};

const ferramentas = [
  {id:"fontes",nome:"Busca com fontes",dica:"Pesquise mensagens, propostas e anexos.",processo:true},
  {id:"mapa",nome:"Mapa da carga",dica:"Veja a rota e os eventos do embarque.",processo:true},
  {id:"simulador",nome:"Simulador de atrasos",dica:"Veja como um atraso afeta os prazos.",processo:true},
  {id:"documentos",nome:"Checklist documental",dica:"Confira quais documentos estão pendentes.",processo:true},
  {id:"custos",nome:"Conferência antes de faturar",dica:"Revise as diferenças entre as taxas da oferta e os lançamentos do processo.",processo:true},
  {id:"itens_carga",nome:"Itens da carga",dica:"Confira volumes, cubagem e pesos das embalagens.",processo:true},
  {id:"gargalos",nome:"Análise de gargalos",dica:"Identifique etapas lentas ou vencidas.",processo:false},
  {id:"transportadoras",nome:"Ranking de transportadoras",dica:"Compare pontualidade em rotas equivalentes.",processo:false},
  {id:"armadores_rota",nome:"Armadores por rota",dica:"Consulte o histórico marítimo e os contatos de cotação do HeadCargo.",processo:false},
  {id:"plantao",nome:"Passagem de plantão",dica:"Reúna pendências, prazos e responsáveis.",processo:false},
  {id:"relatorio",nome:"Relatórios por pergunta",dica:"Peça uma análise de atrasos ou pontualidade.",processo:false},
] as const;

const formatoData = new Intl.DateTimeFormat("pt-BR",{timeZone:"UTC"});
function formatar(valor:Celula, moeda?:Celula) {
  if (valor == null || valor === "") return "—";
  if (typeof valor === "boolean") return valor ? "Sim" : "Não";
  if (typeof valor === "number") {
    const codigo=typeof moeda==="string"?moeda.trim().toUpperCase():"";
    if (/^[A-Z]{3}$/.test(codigo)) return valor.toLocaleString("pt-BR",{style:"currency",currency:codigo});
    return valor.toLocaleString("pt-BR",{maximumFractionDigits:6});
  }
  if (/^\d{4}-\d{2}-\d{2}T/.test(valor) && Number.isFinite(Date.parse(valor))) return formatoData.format(new Date(valor));
  return valor;
}

function baixar(conteudo:Blob,nome:string) {
  const url=URL.createObjectURL(conteudo);
  const a=document.createElement("a");
  a.href=url;
  a.download=nome;
  a.click();
  window.setTimeout(()=>URL.revokeObjectURL(url),30000);
}

function tabelaCsv(tabela:Tabela) {
  const colunas=Object.keys(tabela.linhas[0]);
  const celula=(valor:Celula)=>{
    const v=typeof valor==="number"?String(valor).replace(".",","):valor==null?"":formatar(valor);
    const protegido = typeof valor === "string" && /^\s*[=+\-@\t\r]/.test(v) ? "'"+v : v;
    return '"'+protegido.replaceAll('"','""')+'"';
  };
  const texto=[colunas.map(c=>celula(c)).join(";"),...tabela.linhas.map(l=>colunas.map(c=>celula(l[c])).join(";"))].join("\r\n");
  baixar(new Blob(["\ufeff",texto],{type:"text/csv;charset=utf-8"}),`maicon-${tabela.titulo.normalize("NFD").replace(/\p{M}/gu,"").replace(/[^a-z0-9]+/gi,"-").toLowerCase()}.csv`);
}

const gruposTaxas = [
  {titulo:"Custos", colunas:[
    {chave:"Moeda de custo", rotulo:"Moeda"},
    {chave:"Custo cotado", rotulo:"Cotado"},
    {chave:"Custo no processo", rotulo:"No processo"},
    {chave:"Diferença de custo", rotulo:"Diferença"},
  ]},
  {titulo:"Cobranças", colunas:[
    {chave:"Moeda da cobrança", rotulo:"Moeda"},
    {chave:"Cobrança cotada", rotulo:"Cotada"},
    {chave:"Cobrança no processo", rotulo:"No processo"},
    {chave:"Diferença de cobrança", rotulo:"Diferença"},
  ]},
];
const colunasTaxas = [
  {chave:"Taxa", rotulo:"Taxa"},
  ...gruposTaxas.flatMap(grupo=>grupo.colunas),
  {chave:"Fatura vinculada à cobrança", rotulo:"Fatura da cobrança"},
  {chave:"Ocorrências iguais", rotulo:"Ocorrências iguais"},
];
const moedasDasTaxas = new Map(gruposTaxas.flatMap(({colunas:[moeda,...valores]})=>
  valores.map(({chave})=>[chave,moeda.chave] as const)
));

function TabelaInteligencia({tabela,evidencias,abrir,cotar}:{tabela:Tabela;evidencias?:Resultado["evidencias"];abrir?:(arquivo:EvidenciaDocumental)=>void;cotar?:(indice:number)=>void}) {
  const titulo=useId();
  const tituloAmpliado=`${titulo}-ampliado`;
  const dialogo=useRef<HTMLDialogElement>(null);
  const sair=useRef<HTMLButtonElement>(null);
  const [ampliada,setAmpliada]=useState(false);
  const chaves=Object.keys(tabela.linhas[0]||{});
  const taxas=chaves.length===colunasTaxas.length&&colunasTaxas.every(coluna=>chaves.includes(coluna.chave));
  const colunas=(taxas?colunasTaxas:chaves.map(chave=>({chave,rotulo:chave}))).map(coluna=>{
    const valores=tabela.linhas.map(linha=>linha[coluna.chave]).filter(valor=>valor!=null&&valor!=="");
    const numerica=(taxas&&coluna.chave!=="Taxa")||(valores.length>0&&valores.every(valor=>typeof valor==="number"));
    const tipo=/^moeda\b/i.test(coluna.chave)?"moeda":
      /^(fatura|fatura da cobrança|fatura vinculada à cobrança|processo|contêiner)$/i.test(coluna.chave)?"codigo":
      numerica?"numero":"texto";
    const colunaMoeda=taxas?moedasDasTaxas.get(coluna.chave):coluna.chave==="Total da fatura"?"Moeda":undefined;
    return {...coluna,tipo,colunaMoeda};
  });
  const cabecalho=({chave,rotulo,tipo}:typeof colunas[number],rowSpan?:number)=>
    <th scope="col" rowSpan={rowSpan} key={chave} data-tipo={tipo} data-grupo={taxas&&chave==="Moeda da cobrança"}
      className={taxas&&chave==="Taxa"?"ma-int-coluna-fixa":undefined}>
      <span className="ma-int-tabela-rotulo">{rotulo}</span>
    </th>;
  const topo=(telaCheia:boolean)=><div className="ma-int-table-head">
      <div>
        <h3 id={telaCheia?tituloAmpliado:titulo}>{tabela.titulo}</h3>
        {chaves.length>0&&<span className="ma-int-tabela-contagem">
          {tabela.linhas.length.toLocaleString("pt-BR")} {tabela.linhas.length===1?"registro":"registros"}
        </span>}
      </div>
      {chaves.length>0&&<div className="ma-int-tabela-acoes">
        <button className="ma-int-tabela-exportar" type="button" onClick={()=>tabelaCsv(tabela)}>
          <svg viewBox="0 0 18 18" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.4"
            strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 3v8m-3-3 3 3 3-3M4 12v3h10v-3"/></svg>
          Baixar CSV
        </button>
        {telaCheia?
          <button className="ma-int-tabela-exportar" type="button" ref={sair} onClick={()=>dialogo.current?.close()}>
            Sair da tela cheia
          </button>:
          <button className="ma-int-tabela-exportar" type="button" aria-haspopup="dialog"
            aria-controls={`${titulo}-dialogo`} onClick={()=>{
              dialogo.current?.showModal();
              sair.current?.focus();
              setAmpliada(true);
            }}>
            <svg viewBox="0 0 18 18" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.4"
              strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 3H3v4m8-4h4v4M3 11v4h4m8-4v4h-4"/></svg>
            Tela cheia
          </button>}
      </div>}
    </div>;
  const conteudo=(tituloRegiao:string)=><>
    {chaves.length>0?<div className="ma-int-overflow" role="region" tabIndex={0} aria-labelledby={tituloRegiao}>
      <table className={taxas?"ma-int-tabela ma-int-tabela-taxas":"ma-int-tabela"}>
      {taxas&&<><colgroup span={1}/>{gruposTaxas.map(grupo=><colgroup key={grupo.titulo} span={grupo.colunas.length}/>)}<colgroup span={1}/><colgroup span={1}/></>}
      <thead>{taxas?<>
        <tr>
          {cabecalho(colunas[0],2)}
          {gruposTaxas.map(grupo=><th className="ma-int-tabela-grupo" key={grupo.titulo} scope="colgroup" colSpan={grupo.colunas.length}>{grupo.titulo}</th>)}
          {colunas.slice(-2).map(coluna=>cabecalho(coluna,2))}
        </tr>
        <tr>{colunas.slice(1,-2).map(coluna=>cabecalho(coluna))}</tr>
      </>:<tr>{colunas.map(coluna=>cabecalho(coluna))}{cotar&&<th scope="col">Cotação</th>}</tr>}</thead>
      <tbody>{tabela.linhas.map((linha,i)=><tr key={i}>{colunas.map(({chave,tipo,colunaMoeda})=>{
        const valor=linha[chave];
        if(taxas&&chave==="Taxa")return <th scope="row" key={chave} className="ma-int-coluna-fixa">
          <span className="ma-int-tabela-valor">{formatar(valor)}</span>
        </th>;
        const anexos=chave==="Evidências"&&typeof linha.Documento==="string"?evidencias?.[linha.Documento]:undefined;
        const destaque=typeof valor==="number"&&(chave.startsWith("Diferença")&&valor!==0||chave==="Ocorrências iguais"&&valor>1);
        return <td key={chave} data-tipo={tipo} data-grupo={taxas&&chave==="Moeda da cobrança"?true:undefined}>
          {anexos?.length&&abrir?<ul className="ma-int-evidencias">
            {anexos.map(a=><li key={a.id}>{a.disponivel?
              <button type="button" onClick={()=>abrir(a)} aria-label={`Visualizar ${a.nome}`}>{a.nome} <span aria-hidden="true">↗</span></button>
              :<span>{a.nome} <small>(visualização indisponível)</small></span>}</li>)}
          </ul>:<span className="ma-int-tabela-valor" data-vazio={valor==null||valor===""}
            data-destaque={destaque}>{formatar(valor,colunaMoeda?linha[colunaMoeda]:undefined)}</span>}
        </td>;
      })}{cotar&&<td><button type="button" className="ma-int-cotar" aria-label={`Cotar com ${linha.Armador}`}
        onClick={()=>{dialogo.current?.close();cotar(i);}}>Cotar</button></td>}</tr>)}</tbody>
    </table></div>:<p className="ma-int-tabela-nota">Nenhum registro encontrado com os dados informados.</p>}
    {tabela.limite!==undefined&&tabela.linhas.length>=tabela.limite&&<p className="ma-int-tabela-nota">Resultado limitado a {tabela.limite} registros. Refine os filtros para consultar outros registros.</p>}
  </>;
  return <>
    <section className="ma-int-bloco" aria-labelledby={titulo}>
      {topo(false)}
      {conteudo(titulo)}
    </section>
    {chaves.length>0&&<dialog id={`${titulo}-dialogo`} ref={dialogo} className="ma-int-bloco ma-int-tabela-dialogo"
      aria-labelledby={tituloAmpliado} onClose={()=>setAmpliada(false)}>
      {topo(true)}
      {ampliada&&conteudo(tituloAmpliado)}
    </dialog>}
  </>;
}

const periodoAtual=()=>{
  const ate=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Sao_Paulo"}).format(new Date());
  const de=new Date(Date.parse(ate)-89*86400000).toISOString().slice(0,10);
  return {de,ate};
};

type FerramentaId = typeof ferramentas[number]["id"];
type Ferramenta = {id:FerramentaId;nome:string;dica:string;processo:boolean};
type Consulta = {id:string;nome:string;processo:boolean};

const iconesFerramentas: Record<FerramentaId, string> = {
  fontes: "M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM15.2 15.2 20 20",
  mapa: "m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Zm6-3v15m6-12v15",
  simulador: "M12 7v5l3 2m6-2a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
  documentos: "M9 5H6a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1h-3m-6-2h6v4H9zM8.5 14l2 2 5-5",
  custos: "M5 3h14v18l-3-2-4 2-4-2-3 2V3Zm4 5h6m-6 4h6m-6 4h2",
  itens_carga: "m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3ZM4 7.5l8 4.5 8-4.5M12 12v9m-4-15.75 8 4.5",
  gargalos: "M4 5h16l-6 8v5l-4 2v-7L4 5Z",
  transportadoras: "M4 20h16M6 20v-6h4v6m0 0V5h4v15m0 0V10h4v10",
  armadores_rota: "M3 17l3 3h12l3-3-2-5H5l-2 5Zm4-5V8h10v4m-5-4V4m-3 2h6M3 17h18",
  plantao: "M4 8h15m-3-3 3 3-3 3m4 5H5m3-3-3 3 3 3",
  relatorio: "M14 3H6v18h12V7l-4-4Zm0 0v5h4m-9 4h6m-6 4h4",
};

const consultas:Partial<Record<FerramentaId,Consulta[]>> = {
  mapa:[
    {id:"mapa",nome:"Rota e eventos",processo:true},
    {id:"devolucoes",nome:"Devolução de contêineres",processo:false},
  ],
  documentos:[
    {id:"documentos",nome:"Documentos do processo",processo:true},
    {id:"vgm_lacre",nome:"VGM e lacres",processo:true},
  ],
  custos:[
    {id:"custos",nome:"Taxas e faturas",processo:true},
    {id:"oferta_embarque",nome:"Oferta × embarque",processo:true},
    {id:"peso_aereo",nome:"Peso taxado aéreo",processo:true},
  ],
  plantao:[
    {id:"plantao",nome:"Resumo da carteira",processo:false},
    {id:"janelas",nome:"Janelas de coleta e entrega",processo:false},
  ],
};

function periodoJanelas() {
  const hoje=Date.parse(periodoAtual().ate);
  const dias=30*86400000;
  return {de:new Date(hoje-dias).toISOString().slice(0,10),ate:new Date(hoje+dias).toISOString().slice(0,10)};
}

function SeletorFerramenta({ativo,disponiveis,aoEscolher}:{ativo:Ferramenta;disponiveis:readonly Ferramenta[];aoEscolher:(valor:Ferramenta)=>void}) {
  const [aberto,setAberto]=useState(false);
  const base=useRef<HTMLDivElement>(null);
  const gatilho=useRef<HTMLButtonElement>(null);
  const opcoes=useRef<Array<HTMLButtonElement|null>>([]);
  const menuId=useId();

  useEffect(()=>{
    if(!aberto)return;
    opcoes.current[disponiveis.findIndex(f=>f.id===ativo.id)]?.focus();
    function fecharFora(e:PointerEvent) {
      if(e.target instanceof Node&&!base.current?.contains(e.target))setAberto(false);
    }
    document.addEventListener("pointerdown",fecharFora);
    return ()=>document.removeEventListener("pointerdown",fecharFora);
  },[aberto,ativo.id,disponiveis]);

  function navegar(e:KeyboardEvent<HTMLDivElement>) {
    if(e.key==="Escape"&&aberto) {
      e.preventDefault();
      e.stopPropagation();
      setAberto(false);
      gatilho.current?.focus();
      return;
    }
    if(!["ArrowDown","ArrowUp","Home","End"].includes(e.key))return;
    e.preventDefault();
    if(!aberto){setAberto(true);return;}
    const atual=opcoes.current.indexOf(document.activeElement as HTMLButtonElement);
    const total=disponiveis.length;
    const passo=e.key==="ArrowUp"?-1:1;
    const destino=e.key==="Home"?0:e.key==="End"?total-1:(atual+passo+total)%total;
    opcoes.current[destino]?.focus();
  }

  return <div className="ma-int-ferramentas-menu" ref={base}
    onKeyDown={navegar} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setAberto(false);}}>
    <button className="ma-int-menu-gatilho" type="button" ref={gatilho}
      aria-label={`Ferramenta de inteligência: ${ativo.nome}`} aria-expanded={aberto}
      aria-haspopup="listbox" aria-controls={menuId} onClick={()=>setAberto(v=>!v)}>
      <span>{ativo.nome}</span><i className="ma-int-menu-seta" aria-hidden/>
    </button>
    <ul className="ma-int-menu-opcoes" id={menuId} role="listbox" aria-label="Ferramentas de inteligência" hidden={!aberto}>
      {disponiveis.map((f,i)=><li role="presentation" key={f.id}>
        <button type="button" role="option" aria-selected={f.id===ativo.id} tabIndex={-1}
          ref={el=>{opcoes.current[i]=el;}} onClick={()=>{setAberto(false);aoEscolher(f);}}>
          <span>{f.nome}</span>{f.id===ativo.id&&<i className="ma-int-menu-check" aria-hidden/>}
        </button>
      </li>)}
    </ul>
  </div>;
}
type Turno = {
  id: number;
  pedido: string;
  ferramenta: Consulta;
  processo: string;
  resultado?: Resultado;
  grafico?: ResultadoGrafico;
  mapa?: MapaEmbarqueDados;
  mensagem?: string;
  falha?: boolean;
};

const exemplos: Record<Ferramenta["id"],string> = {
  fontes:"Ex.: IM5944-26 free time",
  mapa:"Ex.: Onde está a carga do IM5944-26?",
  simulador:"Ex.: IM5944-26 com atraso de 3 dias",
  documentos:"Ex.: Checklist do processo IM5944-26",
  custos:"Ex.: Confira os custos do IM5944-26",
  itens_carga:"Ex.: Confira volumes e medidas do IM5944-26",
  gargalos:"Ex.: Quais etapas mais demoraram neste trimestre?",
  transportadoras:"Ex.: Como foi a pontualidade no marítimo nos últimos 30 dias?",
  armadores_rota:"Informe a origem e o destino",
  plantao:"Ex.: Prepare a passagem da carteira dos últimos 30 dias",
  relatorio:"Ex.: Quais clientes tiveram mais atrasos marítimos no trimestre?",
};

function perguntaSugerida(ferramenta:string,numero:string) {
  const processo=numero ? `no processo ${numero}` : "no processo";
  switch(ferramenta) {
    case "fontes": return numero ? `Onde ficou combinado o free time ${processo}?` : "Onde ficou combinado o free time?";
    case "mapa": return numero ? `Onde está a carga do processo ${numero}?` : "Onde está a carga deste processo?";
    case "simulador": return `Qual seria o impacto de um atraso de 3 dias ${processo}?`;
    case "documentos": return `Quais documentos estão disponíveis e quais preciso conferir ${processo}?`;
    case "custos": return `Compare as taxas cotadas, os custos e as faturas ${processo}.`;
    case "oferta_embarque": return `Compare a oferta com o embarque ${processo} e mostre as divergências.`;
    case "peso_aereo": return `Confira os pesos bruto, cubado e taxado ${processo}.`;
    case "vgm_lacre": return `Confira VGM e lacres por contêiner ${processo}.`;
    case "itens_carga": return `Compare os volumes, a cubagem e os pesos dos itens com os totais ${processo}.`;
    case "devolucoes": return "Quais contêineres da carteira vencem nos próximos 3 dias?";
    case "janelas": return "Mostre as janelas de coleta e entrega da carteira.";
    case "gargalos": return "Quais etapas mais demoraram neste trimestre?";
    case "transportadoras": return "Como foi a pontualidade no marítimo nos últimos 30 dias?";
    case "plantao": return "Prepare a passagem de plantão da carteira dos últimos 30 dias.";
    case "relatorio": return "Quais clientes tiveram mais atrasos marítimos neste trimestre?";
    default: return "";
  }
}

type AcoesDocumentos = { imprimir: () => void; editar?: () => void };

function IconeFerramenta({ caminho }: { caminho: string }) {
  return <span className="chat-abertura-icone" aria-hidden="true">
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d={caminho} />
    </svg>
  </span>;
}

function AcoesPdf({acoes}:{acoes?:AcoesDocumentos}) {
  if (!acoes) return null;
  return <>
    <li><button type="button" onClick={acoes.imprimir}>
      <IconeFerramenta caminho="M6 9V3h12v6M6 18H4a1 1 0 0 1-1-1v-6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v6a1 1 0 0 1-1 1h-2M6 14h12v7H6zM17 12h1" />
      <span className="chat-abertura-texto"><strong>Imprimir</strong><small>Gere um PDF a partir de um processo do HeadCargo.</small></span>
    </button></li>
    {acoes.editar && <li><button type="button" onClick={acoes.editar}>
      <IconeFerramenta caminho="M10 21H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7l5 5v3M13 3v5h5M8 12h5m-5 4h2M12.5 21l.7-3.4 5.7-5.7a1.4 1.4 0 0 1 2 2l-5.7 5.7-2.7 1.4z" />
      <span className="chat-abertura-texto"><strong>Editor PDF</strong><small>Edite o layout, consulte os campos e peça ajuda à IA.</small></span>
    </button></li>}
  </>;
}

export function PainelInteligencia({visivel,acoes,documentos,aoCotar}:{visivel:boolean;acoes:readonly string[];documentos?:AcoesDocumentos;aoCotar?:(pedido:PedidoCotacaoMaritima)=>void}) {
  const disponiveis=ferramentas.flatMap(ferramenta=>{
    const permitidas=(consultas[ferramenta.id]??[ferramenta]).filter(opcao=>acoes.includes(opcao.id));
    if (!permitidas.length) return [];
    const principal=acoes.includes(ferramenta.id);
    return [{...ferramenta, nome:principal?ferramenta.nome:permitidas[0].nome,
      dica:principal?ferramenta.dica:permitidas[0].id==="peso_aereo"?"Compare os pesos registrados na oferta e no embarque."
        :permitidas[0].id==="oferta_embarque"?"Confira divergências de carga, rota e equipamentos.":"",
      permitidas}];
  });
  if (!disponiveis.length) return documentos ? <section className="ma-int-chat" hidden={!visivel} aria-label="Inteligência">
    <div className="chat-mensagens ma-int-mensagens"><div className="chat-coluna ma-int-opcoes">
      <h2>Ferramentas</h2>
      <ul className="chat-abertura-opcoes ma-int-grade"><AcoesPdf acoes={documentos}/></ul>
    </div></div>
  </section> : null;
  return <PainelComFerramentas visivel={visivel} disponiveis={disponiveis} documentos={documentos} aoCotar={aoCotar}/>;
}

type FerramentaDisponivel=Ferramenta & {permitidas:Consulta[]};
function PainelComFerramentas({visivel,disponiveis,documentos,aoCotar}:{visivel:boolean;disponiveis:readonly FerramentaDisponivel[];documentos?:AcoesDocumentos;aoCotar?:(pedido:PedidoCotacaoMaritima)=>void}) {
  const idFerramentas=useId();
  const idOpcoesConsulta=useId();
  const query=new URLSearchParams(window.location.search);
  const [ativo,setAtivo]=useState<FerramentaDisponivel>(()=>
    disponiveis.find(f=>f.id===query.get("ferramenta")||f.permitidas.some(c=>c.id===query.get("ferramenta")))??disponiveis[0]);
  const [modo,setModo]=useState<Consulta>(()=>ativo.permitidas.find(c=>c.id===query.get("ferramenta"))??ativo.permitidas[0]);
  const consulta=modo;
  const [numero,setNumero]=useState(query.get("processo") ?? "");
  const [texto,setTexto]=useState(()=>perguntaSugerida(consulta.id,numero));
  const [termoPendente,setTermoPendente]=useState("");
  const [turnos,setTurnos]=useState<Turno[]>([]);
  const [carteira,setCarteira]=useState(false);
  const [gmail,setGmail]=useState(false);
  const [periodoOperacional,setPeriodoOperacional]=useState(periodoAtual);
  const [periodoColetas,setPeriodoColetas]=useState(periodoJanelas);
  const [periodoArmadores,setPeriodoArmadores]=useState(()=>{
    const ate=query.get("ate") || periodoAtual().ate;
    const fim=Date.parse(ate);
    return {de:query.get("de") || (Number.isFinite(fim) ? new Date(fim-364*86400000).toISOString().slice(0,10) : ""),ate};
  });
  const [portos,setPortos]=useState({origem:query.get("origem") ?? "",destino:query.get("destino") ?? ""});
  const porRota=consulta.id==="armadores_rota";
  const periodo=porRota ? periodoArmadores : consulta.id==="janelas" ? periodoColetas : periodoOperacional;
  const setPeriodo=porRota ? setPeriodoArmadores : consulta.id==="janelas" ? setPeriodoColetas : setPeriodoOperacional;
  const [modalidade,setModalidade]=useState("");
  const [filtro,setFiltro]=useState("");
  const [opcoesRecolhidas,setOpcoesRecolhidas]=useState(false);
  const [erroAnexo,setErroAnexo]=useState("");
  const [ocupado,setOcupado]=useState(false);
  const [anexo,setAnexo]=useState<number>();
  const [visualizacao,setVisualizacao]=useState<{arquivo:EvidenciaDocumental;processo:string}>();
  const atual=useRef<AbortController|null>(null);
  const rascunhos=useRef<Partial<Record<string,string>>>({});
  const entrada=useRef<HTMLTextAreaElement>(null);
  const fim=useRef<HTMLDivElement>(null);
  const ultimaResposta=useRef<HTMLDivElement>(null);
  const sequencia=useRef(0);
  useEffect(()=>()=>atual.current?.abort(),[]);
  useEffect(()=>{if(!visivel)setVisualizacao(undefined);},[visivel]);
  useEffect(()=>{
    if(!visivel||!turnos.length)return;
    const ultimo=turnos.at(-1);
    if(ultimo?.mapa||ultimo?.grafico) ultimaResposta.current?.scrollIntoView({block:"start"});
    else fim.current?.scrollIntoView({block:"end"});
  },[turnos,visivel]);

  function escolher(ferramenta:Ferramenta) {
    if(ativo.id===ferramenta.id){
      if(!texto.trim())setTexto(perguntaSugerida(consulta.id,numero));
      entrada.current?.focus();
      return;
    }
    const proxima=disponiveis.find(f=>f.id===ferramenta.id);
    if (!proxima) return;
    trocarConsulta(proxima.permitidas[0]);
    setAtivo(proxima);setModo(proxima.permitidas[0]);setFiltro("");
  }

  function trocarConsulta(proxima:Consulta) {
    if(texto.trim() && texto!==perguntaSugerida(consulta.id,numero))rascunhos.current[consulta.id]=texto;
    else delete rascunhos.current[consulta.id];
    setTermoPendente("");
    setTexto(rascunhos.current[proxima.id] ?? perguntaSugerida(proxima.id,numero));
    entrada.current?.focus();
  }

  async function consultar(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const origem=portos.origem.trim(), destino=portos.destino.trim();
    if (porRota && (!origem || !destino)) return;
    const pedido=porRota ? `${origem} → ${destino}` : texto.trim();
    if (!pedido||atual.current) return;
    const encontrado=porRota ? null : pedido.match(/\b([A-Za-z]{1,4}\d{2,6}-\d{2})(\s+teste)?\b/i);
    const processo=encontrado ? encontrado[1].toUpperCase()+(encontrado[2]?" teste":"") : consulta.processo ? numero : "";
    if(encontrado)setNumero(processo);
    const turno:Turno={id:++sequencia.current,pedido,ferramenta:consulta,processo};
    const completar=(dados:Partial<Turno>)=>setTurnos(itens=>itens.map(item=>item.id===turno.id?{...item,...dados}:item));
    delete rascunhos.current[consulta.id];
    setTurnos(itens=>[...itens,turno]);setTexto("");setErroAnexo("");
    const resto=pedido.replace(encontrado?.[0]||"", "").trim();
    const termo=resto.replace(/^(?:procure|pesquise|busque|buscar|buscar por)\s+/i,"").replace(/^[:;,\s]+|[,:;\s]+$/g,"");
    const diasTextuais=consulta.id==="devolucoes"?pedido.match(/\b(\d+)\s*dias?\b/i):pedido.match(/\b(\d{1,2})\s*dias?\b/i);
    const dias = diasTextuais ? Number(diasTextuais[1]) : /^\d{1,2}$/.test(resto) ? Number(resto) : undefined;
    const termoBusca=termo||termoPendente;
    if (consulta.processo&&!processo) {
      if(ativo.id==="fontes"&&termo)setTermoPendente(termo);
      completar({mensagem:"Qual é o número do processo que você quer consultar?"});
      return;
    }
    if(ativo.id==="fontes"&&!termoBusca){
      completar({mensagem:`O que você quer encontrar em ${processo}? Pode escrever, por exemplo, “free time”.`});
      return;
    }
    if(ativo.id==="simulador"&&!dias) {
      completar({mensagem:`Quantos dias de atraso você quer simular em ${processo}?`});
      return;
    }
    setTermoPendente("");
    const ac=new AbortController();
    atual.current=ac;
    setOcupado(true);
    try {
      const porProcesso=consulta.id==="devolucoes"||consulta.id==="janelas";
      const params=porRota ? {...periodo,origem,destino} : consulta.processo
        ? {numero:processo,termo:termoBusca,dias,...(gmail&&ativo.id==="fontes" ? {incluirGmail:true,gmailToken:lerTokenGmailValido()} : {})}
        : {...periodo,modalidade,filtro,pergunta:pedido,...(porProcesso?{numero:processo||undefined,dias}:{})};
      const dados=await consultaInteligencia<Resultado|MapaEmbarqueDados>({acao:consulta.id,...params},{sinal:ac.signal});
      if(ac.signal.aborted)return;
      if(consulta.id==="mapa")completar({mapa:dados as MapaEmbarqueDados});
      else {
        const resultado=dados as Resultado;
        completar({resultado,grafico:graficosDoResultado(consulta.id,resultado)});
      }
    } catch(err) {
      if(!ac.signal.aborted){
        completar({falha:true,mensagem:err instanceof Error?err.message:"Falha na consulta."});
        if (!porRota) setTexto(atual=>atual.trim()?atual:consulta.id==="fontes"&&!termo&&termoBusca?`${processo} ${termoBusca}`:pedido);
      }
    } finally {
      if(atual.current===ac){atual.current=null;setOcupado(false);}
    }
  }

  async function baixarFonte(fonte:Fonte,processo:string) {
    setAnexo(fonte.arquivo);setErroAnexo("");
    try {
      const params=new URLSearchParams({numero:processo,arquivo:String(fonte.arquivo)});
      const r=await fetch(`/api/inteligencia/anexo?${params}`,{signal:AbortSignal.timeout(45000)});
      if(!r.ok)throw new Error((await r.json().catch(()=>null))?.erro || "Anexo indisponível.");
      baixar(await r.blob(),fonte.titulo);
    } catch(e) {setErroAnexo(e instanceof Error?e.message:"Anexo indisponível.");}
    finally {setAnexo(undefined);}
  }

  if(carteira)return <section className="ma-int-chat" hidden={!visivel} aria-label="Inteligência">
    <div className="chat-mensagens ma-int-mensagens"><div className="chat-coluna">
      <MapaCarteira aoVoltar={()=>setCarteira(false)} aoCotar={aoCotar}/>
    </div></div>
  </section>;

  return <section className="ma-int-chat" hidden={!visivel} aria-label="Inteligência">
    <div className="chat-mensagens ma-int-mensagens">
      <div className="chat-coluna">
        <section className="ma-int-opcoes" aria-labelledby={idFerramentas}>
          <div className="chat-assistant ma-int-marca"><CabecalhoResposta/></div>
          <h2 id={idFerramentas}>Escolha uma ferramenta</h2>
          <ul className="chat-abertura-opcoes ma-int-grade">
            <AcoesPdf acoes={documentos}/>
            {disponiveis.map(f=><li key={f.id}>
              <button type="button" aria-pressed={f.id===ativo.id} aria-label={f.nome}
                aria-describedby={f.dica?`${idFerramentas}-${f.id}`:undefined} onClick={()=>escolher(f)}>
                <IconeFerramenta caminho={iconesFerramentas[f.id]} />
                <span className="chat-abertura-texto">
                  <strong>{f.nome}</strong>
                  {f.dica && <small id={`${idFerramentas}-${f.id}`}>{f.dica}</small>}
                </span>
              </button>
            </li>)}
          </ul>
        </section>
        {turnos.map(turno=>{
          const r=turno.resultado;
          const pendente=!(r||turno.mapa||turno.mensagem);
          const rota=r?.rota;
          const armadores=r?.armadores;
          const cotar=aoCotar&&rota&&armadores?.length ? (indice:number)=>{
            const armador=armadores[indice];
            if(armador)aoCotar({rota,armador});
          } : undefined;
          return <div key={turno.id} className="ma-int-turno">
            <div className="chat-linha usuario"><div className="chat-msg chat-user">{turno.pedido}</div></div>
            <div className="chat-linha" ref={turno.id===turnos.at(-1)?.id?ultimaResposta:undefined}><div className={`chat-msg chat-assistant${pendente||turno.mensagem?"":" ma-int-resposta"}`}>
              <CabecalhoResposta/>
              {pendente&&<p role="status">Consultando {turno.ferramenta.nome.toLocaleLowerCase("pt-BR")}…</p>}
              {turno.mensagem&&<p role={turno.falha?"alert":undefined}>{turno.mensagem}</p>}
              {turno.mapa&&<>
                <h3>Mapa da carga · {turno.mapa.processo}</h3>
                <MapaEmbarque dados={turno.mapa} aoCotar={aoCotar}/>
                {/^[IE]M/i.test(turno.mapa.processo)&&disponiveis.some(f=>f.permitidas.some(c=>c.id==="devolucoes"))&&<div className="ma-int-consultas">
                  <button type="button" onClick={()=>{
                    const mapa=disponiveis.find(f=>f.id==="mapa");
                    const devolucoes=mapa?.permitidas.find(c=>c.id==="devolucoes");
                    if (!mapa||!devolucoes) return;
                    setModo(devolucoes);
                    setAtivo(mapa);
                    setTexto(`Confira os prazos de devolução de contêineres do processo ${turno.mapa?.processo}.`);
                    entrada.current?.focus();
                  }}>Conferir devolução de contêineres</button>
                </div>}
              </>}
              {r&&<>
                <h3>{r.titulo||turno.ferramenta.nome}</h3>
                {r.resposta&&<p>{r.resposta}</p>}
                {!r.resposta&&r.nota&&<p>{r.nota}</p>}
                {r.periodo&&<p>Período consultado: {r.periodo.de.split("-").reverse().join("/")} a {r.periodo.ate.split("-").reverse().join("/")}</p>}
                {(["origem","destino"] as const).map(campo=>{
                  const candidatos=r.portos?.[campo] ?? [];
                  return candidatos.length>1&&<div key={campo}>
                    <h4>Porto de {campo}</h4>
                    <div className="ma-int-consultas">{candidatos.map((porto,indice)=><button type="button" key={`${porto.rotulo}-${indice}`}
                      disabled={!porRota||ocupado} onClick={()=>setPortos(valor=>({...valor,[campo]:porto.valor}))}>{porto.rotulo}</button>)}</div>
                  </div>;
                })}
                {!cotar&&r.destinatarios&&<AcoesCotacaoMaritima destinatarios={r.destinatarios} rota={r.rota}/>}
                {turno.grafico&&<GraficoInteligencia dados={turno.grafico}/>}
                {r.linhas&&<TabelaInteligencia tabela={{titulo:"Resultados",linhas:r.linhas,limite:r.limite}} cotar={cotar}
                  evidencias={r.evidencias} abrir={arquivo=>setVisualizacao({arquivo,processo:turno.processo})}/>}
                {r.tabelas?.map(t=><TabelaInteligencia key={t.titulo} tabela={t}/>)}
                {r.fontes&&(r.fontes.length?<div className="ma-int-fontes">{r.fontes.map(f=>
                  <article key={f.id}>
                    <span>{f.tipo}{f.data?` · ${formatar(f.data)}`:""}{f.pagina?` · p. ${f.pagina}`:""}</span>
                    <h4>{f.titulo}</h4>
                    <blockquote>{f.trecho}</blockquote>
                    {f.url&&<a href={f.url} target="_blank" rel="noreferrer">Abrir e-mail ↗</a>}
                    {f.arquivo&&<button type="button" disabled={anexo===f.arquivo} onClick={()=>void baixarFonte(f,turno.processo)}>{anexo===f.arquivo?"Baixando…":"Baixar anexo"}</button>}
                  </article>)}</div>:!r.resposta&&<p>Nenhum trecho correspondente nas fontes consultadas.</p>)}
                {r.resposta&&r.nota&&<p>{r.nota}</p>}
              </>}
            </div></div>
          </div>;
        })}
        {erroAnexo&&<p className="chat-erro" role="alert">{erroAnexo}</p>}
        <div ref={fim}/>
      </div>
    </div>
    <form className="chat-entrada ma-int-entrada" onSubmit={e=>void consultar(e)}>
      <div className="chat-coluna">
        <fieldset className="ma-int-composer-opcoes" aria-label="Opções da consulta" id={idOpcoesConsulta}
          hidden={opcoesRecolhidas} disabled={opcoesRecolhidas}>
        <div className="ma-int-composer-meta">
          <div className="ma-int-seletor">
            <SeletorFerramenta ativo={ativo} disponiveis={disponiveis} aoEscolher={escolher}/>
            {consulta.processo&&numero&&<span>{numero}</span>}
          </div>
          {consulta.id==="mapa"&&<button className="ma-mapa-abrir-carteira" type="button" onClick={()=>setCarteira(true)}>Visão da carteira</button>}
          {ativo.id==="fontes"&&<label className="ma-int-gmail">
            <input type="checkbox" checked={gmail} onChange={e=>setGmail(e.target.checked)}/>
            <span>Incluir meu Gmail</span>
          </label>}
          {!consulta.processo&&<details><summary>Filtros</summary>
            <div className="ma-int-filtros">
              <label>{consulta.id==="devolucoes"?"Abertura a partir de":consulta.id==="janelas"?"Etapas a partir de":"De"}<input type="date" required value={periodo.de} onChange={e=>setPeriodo(v=>({...v,de:e.target.value}))}/></label>
              <label>Até<input type="date" required value={periodo.ate} onChange={e=>setPeriodo(v=>({...v,ate:e.target.value}))}/></label>
              {!porRota&&<><label>Modalidade<select value={modalidade} onChange={e=>setModalidade(e.target.value)}>
                <option value="">Todas</option>{[["IM","Marítimo importação"],["EM","Marítimo exportação"],["IA","Aéreo importação"],["EA","Aéreo exportação"],["IT","Terrestre importação"],["ET","Terrestre exportação"]].map(([k,v])=><option key={k} value={k}>{v}</option>)}
              </select></label>
              <label>Pesquisar<input type="search" maxLength={120} value={filtro} onChange={e=>setFiltro(e.target.value)}
                placeholder={consulta.id==="devolucoes"?"Cliente, processo ou contêiner":consulta.id==="janelas"?"Cliente, processo ou local":ativo.id==="gargalos"?"Atividade":ativo.id==="transportadoras"?"Rota ou transportadora":"Cliente ou processo"}/></label></>}
            </div>
          </details>}
        </div>
        {ativo.permitidas.length>1&&<div className="ma-int-consultas" role="group" aria-label={`Consultas de ${ativo.nome}`}>
          {ativo.permitidas.map(opcao=><button key={opcao.id} type="button" aria-pressed={consulta.id===opcao.id}
            onClick={()=>{trocarConsulta(opcao);setModo(opcao);}}>{opcao.nome}</button>)}
        </div>}
        </fieldset>
        <div className="ma-int-pergunta">
        <button type="button" className="ma-int-recolher" aria-expanded={!opcoesRecolhidas} aria-controls={idOpcoesConsulta}
          aria-label={opcoesRecolhidas?"Mostrar opções da consulta":"Recolher opções da consulta"}
          title={opcoesRecolhidas?"Mostrar opções da consulta":"Recolher opções da consulta"}
          onClick={()=>setOpcoesRecolhidas(v=>!v)}>
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <path d="M4 4h16M4 8h16" strokeLinecap="round"/>
            <path d={opcoesRecolhidas?"m8 14 4 4 4-4":"m8 18 4-4 4 4"} strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </button>
        {porRota ? <div className="ma-int-rota-form">
          <label>Porto de origem<input type="search" required minLength={2} maxLength={120} placeholder="Nome ou código" value={portos.origem}
            onChange={e=>setPortos(valor=>({...valor,origem:e.target.value}))}/></label>
          <label>Porto de destino<input type="search" required minLength={2} maxLength={120} placeholder="Nome ou código" value={portos.destino}
            onChange={e=>setPortos(valor=>({...valor,destino:e.target.value}))}/></label>
          <button type="submit" className="chat-acao" disabled={ocupado||portos.origem.trim().length<2||portos.destino.trim().length<2}>Buscar armadores</button>
        </div> : <div className="chat-caixa ma-int-caixa">
          <textarea ref={entrada} aria-label="Pedido de inteligência" rows={1} value={texto} maxLength={300}
            placeholder={consulta.id===ativo.id ? exemplos[ativo.id] : perguntaSugerida(consulta.id,numero)} onChange={e=>setTexto(e.target.value)} onKeyDown={e=>{
              if(e.key==="Enter"&&!e.shiftKey&&!e.nativeEvent.isComposing){
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}/>
          <button type="submit" className="chat-enviar" disabled={ocupado||!texto.trim()} aria-label="Enviar pedido">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M12 19V5m-6 6 6-6 6 6" strokeLinecap="round" strokeLinejoin="round"/></svg>
          </button>
        </div>}
        </div>
      </div>
    </form>
    {visivel&&visualizacao&&<AnexoInteligencia key={`${visualizacao.processo}:${visualizacao.arquivo.id}`}
      {...visualizacao} fechar={()=>setVisualizacao(undefined)}/>}
  </section>;
}
