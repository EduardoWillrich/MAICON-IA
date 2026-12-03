import express from "express";
import { SessoesPonte, FalhaPonte } from "./sessoes.js";

const COOKIE = "__Secure-headcargo";
const cookie = req => String(req.headers.cookie || "").split(";").map(x => x.trim()).find(x => x.startsWith(COOKIE + "="))?.slice(COOKIE.length + 1) || "";

export function origensDaPonte(configuradas = "") {
  const extras = configuradas.split(",").map(origem => origem.trim()).filter(Boolean);
  if (extras.length) return [...new Set(extras)];
  const locais = ["localhost", "127.0.0.1", "[::1]"];
  const desenvolvimento = locais.flatMap(host => ["https", "http"].flatMap(
    protocolo => [5173, 5174].map(porta => `${protocolo}://${host}:${porta}`)));
  const publicas = ["https://maicon.conlinebr.com.br", "https://maicon.conlinebr.com.br:5173", "https://maicon.conlinebr.com.br:5174"];
  return [...desenvolvimento, ...publicas];
}

function origemAceita(req, origens, aceitarRedeLocal) {
  const origem = req.get("origin");
  if (origens.includes(origem)) return true;
  // A entrada HTTPS também é usada diretamente pelo IP na rede interna.
  if (!aceitarRedeLocal || !origem || req.get("sec-fetch-site") !== "same-origin") return false;
  try {
    const url = new URL(origem);
    const ipv4Interno = /^(?:10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})$/;
    return url.protocol === "https:" && url.origin === origem && url.host === req.get("host")?.toLowerCase() &&
      ipv4Interno.test(url.hostname);
  } catch {
    return false;
  }
}
export function tratarErroCorpoPonte(erro, req, res, next) {
  if (!/^\/api\/ponte(?:\/|$)/.test(req.path)) return next(erro);
  // O parser JSON pode incluir trechos do corpo na mensagem da exceção.
  res.status(erro?.status === 413 ? 413 : 400).json({ erro: "Corpo da solicitação inválido." });
}
export function criarRotasPonte({ motor, origens = [], aceitarRedeLocal = false, agora = Date.now, autenticar, identificar, autorizarProcesso } = {}) {
  const router = express.Router(); const tentativas = new Map();
  router.use((_req, res, next) => { res.set("Cache-Control", "no-store"); next(); });
  router.use((req, res, next) => {
    const local = ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress);
    if (!req.socket.encrypted && !local) return res.status(403).json({ erro: "Use o endereço HTTPS do portal." });
    next();
  });
  router.use((req, res, next) => {
    if (req.path.startsWith("/agentes/")) return next();
    // Origem explícita também protege o cookie de sessão contra CSRF.
    if (req.method !== "GET" && !origemAceita(req, origens, aceitarRedeLocal)) return res.status(403).json({ erro: "Origem não permitida." });
    next();
  });
  router.use(async (req, res, next) => {
    if (req.path.startsWith("/agentes/")) return next();
    try {
      req.contaPonte = await autenticar?.(req);
      if (!req.contaPonte?.email) throw new FalhaPonte("Entre no Maicon com sua conta Google.", 401);
      if (req.contaPonte.entregarSessao) res.set("X-Sessao", req.contaPonte.entregarSessao);
      next();
    } catch (e) {
      if (["session_invalid", "session_account_mismatch", "session_revoked", "session_ended"].includes(e?.code)) {
        return res.status(401).json({ erro: e.message, code: e.code });
      }
      next(e instanceof FalhaPonte ? e : new FalhaPonte("Não foi possível verificar sua sessão no Maicon. Tente novamente.", 503));
    }
  });
  const rota = (metodo, url, executar) => router[metodo](url, async (req, res, next) => { try { await executar(req, res); } catch (e) { next(e); } });
  const identidade = async req => {
    if (!identificar) throw new FalhaPonte("Identificação do HeadCargo não configurada.", 503);
    return identificar(req.contaPonte);
  };
  const propria = req => motor.obterDaConta(cookie(req), req.contaPonte.email);
  rota("get", "/identidade", async (req, res) => res.json(await identidade(req)));
  rota("get", "/disponibilidade", (_req, res) => res.json(motor.capacidade()));
  rota("post", "/entrar", async (req, res) => {
    const ip = req.socket.remoteAddress || "local"; const chave = req.contaPonte.email;
    for (const [k, v] of tentativas) if (agora() - v.inicio > 60000) tentativas.delete(k);
    const limite = k => { const v = tentativas.get(k) || { inicio: agora(), numero: 0 }; if (++v.numero > 10) throw new FalhaPonte("Aguarde um minuto antes de tentar novamente.", 429); tentativas.set(k, v); };
    limite(ip); limite(chave);
    if (cookie(req)) throw new FalhaPonte("Encerre a sessão atual antes de entrar novamente.", 409);
    const vinculo = await identidade(req);
    const s = await motor.vincular(vinculo.usuario, req.contaPonte.email);
    // Se o navegador desistiu do login, não deixar uma sessão reservada.
    if (res.destroyed) { void motor.sair(s.token); return; }
    res.cookie(COOKIE, s.token, { httpOnly: true, secure: true, sameSite: "strict", path: "/api/ponte", maxAge: 8 * 3600000 });
    res.json({ usuario: s.usuario, versao: s.versao });
  });
  rota("get", "/sessao", (req, res) => { const s = propria(req); res.json({ usuario: s.usuario, versao: s.versao }); });
  rota("post", "/processo", async (req, res) => {
    propria(req);
    await autorizarProcesso?.(req.contaPonte, req.body?.numero);
    res.json(await motor.consultar(cookie(req), req.body));
  });
  rota("post", "/sair", (req, res) => {
    if (motor.sessoes.get(cookie(req))?.conta === req.contaPonte.email) void motor.sair(cookie(req));
    res.clearCookie(COOKIE, { httpOnly: true, secure: true, sameSite: "strict", path: "/api/ponte" }); res.json({ ok: true });
  });
  router.use("/agentes/:id", (req, res, next) => {
    try {
      const agente = motor.agente(req.params.id, String(req.get("authorization") || "").replace(/^Bearer /, ""), req.get("x-desktop"));
      req.agentePonte = agente;
      next();
    } catch (e) { next(e); }
  });
  rota("post", "/agentes/:id/proximo", (req, res) => res.json({ tarefa: motor.proximo(req.agentePonte) }));
  rota("post", "/agentes/:id/resultado", (req, res) => { motor.resultado(req.agentePonte, req.body?.id, req.body?.resultado); res.json({ ok: true }); });
  router.use((_req, res) => res.status(404).json({ erro: "Operação da ponte não encontrada." }));
  router.use((erro, _req, res, _next) => {
    if (erro instanceof FalhaPonte) return res.status(erro.status).json({ erro: erro.message, ...(erro.code ? { code: erro.code } : {}) });
    res.status(500).json({ erro: "Não foi possível executar a operação da ponte." });
  });
  return router;
}

export function instalarPonte(app, { autenticar, identificar, autorizarProcesso } = {}) {
  // Não há agente compartilhado implícito. Sem configuração, o portal informa indisponibilidade.
  let config;
  try { config = JSON.parse(process.env.HC_PONTE_AGENTES || "[]"); if (!Array.isArray(config)) throw new Error(); }
  catch { throw new Error("HC_PONTE_AGENTES deve conter uma lista JSON válida."); }
  const motor = new SessoesPonte(config);
  const configuradas = process.env.HC_PONTE_ORIGENS;
  const origens = origensDaPonte(configuradas);
  const aceitarRedeLocal = !configuradas?.split(",").some(origem => origem.trim());
  app.use("/api/ponte", criarRotasPonte({ motor, origens, aceitarRedeLocal, autenticar, identificar, autorizarProcesso }));
  const timer = setInterval(() => motor.expirar(), 30000); timer.unref();
  return motor;
}
