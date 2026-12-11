export type UsuarioGoogle = {
  email: string;
  nome: string;
  foto: string;
};

const CHAVE = "consulta-log-usuario";
const CHAVE_GMAIL = "consulta-log-gmail";
const CHAVE_GMAIL_EXPIRA = "consulta-log-gmail-expira";
const CHAVE_GMAIL_OK = "consulta-log-gmail-ok";
const CHAVE_SAIU = "consulta-log-saiu";
const CHAVE_SESSAO = "consulta-log-sessao";
const CREDENCIAIS = [CHAVE_SESSAO, CHAVE_GMAIL, CHAVE_GMAIL_EXPIRA];
let versaoSessao = 0;

function lerChave(chave: string) {
  const daAba = sessionStorage.getItem(chave);
  if (daAba !== null || sessionStorage.getItem(CHAVE) !== null) return daAba || "";
  return localStorage.getItem(chave) || "";
}

function gravarChave(chave: string, valor: string) {
  localStorage.setItem(chave, valor);
  sessionStorage.setItem(chave, valor);
}

function apagarChave(chave: string) {
  const conta = emailDoPerfil(sessionStorage.getItem(CHAVE));
  if (!conta || emailDoPerfil(localStorage.getItem(CHAVE)) === conta) localStorage.removeItem(chave);
  sessionStorage.removeItem(chave);
}

function emailDoPerfil(bruto: string | null): string {
  try {
    const dados = JSON.parse(bruto || "null") as { email?: unknown } | null;
    return typeof dados?.email === "string" ? dados.email.trim().toLowerCase() : "";
  } catch {
    return "";
  }
}

export function contextoDaSessao() {
  return { email: saiuNestaAba() ? "" : emailDoPerfil(lerChave(CHAVE)), versao: versaoSessao };
}

export function sessaoAindaAtual(contexto: ReturnType<typeof contextoDaSessao>) {
  const atual = contextoDaSessao();
  return Boolean(contexto.email) && contexto.email === atual.email && contexto.versao === atual.versao;
}

export function lerUsuario(): UsuarioGoogle | null {
  try {
    if (saiuNestaAba()) return null;
    const migrar = sessionStorage.getItem(CHAVE) === null;
    const bruto = lerChave(CHAVE);
    if (!bruto) return null;
    const dados = JSON.parse(bruto) as UsuarioGoogle;
    if (!dados?.email) return null;
    const usuario = { email: dados.email, nome: dados.nome || dados.email, foto: dados.foto || "" };
    if (migrar) {
      for (const chave of CREDENCIAIS) {
        const valor = localStorage.getItem(chave);
        if (valor) sessionStorage.setItem(chave, valor);
      }
    }
    sessionStorage.setItem(CHAVE, JSON.stringify(usuario));
    localStorage.setItem(CHAVE_GMAIL_OK, "1");
    return usuario;
  } catch {
    return null;
  }
}

export function gravarUsuario(usuario: UsuarioGoogle) {
  const conta = usuario.email.trim().toLowerCase();
  if (contextoDaSessao().email !== conta) return;
  const texto = JSON.stringify(usuario);
  sessionStorage.setItem(CHAVE, texto);
  if (emailDoPerfil(localStorage.getItem(CHAVE)) === conta) localStorage.setItem(CHAVE, texto);
}

export function iniciarUsuario(usuario: UsuarioGoogle, token: string, expiraEm: number) {
  versaoSessao++;
  limparSaida();
  for (const chave of CREDENCIAIS) {
    sessionStorage.removeItem(chave);
    localStorage.removeItem(chave);
  }
  gravarChave(CHAVE, JSON.stringify(usuario));
  gravarTokenGmail(token, expiraEm);
}

export function limparUsuario() {
  versaoSessao++;
  for (const chave of CREDENCIAIS) apagarChave(chave);
  apagarChave(CHAVE);
}

export function lerSessao() {
  return lerChave(CHAVE_SESSAO);
}

export function gravarSessao(sessao: string) {
  if (!sessao.startsWith("maicon.")) return;
  gravarCredencial(CHAVE_SESSAO, sessao);
}

export function descartarSessao() {
  apagarChave(CHAVE_SESSAO);
}

export function gmailJaConcedido() {
  return localStorage.getItem(CHAVE_GMAIL_OK) === "1";
}

export function marcarSaida() {
  sessionStorage.setItem(CHAVE_SAIU, "1");
}

export function limparSaida() {
  sessionStorage.removeItem(CHAVE_SAIU);
}

export function saiuNestaAba() {
  return sessionStorage.getItem(CHAVE_SAIU) === "1";
}

export function gravarTokenGmail(token: string, expiraEm?: number) {
  if (!token || !contextoDaSessao().email) return;
  gravarCredencial(CHAVE_GMAIL, token);
  const expira = expiraEm && expiraEm > Date.now() ? expiraEm : Date.now() + 55 * 60 * 1000;
  gravarCredencial(CHAVE_GMAIL_EXPIRA, String(expira));
  localStorage.setItem(CHAVE_GMAIL_OK, "1");
}

function gravarCredencial(chave: string, valor: string) {
  const { email } = contextoDaSessao();
  if (!email) return;
  sessionStorage.setItem(chave, valor);
  if (emailDoPerfil(localStorage.getItem(CHAVE)) === email) localStorage.setItem(chave, valor);
}

export function lerTokenGmail() {
  return lerChave(CHAVE_GMAIL);
}

export function tokenGmailExpira() {
  return Number(lerChave(CHAVE_GMAIL_EXPIRA) || 0);
}

export function lerTokenGmailValido() {
  return tokenGmailExpira() > Date.now() ? lerTokenGmail() : "";
}

/** Lê o payload do JWT do Google só para mostrar nome e e-mail na sessão. */
export function perfilDoToken(token: string): UsuarioGoogle {
  const parte = token.split(".")[1];
  if (!parte) throw new Error("Resposta do Google sem dados da conta.");
  const json = atob(parte.replace(/-/g, "+").replace(/_/g, "/"));
  const dados = JSON.parse(json) as { email?: string; name?: string; picture?: string };
  if (!dados.email) throw new Error("A conta Google não retornou e-mail.");
  return { email: dados.email, nome: dados.name || dados.email, foto: dados.picture || "" };
}
