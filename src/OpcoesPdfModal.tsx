import { useEffect, useId, useRef, useState, type ComponentProps } from "react";
import { OPCOES_PDF_PADRAO, type OpcoesPdf } from "./PdfHistorico";

const TIPOS_PDF = [
  { valor: 1, rotulo: "Inclusão" },
  { valor: 3, rotulo: "Atualização" },
  { valor: 2, rotulo: "Exclusão" },
];

function alternar<T>(lista: T[], item: T): T[] {
  return lista.includes(item) ? lista.filter((x) => x !== item) : [...lista, item];
}

export function OpcoesPdfModal({
  aberto,
  ...opcoes
}: ComponentProps<typeof SelecaoPdf> & { aberto: boolean }) {
  return aberto ? <SelecaoPdf {...opcoes} /> : null;
}

function SelecaoPdf({
  usuarios,
  campos,
  completoInicial = false,
  onFechar,
  onGerar,
}: {
  usuarios: string[];
  campos: { nome: string; rotulo: string }[];
  completoInicial?: boolean;
  onFechar: () => void;
  onGerar: (opcoes: OpcoesPdf) => void;
}) {
  const titulo = useId();
  const dialogo = useRef<HTMLDialogElement>(null);
  const [completo, setCompleto] = useState(completoInicial);
  const [secoes, setSecoes] = useState({ indicadores: true, resumo: true, linhaDoTempo: true });
  const [tipos, setTipos] = useState<number[]>(OPCOES_PDF_PADRAO.tipos);
  const [usuariosSel, setUsuariosSel] = useState<string[]>(usuarios);
  const [camposSel, setCamposSel] = useState<string[]>(campos.map((c) => c.nome));
  const [busca, setBusca] = useState("");

  useEffect(() => {
    const elemento = dialogo.current;
    elemento?.showModal();
    return () => elemento?.close();
  }, []);

  const normalizar = (valor: string) => valor.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const termo = normalizar(busca.trim());
  const camposVisiveis = campos.filter((campo) => normalizar(campo.rotulo).includes(termo));

  const nadaSelecionado =
    !Object.values(secoes).some(Boolean) || !tipos.length || (usuarios.length > 0 && !usuariosSel.length) ||
    (campos.length > 0 && !camposSel.length);

  function gerar() {
    onGerar({
      completo,
      ...secoes,
      tipos,
      usuarios: usuariosSel.length === usuarios.length ? null : usuariosSel,
      campos: camposSel.length === campos.length ? null : camposSel,
    });
  }

  return (
    <dialog ref={dialogo} className="pdf-modal nao-imprimir" aria-labelledby={titulo}
      onCancel={(e) => { e.preventDefault(); onFechar(); }}
      onClick={(e) => { if (e.target === e.currentTarget) onFechar(); }}>
      <div className="pdf-modal-layout">
        <header className="pdf-modal-cabecalho">
          <div>
            <h2 id={titulo}>Gerar PDF</h2>
            <p>Escolha o que vai no documento.</p>
          </div>
          <button type="button" className="ghost pequeno" onClick={onFechar}>
            Fechar
          </button>
        </header>

        <div className="pdf-modal-corpo">
          <fieldset>
            <legend>Conteúdo</legend>
            <div className="pdf-modal-segmento" role="group" aria-label="Nível de detalhe">
              <button type="button" aria-pressed={!completo} onClick={() => setCompleto(false)}>
                Resumido
              </button>
              <button type="button" aria-pressed={completo} onClick={() => setCompleto(true)}>
                Completo
              </button>
            </div>
            <p className="dica">
              {completo
                ? "Todos os campos de cada evento, inclusive os técnicos."
                : "Só os campos principais, até 6 na inclusão e 8 por alteração."}
            </p>
          </fieldset>

          <fieldset>
            <legend>Seções</legend>
            {(
              [
                ["indicadores", "Indicadores"],
                ["resumo", "Resumo"],
                ["linhaDoTempo", "Linha do tempo"],
              ] as const
            ).map(([chave, rotulo]) => (
              <label key={chave} className="pdf-check">
                <input
                  type="checkbox"
                  checked={secoes[chave]}
                  onChange={() => setSecoes((s) => ({ ...s, [chave]: !s[chave] }))}
                />
                {rotulo}
              </label>
            ))}
          </fieldset>

          <fieldset>
            <legend>Tipo de operação</legend>
            {TIPOS_PDF.map((t) => (
              <label key={t.valor} className="pdf-check">
                <input type="checkbox" checked={tipos.includes(t.valor)} onChange={() => setTipos((l) => alternar(l, t.valor))} />
                {t.rotulo}
              </label>
            ))}
          </fieldset>

          <fieldset>
            <legend>Quem fez</legend>
            <div className="pdf-modal-acoes" role="group" aria-label="Seleção de usuários">
              <button type="button" onClick={() => setUsuariosSel(usuarios)} disabled={usuariosSel.length === usuarios.length}>Marcar todos</button>
              <button type="button" onClick={() => setUsuariosSel([])} disabled={!usuariosSel.length}>Limpar</button>
            </div>
            <div className="pdf-modal-usuarios">
              {usuarios.map((u) => (
                <label key={u} className="pdf-check">
                  <input type="checkbox" checked={usuariosSel.includes(u)} onChange={() => setUsuariosSel((l) => alternar(l, u))} />
                  {u}
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset className="pdf-modal-campos">
            <legend>Campos</legend>
            <div className="pdf-modal-ferramentas">
              <input type="search" aria-label="Buscar campos" placeholder="Buscar campos" value={busca}
                onChange={(e) => setBusca(e.target.value)} />
              <div className="pdf-modal-acoes" role="group" aria-label="Seleção de campos">
                <button type="button" onClick={() => setCamposSel(campos.map((c) => c.nome))} disabled={camposSel.length === campos.length}>Marcar todos</button>
                <button type="button" onClick={() => setCamposSel([])} disabled={!camposSel.length}>Limpar</button>
              </div>
            </div>
            <p className="dica" aria-live="polite">{camposSel.length} de {campos.length} campos selecionados</p>
            <div className="pdf-modal-grade">
              {camposVisiveis.map((c) => (
                <label key={c.nome} className="pdf-check">
                  <input
                    type="checkbox"
                    checked={camposSel.includes(c.nome)}
                    onChange={() => setCamposSel((l) => alternar(l, c.nome))}
                  />
                  {c.rotulo}
                </label>
              ))}
              {!camposVisiveis.length && <p className="dica">{termo ? "Nenhum campo corresponde à busca." : "Nenhum campo disponível."}</p>}
            </div>
          </fieldset>
        </div>

        <footer className="pdf-modal-rodape">
          {nadaSelecionado ? <span className="dica">Selecione pelo menos um item em cada grupo.</span> : <span />}
          <button type="button" className="btn-aplicar" disabled={nadaSelecionado} onClick={gerar}>
            Gerar PDF
          </button>
        </footer>
      </div>
    </dialog>
  );
}
