import { useEffect, useRef, useState } from "react";
import { ChatIa } from "./ChatIa";
import { capturarLogIa, executarFerramentaIa } from "./ferramentasIa";
import { eventosDoPdf, OPCOES_PDF_PADRAO, PdfHistorico, type LogPdf, type OpcoesPdf } from "./PdfHistorico";
import { OpcoesPdfModal } from "./OpcoesPdfModal";
import { camposDoResultado, usuariosDoResultado } from "./filtrosResultado";
import { gravarUsuario, type UsuarioGoogle } from "./sessao";

type Acesso = {
  admin: boolean;
  chat: boolean;
  pessoal: boolean;
  bloqueado: boolean;
  log: boolean;
  memoria: boolean;
  pendencias: boolean;
  consulta: boolean;
  sql: boolean;
  relatorio: boolean;
  editarModelosPdf: boolean;
  verCerebroIa: boolean;
  excel: boolean;
  acoesInteligencia: string[];
  setor: string;
  modalidade: string;
  cargo: string;
  encontrado: boolean;
  semComissao: boolean;
};

const ACESSO_INICIAL: Acesso = {
  admin: false,
  chat: false,
  pessoal: false,
  bloqueado: false,
  log: false,
  memoria: false,
  pendencias: true,
  consulta: false,
  sql: false,
  relatorio: true,
  editarModelosPdf: false,
  verCerebroIa: false,
  excel: false,
  acoesInteligencia: [],
  setor: "geral",
  modalidade: "",
  cargo: "",
  encontrado: false,
  semComissao: false,
};

export function TelaIa({ usuario, onSair }: { usuario: UsuarioGoogle; onSair: () => void }) {
  const [permissoes, setPermissoes] = useState<Acesso>(ACESSO_INICIAL);
  const [acessoConfirmado, setAcessoConfirmado] = useState(false);
  const [erroAcesso, setErroAcesso] = useState("");
  const [verificando, setVerificando] = useState(true);
  const tentarAcesso = useRef<() => void>(() => {});
  const [visao, setVisao] = useState("geral");
  const [removido, setRemovido] = useState(false);
  const [foto, setFoto] = useState(usuario.foto);

  useEffect(() => {
    const ciclo = new AbortController();
    let emCurso = false;
    let timer = 0;
    async function carregar() {
      if (emCurso || ciclo.signal.aborted) return;
      emCurso = true;
      window.clearTimeout(timer);
      setVerificando(true);
      let espera = 15000;
      try {
        const resp = await fetch("/api/acesso", {
          cache: "no-store",
          signal: AbortSignal.any([ciclo.signal, AbortSignal.timeout(25000)]),
        });
        if (ciclo.signal.aborted) return;
        if (resp.status === 403) {
          const dados = await resp.json().catch(() => null);
          if (ciclo.signal.aborted) return;
          if (dados?.removida) {
            setRemovido(true);
          } else {
            setAcessoConfirmado(false);
            setErroAcesso("O servidor não confirmou o acesso desta conta.");
          }
          return;
        }
        if (!resp.ok) {
          if (resp.status === 401) {
            setAcessoConfirmado(false);
            setErroAcesso("A sessão não pôde ser confirmada. Tente novamente ou entre com sua conta.");
            return;
          }
          throw new Error("Falha ao verificar o acesso.");
        }
        const dados = await resp.json();
        if (ciclo.signal.aborted) return;
        if (dados?.removida) {
          setRemovido(true);
          return;
        }
        if (
          String(dados?.email ?? "").trim().toLowerCase() !== usuario.email.trim().toLowerCase() ||
          (dados?.papel !== "admin" && dados?.papel !== "usuario")
        ) {
          setAcessoConfirmado(false);
          setErroAcesso("A sessão não corresponde à conta selecionada.");
          return;
        }
        const admin = dados.papel === "admin";
        const setor = typeof dados.setor === "string" && dados.setor ? dados.setor : "geral";
        const proximas: Acesso = {
          admin,
          chat: dados.verChat === true,
          pessoal: dados.verPessoal === true,
          bloqueado: dados.nivelIa === "bloqueado",
          log: Boolean(dados.verLog && dados.fazerLog),
          memoria: Boolean(dados.verMemoria && dados.fazerMemoria),
          pendencias: dados.verPendencias !== false,
          consulta: Boolean(dados.verConsulta),
          sql: Boolean(dados.fazerSql),
          relatorio: dados.fazerRelatorio !== false,
          editarModelosPdf: dados.editarModelosPdf === true,
          verCerebroIa: dados.verCerebroIa === true,
          excel: Boolean(dados.fazerExcel),
          acoesInteligencia: Array.isArray(dados.acoesInteligencia)
            ? dados.acoesInteligencia.filter((acao: unknown): acao is string => typeof acao === "string")
            : [],
          setor,
          modalidade: typeof dados.modalidade === "string" ? dados.modalidade : "",
          cargo: typeof dados.cargo === "string" ? dados.cargo : "",
          encontrado: Boolean(dados.encontrado),
          semComissao: Boolean(dados.semComissao),
        };
        setPermissoes(proximas);
        setAcessoConfirmado(true);
        setErroAcesso("");
        if (admin) setVisao((atual) => (atual === "geral" || atual === "tudo" ? (setor === "ti" ? "ti" : "gerencia") : atual));
        else setVisao(setor);
        if (typeof dados.foto === "string" && dados.foto && dados.foto !== usuario.foto) {
          setFoto(dados.foto);
          gravarUsuario({ email: usuario.email, nome: usuario.nome, foto: dados.foto });
        }
      } catch {
        if (!ciclo.signal.aborted) {
          espera = 5000;
          setErroAcesso("A verificação de acesso está temporariamente indisponível. Vamos tentar novamente.");
        }
      } finally {
        emCurso = false;
        if (!ciclo.signal.aborted) {
          setVerificando(false);
          timer = window.setTimeout(carregar, espera);
        }
      }
    }
    const aoVoltar = () => {
      if (document.visibilityState === "visible") void carregar();
    };
    tentarAcesso.current = carregar;
    void carregar();
    document.addEventListener("visibilitychange", aoVoltar);
    window.addEventListener("focus", aoVoltar);
    window.addEventListener("online", aoVoltar);
    window.addEventListener("maicon-acesso-atualizado", carregar);
    return () => {
      ciclo.abort();
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", aoVoltar);
      window.removeEventListener("focus", aoVoltar);
      window.removeEventListener("online", aoVoltar);
      window.removeEventListener("maicon-acesso-atualizado", carregar);
    };
  }, [usuario.email, usuario.nome]);
  const [log, setLog] = useState<LogPdf | null>(null);
  const [opcoesAbertas, setOpcoesAbertas] = useState(false);
  const [opcoes, setOpcoes] = useState<OpcoesPdf>(OPCOES_PDF_PADRAO);
  const [imprimindo, setImprimindo] = useState(false);

  function gerar(proximas: OpcoesPdf) {
    setOpcoes(proximas);
    setOpcoesAbertas(false);
    setImprimindo(true);
    window.setTimeout(() => {
      const tituloOriginal = document.title;
      document.title = `Relatório ${log?.titulo ?? ""}`;
      window.print();
      document.title = tituloOriginal;
      setImprimindo(false);
    }, 150);
  }

  if (removido) {
    return (
      <div className="chat-acesso-removido">
        <strong>Seu acesso à IA foi removido.</strong>
        <p>Peça a um administrador se precisar entrar de novo.</p>
        <button type="button" onClick={onSair}>Sair</button>
      </div>
    );
  }
  if (!acessoConfirmado) {
    return <div className="chat-acesso-removido">
      <p role="status">{verificando ? "Verificando suas permissões…" : erroAcesso}</p>
      {erroAcesso && <button type="button" disabled={verificando} onClick={() => tentarAcesso.current()}>Tentar novamente</button>}
      <button type="button" onClick={onSair}>Sair</button>
    </div>;
  }
  if (permissoes.bloqueado) {
    return <div className="chat-acesso-removido">
      <strong>Seu acesso à IA está bloqueado.</strong>
      <p>O administrador pode revisar seu nível de acesso.</p>
      <button type="button" onClick={onSair}>Sair</button>
    </div>;
  }

  const visaoAtual = permissoes.admin && (visao === "tudo" || visao === "geral") ? "gerencia" : visao;

  return (
    <>
      <ChatIa
        api=""
        aberto
        fixo
        email={usuario.email}
        nome={usuario.nome}
        foto={foto || usuario.foto}
        admin={permissoes.admin}
        setor={permissoes.setor}
        modalidade={permissoes.modalidade}
        encontrado={permissoes.encontrado}
        visao={visaoAtual}
        onVisao={setVisao}
        onAcessoRemovido={() => setRemovido(true)}
        permissoes={permissoes}
        acessoConfirmado={acessoConfirmado}
        onSair={onSair}
        onAbrir={() => {}}
        onFechar={() => {}}
        onTelaCheia={() => {}}
        executar={(nome, args, sinal) => {
          if (
            (nome === "executar_sql" && !permissoes.sql) ||
            ((nome === "consultar_log" || nome === "resultado_atual" || nome === "explicar_itens_carga" || nome === "explicar_campo_livre") && !permissoes.log)
          ) {
            return Promise.resolve("Erro: seu acesso não permite essa ação.");
          }
          return executarFerramentaIa(nome, args, sinal, {
            email: usuario.email,
            nome: usuario.nome,
            visao: permissoes.admin ? visaoAtual : permissoes.setor,
          });
        }}
        capturarLog={capturarLogIa}
        onImprimirLog={(item) => {
          setLog(item);
          setOpcoesAbertas(true);
        }}
      />
      <OpcoesPdfModal
        aberto={opcoesAbertas}
        completoInicial={Boolean(log?.campo)}
        usuarios={usuariosDoResultado(log?.eventos ?? [])}
        campos={camposDoResultado(log?.eventos ?? [])}
        onFechar={() => setOpcoesAbertas(false)}
        onGerar={gerar}
      />
      {imprimindo && log ? (
        <PdfHistorico
          eventos={eventosDoPdf(log.eventos, opcoes)}
          opcoes={opcoes}
          titulo={log.titulo}
          periodo={log.periodo}
        />
      ) : null}
    </>
  );
}
