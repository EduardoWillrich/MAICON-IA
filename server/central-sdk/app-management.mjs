import { createHmac, randomBytes, createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, renameSync, unlinkSync, mkdirSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { MaiconAgent } from './maicon-agent.mjs';

export const publicSetting = key => /^(?:HOST|PORT|NODE_ENV|SQL_SERVER|SQL_DATABASE|SQL_USER|SQL_ENCRYPT|SQL_TRUST_SERVER_CERTIFICATE|GOOGLE_CLIENT_ID|VITE_GOOGLE_CLIENT_ID|MAICON_REQUIRE_LOGIN|OPENAI_MODEL|FOTO_HEADCARGO_ID|HEADCARGO_USER_ID|SIRIUS_USER_ID)$/.test(key) || /(?:^|_)(?:MODEL|MODELO|TIMEOUT|MAX_TOKENS|MAX_OUTPUT_TOKENS|TEMPERATURE|LIMITE|LIMIT|ENABLED|INTERVAL|CONCURRENCY|PORT)$/.test(key);
const reserved = new Set(['MAICON_AGENT_TOKEN','MAICON_CENTRAL_URL','MAICON_DATA_DIR','MAICON_PROCEDURES_DATA_DIR','MAICON_ADMINS']);
export function readEnv(file) {
  if (!existsSync(file)) return {};
  const values={};
  for(const line of readFileSync(file,'utf8').split(/\r?\n/)){const m=line.match(/^\s*([A-Z][A-Z0-9_]*)\s*=\s*(.*?)\s*$/);if(m&&!values[m[1]])values[m[1]]=m[2].replace(/^["']|["']$/g,'');}
  return values;
}
export function atomicWrite(file, value) {
  mkdirSync(path.dirname(file),{recursive:true});
  const temporary=file+'.'+randomBytes(8).toString('hex')+'.tmp';
  writeFileSync(temporary,value,{mode:0o600,flag:'wx'});try{renameSync(temporary,file);}catch(error){try{unlinkSync(temporary);}catch{}throw error;}
}
export function discoverSettings(root, extras=[]) {
  const keys=new Set(extras);
  function scan(dir,depth=0) {
    if(depth>5||!existsSync(dir))return;
    for(const item of readdirSync(dir,{withFileTypes:true})) {
      if(item.name.startsWith('.')||['node_modules','data','dist','tests','test','central-sdk'].includes(item.name)||item.isSymbolicLink())continue;
      const file=path.join(dir,item.name);
      if(item.isDirectory())scan(file,depth+1);
      else if(/\.(?:[cm]?js|tsx?)$/.test(item.name)) {
        const source=readFileSync(file,'utf8');
        for(const m of source.matchAll(/(?:process\.env|import\.meta\.env)(?:\.([A-Z][A-Z0-9_]*)|\[['"]([A-Z][A-Z0-9_]*)['"]\])/g))keys.add(m[1]||m[2]);
      }
    }
  }
  scan(root);return [...keys].sort();
}
export class AppSettingsAdapter {
  constructor({root,kind,permissions,providerKeys,extraSettings=[],defaults={}}) {
    this.root=root;this.kind=kind;this.permissions=permissions;this.providerKeys=providerKeys;this.defaults=defaults;
    this.envFile=path.join(root,'.env');
    this.names=discoverSettings(root,[...extraSettings,...Object.keys(defaults),...Object.keys(readEnv(this.envFile))]);
  }
  snapshot(signingKey) {
    const env=readEnv(this.envFile);
    const names=[...new Set([...this.names,...Object.keys(env)])].sort();
    const users=this.permissions.list();const keys=this.providerKeys?.list()||[];
    const fields=names.map(key=>({key,label:key,group:key.startsWith('SQL_')?'Banco de dados':/GOOGLE|LOGIN|SESSION|ADMINS/.test(key)?'Autenticação':/OPENAI|GEMINI|GOOGLE_API|OPENROUTER|DEEPSEEK|OLLAMA|MODEL/.test(key)?'Inteligência artificial':/SIRIUS|MCP|HEADCARGO/.test(key)?'Integrações':'Ambiente',secret:!publicSetting(key),readonly:reserved.has(key),restart_required:true,configured:!!(env[key]??process.env[key]??this.defaults[key]),...(publicSetting(key)?{value:env[key]??process.env[key]??this.defaults[key]??'',effective_value:process.env[key]??this.defaults[key]??''}:{})}));
    const version={env:Object.fromEntries(names.map(key=>[key,env[key]??process.env[key]??this.defaults[key]??''])),permissionFields:this.permissions.fields,users,keys};
    const revision=createHmac('sha256',signingKey).update(JSON.stringify(version)).digest('hex');
    return {schema_version:1,kind:this.kind,revision,fields,permissions:{fields:this.permissions.fields,users},provider_keys:keys,provider_keys_supported:!!this.providerKeys,read_only_procedures:this.kind==='procedimentos'};
  }
  apply(change,commandId) {
    if(change.type==='settings.patch') {
      const values=change.values;const names=new Set([...this.names,...Object.keys(readEnv(this.envFile))]);
      for(const [key,value] of Object.entries(values))if(!names.has(key)||reserved.has(key)||typeof value!=='string'||value.length>8000||/[\r\n\0]/.test(value))throw new Error('invalid_change');
      let text=existsSync(this.envFile)?readFileSync(this.envFile,'utf8'):'';
      for(const [key,value] of Object.entries(values)) {
        const rule=new RegExp('^\\s*'+key+'\\s*=.*$','gm');const line=key+'="'+value+'"';let seen=false;
        text=rule.test(text)?text.replace(rule,()=>{if(seen)return '';seen=true;return line;}):text.replace(/\s*$/,'')+'\n'+line+'\n';
      }
      atomicWrite(this.envFile,text);return {status:'pending_restart',message:'Configuração salva no ambiente. Requer reinício; variáveis VITE também exigem novo build.'};
    }
    if(change.type==='permissions.upsert'){
      for(const [key,value] of Object.entries(change.values)) {
        const f=this.permissions.fields.find(f=>f.key===key);
        if(!f||f.readonly||(f.type==='boolean'&&typeof value!=='boolean')||(f.type==='number'&&(!Number.isSafeInteger(value)||value<1))||(['string','select'].includes(f.type)&&typeof value!=='string')||(f.type==='select'&&!f.options.includes(value))||(f.type==='json'&&(!value||typeof value!=='object'||Array.isArray(value)||Object.entries(value).some(([k,v])=>typeof v!=='boolean'||(f.options&&!f.options.includes(k))))))throw new Error('invalid_permission');
      }
      this.permissions.upsert(change.email,change.values);return {status:'applied',message:'Permissões aplicadas pelo aplicativo.'};}
    if(change.type==='provider-key.create'&&this.providerKeys){this.providerKeys.create(change,commandId);return {status:'applied',message:'Chave cadastrada no aplicativo.'};}
    if(change.type==='provider-key.remove'&&this.providerKeys){this.providerKeys.remove(change);return {status:'applied',message:'Chave removida pelo aplicativo.'};}
    throw new Error('unsupported_change');
  }
}
export class AppSettingsBridge {
  constructor({adapter,url,token,outbox,transport,onError=()=>{}}) {
    this.adapter=adapter;this.sdk=new MaiconAgent({url,token,outbox,transport});this.onError=onError;this.running=false;this.timer=null;
    this.sdk.db.exec('CREATE TABLE IF NOT EXISTS management_results(id TEXT PRIMARY KEY,digest TEXT NOT NULL,result TEXT)');
    this.sdk.db.prepare("INSERT OR IGNORE INTO metadata VALUES('settings-signing-key',?)").run(randomBytes(32).toString('hex'));
    this.signingKey=this.sdk.db.prepare("SELECT value FROM metadata WHERE name='settings-signing-key'").get().value;
  }
  async tick() {
    if(this.running)return;this.running=true;
    try {
      const config=await this.sdk.connect();
      if(!config.scopes.includes('settings:report'))return;
      if(config.scopes.includes('settings:control')) {
        const {commands}=await this.sdk.request('/v1/agent/app-settings/commands?instance_id='+this.sdk.instanceId);
        for(const command of commands) {
          const digest=createHash('sha256').update(JSON.stringify(command)).digest('hex');
          const old=this.sdk.db.prepare('SELECT * FROM management_results WHERE id=?').get(command.id);
          if(old&&old.digest!==digest)throw new Error('command_changed');
          let result=old?.result?JSON.parse(old.result):null;
          if(old&&!result)result={status:'uncertain',message:'Execução interrompida. Confira o estado atual antes de solicitar novamente.'};
          if(!old) {
            this.sdk.db.prepare('INSERT INTO management_results VALUES(?,?,NULL)').run(command.id,digest);
            const current=this.adapter.snapshot(this.signingKey);
            if(current.revision!==command.expected_revision)result={status:'conflict',message:'O aplicativo foi alterado desde a leitura. Atualize e revise a alteração.'};
            else try {result=this.adapter.apply(command.change,command.id);} catch {result={status:'failed',message:'O aplicativo recusou a alteração. Confira os campos e as regras de acesso.'};}
          }
          this.sdk.db.prepare('UPDATE management_results SET result=? WHERE id=?').run(JSON.stringify(result),command.id);
          await this.sdk.request('/v1/agent/app-settings/commands/'+command.id+'/ack',{instance_id:this.sdk.instanceId,...result});
        }
      }
      await this.sdk.request('/v1/agent/app-settings/report',{instance_id:this.sdk.instanceId,observed_at:new Date().toISOString(),snapshot:this.adapter.snapshot(this.signingKey)});
    } finally {this.running=false;}
  }
  start(){if(this.timer)return;const tick=()=>{void this.tick().catch(this.onError);};this.timer=setInterval(tick,30000);this.timer.unref();tick();}
  async close(){clearInterval(this.timer);this.timer=null;while(this.running)await new Promise(r=>setTimeout(r,25));await this.sdk.close();}
}
