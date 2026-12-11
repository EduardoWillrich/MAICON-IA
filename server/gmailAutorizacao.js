import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";
import { setTimeout as esperar } from "node:timers/promises";
import { abrirSqlite } from "./sqlite.js";

const escopoModificar = "https://www.googleapis.com/auth/gmail.modify";
const escopoLeitura = "https://www.googleapis.com/auth/gmail.readonly";
const escopoConfiguracao = "https://www.googleapis.com/auth/gmail.settings.basic";
const db = abrirSqlite("sessoes.sqlite");
db.exec(`CREATE TABLE IF NOT EXISTS gmail_autorizacoes (email TEXT PRIMARY KEY, renovacao TEXT NOT NULL)`);
const acessos = new Map();
const pendentes = new Map();

export function gmailDuravelConfigurado() {
  return Boolean(process.env.VITE_GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_OAUTH_CLIENT_SECRET?.trim());
}

function chave() {
  return createHmac("sha256", process.env.GOOGLE_OAUTH_CLIENT_SECRET.trim()).update("maicon:gmail:refresh:v1").digest();
}

function proteger(email, token) {
  const iv = randomBytes(12);
  const cifrador = createCipheriv("aes-256-gcm", chave(), iv);
  cifrador.setAAD(Buffer.from(email));
  const corpo = Buffer.concat([cifrador.update(token, "utf8"), cifrador.final()]);
  return Buffer.concat([iv, cifrador.getAuthTag(), corpo]).toString("base64url");
}

function abrir(email, renovacao) {
  const dados = Buffer.from(renovacao, "base64url");
  const decifrador = createDecipheriv("aes-256-gcm", chave(), dados.subarray(0, 12));
  decifrador.setAAD(Buffer.from(email));
  decifrador.setAuthTag(dados.subarray(12, 28));
  return Buffer.concat([decifrador.update(dados.subarray(28)), decifrador.final()]).toString("utf8");
}

async function pedirToken(parametros) {
  const resposta = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(10000),
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.VITE_GOOGLE_CLIENT_ID.trim(),
      client_secret: process.env.GOOGLE_OAUTH_CLIENT_SECRET.trim(),
      ...parametros,
    }),
  });
  if (resposta.status === 429 || resposta.status >= 500) {
    throw Object.assign(new Error("O Google está temporariamente indisponível para renovar o Gmail."), { status: 503 });
  }
  return { ok: resposta.ok, dados: await resposta.json().catch(() => ({})) };
}

function guardarAcesso(email, dados) {
  const segundos = Number(dados.expires_in);
  const expira = Date.now() + (Number.isFinite(segundos) && segundos > 0 ? segundos : 3600) * 1000;
  acessos.set(email, { token: dados.access_token, expira, escopo: dados.scope ?? acessos.get(email)?.escopo });
  return dados.access_token;
}

const temLeitura = escopos => escopos.includes(escopoLeitura) || escopos.includes(escopoModificar) || escopos.includes("https://mail.google.com/");

async function trocarCodigoGmail(emailEsperado, codigo, origem, configuracao, somenteLeitura) {
  if (!gmailDuravelConfigurado()) throw new Error("A renovação do Gmail ainda precisa ser configurada no servidor.");
  if (typeof codigo !== "string" || !codigo || codigo.length > 2048) throw new Error("Código de autorização inválido.");
  const { ok, dados } = await pedirToken({ grant_type: "authorization_code", code: codigo, redirect_uri: origem });
  const temPermissao = escopo => {
    const escopos = String(escopo || "").split(/\s+/);
    return somenteLeitura ? temLeitura(escopos)
      : escopos.includes(escopoModificar) && (!configuracao || escopos.includes(escopoConfiguracao));
  };
  if (!ok || !dados.access_token || !temPermissao(dados.scope)) {
    throw new Error(somenteLeitura ? "O Google não liberou a leitura do Gmail."
      : configuracao ? "O Google não liberou a gestão de filtros e marcadores." : "O Google não liberou a permissão para arquivar no Gmail.");
  }
  const perfil = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
    headers: { Authorization: `Bearer ${dados.access_token}` }, redirect: "error", signal: AbortSignal.timeout(8000),
  });
  const usuario = await perfil.json().catch(() => ({}));
  const email = String(usuario.email || "").trim().toLowerCase();
  if (!perfil.ok || !email || usuario.email_verified !== true || (emailEsperado && email !== emailEsperado)) {
    throw new Error("Autorize o Gmail com a mesma conta que está conectada ao Maicon.");
  }
  return { usuario: { email, nome: usuario.name || email, foto: usuario.picture || "" }, dados, temPermissao };
}

export async function conectarGmailDuravel(email, codigo, origem, configuracao = false, somenteLeitura = false) {
  if (!email) throw new Error("Entre no Maicon para autorizar seu Gmail.");
  const { dados, temPermissao } = await trocarCodigoGmail(email, codigo, origem, configuracao, somenteLeitura);
  const anterior = db.prepare("SELECT renovacao FROM gmail_autorizacoes WHERE email = ?").get(email);
  if (anterior && (!dados.refresh_token || somenteLeitura)) {
    const token = await acessoGmailDuravel(email, acessos.get(email)?.token);
    if (token && somenteLeitura) return;
    if (!dados.refresh_token && token && temPermissao(acessos.get(email)?.escopo)) return;
  }
  if (dados.refresh_token) {
    db.prepare(`INSERT INTO gmail_autorizacoes (email, renovacao) VALUES (?, ?)
      ON CONFLICT(email) DO UPDATE SET renovacao = excluded.renovacao`).run(email, proteger(email, dados.refresh_token));
  } else throw new Error("O Google não retornou uma autorização renovável com essa permissão.");
  guardarAcesso(email, dados);
}

export async function entrarComGmailDuravel(codigo, origem) {
  const { usuario, dados } = await trocarCodigoGmail("", codigo, origem, false, true);
  const { email } = usuario;
  const anterior = db.prepare("SELECT renovacao FROM gmail_autorizacoes WHERE email = ?").get(email);
  // Um login de leitura não deve substituir um vínculo que pode incluir outras permissões.
  const vigente = anterior && await acessoGmailDuravel(email).catch(() => true);
  if (!vigente && dados.refresh_token) {
    db.prepare(`INSERT INTO gmail_autorizacoes (email, renovacao) VALUES (?, ?)
      ON CONFLICT(email) DO UPDATE SET renovacao = excluded.renovacao`).run(email, proteger(email, dados.refresh_token));
    guardarAcesso(email, dados);
  }
  return { usuario, token: dados.access_token, expiraEm: Date.now() + (Number(dados.expires_in) || 3600) * 1000 };
}

export async function acessoGmailDuravel(email, rejeitado = "") {
  if (!email || !gmailDuravelConfigurado()) return "";
  const acesso = acessos.get(email);
  if (acesso && acesso.token !== rejeitado && acesso.expira > Date.now() + 60000) return acesso.token;
  const emCurso = pendentes.get(email);
  if (emCurso) return emCurso;
  const salvo = db.prepare("SELECT renovacao FROM gmail_autorizacoes WHERE email = ?").get(email);
  if (!salvo) return "";
  const promessa = (async () => {
    let refreshToken;
    try { refreshToken = abrir(email, salvo.renovacao); } catch { return ""; }
    const renovar = () => pedirToken({ grant_type: "refresh_token", refresh_token: refreshToken });
    const { ok, dados } = await renovar().catch(async erro => {
      if (erro.status !== 503 && !(erro instanceof TypeError) && erro.name !== "TimeoutError") throw erro;
      await esperar(600);
      return renovar().catch(() => {
        throw Object.assign(new Error("O Google está temporariamente indisponível para renovar o Gmail."), { status: 503 });
      });
    });
    const atual = db.prepare("SELECT renovacao FROM gmail_autorizacoes WHERE email = ?").get(email);
    if (atual?.renovacao !== salvo.renovacao) return acessos.get(email)?.token || "";
    if (ok && dados.access_token && (!dados.scope || temLeitura(String(dados.scope).split(/\s+/)))) {
      if (dados.refresh_token) {
        db.prepare("UPDATE gmail_autorizacoes SET renovacao = ? WHERE email = ? AND renovacao = ?")
          .run(proteger(email, dados.refresh_token), email, salvo.renovacao);
      }
      return guardarAcesso(email, dados);
    }
    if (dados.error === "invalid_grant") {
      db.prepare("DELETE FROM gmail_autorizacoes WHERE email = ? AND renovacao = ?").run(email, salvo.renovacao);
      acessos.delete(email);
      return "";
    }
    throw Object.assign(new Error("Não foi possível renovar a leitura do Gmail agora."), { status: 503 });
  })().finally(() => pendentes.delete(email));
  pendentes.set(email, promessa);
  return promessa;
}

export function apagarVinculoGmail(email) {
  const conta = String(email ?? "").trim().toLowerCase();
  db.prepare("DELETE FROM gmail_autorizacoes WHERE email = ?").run(conta);
  acessos.delete(conta);
}
