import { useEffect, useState } from "react";

type Totais = { abertos: number; atividades: number; atrasadas: number; hoje: number };
const numero = new Intl.NumberFormat("pt-BR");

function resumoDasAtividades({ atividades, atrasadas, hoje }: Totais) {
  if (!atividades) return "Você está sem atividades pendentes nesses processos.";
  const prazos = [
    atrasadas ? `${numero.format(atrasadas)} em atraso` : "",
    hoje ? `${numero.format(hoje)} para hoje` : "",
  ].filter(Boolean);
  const pendencias = `Você tem ${numero.format(atividades)} ${atividades === 1 ? "atividade pendente" : "atividades pendentes"}`;
  return prazos.length ? `${pendencias}, com ${prazos.join(" e ")}.` : `${pendencias}, sem vencimentos para hoje nem atrasos.`;
}

export function ResumoProcessosChat({ api, visao, onDispensar, onPerguntar }: {
  api: string;
  visao: string;
  onDispensar: () => void;
  onPerguntar: (pergunta: string) => void;
}) {
  const [resultado, setResultado] = useState<Totais | { erro: string } | null>(null);
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    const controle = new AbortController();
    const prazo = AbortSignal.timeout(25000);
    async function carregar() {
      try {
        const parametros = new URLSearchParams({ visao });
        const resposta = await fetch(`${api}/api/inicio/processos?${parametros}`, {
          signal: AbortSignal.any([controle.signal, prazo]),
        });
        if (resposta.status === 401 || resposta.status === 403) {
          const dados = await resposta.json().catch(() => null);
          if (!controle.signal.aborted) setResultado({ erro: dados?.erro || "Não foi possível acessar o resumo com a sessão atual." });
          return;
        }
        if (!resposta.ok) throw new Error("Resumo indisponível");
        const dados = await resposta.json() as Totais;
        if (![dados?.abertos, dados?.atividades, dados?.atrasadas, dados?.hoje].every(valor => Number.isSafeInteger(valor) && valor >= 0)
          || dados.atrasadas + dados.hoje > dados.atividades) {
          throw new Error("Resumo inválido");
        }
        if (!controle.signal.aborted) setResultado(dados);
      } catch {
        if (!controle.signal.aborted) setResultado({ erro: prazo.aborted
          ? "O HeadCargo demorou para responder. Tente atualizar o resumo."
          : "O resumo está indisponível no momento." });
      }
    }
    void carregar();
    return () => controle.abort();
  }, [api, visao, tentativa]);

  const temErro = resultado && "erro" in resultado;
  const totais = resultado && !("erro" in resultado) ? resultado : null;
  const temAtrasos = !!totais?.atrasadas;
  return <section className="chat-resumo-processos" aria-label="Seus processos e atividades" aria-busy={resultado === null}>
    <header>
      <h3>Seus processos e atividades</h3>
      <div className="chat-resumo-acoes">
        {temAtrasos && <span className="chat-resumo-prazo">Prazos em atraso</span>}
        <button className="chat-resumo-dispensar" type="button" aria-label="Dispensar resumo" onClick={onDispensar}>Dispensar</button>
      </div>
    </header>
    {resultado === null ? <p role="status">Consultando o HeadCargo…</p> : temErro ? <>
      <p role="status">{resultado.erro}</p>
      <button type="button" onClick={() => { setResultado(null); setTentativa(atual => atual + 1); }}>Tentar novamente</button>
    </> : <>
      <div className="chat-resumo-texto">
        <p>{resultado.abertos ? <>Sua carteira tem{" "}
          <strong>{numero.format(resultado.abertos)} {resultado.abertos === 1 ? "processo em aberto" : "processos em aberto"}</strong>.
        </> : "Sua carteira está sem processos em aberto nesta visão."}</p>
        {resultado.abertos > 0 && <p>{resumoDasAtividades(resultado)}</p>}
      </div>
      {resultado.abertos > 0 && <button type="button" onClick={() => onPerguntar(temAtrasos
        ? "Quais atividades minhas estão atrasadas nos meus processos em aberto?"
        : "Quais são os meus processos em aberto?")}>
        {temAtrasos ? "Ver atrasos" : "Ver processos"}
      </button>}
    </>}
  </section>;
}
