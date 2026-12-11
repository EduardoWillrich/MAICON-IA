import { useEffect, useId, useState } from "react";

const setores: Record<string, string> = {
  geral:"Geral", inside:"Inside Sales", comercial:"Comercial", pricing:"Pricing", operacional:"Operacional",
  documental:"Documental", financeiro:"Financeiro", qualidade:"Qualidade", gerencia:"Gerência", ti:"TI", atividades:"Atividades",
};

const ferramentas: Record<string, string> = {
  fontes:"Busca com fontes", mapa:"Mapa da carga", mapa_ais:"Posição do navio (AIS)", devolucoes:"Devolução de contêineres", simulador:"Simulador de atrasos",
  documentos:"Checklist documental", vgm_lacre:"VGM e lacres", custos:"Custos e faturas", oferta_embarque:"Oferta × embarque",
  peso_aereo:"Peso aéreo", itens_carga:"Itens da carga", gargalos:"Análise de gargalos", transportadoras:"Ranking de transportadoras",
  plantao:"Passagem de plantão", janelas:"Coletas e entregas", relatorio:"Relatórios por pergunta", armadores_rota:"Armadores por rota",
};

const capacidades: Record<string,string> = {
  verChat:"Chat", verPessoal:"Maicon Pessoal", verInteligencia:"Inteligência", verPendencias:"Pendências", verLog:"Histórico",
  verMemoria:"Ver memória", verConsulta:"Consultar dados", fazerLog:"Consultar alterações",
  fazerMemoria:"Editar memória", fazerSql:"SQL livre", fazerRelatorio:"Relatórios", fazerExcel:"Exportar Excel",
};

type Previa = {
  cargo: string;
  equipes: { nome: string; codigo: string; superior: string | null; lider: boolean }[];
  equipesDisponiveis: boolean;
  encontrado: boolean;
  conflitoEquipes: boolean;
  fonteSetor: string;
  setor: string;
  modalidade: string;
  soVinculados: boolean;
  semComissao: boolean;
  acoesInteligenciaPadrao: string[];
  capacidades: Record<string,boolean>;
};

type RetornoPrevia = { pedido: string; dados?: Previa; erro?: string };
type AjustesInteligencia = Record<string, boolean>;

export function usePreviaAcessoConta(api: string, conta: { email: string; ajustesInteligencia?: AjustesInteligencia } | null) {
  const { ajustesInteligencia: _ajustes, ...campos } = conta ?? {};
  const pedido = conta ? JSON.stringify({ email: conta.email, ajustes: campos }) : "";
  const [retorno, setRetorno] = useState<RetornoPrevia>();

  useEffect(()=>{
    if (!pedido) return;
    const controle=new AbortController();
    const timer=window.setTimeout(async()=>{
      try {
        const resp=await fetch(`${api}/api/contas/previa-acesso`,{
          method:"POST",headers:{"Content-Type":"application/json"},body:pedido,signal:controle.signal,
        });
        const dados=await resp.json();
        if (!resp.ok) throw new Error(dados.erro);
        if (!controle.signal.aborted) setRetorno({pedido,dados});
      } catch (erro) {
        if (!controle.signal.aborted) setRetorno({pedido,erro:erro instanceof Error&&erro.message||"Não foi possível verificar o acesso."});
      }
    },180);
    return ()=>{window.clearTimeout(timer);controle.abort();};
  },[api,pedido]);

  return retorno?.pedido === pedido ? retorno : undefined;
}

export function PreviaAcessoConta({ atual }: { atual?: RetornoPrevia }) {
  const p=atual?.dados;
  return <section className="chat-previa-acesso" aria-label="Prévia de acesso">
    <h3>Equipe de tarefas e acesso</h3>
    {!atual?<p role="status">Verificando no HeadCargo…</p>:atual.erro?<p role="alert">{atual.erro}</p>:p&&<>
      <p>{p.equipes.length
        ? p.equipes.map(equipe=>`${equipe.nome}${equipe.lider?" (liderança)":""}`).join(" · ")
        : !p.encontrado?"Vínculo com o HeadCargo não confirmado."
          : p.equipesDisponiveis?"Nenhuma equipe de tarefas ativa identificada.":"Não foi possível consultar as equipes."}</p>
      {p.conflitoEquipes&&<p>Equipes de setores diferentes. Confira o setor antes de salvar.</p>}
      <dl className="chat-previa-dados">
        <div>
          <dt>Setor efetivo</dt>
          <dd>
            {setores[p.setor] ?? p.setor}
            <small>{p.fonteSetor === "manual" ? "Ajuste manual" : p.fonteSetor === "equipe" ? "Equipe de tarefas" : p.fonteSetor === "cargo" ? "Cargo no HeadCargo" : "Padrão"}</small>
          </dd>
        </div>
        {p.cargo&&<div><dt>Cargo</dt><dd>{p.cargo}</dd></div>}
        <div>
          <dt>Processos</dt>
          <dd>
            {p.soVinculados ? "Somente vinculados" : "Visão ampla"}
            {p.modalidade && <small>{p.modalidade}</small>}
          </dd>
        </div>
      </dl>
      <p><strong>Liberado</strong> {Object.keys(capacidades).filter(c=>p.capacidades[c]).map(c=>capacidades[c]).join(" · ")||"Nenhum recurso da IA"}</p>
    </>}
  </section>;
}

export function PermissoesInteligenciaConta({ atual, admin, adminFixo, ajustes, aoAlterar }: {
  atual?: RetornoPrevia;
  admin: boolean;
  adminFixo: boolean;
  ajustes: AjustesInteligencia;
  aoAlterar: (ajustes: AjustesInteligencia) => void;
}) {
  const titulo = useId();
  const previa = atual?.dados;
  const padrao = new Set(previa?.acoesInteligenciaPadrao);
  const selecionada = (acao: string) => ajustes[acao] ?? padrao.has(acao);
  const origem = admin ? "administrador" : (setores[previa?.setor ?? ""] ?? previa?.setor);

  function marcar(acao: string, marcada: boolean) {
    const proximos = { ...ajustes, [acao]: marcada };
    if (marcada === padrao.has(acao)) delete proximos[acao];
    aoAlterar(proximos);
  }

  return (
    <section className="chat-conta-grupo chat-conta-inteligencia" aria-labelledby={titulo}>
      <div className="chat-conta-inteligencia-topo">
        <div>
          <h3 id={titulo}>Ferramentas da Inteligência</h3>
          {previa && <p>{adminFixo ? "Acesso completo do administrador fixo." :
            `Padrão de ${origem}. Marque as ferramentas que esta conta pode usar.`}</p>}
        </div>
        {!adminFixo && previa && Object.keys(ajustes).length > 0 && (
          <button type="button" className="chat-acao" onClick={() => aoAlterar({})}>Restaurar padrão</button>
        )}
      </div>
      {!previa ? <p role="status">{atual?.erro ? "Não foi possível carregar as ferramentas do setor." : "Carregando ferramentas do setor…"}</p> : <>
        {!previa.capacidades.verInteligencia && <p>{previa.setor === "qualidade"
          ? "A Qualidade usa o chat de procedimentos."
          : "Ative o acesso à Inteligência para liberar as ferramentas selecionadas."}</p>}
        <div className="chat-conta-opcoes">
          {Object.entries(ferramentas).map(([acao, nome]) => {
            const requisito = acao === "relatorio" && !previa.capacidades.fazerRelatorio ? "Requer a permissão de relatórios." :
              acao === "mapa_ais" && !selecionada("mapa") ? "Requer Mapa da carga." : undefined;
            return (
              <label key={acao} className="chat-conta-opcao">
                <input type="checkbox" checked={!requisito && selecionada(acao)} disabled={adminFixo || Boolean(requisito)}
                  onChange={(evento) => marcar(acao, evento.target.checked)} />
                <span>{nome}{requisito && <small>{requisito}</small>}</span>
              </label>
            );
          })}
        </div>
      </>}
    </section>
  );
}
