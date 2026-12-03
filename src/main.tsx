import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { instalarTokenNaApi } from "./comToken";
import { TelaIa } from "./TelaIa";
import { ErrorBoundary } from "./ErrorBoundary";
import { Login } from "./Login";
import { SymbolLoader } from "./Loader";
import { lerSessao, lerUsuario, limparUsuario, marcarSaida, type UsuarioGoogle } from "./sessao";
import { tentarLoginAutomatico } from "./tokenGmail";
import "./estilos/tela.css";
import "./estilos/pdf.css";
import "./estilos/chat.css";
import "./estilos/ia.css";
import "./estilos/login.css";
import "./estilos/respostas.css";

if (/^\/headcargo(?:\/|$)/i.test(window.location.pathname)) {
  const processo = new URLSearchParams(window.location.search).get("processo");
  const destino = processo ? `/inteligencia?ferramenta=mapa&processo=${encodeURIComponent(processo)}` : "/";
  window.history.replaceState(null, "", destino);
}
instalarTokenNaApi();

let temaSalvo: string | null = null;
try {
  temaSalvo = localStorage.getItem("maicon-tema");
} catch {
  // A preferência do navegador continua disponível se o armazenamento estiver bloqueado.
}
const temaClaro = temaSalvo === "claro" || (temaSalvo !== "escuro" && window.matchMedia("(prefers-color-scheme: light)").matches);
document.documentElement.classList.add(temaClaro ? "tema-claro" : "tema-escuro");

function Raiz() {
  const [usuario, setUsuario] = useState<UsuarioGoogle | null>(() => lerUsuario());
  const [pronto, setPronto] = useState(() => Boolean(lerUsuario()));

  useEffect(() => {
    if (usuario) return;
    let ativo = true;
    void tentarLoginAutomatico().then((conta) => {
      if (!ativo) return;
      if (conta) setUsuario(conta);
      setPronto(true);
    });
    return () => {
      ativo = false;
    };
  }, [usuario]);

  useEffect(() => {
    const ended = () => { setUsuario(null); setPronto(true); };
    let verificando = false;
    const ciclo = new AbortController();
    const verificarSessao = async () => {
      if (!usuario || verificando || document.visibilityState !== "visible") return;
      verificando = true;
      try {
        await fetch("/api/sessao", { cache: "no-store", signal: AbortSignal.any([ciclo.signal, AbortSignal.timeout(12000)]) });
      } catch {
        // A sessão volta a ser verificada assim que houver conexão.
      } finally {
        verificando = false;
      }
    };
    window.addEventListener('maicon-session-ended', ended);
    window.addEventListener("online", verificarSessao);
    document.addEventListener("visibilitychange", verificarSessao);
    const timer = setInterval(verificarSessao, 30000);
    return () => {
      ciclo.abort();
      window.removeEventListener('maicon-session-ended', ended);
      window.removeEventListener("online", verificarSessao);
      document.removeEventListener("visibilitychange", verificarSessao);
      clearInterval(timer);
    };
  }, [usuario]);

  if (!usuario && !pronto) {
    return (
      <main className="login">
        <SymbolLoader className="cl-loader--inline" label="Entrando" />
      </main>
    );
  }
  if (!usuario) return <Login onEntrar={setUsuario} />;
  return (
    <TelaIa
      key={usuario.email.trim().toLowerCase()}
      usuario={usuario}
      onSair={() => {
        const sessao = lerSessao();
        if (sessao) {
          void fetch("/api/sessao", { method: "DELETE", headers: { Authorization: `Bearer ${sessao}` } }).catch(() => undefined);
        }
        marcarSaida();
        limparUsuario();
        setUsuario(null);
        setPronto(true);
      }}
    />
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ErrorBoundary>
      <Raiz />
    </ErrorBoundary>
  </StrictMode>,
);
