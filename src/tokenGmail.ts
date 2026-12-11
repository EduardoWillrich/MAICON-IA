import { contextoDaSessao, sessaoAindaAtual, gravarTokenGmail, lerTokenGmailValido, lerUsuario, type UsuarioGoogle } from "./sessao";

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || "";
const ESCOPO_LEITURA = "openid email profile https://www.googleapis.com/auth/gmail.readonly";
const ESCOPO_MODIFICAR = "https://www.googleapis.com/auth/gmail.modify";
const ESCOPO_CONFIGURACAO = "https://www.googleapis.com/auth/gmail.settings.basic";
const ESCOPO = `${ESCOPO_LEITURA} https://www.googleapis.com/auth/gmail.send`;
const escopoArquivo = (configuracao: boolean) => `openid email profile ${ESCOPO_MODIFICAR}${configuracao ? ` ${ESCOPO_CONFIGURACAO}` : ""}`;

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

type OAuthGoogle = {
  initTokenClient: (cfg: {
    client_id: string; scope: string; include_granted_scopes?: boolean; login_hint?: string;
    callback: (resp: TokenResp) => void; error_callback?: (erro: ErroGoogle) => void;
  }) => TokenClient;
  initCodeClient?: (cfg: {
    client_id: string; scope: string; login_hint?: string; select_account?: boolean; ux_mode: "popup";
    callback: (resp: { code?: string }) => void; error_callback: () => void;
  }) => { requestCode: () => void };
};

function googleOAuth(): OAuthGoogle | undefined {
  return (window as unknown as {
    google?: { accounts?: { oauth2?: OAuthGoogle } };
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

export function pedirTokenGmail(prompt?: "" | "consent" | "none" | "select_account", conta?: { email: string; somenteLeitura?: boolean; modificar?: boolean; configuracao?: boolean }): Promise<TokenResp> {
  const oauth = googleOAuth();
  if (!oauth || !CLIENT_ID) return Promise.reject(new Error("O login do Google ainda não está disponível."));
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => resolve({ error: "timeout" }), prompt === "none" ? 8000 : 120000);
    const concluir = (resp: TokenResp) => {
      window.clearTimeout(timer);
      resolve(resp);
    };
    try {
      const cliente = oauth.initTokenClient({
        client_id: CLIENT_ID,
        scope: conta?.modificar ? escopoArquivo(Boolean(conta.configuracao)) : conta?.somenteLeitura ? ESCOPO_LEITURA : ESCOPO,
        include_granted_scopes: true,
        ...(conta ? { login_hint: conta.email } : {}),
        callback: concluir,
        error_callback: (erro) => concluir({ error: erro.type || erro.message || "popup_closed" }),
      });
      cliente.requestAccessToken(prompt === undefined ? undefined : { prompt });
    } catch (erro) {
      window.clearTimeout(timer);
      reject(erro instanceof Error ? erro : new Error("Falha ao falar com o Google."));
    }
  });
}

async function gravarAcessoLeitura(resp: TokenResp, contexto: ReturnType<typeof contextoDaSessao>) {
  if (!sessaoAindaAtual(contexto) || !resp.access_token || (resp.scope && !/gmail\.(?:readonly|modify)(?:\s|$)/.test(resp.scope)) || !await tokenDaConta(resp.access_token, contexto)) return "";
  const segundos = Number(resp.expires_in) || 3600;
  const expiraEm = Date.now() + segundos * 1000;
  gravarTokenGmail(resp.access_token, expiraEm);
  return resp.access_token;
}

export async function autorizarLeituraGmail(duravel: boolean): Promise<string> {
  const contexto = contextoDaSessao();
  if (!contexto.email) throw new Error("Não encontrei a conta conectada ao Maicon.");
  if (!googleOAuth()) await prepararLoginGoogle();
  if (duravel) {
    await guardarCodigoGmail(contexto, ESCOPO_LEITURA, "/api/gmail/leitura/autorizacao");
    return "";
  }
  const resp = await pedirTokenGmail("", { email: contexto.email, somenteLeitura: true });
  const token = await gravarAcessoLeitura(resp, contexto);
  if (!token) throw new Error("O Google não confirmou a leitura do Gmail para a conta conectada.");
  return token;
}

async function pedirCodigoGmail(email: string, scope: string): Promise<string> {
  const oauth = googleOAuth();
  if (!oauth?.initCodeClient || !CLIENT_ID) throw new Error("A autorização do Google ainda não está disponível.");
  return new Promise((resolve, reject) => {
    const concluir = (codigo?: string) => {
      window.clearTimeout(timer);
      if (codigo) resolve(codigo);
      else reject(new Error("A autorização do Gmail foi interrompida."));
    };
    const timer = window.setTimeout(() => concluir(), 120000);
    try {
      oauth.initCodeClient!({
        client_id: CLIENT_ID, scope, ...(email ? { login_hint: email } : { select_account: true }), ux_mode: "popup",
        callback: ({ code }) => concluir(code), error_callback: () => concluir(),
      }).requestCode();
    } catch (erro) {
      window.clearTimeout(timer);
      reject(erro);
    }
  });
}

export async function entrarGoogleComRenovacao() {
  const codigo = await pedirCodigoGmail("", ESCOPO);
  const resposta = await fetch("/api/login/google", {
    method: "POST", headers: { "Content-Type": "application/json", "X-Requested-With": "XmlHttpRequest" },
    body: JSON.stringify({ codigo }), signal: AbortSignal.timeout(30000),
  });
  const dados = await resposta.json().catch(() => ({}));
  if (!resposta.ok || !dados.usuario?.email || !dados.token) throw new Error(dados.erro || "O Google não confirmou a conta.");
  return dados as { usuario: UsuarioGoogle; token: string; expiraEm: number };
}

async function guardarCodigoGmail(contexto: ReturnType<typeof contextoDaSessao>, scope: string, rota: string, configuracao = false) {
  if (!sessaoAindaAtual(contexto)) throw new Error("A conta ativa mudou durante a autorização do Gmail.");
  const codigo = await pedirCodigoGmail(contexto.email, scope);
  if (!sessaoAindaAtual(contexto)) throw new Error("A conta ativa mudou durante a autorização do Gmail.");
  const resposta = await fetch(rota, {
    method: "POST", headers: { "Content-Type": "application/json", "X-Requested-With": "XmlHttpRequest" },
    body: JSON.stringify({ codigo, configuracao }),
  });
  const dados = await resposta.json().catch(() => ({}));
  if (!resposta.ok) throw new Error(dados.erro || "Não consegui guardar a autorização do Gmail.");
  if (!sessaoAindaAtual(contexto)) throw new Error("A conta ativa mudou durante a autorização do Gmail.");
}

export async function autorizarArquivoGmail(duravel: boolean, configuracao = false): Promise<string> {
  const contexto = contextoDaSessao();
  if (!contexto.email) throw new Error("Não encontrei a conta conectada ao Maicon.");
  if (duravel) {
    await guardarCodigoGmail(contexto, escopoArquivo(configuracao), "/api/pessoal/gmail/arquivo/autorizacao", configuracao);
    return "";
  }
  const resp = await pedirTokenGmail("", { email: contexto.email, modificar: true, configuracao });
  const token = temEscopoArquivo(resp, configuracao) ? await gravarAcessoLeitura(resp, contexto) : "";
  if (!token) throw new Error("O Google não confirmou a permissão para esta ação na conta conectada.");
  return token;
}

function temEscopoArquivo(resp: TokenResp, configuracao: boolean) {
  const escopos = resp.scope?.split(/\s+/) ?? [];
  return escopos.includes(ESCOPO_MODIFICAR) && (!configuracao || escopos.includes(ESCOPO_CONFIGURACAO));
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
  const atual = lerTokenGmailValido();
  if (atual && await tokenEnvia(atual) && await tokenDaConta(atual,contexto)) return atual;
  const resp = await pedirTokenGmail("", { email: contexto.email });
  if (!resp.access_token || !(await tokenDaConta(resp.access_token,contexto))) throw new Error("Selecione a mesma conta usada para entrar no Maicon.");
  if (!(await tokenEnvia(resp.access_token)) || !sessaoAindaAtual(contexto)) throw new Error("GMAIL_SEM_ENVIO");
  const segundos = Number(resp.expires_in) || 3600;
  const expiraEm = Date.now() + segundos * 1000;
  gravarTokenGmail(resp.access_token, expiraEm);
  return resp.access_token;
}
