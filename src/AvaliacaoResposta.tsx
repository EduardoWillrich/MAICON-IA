import { memo, useState } from "react";
import { IconeAcaoResposta } from "./IconeAcaoResposta";

type Props = { pergunta: string; resposta: string; visao: string };

async function enviar(dados: Props & { nota: 1 | -1; comentario?: string }) {
  const resposta = await fetch("/api/avaliacao", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(dados),
  });
  if (!resposta.ok) throw new Error("Não foi possível salvar a avaliação.");
}

export const AvaliacaoResposta = memo(function AvaliacaoResposta({ pergunta, resposta, visao }: Props) {
  const [nota, setNota] = useState<1 | -1 | 0>(0);
  const [aberta, setAberta] = useState(false);
  const [comentario, setComentario] = useState("");
  const [enviado, setEnviado] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState(false);

  async function salvar(valor: 1 | -1) {
    setEnviando(true);
    setErro(false);
    try {
      await enviar({ pergunta, resposta, visao, nota: valor, ...(valor === -1 ? { comentario } : {}) });
      setEnviado(true);
    } catch {
      setErro(true);
    } finally {
      setEnviando(false);
    }
  }

  if (!pergunta.trim()) return null;
  if (enviado) return <span className="chat-avaliacao-ok" role="status">Avaliação enviada</span>;

  return (
    <span className="chat-avaliacao">
      <button
        type="button"
        className={nota === 1 ? "ativo" : ""}
        title="Resposta boa"
        aria-label="Resposta boa"
        aria-pressed={nota === 1}
        disabled={enviando}
        onClick={() => {
          setNota(1);
          setAberta(false);
          void salvar(1);
        }}
      >
        <IconeAcaoResposta nome="positivo" />
      </button>
      <button
        type="button"
        className={nota === -1 ? "ativo" : ""}
        title="Resposta errada"
        aria-label="Resposta errada"
        aria-pressed={nota === -1}
        disabled={enviando}
        onClick={() => {
          setNota(-1);
          setAberta(true);
        }}
      >
        <IconeAcaoResposta nome="negativo" />
      </button>
      {aberta ? (
        <form
          className="chat-avaliacao-form"
          onSubmit={(e) => {
            e.preventDefault();
            void salvar(-1);
          }}
        >
          <input
            autoFocus
            value={comentario}
            onChange={(e) => setComentario(e.target.value)}
            placeholder="O que estava errado? Ex.: era o consignatário, não o cliente"
            maxLength={400}
            disabled={enviando}
          />
          <button type="submit" disabled={enviando}>Enviar</button>
        </form>
      ) : null}
      {erro && <span role="alert">Não foi possível salvar a avaliação. Tente novamente.</span>}
    </span>
  );
});
