import { useEffect, useId, useMemo, useRef, useState, type PointerEvent } from "react";
import { caminhosDosModais, IconeTransporte } from "./IconeTransporte";
import { consultaInteligencia } from "./consultaInteligencia";
import { AcoesCotacaoMaritima } from "./CotacaoMaritima";
import type { ArmadorParaCotacao, PedidoCotacaoMaritima, RotaMaritima } from "./modeloCotacaoMaritima";
import "./estilos/mapa-embarque.css";

type Coordenadas = [number,number];
type Local = {nome:string;codigo:string;coords:Coordenadas | null};
type Trecho = {
  id:number; sequencia:number|null; origem:Local; destino:Local; modal?:number; transportadora?:string; viagem?:string;
  embarque?:string; desembarque?:string; saidaPrevista?:string; chegadaPrevista?:string; cancelado:boolean; ignorado:boolean;
  rota?:{tipo:"maritima"|"aerea"|"ligacao";pontos:Coordenadas[];km?:number;passagens?:string[]}|null;
};
type Evento = {id:number;tipo:"embarque"|"desembarque";local:Local;data:string};
type EventoTracking = {id:number;descricao?:string;data:string;local?:string;fonte:string;coords:Coordenadas|null};
type Revisao = {id:number;idTrecho:number;campo:"saidaPrevista"|"chegadaPrevista";de:string|null;para:string|null;data:string|null;dias:number|null};
type RotaComparada = Pick<Trecho,"id"|"origem"|"destino"|"modal"|"rota"> & {processo:string;viagem?:string|null;navio?:string|null};
type RotasComparadas = {rotas:RotaComparada[];limitado:boolean};
type ComparacaoNaTela = {rota:RotaComparada;linha:Coordenadas[]};
type AisNavio = {trecho:number;nome:string|null;imo:string|null;
  estado:"recebida"|"antiga"|"aguardando"|"conectando"|"reconectando"|"semImo"|"desativado"|"ambiguo";
  posicao:{mmsi:string;coords:Coordenadas;data:string;horarioRecepcao:boolean;nomeAis?:string}|null};
export type MapaEmbarqueDados = {
  processo:string; trechos:Trecho[]; limitado:boolean; emTransito:boolean;
  ultimo:Evento | null; eventos?:Evento[]; eventosTracking?:EventoTracking[]; posicao?:EventoTracking|null;
  historico?:Revisao[]; historicoLimitado?:boolean;
  ais?:AisNavio|null;
  armadoresPorRota?:boolean;
};
export type MarcadorCarteira = {processo:string;local:Local|null;estado:keyof typeof estadosCarteira;
  cliente?:string;transportadora?:string;modal:number;eta?:string;data?:string;tipo?:string;
  referencia?:"evento"|"origem"|"destino"|null;localEvento?:string};
export const estadosCarteira = {atrasado:"Prazo vencido",semAtualizacao:"Sem atualização há 7 dias",transito:"Em trânsito",previsto:"Próxima etapa prevista",desembarcado:"Desembarcado"};
export const referenciasCarteira={evento:"Último evento registrado",origem:"Origem cadastrada",destino:"Destino cadastrado"};
const coresCarteira = {atrasado:["#c14528","#ff916d"],semAtualizacao:["#896114","#ffd072"],transito:["#276baa","#88c8ff"],previsto:["#59657b","#aec4e3"],desembarcado:["#0b6c55","#8aecbb"]};
const coresComparacao = [["#6254ad","#c0b2ff"],["#16745b","#6ce1b8"],["#a3327b","#f4a0d2"],["#8f630c","#f3d05e"],
  ["#155e9c","#84c9ff"],["#7c4a9d","#db95ef"],["#6c6f19","#dce78d"],["#a33f4e","#f99aab"]];
const semComparacoes:RotaComparada[]=[];
const linkDoProcesso=(processo:string)=>`/inteligencia?ferramenta=mapa&processo=${encodeURIComponent(processo)}`;
type Visao = {lat:number;lon:number;zoom:number};
type Anel = [number,number][];
type Pais = {n:string;x:number;y:number;r:number;b:[number,number,number,number];p:Anel[][]};
type BaseMapa = {terra:Anel[];paises:Array<Omit<Pais,"p">&{path:Path2D}>};
const mundo = {lat:12,lon:0,zoom:1};
const lonCentrada = (lon:number) => ((lon + 540) % 360) - 180;
const latLimitada = (lat:number) => Math.min(80,Math.max(-67,lat));
export const dataBrasil = (data?:string|null) => data
  ? new Intl.DateTimeFormat("pt-BR",{timeZone:"UTC"}).format(new Date(data)) : "—";
const dataHora = new Intl.DateTimeFormat("pt-BR",{timeZone:"UTC",dateStyle:"short",timeStyle:"short"});
const diasDeDiferenca = (data?:string,prevista?:string) => data&&prevista
  ? (Date.parse(data.slice(0,10))-Date.parse(prevista.slice(0,10)))/86400000 : null;
const rotas = {maritima:"Rota marítima estimada",aerea:"Traçado aéreo estimado",ligacao:"Ligação esquemática"};
const passagensMaritimas:Record<string,string>={suez:"Canal de Suez",panama:"Canal do Panamá",malacca:"Estreito de Malaca",
  sunda:"Estreito de Sunda",babelmandeb:"Bab el-Mandeb",gibraltar:"Estreito de Gibraltar",hormuz:"Estreito de Ormuz",
  dover:"Estreito de Dover",bosporus:"Bósforo",dardanelles:"Dardanelos",kiel:"Canal de Kiel",corinth:"Canal de Corinto",
  lombock:"Estreito de Lombok",lombok:"Estreito de Lombok"};
export const nomeModal = (modal?:number) => ({1:"Aéreo",2:"Marítimo",3:"Rodoviário",4:"Terrestre"}[modal??0]??"—");
const oceanos = [
  {nome:"OCEANO ATLÂNTICO",lat:12,lon:-37},{nome:"OCEANO PACÍFICO",lat:7,lon:-139},
  {nome:"ATLÂNTICO SUL",lat:-31,lon:-40},{nome:"ATLÂNTICO SUL",lat:-31,lon:-14},
  {nome:"PACÍFICO SUL",lat:-31,lon:-85},
  {nome:"OCEANO ÍNDICO",lat:-28,lon:84},{nome:"OCEANO PACÍFICO",lat:-28,lon:158},
];
let geografia:Promise<BaseMapa>|undefined;

async function carregarJson<T>(nome:string):Promise<T>{
  const r=await fetch(`${import.meta.env.BASE_URL}${nome}`);
  if(!r.ok)throw new Error("Mapa indisponível");
  return r.json();
}

function carregarBase(){
  geografia ??= carregarJson<Pais[]>("mapa-paises.json").then(paises=>({
    terra:[],
    paises:paises.map(({p,...pais})=>{
      const path=new Path2D();
      for(const poligono of p)for(const anel of poligono){
        anel.forEach(([x,y],i)=>i ? path.lineTo(x,y) : path.moveTo(x,y));
        path.closePath();
      }
      return {...pais,path};
    }),
  })).catch(async ()=>({paises:[],terra:await carregarJson<Anel[]>("mapa-terra.json")}));
  return geografia;
}

function enquadrar(pontos:Coordenadas[],zoomMaximo=8):Visao {
  if (!pontos.length) return mundo;
  if (pontos.length === 1) return {lat:pontos[0][0],lon:pontos[0][1],zoom:5};
  const lat = pontos.map(p=>p[0]);
  const long = [...new Set(pontos.map(p=>(p[1]+360)%360))].sort((a,b)=>a-b);
  let lacuna = 0;
  let inicio = long[0];
  long.forEach((v,i)=>{
    const proximo = long[i+1] ?? long[0]+360;
    if (proximo-v > lacuna) { lacuna=proximo-v; inicio=proximo; }
  });
  const largura = 360-lacuna;
  const altura = Math.max(...lat)-Math.min(...lat);
  return {lat:(Math.max(...lat)+Math.min(...lat))/2,lon:lonCentrada(inicio+largura/2),
    zoom:Math.min(zoomMaximo,Math.max(1,Math.min(290/Math.max(1,largura),110/Math.max(1,altura))))};
}

type ModalNaRota = keyof typeof caminhosDosModais;
type PontoDoModal = {x:number;y:number;angulo:number};
let caminhosNaRota:Record<ModalNaRota,Path2D>|undefined;
const navioVistaSuperior = "M12 2C9 4.5 6.5 7 6.5 11v7.5a2 2 0 0 0 2 2h7a2 2 0 0 0 2-2V11c0-4-2.5-6.5-5.5-9Z M9 12h6v4H9z M8 18h8 M12 6v3";

function modalNaRota(trecho:Trecho):ModalNaRota|undefined {
  if(trecho.modal===1)return "aviao";
  if(trecho.modal===2)return "navio";
  if(trecho.modal===3||trecho.modal===4)return undefined;
  return trecho.rota?.tipo==="aerea"?"aviao":trecho.rota?.tipo==="maritima"?"navio":undefined;
}

function pontoDoModal(rota:Coordenadas[],largura:number,altura:number):PontoDoModal|undefined {
  const acumuladas=[0];
  for(let i=1;i<rota.length;i++){
    acumuladas.push(acumuladas[i-1]+Math.hypot(rota[i][0]-rota[i-1][0],rota[i][1]-rota[i-1][1]));
  }
  const total=acumuladas.at(-1)??0;
  if(total<44)return undefined;
  for(const fracao of [.5,.42,.58,.34,.66,.26,.74,.18,.82,.1,.9]){
    const alvo=total*fracao;
    if(alvo<22||total-alvo<22)continue;
    const i=acumuladas.findIndex(distancia=>distancia>=alvo);
    const [x,y]=rota[i-1], [fimX,fimY]=rota[i];
    const dx=fimX-x,dy=fimY-y;
    const proporcao=(alvo-acumuladas[i-1])/(acumuladas[i]-acumuladas[i-1]);
    const px=x+dx*proporcao,py=y+dy*proporcao;
    if(px>=16&&px<=largura-16&&py>=16&&py<=altura-16)return {x:px,y:py,angulo:Math.atan2(dy,dx)};
  }
}

function desenharModal(ctx:CanvasRenderingContext2D,ponto:PontoDoModal,modal:ModalNaRota,cor:string,claro:boolean) {
  caminhosNaRota??={aviao:new Path2D(caminhosDosModais.aviao),navio:new Path2D(navioVistaSuperior)};
  ctx.save();
  ctx.setLineDash([]);
  ctx.translate(ponto.x,ponto.y);
  ctx.fillStyle=claro?"#f5fbff":"#102435";
  ctx.strokeStyle=cor;
  ctx.lineWidth=1.5;
  ctx.beginPath();ctx.arc(0,0,13.5,0,Math.PI*2);ctx.fill();ctx.stroke();
  ctx.rotate(ponto.angulo+Math.PI/2);
  ctx.scale(.78,.78);
  ctx.translate(-12,-12);
  ctx.lineCap="round";
  ctx.lineJoin="round";
  ctx.lineWidth=1.9;
  ctx.stroke(caminhosNaRota[modal]);
  ctx.restore();
}

function desenharSentido(ctx:CanvasRenderingContext2D,rota:Coordenadas[],largura:number,altura:number,modal?:PontoDoModal) {
  let desdeSeta=0;
  const distancias=rota.slice(1).map(([x,y],i)=>Math.hypot(x-rota[i][0],y-rota[i][1]));
  const total=distancias.reduce((soma,distancia)=>soma+distancia,0);
  if(total<65)return;
  const passo=Math.min(108,total/2);
  ctx.lineWidth=2;
  ctx.lineCap="round";
  ctx.lineJoin="round";
  ctx.setLineDash([]);
  let percorrido=0;
  distancias.forEach((distancia,i)=>{
    const [x,y]=rota[i], [destinoX,destinoY]=rota[i+1];
    const angulo=Math.atan2(destinoY-y,destinoX-x);
    while(distancia-desdeSeta>=passo){
      desdeSeta+=passo;
      const px=x+Math.cos(angulo)*desdeSeta,py=y+Math.sin(angulo)*desdeSeta;
      if(percorrido+desdeSeta>total-28||px<12||py<12||px>largura-12||py>altura-12||
        (modal&&Math.hypot(px-modal.x,py-modal.y)<28))continue;
      ctx.save();
      ctx.translate(px,py);ctx.rotate(angulo);
      ctx.beginPath();ctx.moveTo(-7,-4);ctx.lineTo(0,0);ctx.lineTo(-7,4);ctx.stroke();
      ctx.restore();
    }
    desdeSeta-=distancia;
    percorrido+=distancia;
  });
}

function projetarRota(rota:Coordenadas[],centro:number,x:(lon:number)=>number,y:(lat:number)=>number,deslocamento:number) {
  let longitude=centro;
  return rota.map(([lat,lon]):Coordenadas=>{
    longitude+=lonCentrada(lon-longitude);
    return [x(longitude+deslocamento),y(lat)];
  });
}

function rotaSobCursor(rotas:ComparacaoNaTela[],x:number,y:number) {
  let maisProxima:RotaComparada|undefined;
  let menorDistancia=9**2;
  for(const {linha,rota} of rotas){
    for(let i=1;i<linha.length;i++){
      const [a,b]=linha[i-1], [fimX,fimY]=linha[i];
      const dx=fimX-a,dy=fimY-b;
      const comprimento=dx*dx+dy*dy;
      const t=comprimento?Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/comprimento)):0;
      const distancia=(x-a-t*dx)**2+(y-b-t*dy)**2;
      if(distancia<menorDistancia){menorDistancia=distancia;maisProxima=rota;}
    }
  }
  return maisProxima;
}

function estadoTrecho(t:Trecho,realizados:Set<string>) {
  if (t.cancelado) return "Cancelado";
  if (t.ignorado) return "Fora do tracking";
  if (realizados.has(t.id+":desembarque")) return "Desembarque registrado";
  if (realizados.has(t.id+":embarque")) return "Embarque registrado";
  return "Previsto";
}

const mapaVazio:MapaEmbarqueDados={processo:"",trechos:[],limitado:false,emTransito:false,ultimo:null};

function PontoDaRota({tipo,local,data,confirmado,aoFocar}:{tipo:"origem"|"destino";local:Local;data?:string;
  confirmado:boolean;aoFocar:(ponto:Coordenadas)=>void}) {
  const titulo=tipo==="origem"?"Origem":"Destino";
  const etapa=tipo==="origem"?"Embarque":"Desembarque";
  const coords=local.coords;
  return <button type="button" className="ma-mapa-ponto-rota" data-ponto={tipo} disabled={!coords}
    title={coords?`Centralizar mapa em ${local.nome}`:undefined} onClick={()=>{if(coords)aoFocar(coords);}}>
    <span className="ma-mapa-ponto-rotulo"><i aria-hidden />{titulo}{local.codigo&&<span className="ma-mapa-local-codigo">{local.codigo}</span>}</span>
    <strong>{local.nome}</strong>
    {data&&<small>{etapa} {confirmado?"registrado":"previsto"} · {dataBrasil(data)}</small>}
  </button>;
}

type GrupoCarteira={x:number;y:number;itens:MarcadorCarteira[]};

function agruparPontos(carteira:MarcadorCarteira[],visao:Visao,{largura,altura}:{largura:number;altura:number}) {
  const grupos:GrupoCarteira[]=[];
  if(!largura||!altura)return grupos;
  const escala=Math.min(largura/360,altura/150)*visao.zoom;
  for(const item of carteira){
    if(!item.local?.coords)continue;
    const [lat,lon]=item.local.coords;
    const x=largura/2+lonCentrada(lon-visao.lon)*escala;
    const y=altura/2-(lat-visao.lat)*escala;
    if(x<0||x>largura||y<0||y>altura)continue;
    const vizinho=grupos.find(g=>(x-g.x)**2+(y-g.y)**2<36**2);
    if(vizinho)vizinho.itens.push(item);
    else grupos.push({x,y,itens:[item]});
  }
  return grupos;
}

function PontosCarteira({grupos,largura,altura,claro,aoSelecionar}:{
  grupos:GrupoCarteira[];largura:number;altura:number;claro:boolean;aoSelecionar?:(grupo:MarcadorCarteira[])=>void;
}){
  const [mouse,setMouse]=useState<string>();
  const [foco,setFoco]=useState<string>();
  const id=useId();
  const ativo=mouse??foco;
  const grupo=grupos.find(g=>g.itens[0].processo===ativo);
  const primeiro=grupo?.itens[0];
  const locais=grupo?[...new Set(grupo.itens.map(i=>i.local?.nome).filter(Boolean))]:[];
  const estados=new Map<MarcadorCarteira["estado"],number>();
  grupo?.itens.forEach(i=>estados.set(i.estado,(estados.get(i.estado)??0)+1));
  return <>
    {grupos.map(g=>{
      const item=g.itens[0];
      const unico=g.itens.length===1;
      return <button type="button" className="ma-carteira-ponto" key={item.processo}
        style={{left:g.x,top:g.y,background:coresCarteira[item.estado][claro?0:1]}}
        aria-label={unico?`${item.processo} · ${item.local?.nome}`:`${g.itens.length} processos · ${item.local?.nome} e proximidades`}
        aria-describedby={ativo===item.processo?id:undefined}
        onPointerEnter={()=>setMouse(item.processo)} onPointerLeave={()=>setMouse(undefined)}
        onFocus={()=>setFoco(item.processo)} onBlur={()=>setFoco(undefined)}
        onKeyDown={e=>{if(e.key==="Escape"){setMouse(undefined);setFoco(undefined);}}}
        onClick={()=>aoSelecionar?.(g.itens)}>
        {!unico&&g.itens.length.toLocaleString("pt-BR")}
      </button>;
    })}
    {grupo&&primeiro&&<div id={id} role="tooltip" className="ma-carteira-tooltip"
      style={{left:Math.min(Math.max(8,grupo.x+18),Math.max(8,largura-260)),
        top:Math.min(Math.max(8,grupo.y-16),altura-12),transform:grupo.y>altura/2?"translateY(-100%)":undefined}}>
      <strong>{grupo.itens.length===1?primeiro.processo:`${grupo.itens.length.toLocaleString("pt-BR")} processos`}</strong>
      <span>{locais.slice(0,3).join(" · ")}{locais.length>3?` · +${locais.length-3} locais`:""}</span>
      {grupo.itens.length===1?<>
        {primeiro.cliente&&<span>{primeiro.cliente}</span>}
        <span>{estadosCarteira[primeiro.estado]}{primeiro.transportadora?` · ${primeiro.transportadora}`:""}</span>
        {primeiro.referencia&&<span>{referenciasCarteira[primeiro.referencia]}
          {primeiro.referencia==="evento"&&primeiro.data?` · ${dataBrasil(primeiro.data)}`:""}</span>}
        {primeiro.eta&&<span>Chegada prevista · {dataBrasil(primeiro.eta)}</span>}
      </>:<>
        {[...estados].map(([estado,total])=><span key={estado}>{total} · {estadosCarteira[estado]}</span>)}
        <small>Clique para listar os processos deste ponto.</small>
      </>}
    </div>}
  </>;
}

type ArmadoresDoTrecho = {
  rota?:RotaMaritima; resposta?:string; nota?:string; destinatarios?:string[]; periodo?:{de:string;ate:string};
  armadores?:ArmadorParaCotacao[];
  linhas?:{Armador:string;Movimentações:number;"Último desembarque"?:string;"E-mails de cotação":string}[];
};

function CotacaoDoTrecho({processo,trecho,aoCotar}:{processo:string;trecho:Trecho;aoCotar?:(pedido:PedidoCotacaoMaritima)=>void}) {
  const [aberta,setAberta]=useState(false);
  const [dados,setDados]=useState<ArmadoresDoTrecho>();
  const [erro,setErro]=useState("");
  const [tentativa,setTentativa]=useState(0);
  const idTrecho=trecho.id;
  const rota=dados?.rota;

  useEffect(()=>{
    if (!aberta || dados) return;
    const controle=new AbortController();
    setErro("");
    void consultaInteligencia<ArmadoresDoTrecho>({acao:"armadores_rota",numero:processo,trecho:idTrecho},{sinal:controle.signal})
      .then(resultado=>{if(!controle.signal.aborted)setDados(resultado);})
      .catch(falha=>{if(!controle.signal.aborted)setErro(falha instanceof Error?falha.message:"Não foi possível consultar os armadores deste trecho.");});
    return ()=>controle.abort();
  },[aberta,dados,idTrecho,processo,tentativa]);

  return <details className="ma-mapa-painel ma-mapa-cotacao" onToggle={evento=>setAberta(evento.currentTarget.open)}>
    <summary>Armadores para cotação</summary>
    {aberta&&<div className="ma-mapa-cotacao-conteudo">
      <strong>{dados?.rota ? `${dados.rota.origem} → ${dados.rota.destino}` : `${trecho.origem.nome} → ${trecho.destino.nome}`}</strong>
      {erro ? <div className="ma-int-consultas">
        <span role="alert">{erro}</span><button type="button" onClick={()=>setTentativa(valor=>valor+1)}>Tentar novamente</button>
      </div> : !dados ? <span role="status">Buscando armadores no HeadCargo…</span> : <>
        {dados.resposta&&<span>{dados.resposta}</span>}
        {dados.periodo&&<small>{dataBrasil(dados.periodo.de)} a {dataBrasil(dados.periodo.ate)}</small>}
        {!!dados.linhas?.length&&<ul className="ma-mapa-cotacao-armadores" aria-label="Armadores do trecho">
          {dados.linhas.map((item,indice)=>{
            const armador=dados.armadores?.[indice];
            return <li key={`${item.Armador}-${indice}`}>
              <div className="ma-mapa-cotacao-linha"><strong>{item.Armador}</strong>
                {aoCotar&&rota&&armador&&<button type="button" className="ma-int-cotar" aria-label={`Cotar com ${armador.nome}`}
                  onClick={()=>aoCotar({rota,armador})}>Cotar</button>}
              </div>
              <small>{item.Movimentações} {item.Movimentações===1?"movimentação":"movimentações"}{item["Último desembarque"]&&` · Último desembarque em ${dataBrasil(item["Último desembarque"])}`}</small>
              <span>{item["E-mails de cotação"]}</span>
            </li>;
          })}
        </ul>}
        {(!aoCotar||!rota||!dados.armadores?.length)&&dados.destinatarios&&<AcoesCotacaoMaritima destinatarios={dados.destinatarios} rota={rota}/>}
        {dados.nota&&<small>{dados.nota}</small>}
      </>}
    </div>}
  </details>;
}

export function MapaEmbarque({dados=mapaVazio,carteira,aoSelecionarPonto,aoCotar}:{dados?:MapaEmbarqueDados;carteira?:MarcadorCarteira[];
  aoSelecionarPonto?:(grupo:MarcadorCarteira[])=>void;aoCotar?:(pedido:PedidoCotacaoMaritima)=>void}) {
  const {trechos,ultimo,emTransito,posicao} = dados;
  const [ais,setAis]=useState(dados.ais);
  const [visivel,setVisivel]=useState(false);
  const posicaoNavio=ais?.posicao;
  const trechosAtivos=trechos.filter(t=>!t.cancelado&&!t.ignorado);
  const pontos = trechosAtivos.flatMap(t=>[t.origem.coords,t.destino.coords])
    .filter((p):p is Coordenadas=>p!==null);
  const inicial = (comparadas=semComparacoes) => {
    const marcadores=[...pontos,...(posicao?.coords?[posicao.coords]:[]),...(posicaoNavio?[posicaoNavio.coords]:[]),
      ...(carteira??[]).flatMap(m=>m.local?.coords?[m.local.coords]:[])];
    const rotas=[...trechosAtivos,...comparadas].flatMap(t=>t.rota?.pontos??[]);
    return enquadrar(marcadores.concat(rotas),carteira?8:11);
  };
  const [visao,setVisao] = useState<Visao>(()=>inicial());
  const [selecionado,setSelecionado] = useState(ultimo?.id ?? trechosAtivos[0]?.id ?? trechos[0]?.id);
  const [base,setBase] = useState<BaseMapa>();
  const [mapaIndisponivel,setMapaIndisponivel] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const comparacaoNaTela=useRef<ComparacaoNaTela[]>([]);
  const [comparar,setComparar]=useState(false);
  const [consultaRotas,setConsultaRotas]=useState<{chave:string;dados?:RotasComparadas;erro?:string}>();
  const [rotaIndicada,setRotaIndicada]=useState<{rota:RotaComparada;x:number;y:number}>();
  const [rotaFocada,setRotaFocada]=useState<number>();
  const [dimensoes,setDimensoes] = useState({largura:0,altura:0});
  const grupos=useMemo(()=>carteira?agruparPontos(carteira,visao,dimensoes):[],[carteira,visao,dimensoes]);
  const [claro,setClaro] = useState(()=>document.documentElement.classList.contains("tema-claro"));
  const arraste=useRef<{id:number;x:number;y:number;view:Visao;moveu:boolean}|undefined>(undefined);
  const [arrastando,setArrastando]=useState(false);
  const [eventoSelecionado,setEventoSelecionado]=useState<string>();
  const incompletos = trechos.filter(t=>!t.origem.coords||!t.destino.coords).length;
  const trechoAtual=trechos.find(t=>t.id===selecionado);
  const podeComparar=!carteira&&Boolean(trechoAtual?.destino.coords&&!trechoAtual.cancelado&&!trechoAtual.ignorado);
  const chaveRotas=`${dados.processo}:${selecionado}`;
  const consultaAtual=comparar&&podeComparar&&consultaRotas?.chave===chaveRotas?consultaRotas:undefined;
  const comparadas=consultaAtual?.dados?.rotas??semComparacoes;
  const indicada=comparadas.find(t=>t.id===rotaIndicada?.rota.id) ? rotaIndicada : undefined;
  const eventosConfirmados=useMemo(()=>dados.eventos??(ultimo?[ultimo]:[]),[dados.eventos,ultimo]);
  const realizados=new Set(eventosConfirmados.map(e=>e.id+":"+e.tipo));
  const saiu=Boolean(trechoAtual&&realizados.has(trechoAtual.id+":embarque"));
  const chegou=Boolean(trechoAtual&&realizados.has(trechoAtual.id+":desembarque"));
  const hoje=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Sao_Paulo"}).format();
  const atrasoChegada=diasDeDiferenca(chegou?trechoAtual?.desembarque:hoje,trechoAtual?.chegadaPrevista);
  const eventos=[
    ...eventosConfirmados.map(e=>({chave:e.id+":"+e.tipo,trecho:e.id,nome:e.tipo==="embarque"?"Embarque":"Desembarque",local:e.local,estado:"Registrado no HeadCargo",data:e.data})),
    ...trechos.filter(t=>!t.cancelado&&!t.ignorado).flatMap(t=>[
      {chave:t.id+":etd",trecho:t.id,nome:"Embarque",local:t.origem,estado:"Previsto",data:t.saidaPrevista,confirmado:realizados.has(t.id+":embarque")},
      {chave:t.id+":eta",trecho:t.id,nome:"Desembarque",local:t.destino,estado:"Previsto",data:t.chegadaPrevista,confirmado:realizados.has(t.id+":desembarque")},
    ].filter(e=>e.data&&!e.confirmado)),
    ...(dados.eventosTracking??[]).map(e=>({chave:"tracking:"+e.id,trecho:undefined,nome:e.descricao||"Evento de rastreamento",
      local:{nome:e.local||"Local não informado",codigo:"",coords:e.coords},estado:e.fonte,data:e.data})),
  ].sort((a,b)=>Date.parse(a.data??"")-Date.parse(b.data??""));
  const focoEvento=eventos.find(e=>e.chave===eventoSelecionado)?.local.coords;

  useEffect(()=>{
    if(!comparar||!podeComparar)return;
    const controle=new AbortController();
    void consultaInteligencia<RotasComparadas>({acao:"mapa_rotas_destino",numero:dados.processo,trecho:selecionado},{sinal:controle.signal,prazo:45_000})
      .then(resultado=>{
        if(controle.signal.aborted)return;
        setConsultaRotas({chave:chaveRotas,dados:resultado});
        if(resultado.rotas.length)setVisao(inicial(resultado.rotas));
      }).catch(erro=>{
        if(!controle.signal.aborted)setConsultaRotas({chave:chaveRotas,erro:erro instanceof Error?erro.message:"Falha ao consultar as rotas do destino."});
      });
    return ()=>controle.abort();
  },[comparar,podeComparar,dados.processo,selecionado,chaveRotas]);

  useEffect(()=>{
    let ativo=true;
    carregarBase().then(d=>{if(ativo)setBase(d);}).catch(()=>{if(ativo)setMapaIndisponivel(true);});
    return ()=>{ativo=false;};
  },[]);

  useEffect(()=>{
    if(!dados.ais||!canvas.current)return;
    const observador=new IntersectionObserver(([entrada])=>setVisivel(entrada.isIntersecting));
    observador.observe(canvas.current.closest(".ma-mapa")??canvas.current);
    return ()=>observador.disconnect();
  },[dados.ais]);

  useEffect(()=>{
    if(!visivel||!dados.ais||!dados.ais.imo||dados.ais.estado==="desativado")return;
    const ac=new AbortController();
    let timer:ReturnType<typeof setTimeout>;
    async function atualizar(){
      if(document.hidden){timer=setTimeout(atualizar,30_000);return;}
      let repetir=true;
      try {
        const r=await fetch("/api/inteligencia",{method:"POST",headers:{"Content-Type":"application/json"},
          body:JSON.stringify({acao:"mapa_ais",numero:dados.processo}),
          signal:AbortSignal.any([ac.signal,AbortSignal.timeout(18_000)])});
        const resposta=await r.json();
        if(!r.ok){
          repetir=repetir&&(r.status>=500||r.status===408||r.status===429);
          throw new Error(resposta.erro||"Não foi possível atualizar o AIS.");
        }
        if(ac.signal.aborted)return;
        setAis(resposta);
        if(resposta?.imo&&resposta.estado!=="desativado")timer=setTimeout(atualizar,30_000);
      } catch {
        if(ac.signal.aborted)return;
        if(repetir)timer=setTimeout(atualizar,30_000);
      }
    }
    timer=setTimeout(atualizar,20_000);
    return ()=>{ac.abort();clearTimeout(timer);};
  },[dados.ais,dados.processo,visivel]);

  useEffect(()=>{
    if (!canvas.current) return;
    const tamanho = new ResizeObserver(([entrada])=>{
      setDimensoes({largura:entrada.contentRect.width,altura:entrada.contentRect.height});
    });
    tamanho.observe(canvas.current);
    const tema=new MutationObserver(()=>setClaro(document.documentElement.classList.contains("tema-claro")));
    tema.observe(document.documentElement,{attributes:true,attributeFilter:["class"]});
    return ()=>{tamanho.disconnect();tema.disconnect();};
  },[]);

  useEffect(()=>{
    const superficie = canvas.current;
    const ctx=superficie?.getContext("2d");
    const {largura,altura}=dimensoes;
    if (!superficie||!ctx||!largura||!altura) return;
    const dpr=window.devicePixelRatio || 1;
    superficie.width=Math.round(largura*dpr);
    superficie.height=Math.round(altura*dpr);
    ctx.scale(dpr,dpr);
    const escala=Math.min(largura/360,altura/150)*visao.zoom;
    const y=(lat:number)=>altura/2-(lat-visao.lat)*escala;
    const x=(lon:number)=>largura/2+(lon-visao.lon)*escala;
    const oceano=ctx.createLinearGradient(0,0,largura,altura);
    oceano.addColorStop(0,claro?"#e8f4fa":"#1a3547");
    oceano.addColorStop(1,claro?"#c6deed":"#0c1e2e");
    ctx.fillStyle=oceano;
    ctx.fillRect(0,0,largura,altura);
    ctx.strokeStyle=claro?"#83aac34d":"#678da83b";
    ctx.lineWidth=1;
    const grade=visao.zoom>=5?5:visao.zoom>=2.5?10:20;
    for(let lat=-60;lat<=80;lat+=grade){
      ctx.beginPath();ctx.moveTo(0,y(lat));ctx.lineTo(largura,y(lat));ctx.stroke();
    }
    for(let lon=-540;lon<=540;lon+=grade){
      const linha=x(lon);
      if(linha<0||linha>largura)continue;
      ctx.beginPath();ctx.moveTo(linha,0);ctx.lineTo(linha,altura);ctx.stroke();
    }
    ctx.fillStyle=claro?"#e9eee7":"#233b42";
    ctx.strokeStyle=claro?"#8d9f99":"#5d7477";
    for(const ring of base?.terra || []){
      for(const deslocamento of [-360,0,360]){
        ctx.beginPath();
        ring.forEach(([lon,lat],i)=>{if(i)ctx.lineTo(x(lon+deslocamento),y(lat));else ctx.moveTo(x(lon+deslocamento),y(lat));});
        ctx.closePath();ctx.fill();ctx.stroke();
      }
    }
    if(base?.paises.length) {
      ctx.save();
      for(const deslocamento of [-360,0,360]){
        ctx.setTransform(dpr*escala,0,0,-dpr*escala,dpr*x(deslocamento),dpr*y(0));
        ctx.lineWidth=0.7/escala;
        for(const pais of base.paises){
          const [o,s,l,n]=pais.b;
          if(x(l+deslocamento)<0||x(o+deslocamento)>largura||y(s)<0||y(n)>altura)continue;
          ctx.fill(pais.path,"evenodd");ctx.stroke(pais.path);
        }
      }
      ctx.restore();
    }
    const rotulos:Array<{left:number;right:number;y:number}>=[];
    const alvos=new Set<string>();
    const escrever = (rotulo:string,lon:number,lat:number,cor:string,prioritario=false) => {
      if(alvos.has(rotulo))return;
      ctx.font=prioritario?"600 12px Inter, system-ui":"500 10px Inter, system-ui";
      const meio=x(visao.lon+lonCentrada(lon-visao.lon));
      const alturaTexto=y(lat)-(prioritario?12:0);
      const w=ctx.measureText(rotulo).width;
      const a=Math.max(w/2+8,Math.min(largura-w/2-8,meio));
      if(meio<0||meio>largura||alturaTexto<12||alturaTexto>altura-5)return;
      const esquerda=a-w/2-4,direita=a+w/2+4;
      if(rotulos.some(r=>Math.abs(r.y-alturaTexto)<14&&r.left<direita&&r.right>esquerda))return;
      rotulos.push({left:esquerda,right:direita,y:alturaTexto});
      alvos.add(rotulo);
      ctx.textBaseline="middle";
      ctx.textAlign="center";
      ctx.fillStyle=cor;
      if(prioritario){
        ctx.strokeStyle=claro?"#f7fafc":"#102435";
        ctx.lineWidth=4;
        ctx.strokeText(rotulo,a,alturaTexto);
      }
      ctx.fillText(rotulo,a,alturaTexto);
    };
    const comparacao:ComparacaoNaTela[]=[];
    comparadas.forEach((rota,i)=>{
      if(!rota.rota?.pontos.length)return;
      const ativa=rota.id===(indicada?.rota.id??rotaFocada);
      const cor=coresComparacao[i%coresComparacao.length][claro?0:1];
      const desvio=(1+Math.floor(i/2))*6*(i%2?-1:1);
      for(const deslocamento of [-360,0,360]){
        const projetada=projetarRota(rota.rota.pontos,visao.lon,x,y,deslocamento);
        const [ax,ay]=projetada[0],[bx,by]=projetada[projetada.length-1];
        const tamanho=Math.hypot(bx-ax,by-ay)||1;
        const linha=projetada.map(([px,py]):Coordenadas=>[px-(by-ay)*desvio/tamanho,py+(bx-ax)*desvio/tamanho]);
        if(linha.every(([px])=>px<0)||linha.every(([px])=>px>largura)||linha.every(([,py])=>py<0)||linha.every(([,py])=>py>altura))continue;
        comparacao.push({rota,linha});
        ctx.save();
        ctx.strokeStyle=cor;
        ctx.lineWidth=ativa?4:2.5;
        ctx.lineJoin="round";
        ctx.globalAlpha=ativa?1:.82;
        ctx.setLineDash([7,6]);
        ctx.beginPath();linha.forEach(([px,py],j)=>j?ctx.lineTo(px,py):ctx.moveTo(px,py));ctx.stroke();
        ctx.restore();
      }
    });
    comparacaoNaTela.current=comparacao;
    const ordemTrechos=trechoAtual?[...trechos.filter(t=>t.id!==selecionado),trechoAtual]:trechos;
    for (const trecho of ordemTrechos) {
      if (trecho.cancelado || trecho.ignorado) continue;
      const a=trecho.origem.coords,b=trecho.destino.coords;
      const ativo=trecho.id===selecionado;
      const desembarcado=realizados.has(trecho.id+":desembarque");
      const cor=desembarcado?(claro?"#236083":"#a4cce0"):(claro?"#a23521":"#ffae83");
      const tracejado=desembarcado?[]:[7,6];
      const rota=trecho.rota?.pontos??(a&&b?[a,b]:[]);
      const modal=modalNaRota(trecho);
      ctx.save();
      ctx.globalAlpha=ativo?1:.6;
      for(const deslocamento of [-360,0,360]){
        ctx.strokeStyle=cor;
        ctx.lineWidth=ativo?3:1.5;
        ctx.setLineDash(tracejado);
        if(rota.length>1){
          const rotaNaTela=projetarRota(rota,visao.lon,x,y,deslocamento);
          ctx.beginPath();
          rotaNaTela.forEach(([px,py],i)=>i?ctx.lineTo(px,py):ctx.moveTo(px,py));
          if(ativo){
            ctx.save();ctx.setLineDash([]);
            ctx.strokeStyle=claro?"#fff9":"#0616239c";
            ctx.lineWidth=7;ctx.stroke();ctx.restore();
          }
          ctx.stroke();
          const ponto=modal?pontoDoModal(rotaNaTela,largura,altura):undefined;
          if(ativo){
            ctx.save();
            desenharSentido(ctx,rotaNaTela,largura,altura,ponto);
            ctx.restore();
          }
          if(ponto&&modal)desenharModal(ctx,ponto,modal,cor,claro);
        }
        if(trecho.rota?.tipo==="maritima"&&rota.length>1){
          ctx.setLineDash([2,4]);
          for(const [porto,rede] of [[a,rota[0]],[b,rota.at(-1)]]){
            if(!porto||!rede)continue;
            ctx.beginPath();
            ctx.moveTo(x(porto[1]+deslocamento),y(porto[0]));
            ctx.lineTo(x(porto[1]+lonCentrada(rede[1]-porto[1])+deslocamento),y(rede[0]));
            ctx.stroke();
          }
        }
        ctx.setLineDash([]);
        for(const [p,tipo] of [[a,"origem"],[b,"destino"]] as const){
          if(!p)continue;
          const px=x(p[1]+deslocamento),py=y(p[0]);
          const ponto=tipo==="origem"?(claro?"#27678e":"#8ccdf1"):(claro?"#a23521":"#ffae83");
          if(ativo){
            ctx.fillStyle=ponto;
            ctx.globalAlpha=.24;
            ctx.beginPath();ctx.arc(px,py,10,0,Math.PI*2);ctx.fill();
            ctx.globalAlpha=1;
          }
          ctx.lineWidth=1.6;
          ctx.strokeStyle=claro?"#fff":"#14232f";
          ctx.fillStyle=ativo?ponto:cor;
          ctx.beginPath();ctx.arc(px,py,ativo?5.5:3.5,0,Math.PI*2);ctx.fill();ctx.stroke();
        }
      }
      ctx.restore();
    }
    if(ultimo?.local.coords){
      const [lat,lon]=ultimo.local.coords;
      ctx.fillStyle=claro?"#0b6c55":"#8aecbb";
      ctx.strokeStyle=claro?"#fff":"#14232f";
      ctx.lineWidth=2;
      for(const deslocamento of [-360,0,360]){
        ctx.beginPath();ctx.arc(x(lon+deslocamento),y(lat),8,0,Math.PI*2);ctx.fill();ctx.stroke();
      }
      escrever(ultimo.local.nome,lon,lat,claro?"#064b40":"#cbffe5",true);
    }
    if(posicao?.coords){
      const [lat,lon]=posicao.coords;
      ctx.fillStyle=claro?"#5144ae":"#c5afff";
      for(const deslocamento of [-360,0,360]){
        const px=x(lon+deslocamento),py=y(lat);
        ctx.beginPath();ctx.moveTo(px,py-9);ctx.lineTo(px+9,py);ctx.lineTo(px,py+9);ctx.lineTo(px-9,py);ctx.closePath();ctx.fill();
      }
      if(posicao.local)escrever(posicao.local,lon,lat,claro?"#382679":"#edddff",true);
    }
    if(posicaoNavio){
      const [lat,lon]=posicaoNavio.coords;
      const cor=claro?"#07558d":"#61ccff";
      ctx.fillStyle=cor;
      ctx.strokeStyle=claro?"#fff":"#14232f";
      ctx.lineWidth=1.8;
      ctx.globalAlpha=ais?.estado==="antiga" ? 0.62 : 1;
      for(const deslocamento of [-360,0,360]){
        const px=x(lon+deslocamento),py=y(lat);
        ctx.beginPath();ctx.arc(px,py,10,0,Math.PI*2);ctx.fill();ctx.stroke();
        ctx.fillStyle=claro?"#fff":"#14232f";
        ctx.beginPath();ctx.moveTo(px-5,py-2);ctx.lineTo(px+5,py-2);ctx.lineTo(px+2,py+4);
        ctx.lineTo(px-2,py+4);ctx.closePath();ctx.fill();
        ctx.fillStyle=cor;
      }
      ctx.globalAlpha=1;
      escrever(posicaoNavio.nomeAis||ais?.nome||"Navio · AIS",lon,lat,claro?"#084c78":"#c6eeff",true);
    }
    if(focoEvento){
      ctx.strokeStyle=claro?"#39339b":"#e0d4ff";
      ctx.lineWidth=2;
      for(const deslocamento of [-360,0,360]){
        ctx.beginPath();ctx.arc(x(focoEvento[1]+deslocamento),y(focoEvento[0]),12,0,Math.PI*2);ctx.stroke();
      }
    }
    for(const ponto of [trechoAtual?.origem,trechoAtual?.destino]){
      if(ponto?.coords)escrever(ponto.nome,ponto.coords[1],ponto.coords[0],claro?"#692919":"#ffe9d9",true);
    }
    const rank=Math.min(6,2+Math.floor(Math.log2(visao.zoom)));
    for(const pais of base?.paises || []){
      if(pais.r<=rank)escrever(pais.n,pais.x,pais.y,claro?"#344d4c":"#beced0");
    }
    for(const oceano of oceanos){
      if(visao.zoom<2.5&&oceano.nome.endsWith(" SUL"))continue;
      escrever(oceano.nome,oceano.lon,oceano.lat,claro?"#416e88":"#94b6cf");
    }
    const kmPorPixel=111*Math.cos(visao.lat*Math.PI/180)/escala;
    const larguraEscala=Math.min(110,largura/4);
    const ordem=10**Math.floor(Math.log10(kmPorPixel*larguraEscala));
    const km=[5,2,1].map(n=>n*ordem).find(n=>n/kmPorPixel<=larguraEscala)??ordem;
    ctx.fillStyle=claro?"#30434d":"#dce7ee";
    ctx.fillRect(14,altura-13,km/kmPorPixel,2);
    ctx.textAlign="left";ctx.font="11px Inter, system-ui";ctx.textBaseline="bottom";
    ctx.fillText(`${km.toLocaleString("pt-BR")} km`,14,altura-18);
  },[dimensoes,base,visao,trechos,ultimo,claro,selecionado,trechoAtual,posicao,eventosConfirmados,focoEvento,ais,posicaoNavio,comparadas,indicada?.rota.id,rotaFocada]);

  function mover(e:PointerEvent<HTMLCanvasElement>){
    const gesto=arraste.current;
    if(!gesto||gesto.id!==e.pointerId)return;
    const dx=e.clientX-gesto.x,dy=e.clientY-gesto.y;
    if(!gesto.moveu&&Math.hypot(dx,dy)<4)return;
    gesto.moveu=true;
    const escala=Math.min(dimensoes.largura/360,dimensoes.altura/150)*gesto.view.zoom;
    if(escala)setVisao({...gesto.view,lon:lonCentrada(gesto.view.lon-dx/escala),lat:latLimitada(gesto.view.lat+dy/escala)});
  }

  function moverOuInspecionar(e:PointerEvent<HTMLCanvasElement>) {
    if(arraste.current){mover(e);return;}
    if(!comparadas.length)return;
    const area=e.currentTarget.getBoundingClientRect();
    const x=e.clientX-area.left,y=e.clientY-area.top;
    const rota=rotaSobCursor(comparacaoNaTela.current,x,y);
    setRotaIndicada(rota?{rota,x,y}:undefined);
  }

  function finalizarGesto(e:PointerEvent<HTMLCanvasElement>){
    const gesto=arraste.current;
    if(!gesto||gesto.id!==e.pointerId)return;
    arraste.current=undefined;
    setArrastando(false);
    if(carteira||gesto.moveu||e.type==="pointercancel"||Math.hypot(e.clientX-gesto.x,e.clientY-gesto.y)>=4)return;
    const r=e.currentTarget.getBoundingClientRect();
    if(comparadas.length){
      const rota=rotaSobCursor(comparacaoNaTela.current,e.clientX-r.left,e.clientY-r.top);
      if(rota){window.location.assign(linkDoProcesso(rota.processo));return;}
    }
    const escala=Math.min(dimensoes.largura/360,dimensoes.altura/150)*visao.zoom;
    const px=e.clientX-r.left-r.width/2,py=e.clientY-r.top-r.height/2;
    function distanciaDoPonto(ponto:Coordenadas){
      return Math.hypot(px-lonCentrada(ponto[1]-visao.lon)*escala,py+(ponto[0]-visao.lat)*escala);
    }
    let escolhido:Trecho|undefined;
    let distancia=17;
    for(const t of trechos){
      if(t.cancelado||t.ignorado)continue;
      for(const ponto of [t.origem.coords,t.destino.coords]){
        if(!ponto)continue;
        const d=distanciaDoPonto(ponto);
        if(d<distancia){distancia=d;escolhido=t;}
      }
    }
    if(escolhido)setSelecionado(escolhido.id);
  }

  function zoom(fator:number){
    setVisao(v=>({...v,zoom:Math.min(24,Math.max(1,v.zoom*fator))}));
  }

  function focar(t:Trecho) {
    setEventoSelecionado(undefined);
    setSelecionado(t.id);
    const locais = [t.origem.coords,t.destino.coords].filter((p):p is Coordenadas=>p!==null);
    if (locais.length) setVisao(enquadrar(locais.concat(t.rota?.pontos??[]),11));
  }

  const modalAtual=trechoAtual?.modal;
  const trechoAtivo=trechoAtual&&!trechoAtual.cancelado&&!trechoAtual.ignorado;
  const meio=modalAtual===1?"aviao":modalAtual===2?"navio":modalAtual===3||modalAtual===4?"caminhao":undefined;
  const focarPonto=(ponto:Coordenadas)=>setVisao(enquadrar([ponto]));

  return <section className={`ma-mapa${carteira?"":" ma-mapa-processo"}`} aria-label={carteira?"Mapa da carteira":`Mapa do processo ${dados.processo}`}>
    {!carteira&&trechoAtual&&<div className="ma-mapa-rota-resumo" aria-label="Rota do trecho selecionado">
      <PontoDaRota tipo="origem" local={trechoAtual.origem} confirmado={saiu} aoFocar={focarPonto}
        data={saiu?trechoAtual.embarque:trechoAtivo?trechoAtual.saidaPrevista:undefined} />
      <div className="ma-mapa-rota-modal">
        <span className="ma-mapa-rota-simbolo">{meio?<IconeTransporte meio={meio} tamanho={19}/>:<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 12h15m-5-5 5 5-5 5"/></svg>}</span>
        <div className="ma-mapa-rota-modal-info">
          {meio&&<span>{nomeModal(modalAtual)}</span>}
          <small data-realizado={chegou&&Boolean(trechoAtivo)}>{estadoTrecho(trechoAtual,realizados)}</small>
        </div>
      </div>
      <PontoDaRota tipo="destino" local={trechoAtual.destino} confirmado={chegou} aoFocar={focarPonto}
        data={chegou?trechoAtual.desembarque:trechoAtivo?trechoAtual.chegadaPrevista:undefined} />
    </div>}
    {podeComparar&&<div className="ma-mapa-comparar">
      <button type="button" aria-pressed={comparar} onClick={()=>{
        setConsultaRotas(undefined);setRotaIndicada(undefined);setRotaFocada(undefined);
        if(comparar)setVisao(inicial());
        setComparar(!comparar);
      }}>Outros embarques para este destino</button>
      {comparar&&<span role="status">{consultaAtual?.erro??(!consultaAtual?"Buscando embarques…":
        comparadas.length===0?"Nenhuma outra rota disponível para este destino.":`${comparadas.length} ${comparadas.length===1?"rota exibida":"rotas exibidas"}${consultaAtual.dados?.limitado?" · resultados recentes":""}`)}</span>}
    </div>}
    {!carteira&&dados.armadoresPorRota&&modalAtual===2&&trechoAtivo&&
      <CotacaoDoTrecho key={`${dados.processo}:${trechoAtual.id}`} processo={dados.processo} trecho={trechoAtual} aoCotar={aoCotar}/>}
    <div className="ma-mapa-quadro">
      <canvas ref={canvas} className={arrastando?"ma-arrastando":indicada?"ma-rota-indicada":undefined} tabIndex={0}
        aria-label={`${carteira?"Mapa dos últimos eventos da carteira":"Mapa dos trechos registrados"}. Use as setas para mover e mais ou menos para ajustar o zoom.`}
        onPointerDown={e=>{
          if(e.button!==0)return;
          setRotaIndicada(undefined);
          arraste.current={id:e.pointerId,x:e.clientX,y:e.clientY,view:visao,moveu:false};
          e.currentTarget.setPointerCapture(e.pointerId);
          setArrastando(true);
        }}
        onPointerMove={moverOuInspecionar} onPointerLeave={()=>setRotaIndicada(undefined)} onPointerUp={finalizarGesto} onPointerCancel={finalizarGesto}
        onDoubleClick={()=>zoom(1.5)} onKeyDown={e=>{
          if(e.key==="+"||e.key==="="){e.preventDefault();zoom(1.4);return;}
          if(e.key==="-"){e.preventDefault();zoom(1/1.4);return;}
          if(!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(e.key))return;
          e.preventDefault();
          setVisao(v=>{
            const passo=22/v.zoom;
            return {...v,lon:lonCentrada(v.lon+(e.key==="ArrowLeft"?-passo:e.key==="ArrowRight"?passo:0)),
              lat:latLimitada(v.lat+(e.key==="ArrowDown"?-passo:e.key==="ArrowUp"?passo:0))};
          });
        }}/>
      {carteira&&<PontosCarteira grupos={grupos} {...dimensoes} claro={claro} aoSelecionar={aoSelecionarPonto}/>}
      {indicada&&<div className="ma-carteira-tooltip ma-mapa-tooltip-rota" role="tooltip"
        style={{left:Math.min(Math.max(8,indicada.x+15),Math.max(8,dimensoes.largura-260)),
          top:indicada.y>dimensoes.altura/2?indicada.y-12:indicada.y+12,
          transform:indicada.y>dimensoes.altura/2?"translateY(-100%)":undefined}}>
        <strong>{indicada.rota.processo}</strong>
        <span>Viagem · {indicada.rota.viagem||"Não informada"}</span>
        {(indicada.rota.modal===2||indicada.rota.navio)&&<span>Navio · {indicada.rota.navio||"Não informado"}</span>}
        <small>Clique na rota para abrir o processo</small>
      </div>}
      {!carteira&&!mapaIndisponivel&&<div className="ma-mapa-norte" title="Norte" aria-hidden="true">
        <span>N</span><svg width="16" height="18" viewBox="0 0 16 18" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round"><path d="M8 2 13 15 8 12 3 15 8 2Z"/><path d="M8 3v9"/></svg>
      </div>}
      <div className="ma-mapa-controles" aria-label="Controles do mapa">
        <button type="button" aria-label="Ampliar mapa" onClick={()=>zoom(1.4)}>+</button>
        <button type="button" aria-label="Reduzir mapa" onClick={()=>zoom(1/1.4)}>−</button>
        <button type="button" onClick={()=>setVisao(inicial(comparadas))}>{carteira?"Ver carteira":comparadas.length?"Enquadrar rotas":"Enquadrar rota"}</button>
        {posicaoNavio&&<button type="button" onClick={()=>setVisao(enquadrar([posicaoNavio.coords]))}>Ver navio</button>}
      </div>
    </div>
    {comparadas.length>0&&<ul className="ma-mapa-comparacoes" aria-label="Embarques com o mesmo destino">
      {comparadas.map((rota,i)=><li key={rota.id}>
        <a href={linkDoProcesso(rota.processo)}
          aria-label={`Abrir processo ${rota.processo}, viagem ${rota.viagem||"não informada"}${rota.modal===2||rota.navio?`, navio ${rota.navio||"não informado"}`:""}`}
          onFocus={()=>setRotaFocada(rota.id)} onBlur={()=>setRotaFocada(undefined)}>
          <i style={{color:coresComparacao[i%coresComparacao.length][claro?0:1]}} aria-hidden />{rota.processo}
        </a>
        {rotaFocada===rota.id&&<small>{[rota.viagem&&`Viagem ${rota.viagem}`,rota.navio].filter(Boolean).join(" · ")||"Viagem não informada"}</small>}
      </li>)}
    </ul>}
    {carteira?<ul className="ma-mapa-legenda" aria-label="Legenda do mapa">
      {(Object.keys(estadosCarteira) as MarcadorCarteira["estado"][]).map(estado=><li key={estado}>
        <i className="ma-mapa-marco" style={{background:coresCarteira[estado][claro?0:1]}} aria-hidden/>{estadosCarteira[estado]}
      </li>)}
    </ul>:<>
    <ul className="ma-mapa-legenda" aria-label="Legenda do mapa">
      <li><i className="ma-mapa-marco" aria-hidden/>Último evento registrado</li>
      <li><i className="ma-mapa-realizado" aria-hidden/>Trecho desembarcado</li>
      <li><i className="ma-mapa-previsto" aria-hidden/>Trecho sem desembarque registrado</li>
      {posicao&&<li><i className="ma-mapa-tracking" aria-hidden/>Local do evento de tracking</li>}
      {posicaoNavio&&<li><i className="ma-mapa-ais-marca" aria-hidden/>Posição do navio · AIS</li>}
      {posicaoNavio&&trechosAtivos.some(t=>modalNaRota(t))&&<li><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d={navioVistaSuperior}/></svg>Modal do trecho</li>}
      {trechos.some(t=>t.rota?.tipo==="maritima")&&<li><i className="ma-mapa-conector" aria-hidden/>Ligação do porto à rede marítima</li>}
    </ul>
    <div className="ma-mapa-posicao">
      <strong>{ultimo ? `Último registro: ${ultimo.tipo} em ${ultimo.local.nome}` : "Ainda sem etapa realizada registrada"}</strong>
      {ultimo && <span>{dataBrasil(ultimo.data)}{emTransito ? " · Em trânsito segundo o último embarque" : ""}</span>}
      <p>{posicao?`Último local com coordenadas recebidas · ${posicao.local||posicao.descricao||"Evento"} · ${dataHora.format(new Date(posicao.data))} · ${posicao.fonte}`:"Sem coordenadas recebidas pelo tracking."}</p>
      {mapaIndisponivel&&<p>Base geográfica indisponível.</p>}
      {incompletos>0&&<p>{incompletos} {incompletos===1?"trecho com local":"trechos com locais"} sem coordenadas identificadas.</p>}
      {dados.limitado&&<p>Exibindo os primeiros 200 trechos do processo.</p>}
    </div>
    {trechoAtual&&<dl className="ma-mapa-detalhe">
      <div><dt>Transportadora e viagem</dt><dd>{[trechoAtual.transportadora,trechoAtual.viagem].filter(Boolean).join(" · ")||"—"}</dd></div>
      <div><dt>{nomeModal(trechoAtual.modal)}</dt><dd>{trechoAtual.rota?rotas[trechoAtual.rota.tipo]:"Sem traçado"}
        {trechoAtual.rota?.km!=null&&<small>{trechoAtual.rota.km.toLocaleString("pt-BR")} km</small>}
        {!!trechoAtual.rota?.passagens?.length&&<small>{trechoAtual.rota.passagens.map(p=>passagensMaritimas[p]??p).join(" · ")}</small>}
      </dd></div>
      {!trechoAtual.cancelado&&!trechoAtual.ignorado&&atrasoChegada!=null&&atrasoChegada>0&&
        <div><dt>Desembarque</dt><dd className="ma-mapa-alerta">{atrasoChegada} {atrasoChegada===1?"dia":"dias"} de atraso</dd></div>}
    </dl>}
    {trechos.length>0 ? <ol className="ma-mapa-etapas">{trechos.map((t,i)=><li key={t.id}>
      <button type="button" aria-pressed={t.id===selecionado} onClick={()=>focar(t)}>
        <strong>{t.sequencia ?? i+1}. {t.origem.nome} → {t.destino.nome}</strong>
        <span>{estadoTrecho(t,realizados)}</span>
      </button>
    </li>)}</ol> : <p>Nenhum embarque ou viagem preenchido para este processo.</p>}
    {eventos.length>0&&<details className="ma-mapa-painel" open>
      <summary>Linha do tempo <span>{eventos.length}</span></summary>
      <ol className="ma-mapa-cronologia">{eventos.map(e=><li key={e.chave}>
        <button type="button" aria-pressed={eventoSelecionado===e.chave} onClick={()=>{
          setEventoSelecionado(e.chave);
          if(e.trecho!=null)setSelecionado(e.trecho);
          if(e.local.coords)setVisao(enquadrar([e.local.coords]));
        }}>
          <time dateTime={e.data}>{dataBrasil(e.data)}</time>
          <strong>{e.nome}</strong><span>{e.local.nome} · {e.estado}</span>
        </button>
      </li>)}</ol>
    </details>}
    <details className="ma-mapa-painel">
      <summary>Histórico de previsões <span>{dados.historico?.length??0}</span></summary>
      {dados.historico?.length?<ul className="ma-mapa-revisoes">{dados.historico.slice().reverse().map(h=>{
        const trecho=trechos.find(t=>t.id===h.idTrecho);
        return <li key={h.id+":"+h.campo}>
          <strong>{h.campo==="chegadaPrevista"?"Previsão de chegada":"Previsão de saída"}</strong>
          {trecho&&<button type="button" onClick={()=>focar(trecho)}>{trecho.origem.nome} → {trecho.destino.nome}</button>}
          <span>{dataBrasil(h.de)} → {dataBrasil(h.para)}</span>
          {h.dias!=null&&<span className={h.dias>0?"ma-mapa-alerta":undefined}>{h.dias>0?"+":""}{h.dias} {Math.abs(h.dias)===1?"dia":"dias"}</span>}
          <small>{h.data?dataHora.format(new Date(h.data)):"Previsão atual cadastrada"}</small>
        </li>;
      })}</ul>:<p>Nenhuma mudança de previsão encontrada no histórico deste processo.</p>}
      {dados.historicoLimitado&&<p>Exibindo as mudanças identificadas nos 500 registros mais recentes.</p>}
    </details>
    </>}
  </section>;
}
