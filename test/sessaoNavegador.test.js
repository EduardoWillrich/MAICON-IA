import test from "node:test";
import assert from "node:assert/strict";
import {buildSync} from "esbuild";

const codigo=buildSync({
  stdin:{contents:'export * from "./src/sessao.ts"; export * from "./src/comToken.ts";',resolveDir:process.cwd()},
  bundle:true,platform:"node",format:"cjs",write:false,
}).outputFiles[0].text;

const admin={email:"admin@example.invalid",nome:"Mesmo Nome",foto:""};
const usuario={email:"usuario@example.invalid",nome:"Mesmo Nome",foto:""};
const armazenamento=()=>{
  const valores=new Map();
  return {getItem:chave=>valores.get(chave)??null,setItem:(chave,valor)=>valores.set(chave,valor),removeItem:chave=>valores.delete(chave)};
};

function navegador(fetch,localStorage=armazenamento(),sessionStorage=armazenamento()) {
  const eventos=[];
  const window={fetch,location:{origin:"https://maicon.example.invalid"},dispatchEvent(evento){eventos.push(evento.type)}};
  const modulo={exports:{}};
  Function("window","localStorage","sessionStorage","module","exports",codigo)(window,localStorage,sessionStorage,modulo,modulo.exports);
  return {window,localStorage,sessionStorage,eventos,...modulo.exports};
}

test("troca de conta não reaproveita nem regrava a sessão anterior",async()=>{
  let responder;
  const pedidos=[];
  const aba=navegador(async (_url,init)=>{
    const headers=new Headers(init.headers);
    pedidos.push([headers.get("authorization"),decodeURIComponent(headers.get("x-maicon-conta"))]);
    if (pedidos.length===1) return new Promise(resolve=>{responder=resolve;});
    return Response.json({papel:"usuario"},{headers:{"X-Sessao":"maicon.usuario"}});
  });
  aba.instalarTokenNaApi();
  aba.iniciarUsuario(admin,"google-admin",Date.now()+60_000);
  aba.gravarSessao("maicon.admin");
  const pedidoAntigo=aba.window.fetch("/api/acesso");
  aba.iniciarUsuario(usuario,"google-usuario",Date.now()+60_000);
  responder(Response.json({papel:"admin"},{headers:{"X-Sessao":"maicon.admin-renovada"}}));
  await pedidoAntigo;
  assert.equal(aba.lerSessao(),"");
  await aba.window.fetch("/api/acesso");
  assert.deepEqual(pedidos,[["Bearer maicon.admin",admin.email],["Bearer google-usuario",usuario.email]]);
  assert.equal(aba.lerSessao(),"maicon.usuario");
});

test("uma credencial antiga conflitante é descartada e a conta selecionada é autenticada",async()=>{
  const pedidos=[];
  const aba=navegador(async (_url,init)=>{
    const token=init.headers.get("authorization");
    pedidos.push(token);
    if (token==="Bearer maicon.admin") return Response.json({code:"session_account_mismatch"},{status:401});
    return Response.json({email:usuario.email,papel:"usuario"},{headers:{"X-Sessao":"maicon.usuario"}});
  });
  aba.instalarTokenNaApi();
  aba.iniciarUsuario(usuario,"google-usuario",Date.now()+60_000);
  aba.gravarSessao("maicon.admin");
  const resp=await aba.window.fetch("/api/acesso");
  assert.equal((await resp.json()).papel,"usuario");
  assert.deepEqual(pedidos,["Bearer maicon.admin","Bearer google-usuario"]);
  assert.equal(aba.lerSessao(),"maicon.usuario");
});

test("uma aba com usuário próprio não herda credenciais persistidas por outra aba",()=>{
  const compartilhado=armazenamento();
  const a=navegador(()=>{},compartilhado);
  const b=navegador(()=>{},compartilhado);
  a.iniciarUsuario(usuario,"google-usuario",Date.now()+60_000);
  b.iniciarUsuario(admin,"google-admin",Date.now()+60_000);
  b.gravarSessao("maicon.admin");
  assert.equal(a.lerUsuario().email,usuario.email);
  assert.equal(a.lerSessao(),"");
  assert.equal(a.lerTokenGmail(),"google-usuario");
  a.marcarSaida();
  a.limparUsuario();
  assert.equal(a.lerUsuario(),null);
  assert.equal(b.lerSessao(),"maicon.admin");
});

test("sessão Maicon inválida tenta a credencial Google e abre o login se ambas falharem",async()=>{
  const tokens=[];
  const aba=navegador(async (_url,init)=>{
    tokens.push(init.headers.get("authorization"));
    return Response.json({code:"session_invalid"},{status:401});
  });
  aba.instalarTokenNaApi();
  aba.iniciarUsuario(usuario,"google-usuario",Date.now()+60_000);
  aba.gravarSessao("maicon.usuario");
  await aba.window.fetch("/api/acesso");
  assert.deepEqual(tokens,["Bearer maicon.usuario","Bearer google-usuario"]);
  assert.equal(aba.lerUsuario(),null);
  assert.deepEqual(aba.eventos,["maicon-session-ended"]);
});

test("falha temporária na verificação preserva a sessão e permite voltar à conversa",async()=>{
  const pedidos=[];
  const aba=navegador(async (url,init)=>{
    pedidos.push([url,init.headers.get("authorization")]);
    if (pedidos.length===1) return Response.json({code:"session_unavailable"},{status:503});
    return new Response("data: resposta\n\n");
  });
  aba.instalarTokenNaApi();
  aba.iniciarUsuario(usuario,"google-expirado",Date.now()-1000);
  aba.gravarSessao("maicon.usuario");
  assert.equal((await aba.window.fetch("/api/acesso")).status,503);
  assert.equal(await (await aba.window.fetch("/api/chat",{method:"POST",body:"{}"})).text(),"data: resposta\n\n");
  assert.deepEqual(pedidos,[["/api/acesso","Bearer maicon.usuario"],["/api/chat","Bearer maicon.usuario"]]);
  assert.equal(aba.lerUsuario().email,usuario.email);
  assert.deepEqual(aba.eventos,[]);
});

test("envio em andamento aproveita a sessão renovada por outra requisição",async()=>{
  let responder;
  const tokens=[];
  const aba=navegador(async (url,init)=>{
    tokens.push(init.headers.get("authorization"));
    if (tokens.length===1) return new Promise(resolve=>{responder=resolve;});
    if (url==="/api/sessao") return Response.json({email:usuario.email},{headers:{"X-Sessao":"maicon.renovada"}});
    assert.equal(init.body,'{"pergunta":"Olá"}');
    return new Response("ok");
  });
  aba.instalarTokenNaApi();
  aba.iniciarUsuario(usuario,"google-expirado",Date.now()-1000);
  aba.gravarSessao("maicon.antiga");
  const envio=aba.window.fetch("/api/chat",{method:"POST",body:'{"pergunta":"Olá"}'});
  await aba.window.fetch("/api/sessao");
  responder(Response.json({code:"session_invalid"},{status:401}));
  assert.equal(await (await envio).text(),"ok");
  assert.deepEqual(tokens,["Bearer maicon.antiga","Bearer maicon.antiga","Bearer maicon.renovada"]);
  assert.deepEqual(aba.eventos,[]);
});

test("permissão negada a um recurso guarda a sessão autenticada para os demais recursos",async()=>{
  const aba=navegador(async ()=>Response.json({erro:"Acesso negado"},{status:403,headers:{"X-Sessao":"maicon.usuario"}}));
  aba.instalarTokenNaApi();
  aba.iniciarUsuario(usuario,"google-usuario",Date.now()+60_000);
  assert.equal((await aba.window.fetch("/api/chat")).status,403);
  assert.equal(aba.lerSessao(),"maicon.usuario");
});
