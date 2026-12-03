import { contextoDaSessao, sessaoAindaAtual, gravarTokenGmail, lerTokenGmail, lerUsuario, tokenGmailExpira, type UsuarioGoogle } from "./sessao";

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || "";
const ESCOPO = "openid email profile https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/gmail.send";

type TokenClient = {
  requestAccessToken: (opcoes?: { prompt?: string }) => void;
};

type ErroGoogle = { type?: string; message?: string };

type TokenResp = {
  access_token?: string;
  expires_in?: number;
  scope?: string;
  error?: string;
};

function googleOAuth():
  | { initTokenClient: (cfg: {
      client_id: string;
      scope: string;
      include_granted_scopes?: boolean;
      callback: (resp: TokenResp) => void;
      error_callback?: (erro: ErroGoogle) => void;
    }) => TokenClient }
  | undefined {
  return (window as unknown as {
    google?: { accounts?: { oauth2?: { initTokenClient: (cfg: {
      client_id: string;
      scope: string;
      include_granted_scopes?: boolean;
      callback: (resp: TokenResp) => void;
      error_callback?: (erro: ErroGoogle) => void;
    }) => TokenClient } } };
  }).google?.accounts?.oauth2;
}

function carregarScript(): Promise<void> {
  if (googleOAuth()) return Promise.resolve();
  return new Promise((resolve, reject) => {
    let encerrado = false;
    let timer = 0;
    const falhar = () => {
      if (encerrado) return;
      encerrado = true;
      window.clearInterval(timer);
      reject(new Error("Não foi possível carregar o login do Google."));
    };
    let script = document.querySelector<HTMLScriptElement>('script[data-google-gsi="1"]');
    if (!script) {
      script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.dataset.googleGsi = "1";
      script.addEventListener("error", falhar, { once: true });
      document.head.appendChild(script);
    }
    const inicio = Date.now();
    timer = window.setInterval(() => {
      if (googleOAuth()) {
        if (encerrado) return;
        encerrado = true;
        window.clearInterval(timer);
        resolve();
        return;
      }
      if (Date.now() - inicio > 8000) falhar();
    }, 50);
  });
}

async function clientePronto() {
  if (!CLIENT_ID) return null;
  await carregarScript();
  return googleOAuth();
}

export function prepararLoginGoogle() {
  return clientePronto().then((pronto) => {
    if (!pronto) throw new Error("O login do Google ainda não está disponível.");
  });
}

export function pedirTokenGmail(prompt?: "consent" | "none" | "select_account"): Promise<TokenResp> {
  const oauth = googleOAuth();
  if (!oauth || !CLIENT_ID) return Promise.reject(new Error("O login do Google ainda não está disponível."));
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => resolve({ error: "timeout" }), 120000);
    const concluir = (resp: TokenResp) => {
      window.clearTimeout(timer);
      resolve(resp);
    };
    try {
      const cliente = oauth.initTokenClient({
        client_id: CLIENT_ID,
        scope: ESCOPO,
        include_granted_scopes: true,
        callback: concluir,
        error_callback: (erro) => concluir({ error: erro.type || erro.message || "popup_closed" }),
      });
      cliente.requestAccessToken(prompt ? { prompt } : undefined);
    } catch (erro) {
      window.clearTimeout(timer);
      reject(erro instanceof Error ? erro : new Error("Falha ao falar com o Google."));
    }
  });
}

let renovacao: { contexto: ReturnType<typeof contextoDaSessao>; promessa: Promise<string> } | null = null;
let avisoRenovacao = 0;

function agendarRenovacao(expiraEm: number) {
  window.clearTimeout(avisoRenovacao);
  const contexto = contextoDaSessao();
  const espera = Math.max(60_000, expiraEm - Date.now() - 5 * 60_000);
  avisoRenovacao = window.setTimeout(() => {
    if (sessaoAindaAtual(contexto)) void renovarTokenGmail(true).catch(() => undefined);
  }, espera);
}

async function renovarEmSilencio() {
  const contexto = contextoDaSessao();
  if (!contexto.email) return "";
  await prepararLoginGoogle();
  const resp = await pedirTokenGmail("none");
  if (!sessaoAindaAtual(contexto)) return "";
  if (!resp.access_token || !await tokenDaConta(resp.access_token,contexto)) {
    return sessaoAindaAtual(contexto) && tokenGmailExpira() > Date.now() ? lerTokenGmail() : "";
  }
  const segundos = Number(resp.expires_in) || 3600;
  const expiraEm = Date.now() + segundos * 1000;
  gravarTokenGmail(resp.access_token, expiraEm);
  agendarRenovacao(expiraEm);
  return resp.access_token;
}

export function renovarTokenGmail(forcar = false): Promise<string> {
  const atual = lerTokenGmail();
  const expira = tokenGmailExpira();
  const folga = expira - Date.now();
  if (atual && !forcar && (expira <= 0 || folga > 2 * 60_000)) {
    if (expira > 0 && folga < 15 * 60_000) void renovarEmSilencio().catch(() => atual);
    else if (expira > 0) agendarRenovacao(expira);
    return Promise.resolve(atual);
  }
  if (!renovacao || !sessaoAindaAtual(renovacao.contexto)) {
    const promessa = renovarEmSilencio().finally(() => {
      if (renovacao?.promessa === promessa) renovacao = null;
    });
    renovacao = { contexto: contextoDaSessao(), promessa };
  }
  return renovacao.promessa.then((token) => {
    if (token) return token;
    throw new Error("GMAIL_SEM_ACESSO");
  });
}

export function tentarLoginAutomatico(): Promise<UsuarioGoogle | null> {
  return Promise.resolve(lerUsuario());
}

async function tokenDaConta(token: string, contexto: ReturnType<typeof contextoDaSessao>) {
  if (!sessaoAindaAtual(contexto)) return false;
  const resp = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(8000),
  });
  const dados = await resp.json().catch(() => null);
  return resp.ok && sessaoAindaAtual(contexto) && String(dados?.email || "").trim().toLowerCase() === contexto.email;
}

async function tokenEnvia(acesso: string) {
  const info = await fetch(`https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(acesso)}`);
  if (!info.ok) return false;
  const corpo = (await info.json().catch(() => ({}))) as { scope?: string };
  return String(corpo.scope ?? "").includes("gmail.send");
}

export async function garantirEnvioGmail(): Promise<string> {
  const contexto = contextoDaSessao();
  if (!contexto.email) throw new Error("GMAIL_SEM_ENVIO");
  await prepararLoginGoogle();
  const atual = lerTokenGmail();
  if (atual && await tokenEnvia(atual) && await tokenDaConta(atual,contexto)) return atual;
  const resp = await pedirTokenGmail("consent");
  if (!resp.access_token || !(await tokenDaConta(resp.access_token,contexto))) throw new Error("Selecione a mesma conta usada para entrar no Maicon.");
  if (!(await tokenEnvia(resp.access_token)) || !sessaoAindaAtual(contexto)) throw new Error("GMAIL_SEM_ENVIO");
  const segundos = Number(resp.expires_in) || 3600;
  const expiraEm = Date.now() + segundos * 1000;
  gravarTokenGmail(resp.access_token, expiraEm);
  agendarRenovacao(expiraEm);
  return resp.access_token;
}
