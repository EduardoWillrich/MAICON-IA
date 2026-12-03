import './env.js';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { AppSettingsAdapter, AppSettingsBridge } from './central-sdk/app-management.mjs';
import { listarContas,salvarConta } from './acesso.js';
import { listarChaves,criarChave,apagarChave } from './conversas.js';
import { abrirSqlite } from './sqlite.js';
import { MODELO_CHAT } from './google.js';
import { SETORES_PROCESSOS } from './acessoProcessos.js';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const booleans={verChat:'Usar o chat',verInteligencia:'Acessar Inteligência',verPendencias:'Ver pendências',verLog:'Ver logs',verMemoria:'Ver memória',verConsulta:'Ver consultas',fazerLog:'Consultar logs',fazerMemoria:'Alterar memória',fazerSql:'Executar SQL',fazerRelatorio:'Gerar relatórios',fazerExcel:'Gerar Excel'};
const tools=['fontes','mapa','mapa_ais','devolucoes','simulador','documentos','vgm_lacre','peso_aereo','itens_carga','gargalos','transportadoras','plantao','janelas','relatorio','custos','oferta_embarque'];
export const permissionFields=[{key:'nome',label:'Nome',type:'string'},{key:'papel',label:'Papel',type:'select',options:['usuario','admin']},{key:'nivelIa',label:'Nível de IA',type:'select',options:['personalizado','consulta','analise','bloqueado','administrador']},{key:'setorManual',label:'Setor',type:'select',options:['auto',...SETORES_PROCESSOS]},{key:'modalidadeManual',label:'Modalidade',type:'select',options:['auto','todas','IM','IA','EM','EA']},{key:'escopoProcessos',label:'Escopo de processos',type:'select',options:['auto','vinculados','amplo']},...Object.entries(booleans).map(([key,label])=>({key,label,type:'boolean'})),{key:'ajustesInteligencia',label:'Ferramentas da Inteligência (JSON de permissões)',type:'json',options:tools}];
export function createAppSettingsAdapter({appRoot=root}={}) {
  const permissions={fields:permissionFields,list:()=>listarContas().map(account=>({email:account.email,name:account.nome||account.email,protected:!!account.adminFixo,values:Object.fromEntries(permissionFields.map(f=>[f.key,account[f.key]??(f.type==='boolean'?false:f.type==='json'?{}:'auto')]))})),upsert:(email,values)=>{
    if(listarContas().some(a=>a.email===email.toLowerCase()&&a.adminFixo))throw new Error('fixed_admin');
    salvarConta(email,values);
  }};
  const keys={list:()=>{
    const owners=abrirSqlite('conversas.sqlite').prepare('SELECT DISTINCT email FROM chaves').all();
    return owners.flatMap(({email})=>listarChaves(email).map(k=>({id:k.id,owner:email,provider:k.provedor,label:k.rotulo,active:k.ativa,last4:k.final})));
  },create:change=>{if(!listarContas().some(a=>a.email===change.owner.toLowerCase()))throw new Error('unknown_owner');criarChave(change.owner,{provedor:change.provider,rotulo:change.label,chave:change.secret});},remove:change=>{apagarChave(change.id,change.owner);}};
  return new AppSettingsAdapter({root:appRoot,kind:'maicon-ia',permissions,providerKeys:keys,defaults:{MAICON_GOOGLE_MODEL:MODELO_CHAT},extraSettings:['MAICON_GOOGLE_MODEL','GOOGLE_API_KEY','OPENROUTER_API_KEY','VITE_GOOGLE_CLIENT_ID']});
}
const linkKey='app-link';
let linkAdapter;
function centralAuthorized(req){const token=String(req.headers.authorization||'').replace(/^Bearer\s+/i,'').trim();return !!process.env.MAICON_AGENT_TOKEN&&token===process.env.MAICON_AGENT_TOKEN;}
export function mountCentralSettingsApi(app){
  app.get('/api/central/settings',(_req,res)=>{
    if(!centralAuthorized(_req))return res.status(401).json({error:'Token da central inválido'});
    linkAdapter??=createAppSettingsAdapter();
    res.json({observed_at:new Date().toISOString(),snapshot:linkAdapter.snapshot(linkKey)});
  });
  app.post('/api/central/settings/apply',(req,res)=>{
    if(!centralAuthorized(req))return res.status(401).json({error:'Token da central inválido'});
    try{
      linkAdapter??=createAppSettingsAdapter();
      const current=linkAdapter.snapshot(linkKey);
      if(current.revision!==req.body?.revision)return res.status(409).json({status:'conflict',message:'O aplicativo mudou. Atualize antes de salvar.'});
      res.json(linkAdapter.apply(req.body.change,String(req.body.id||'central')));
    }catch{res.status(422).json({status:'failed',message:'O aplicativo recusou a alteração.'});}
  });
}
export function startAppSettingsBridge() {
  if(!process.env.MAICON_CENTRAL_URL||!process.env.MAICON_AGENT_TOKEN)return null;
  try {const bridge=new AppSettingsBridge({adapter:createAppSettingsAdapter(),url:process.env.MAICON_CENTRAL_URL,token:process.env.MAICON_AGENT_TOKEN,outbox:path.resolve(process.env.MAICON_DATA_DIR||path.join(root,'data'),'central-settings','bridge.sqlite'),onError:error=>console.error(`Configurações da central: ${error.status?'HTTP '+error.status:'sincronização pendente'}`)});bridge.start();return bridge;}
  catch{console.error('Configurações da central: confira o acesso ao armazenamento e o token.');return null;}
}
