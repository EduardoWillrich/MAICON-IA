import {
  contextoDaSessao, descartarSessao, gravarSessao, lerSessao, lerTokenGmail,
  limparUsuario, marcarSaida, sessaoAindaAtual,
} from "./sessao";

const original = window.fetch.bind(window);

function urlDe(input: RequestInfo | URL) {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.href;
  return input.url;
}

function daApi(url: string) {
  try {
    const absoluta = new URL(url, window.location.origin);
    return absoluta.origin === window.location.origin && absoluta.pathname.startsWith("/api/");
  } catch {
    return false;
  }
}

export function instalarTokenNaApi() {
  const marca = "__maiconTokenApi";
  if ((window as unknown as Record<string, boolean>)[marca]) return;
  (window as unknown as Record<string, boolean>)[marca] = true;
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = urlDe(input);
    if (!daApi(url)) return original(input, init);
    const contexto = contextoDaSessao();
    const sessaoAtual = contexto.email ? lerSessao() : "";
    const gmail = contexto.email ? lerTokenGmail() : "";
    const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
    const tokenDaConta = sessaoAtual || gmail ? `Bearer ${sessaoAtual || gmail}` : "";
    const tokenExplicito = headers.get("Authorization");
    const token = tokenExplicito || tokenDaConta;
    if (contexto.email) headers.set("X-Maicon-Conta", encodeURIComponent(contexto.email));
    if (token) headers.set("Authorization", token);
    const chamar = () => original(input instanceof Request ? input.clone() : input, { ...init, headers });
    const codigoDaFalha = async (resp: Response) =>
      resp.status === 401 ? (await resp.clone().json().catch(() => ({})))?.code : undefined;
    let resp = await chamar();
    if (!sessaoAindaAtual(contexto)) return resp;
    let codigo = await codigoDaFalha(resp);
    if (!sessaoAindaAtual(contexto)) return resp;
    const encerrada = () => codigo === "session_revoked" || codigo === "session_ended";
    const sessaoMaisNova = lerSessao();
    if (!tokenExplicito && resp.status === 401 && !encerrada() && sessaoMaisNova && sessaoMaisNova !== sessaoAtual) {
      headers.set("Authorization", `Bearer ${sessaoMaisNova}`);
      resp = await chamar();
      codigo = await codigoDaFalha(resp);
    } else if (!tokenExplicito && sessaoAtual && gmail && (codigo === "session_invalid" || codigo === "session_account_mismatch")) {
      if (codigo === "session_account_mismatch" && lerSessao() === sessaoAtual) descartarSessao();
      headers.set("Authorization", `Bearer ${gmail}`);
      resp = await chamar();
      codigo = await codigoDaFalha(resp);
    }
    if (!sessaoAindaAtual(contexto)) return resp;
    const credencialAtual = lerSessao() || lerTokenGmail();
    const mesmaCredencial = !credencialAtual || headers.get("Authorization") === `Bearer ${credencialAtual}` ||
      (lerSessao() === sessaoAtual && lerTokenGmail() === gmail);
    if (!tokenExplicito && mesmaCredencial && (encerrada() || codigo === "session_account_mismatch" || codigo === "session_invalid")) {
      marcarSaida();
      limparUsuario();
      window.dispatchEvent(new Event("maicon-session-ended"));
      return resp;
    }
    const sessao = resp.headers.get("X-Sessao");
    if (sessao && !tokenExplicito && mesmaCredencial) gravarSessao(sessao);
    return resp;
  };
}
