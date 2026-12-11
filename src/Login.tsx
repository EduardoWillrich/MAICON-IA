import { useEffect, useState } from "react";
import simbolo from "./assets/maicon-symbol-white.png";
import { fotoDoToken } from "./fotoGoogle";
import { iniciarUsuario, gmailJaConcedido, type UsuarioGoogle } from "./sessao";
import { entrarGoogleComRenovacao, pedirTokenGmail, prepararLoginGoogle } from "./tokenGmail";

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || "";

export function Login({ onEntrar }: { onEntrar: (usuario: UsuarioGoogle) => void }) {
  const [erro, setErro] = useState("");
  const [pronto, setPronto] = useState(false);
  const [entrando, setEntrando] = useState(false);
  const [oauthDuravel, setOauthDuravel] = useState(false);

  useEffect(() => {
    if (!CLIENT_ID) return;
    let ativo = true;
    void Promise.all([
      prepararLoginGoogle(),
      fetch("/api/login/google", { signal: AbortSignal.timeout(6000) })
        .then(async resp => resp.ok && (await resp.json()).oauthDuravel === true)
        .catch(() => false),
    ])
      .then(([, duravel]) => {
        if (!ativo) return;
        setOauthDuravel(duravel);
        setPronto(true);
      })
      .catch((e: unknown) => {
        if (!ativo) return;
        setPronto(false);
        setErro(e instanceof Error ? e.message : "Não foi possível carregar o login do Google.");
      });
    return () => {
      ativo = false;
    };
  }, []);

  function mensagemGoogle(erro: string) {
    if (erro === "popup_closed" || erro === "popup_closed_by_user") {
      return "A janela do Google fechou antes de concluir. Clique outra vez e escolha a conta.";
    }
    if (erro === "popup_failed_to_open") {
      return "O navegador bloqueou a janela do Google. Permita pop-ups deste site e tente de novo.";
    }
    if (erro === "access_denied") return "O Google não autorizou o acesso.";
    if (erro === "timeout") return "O Google não respondeu. Tente outra vez.";
    return "O Google não confirmou a conta.";
  }

  function entrar() {
    if (!CLIENT_ID || !pronto || entrando) return;
    setErro("");
    setEntrando(true);
    if (oauthDuravel) {
      void entrarGoogleComRenovacao().then(({ usuario, token, expiraEm }) => {
        iniciarUsuario(usuario, token, expiraEm);
        onEntrar(usuario);
      }).catch((e: unknown) => setErro(e instanceof Error ? e.message : "Falha ao entrar com Google."))
        .finally(() => setEntrando(false));
      return;
    }
    const pedido = pedirTokenGmail(gmailJaConcedido() ? "select_account" : "consent");
    void pedido
      .then(async (resp) => {
        if (!resp.access_token) throw new Error(mensagemGoogle(String(resp.error ?? "")));
        const escopo = String(resp.scope ?? "");
        if (escopo && !escopo.includes("gmail.readonly")) {
          throw new Error("A conta entrou, mas o Google não liberou a leitura do Gmail. Entre de novo e marque o acesso aos e-mails.");
        }
        const perfil = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
          headers: { Authorization: `Bearer ${resp.access_token}` },
        });
        const dados = (await perfil.json()) as { email?: string; name?: string; picture?: string };
        if (!perfil.ok || !dados.email) throw new Error("Não foi possível ler a conta Google.");
        const foto = (await fotoDoToken(resp.access_token)) || dados.picture || "";
        const usuario = { email: dados.email, nome: dados.name || dados.email, foto };
        const segundos = Number(resp.expires_in) || 3600;
        iniciarUsuario(usuario, resp.access_token, Date.now() + segundos * 1000);
        onEntrar(usuario);
      })
      .catch((e: unknown) => {
        setErro(e instanceof Error ? e.message : "Falha ao entrar com Google.");
      })
      .finally(() => setEntrando(false));
  }

  return (
    <div className="login-page">
      <header className="login-brand">
        <img src={simbolo} alt="" width={36} height={36} />
        <div><strong>MAICON</strong><span>ASSISTENTE DE IA</span></div>
      </header>
      <main className="login-layout">
        <section className="login-hero" aria-labelledby="login-titulo">
          <h1 id="login-titulo">Seu comércio exterior,<br /> em movimento<span>.</span></h1>
          <p>Consulte seus embarques e documentos.<br /> Encontre as informações da operação com o Maicon.</p>
          <ul>
            <li><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12h4l3-8 5 16 3-8h5"/></svg> Acompanhamento de embarques</li>
            <li><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6"/></svg> Documentos e processos</li>
            <li><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2.6 7.4L22 12l-7.4 2.6L12 22l-2.6-7.4L2 12l7.4-2.6z"/></svg> Assistente para sua operação</li>
          </ul>
        </section>
        <section className="login-card" aria-labelledby="login-acesso">
          <h2 id="login-acesso">Bem-vindo ao Maicon AI.</h2>
          <p className="login-card-intro">Entre com sua conta Google para acompanhar sua operação e conversar com o Maicon.</p>
          {CLIENT_ID ? (
            <button className="login-google" type="button" onClick={entrar} disabled={!pronto || entrando}>
              <svg className="login-google-icon" viewBox="0 0 48 48" aria-hidden="true">
                <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" />
                <path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.1 5.5c4.3-4 6.8-9.9 6.8-16.9z" />
                <path fill="#FBBC05" d="M10.5 28.7a14.5 14.5 0 010-9.4l-7.9-6.1a24 24 0 000 21.6l7.9-6.1z" />
                <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.1-5.5c-2 1.4-4.8 2.3-8.8 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z" />
              </svg>
              <span>{entrando ? "Entrando…" : pronto ? "Entrar com Google" : erro ? "Google indisponível" : "Carregando Google…"}</span>
            </button>
          ) : (
            <p className="login-feedback" role="status">O acesso com Google está indisponível neste ambiente.</p>
          )}
          <p className="login-feedback" role="status">{erro}</p>
          <div className="login-card-footer">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l7 3v5c0 4-2.8 7.1-7 10-4.2-2.9-7-6-7-10V6zM9 12l2 2 4-4"/></svg>
            Autenticação via Google
          </div>
        </section>
      </main>
      <footer className="login-footer"><strong>MAICON AI</strong><span>Inteligência com direção.</span></footer>
    </div>
  );
}
