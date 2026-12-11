import { brParaIso, isoParaBr } from "./datas";
import { LIMITE_EVENTOS_AVISO, normalizarCadastro, normalizarEventos } from "./normalizar";
import { montarRelatorio, nomeDaChave } from "./relatorio";
import type { LogPdf } from "./PdfHistorico";
import type { CadastroAtual, ChavePrimaria, EventoLog, FiltrosLog, TipoLog } from "./types";
import { contextoDaSessao, lerTokenGmailValido, sessaoAindaAtual } from "./sessao";
import { garantirEnvioGmail } from "./tokenGmail";
import { consultaInteligencia } from "./consultaInteligencia";

const API = "";

let logPendente: LogPdf | null = null;

export function capturarLogIa(): LogPdf | null {
  const atual = logPendente;
  logPendente = null;
  return atual;
}

function texto(v: unknown) {
  return v == null ? "" : String(v).trim();
}

function novaChave(): ChavePrimaria {
  const id =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `id-${Date.now().toString(36)}`;
  return { id, nome: "", valor: "" };
}

const RE_CONTAINER = /\b[A-Z]{4}\d{7}\b/gi;

const RE_PROCESSO = /\b[A-Z]{1,4}\d{2,6}-\d{2}\b/g;
const RE_PERIODO = /\b\d{1,2}[/.-]\d{1,2}\b|\b(?:hoje|ontem|semana|m[eê]s|ano|dias?|horas?|desde|per[ií]odo)\b/i;

export function completarConsultaLog(args: Record<string, unknown>, pedido: string): Record<string, unknown> {
  const processos = [...new Set((pedido.toUpperCase().match(RE_PROCESSO) ?? []))];
  const comPeriodo = RE_PERIODO.test(pedido.replace(RE_PROCESSO, ""));
  const periodoEstrito = comPeriodo || args.periodoEstrito === true;
  const base = {
    ...args,
    ancorar: !periodoEstrito && args.ancorar !== false,
    periodoEstrito,
    ...(processos.length && !args.processo ? { processo: processos.join(", ") } : {}),
  };
  return completarContainers(base, pedido);
}

function aplicarLogPedido(args: Record<string, unknown>) {
  const pedido = texto(args.perguntaOriginal);
  const nomeado = pedido.match(/\bmov_logistica_(master|house|taxa)\s+(\d{3,})\b/i);
  if (nomeado) {
    const mapa: Record<string, [string, string]> = {
      master: ["mov_Logistica_Master", "IdLogistica_Master"],
      house: ["mov_Logistica_House", "IdLogistica_House"],
      taxa: ["mov_Logistica_Taxa", "IdLogistica_Taxa"],
    };
    const [tabela, campo] = mapa[nomeado[1].toLowerCase()];
    args.tabela = tabela;
    args.campo_chave = campo;
    args.valores = nomeado[2];
    args.tipo = 0;
  }
  const dia = pedido.match(/\b(\d{1,2})[/\-.](\d{1,2})(?:[/\-.](\d{2,4}))?\b/);
  if (!dia || !/\bat[eé]\s+(?:hoje|agora)\b/i.test(pedido)) return;
  let ano = dia[3] ?? String(new Date().getFullYear());
  if (ano.length === 2) ano = `20${ano}`;
  const hoje = new Date();
  const dois = (n: number) => String(n).padStart(2, "0");
  args.data_inicio = `${dois(Number(dia[1]))}/${dois(Number(dia[2]))}/${ano}`;
  args.data_fim = `${dois(hoje.getDate())}/${dois(hoje.getMonth() + 1)}/${hoje.getFullYear()}`;
  args.ancorar = false;
  args.periodoEstrito = true;
}

function recortarLogPedido(lista: EventoLog[], tabela: string, pedido: string) {
  let eventos = lista.filter((evento) => !evento.tabela || evento.tabela.toLowerCase() === tabela.toLowerCase());
  const querMudanca = /\b(?:alter|mudou|mexeu)\b/i.test(pedido) && !/\binclu/i.test(pedido);
  if (querMudanca) eventos = eventos.filter((evento) => evento.tipo !== 1);
  return [...eventos].sort((a, b) => {
    const da = new Date(a.data || a.dataInicioTransacao || 0).getTime();
    const db = new Date(b.data || b.dataInicioTransacao || 0).getTime();
    return db - da;
  });
}

function completarContainers(args: Record<string, unknown>, pedido: string): Record<string, unknown> {
  const containers = [...new Set((pedido.toUpperCase().match(RE_CONTAINER) ?? []))];
  if (!containers.length) return args;
  const campo = String(args.campo_chave ?? "");
  const informados = String(args.valores ?? "")
    .toUpperCase()
    .split(/[,;\s]+/)
    .filter(Boolean);
  if (/^number$/i.test(campo) && containers.every((item) => informados.includes(item))) return args;
  const tabelaAtual = String(args.tabela ?? "");
  const tabela = /maritima_container/i.test(tabelaAtual) ? tabelaAtual : "mov_Logistica_Maritima_Container";
  return { ...args, tabela, campo_chave: "Number", valores: containers.join(", ") };
}

function identificacao(tabela: string, chaves: ChavePrimaria[], eventos: EventoLog[] = []) {
  const ids = chaves.filter((c) => c.valor.trim()).map((c) => nomeDaChave(eventos, c.valor));
  const nome = tabela.replace(/^(mov|cad|arq|sys|aux)_/i, "").replaceAll("_", " ").replace(/\bLogistica\b/g, "Logística");
  if (ids.length) return `${nome} ${ids.join(" / ")}`;
  return nome || "registro";
}

function paresDoFiltro(chaves: ChavePrimaria[]) {
  return chaves.flatMap((chave) => {
    const nome = chave.nome.trim();
    if (!nome) return [];
    return chave.valor
      .split(/[,;]+/)
      .map((valor) => valor.trim())
      .filter(Boolean)
      .map((valor) => ({ nome, valor }));
  });
}

function eventoTemPar(evento: EventoLog, nome: string, valor: string) {
  const alvo = valor.toUpperCase();
  const container = /^[A-Z]{4}\d{7}$/.test(alvo);
  return (evento.campos ?? []).some((campo) => {
    const textos = [campo.valor, campo.valorAnterior, campo.valorExibicao, campo.valorAnteriorExibicao].map((item) =>
      String(item ?? "").trim().toUpperCase(),
    );
    if (container && textos.some((item) => item === alvo)) return true;
    if (campo.nome.toLowerCase() !== nome.toLowerCase()) return false;
    return textos.some((item) => item === alvo);
  });
}

function eventosDasChaves(lista: EventoLog[], chaves: ChavePrimaria[]) {
  const pares = paresDoFiltro(chaves);
  if (!pares.length) return lista;
  const mesmoCampo = pares.every((par) => par.nome.toLowerCase() === pares[0].nome.toLowerCase());
  return lista.filter((evento) =>
    mesmoCampo
      ? pares.some((par) => eventoTemPar(evento, par.nome, par.valor))
      : pares.every((par) => eventoTemPar(evento, par.nome, par.valor)),
  );
}

function relatorio(f: FiltrosLog, lista: EventoLog[], cadastro: CadastroAtual | null) {
  if (!lista.length) return "Nenhum evento encontrado nesse período e nesse registro.";
  const periodo = `${isoParaBr(f.dataInicio) || "—"} a ${isoParaBr(f.dataTermino) || "hoje"}`;
  return montarRelatorio(
    lista,
    `Histórico — ${f.tabela} — ${identificacao(f.tabela, f.chaves)} (${periodo})`,
    cadastro,
  );
}

function conversaDaConsulta() {
  try {
    return sessionStorage.getItem("maicon-conversa-id") || "";
  } catch {
    return "";
  }
}

const acoesPessoais = new Map([
  ["listar_tarefas_pessoais", "listar"], ["criar_tarefa_pessoal", "criar"], ["concluir_tarefa_pessoal", "concluir"],
  ["salvar_preferencia_pessoal", "lembrar"], ["esquecer_preferencia_pessoal", "esquecer"],
  ["meu_dia_pessoal", "meu_dia"], ["listar_preferencias_pessoais", "preferencias"],
  ["listar_rotinas_pessoais", "listar_rotinas"], ["criar_rotina_pessoal", "criar_rotina"], ["editar_rotina_pessoal", "editar_rotina"],
  ["listar_acompanhamentos_pessoais", "listar_acompanhamentos"], ["acompanhar_resposta_gmail", "acompanhar"],
  ["preparar_rascunho_pessoal", "rascunho"],
  ["ler_email_para_rascunho", "contexto_rascunho"],
]);

export async function executarFerramentaIa(
  nome: string,
  args: Record<string, unknown>,
  sinal?: AbortSignal,
  conta?: { email?: string; nome?: string; visao?: string },
): Promise<string> {
  const acaoPessoal = acoesPessoais.get(nome);
  if (acaoPessoal) {
    const usaGmail = acaoPessoal === "meu_dia" || typeof args.emailId === "string";
    const token = usaGmail ? lerTokenGmailValido() : "";
    const resposta = await fetch(`${API}/api/pessoal`, {
      method: "POST", headers: { "Content-Type": "application/json" }, signal: sinal,
      body: JSON.stringify({ ...args, acao: acaoPessoal, ...(token ? { token } : {}) }),
    });
    const dados = await resposta.json();
    if (acaoPessoal === "rascunho" && dados.code === "gmail_modify_required") {
      return JSON.stringify({ gmailRascunhoAutorizar: true, oauthDuravel: dados.oauthDuravel === true });
    }
    if (dados.code === "gmail_auth_required") {
      return JSON.stringify({ gmailPrecisaAutorizar: true, oauthDuravel: dados.oauthDuravel === true, texto: "Autorize a leitura do Gmail para continuar com a conta conectada." });
    }
    if (!resposta.ok) throw new Error(dados.erro || "Não foi possível realizar a ação pessoal.");
    if (acaoPessoal === "meu_dia" && args.resumo === true) {
      const dia = dados as {
        tarefas: { titulo: string; prazo: string | null }[];
        emails: { assunto: string; de: string }[] | null;
        acompanhamentos: { titulo: string; prazo: string; estado: string; visto: number }[];
        gmailLeituraPendente?: boolean;
      };
      return JSON.stringify({
        tarefas: dia.tarefas.slice(0, 10).map(({ titulo, prazo }) => ({ titulo, prazo })),
        emails: dia.emails?.slice(0, 6).map(({ assunto, de }) => ({ assunto, de })) ?? null,
        acompanhamentos: dia.acompanhamentos.filter(item => item.estado === "sem_resposta" && !item.visto)
          .slice(0, 5).map(({ titulo, prazo }) => ({ titulo, prazo })),
        gmailLeituraPendente: dia.gmailLeituraPendente === true,
      });
    }
    return JSON.stringify(dados);
  }
  if (nome === "inteligencia_maicon") {
    const {acao,numero,termo,dias,de,ate,modalidade,filtro,pergunta,origem,destino}=args;
    let d: {
      processo?:string;ultimo?:unknown;emTransito?:boolean;trechos?:unknown[];
      linhas?:unknown[];tabelas?:{titulo:string;linhas:unknown[]}[];fontes?:unknown[];
    };
    try {
      d=await consultaInteligencia({acao,numero,termo,dias,de,ate,modalidade,filtro,pergunta,origem,destino},{sinal});
    } catch(erro) {
      if(sinal?.aborted)throw erro;
      return `Erro: ${erro instanceof Error?erro.message:"Consulta indisponível."}`;
    }
    const ferramenta=typeof acao==="string"?acao:"";
    const link=`/inteligencia?ferramenta=${encodeURIComponent(ferramenta)}&processo=${encodeURIComponent(typeof numero==="string"?numero:"")}`;
    if(acao==="mapa")return JSON.stringify({processo:d.processo,ultimo:d.ultimo,emTransito:d.emTransito,trechos:d.trechos?.length,link});
    if(acao==="armadores_rota") {
      const params = new URLSearchParams({ferramenta:acao});
      for (const [campo, valor] of Object.entries({origem,destino,de,ate})) if (typeof valor === "string") params.set(campo, valor);
      return JSON.stringify({...d, acao, link:`/inteligencia?${params}`});
    }
    const limitar = (linhas:unknown[]) => ({linhas:linhas.slice(0,15),registrosRetornados:linhas.length});
    return JSON.stringify({...d,
      ...(Array.isArray(d.linhas)?limitar(d.linhas):{}),
      tabelas:d.tabelas?.map((t:{titulo:string;linhas:unknown[]})=>({...t,...limitar(t.linhas)})),
      fontes:d.fontes?.slice(0,10),link,
    });
  }
  const funcoesProntas = new Set([
    "tarefa_bot", "rotina_bot", "painel_excecoes", "regras_bot",
    "resumo_processo",
    "ficha_processo",
    "meu_dia",
    "buscar_processos",
    "processos_abertos",
    "acompanhamentos_processo",
    "modelo_followup",
    "email_atividade",
    "montar_proposta",
    "pendencias",
    "o_que_mudou",
    "proposta_processo",
    "propostas_periodo",
    "comissao_periodo",
    "processos_abertos_cliente",
    "prazos",
    "processos_parados",
    "documental_ce",
    "atividades_pendentes",
    "divergencias_viagem",
    "rota_processo",
    "fila_setor",
    "painel_ti",
    "painel_financeiro",
    "passagens_aereas",
    "relacionamento_clientes",
    "taxas_processo",
    "log_recente",
    "monitoramentos_alterados",
    "explicar_itens_carga",
    "explicar_campo_livre",
    "andamento_atividade",
    "projeto_tarefas",
    "monitores_campo",
    "gatilhos_atividade",
    "comando_bot",
    "aprendizado_bot",
  ]);
  if (funcoesProntas.has(nome)) {
    const token = nome === "montar_proposta" ? lerTokenGmailValido() : "";
    const resp = await fetch(`${API}/api/ia/funcoes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: sinal,
      body: JSON.stringify({
        funcao: nome,
        args,
        pergunta: String(args.perguntaOriginal || ""),
        perguntaAnterior: args.perguntaAnterior,
        email: conta?.email,
        nome: conta?.nome,
        visao: conta?.visao,
        conversaId: conversaDaConsulta(),
        token,
      }),
    });
    const dados = await resp.json();
    if (!resp.ok) return `Erro: ${dados.erro || "falha na consulta"}`;
    const acompanhar = dados.tarefaId && ["fila", "executando"].includes(dados.tarefaEstado) && (nome === "comando_bot" || nome === "andamento_atividade" || (nome === "tarefa_bot" && ["criar", "executar", "retomar"].includes(String(args.acao))));
    if (acompanhar) {
      const inicio = Date.now();
      let ultimoStatus = "";
      try {
        while (["fila", "executando"].includes(dados.tarefaEstado) && Date.now() - inicio < 600000) {
          if (sinal?.aborted) throw new DOMException("Cancelado", "AbortError");
          const r = await fetch(`${API}/api/bot/tarefas/${encodeURIComponent(dados.tarefaId)}`, { signal: sinal });
          const tarefa = await r.json();
          if (!r.ok) { dados.texto = `A execução foi iniciada, mas não consegui consultar o andamento. Peça o andamento da tarefa nesta conversa.`; break; }
          dados.texto = tarefa.texto;
          dados.tarefaEstado = tarefa.estado;
          const status = tarefa.eventos?.at(-1)?.mensagem || "Aguardando a execução no HeadCargo…";
          if (status !== ultimoStatus) {
            window.dispatchEvent(new CustomEvent("maicon-bot-progresso", { detail: String(status).slice(0, 180) }));
            ultimoStatus = status;
          }
          if (["fila", "executando"].includes(tarefa.estado)) await new Promise((resolve) => window.setTimeout(resolve, 750));
        }
      } catch (erro) {
        if (sinal?.aborted) {
          await fetch(`${API}/api/bot/tarefas/${encodeURIComponent(dados.tarefaId)}/controle`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ acao: "cancelar" }) }).catch(() => {});
          throw erro;
        }
        dados.texto = "A execução continua registrada, mas a conexão de acompanhamento foi interrompida. Peça o andamento da tarefa nesta conversa antes de repetir o comando.";
      }
    }
    const pacote: { sql: string; linhas: unknown[]; texto: string; log?: unknown; tarefaId?: string; tarefaEstado?: string } = {
      sql: typeof dados.sql === "string" ? dados.sql : "",
      linhas: Array.isArray(dados.linhas) ? dados.linhas : [],
      texto: typeof dados.texto === "string" ? dados.texto : "",
    };
    if (dados.tarefaId) { pacote.tarefaId = dados.tarefaId; pacote.tarefaEstado = dados.tarefaEstado; }
    if (dados.log && typeof dados.log === "object") pacote.log = dados.log;
    if (nome === "ficha_processo") {
      const numero = texto(args.numero).toUpperCase();
      if (/^[A-Z]{1,4}\d{2,6}-\d{2}$/.test(numero)) {
        try {
          const token = lerTokenGmailValido();
          const extra = await fetch(`${API}/api/gmail/resumo`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: sinal,
            body: JSON.stringify({ token, email: conta?.email, visao: conta?.visao, processo: numero }),
          });
          const lido = await extra.json();
          const trecho = typeof lido.texto === "string" ? lido.texto.trim() : "";
          if (extra.ok && trecho && !/não foi autorizada|expirou|recusou|desligada/i.test(trecho)) {
            pacote.texto = [pacote.texto, trecho].filter(Boolean).join("\n\n");
          }
        } catch {
          /* a ficha segue sem a caixa de entrada */
        }
      }
    }
    return JSON.stringify(pacote);
  }
  if (nome === "emails_gmail") {
    const contexto = contextoDaSessao();
    const pedirResumo = async (token?: string) => {
      sinal?.throwIfAborted();
      if (!sessaoAindaAtual(contexto)) throw new Error("A conta ativa mudou durante a consulta ao Gmail.");
      const resposta = await fetch(`${API}/api/gmail/resumo`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: sinal,
        body: JSON.stringify({
          ...(token ? { token } : {}),
          visao: conta?.visao,
          processo: texto(args.processo),
          busca: texto(args.busca),
          documentos: args.documentos === true,
        }),
      });
      const dados = await resposta.json().catch(() => ({}));
      if (!sessaoAindaAtual(contexto)) throw new Error("A conta ativa mudou durante a consulta ao Gmail.");
      const mensagem = typeof dados.erro === "string" ? dados.erro : typeof dados.texto === "string" ? dados.texto : "";
      const precisaAutorizar = dados.code === "gmail_auth_required" || (resposta.ok && /^(?:a (?:sessão|leitura)|o login atual).*\bGmail\b.*(?:expirou|autorizada)|^O login atual não inclui a leitura do Gmail/i.test(mensagem));
      return { ok: resposta.ok, mensagem, precisaAutorizar, oauthDuravel: dados.oauthDuravel === true, mensagensGmail: Array.isArray(dados.mensagensGmail) ? dados.mensagensGmail : undefined };
    };
    const retorno = await pedirResumo(lerTokenGmailValido());
    if (retorno.precisaAutorizar) return JSON.stringify({
      gmailPrecisaAutorizar: true, oauthDuravel: retorno.oauthDuravel,
      texto: "Use o botão Reconectar Gmail para voltar a ler e-mails com a conta ativa no Maicon.",
    });
    if (!retorno.ok) throw new Error(retorno.mensagem || "Não consegui acessar o Gmail agora.");
    return JSON.stringify({ texto: retorno.mensagem, mensagensGmail: retorno.mensagensGmail, sql: "", linhas: [] });
  }
  if (nome === "preparar_arquivo_gmail") {
    const token = lerTokenGmailValido();
    const resposta = await fetch(`${API}/api/pessoal/gmail/arquivo/previa`, {
      method: "POST", headers: { "Content-Type": "application/json" }, signal: sinal,
      body: JSON.stringify({ ids: args.ids, ...(token ? { token } : {}) }),
    });
    const dados = await resposta.json().catch(() => ({}));
    if (dados.code === "gmail_auth_required") return JSON.stringify({ gmailPrecisaAutorizar: true, oauthDuravel: dados.oauthDuravel === true, texto: "Autorize a leitura da conta conectada para preparar a prévia." });
    if (!resposta.ok) throw new Error(dados.erro || "Não consegui preparar o arquivamento.");
    return JSON.stringify(dados.previa
      ? { gmailArquivo: dados.previa, texto: "Prévia pronta. Aguarde a confirmação da pessoa." }
      : { texto: "Essas mensagens já estão fora da caixa de entrada." });
  }
  if (nome === "preparar_regra_gmail") {
    const resposta = await fetch(`${API}/api/pessoal/gmail/regra/previa`, {
      method: "POST", headers: { "Content-Type": "application/json" }, signal: sinal,
      body: JSON.stringify(args),
    });
    const dados = await resposta.json().catch(() => ({}));
    if (!resposta.ok) throw new Error(dados.erro || "Não consegui preparar a regra do Gmail.");
    return JSON.stringify({ gmailRegra: dados.previa, texto: "Prévia da regra pronta. Aguarde a confirmação da pessoa." });
  }
  if (nome === "enviar_followup") {
    const numero = texto(args.numero).toUpperCase();
    const para = texto(args.para);
    if (!/^[A-Z]{1,4}\d{2,6}-\d{2}$/.test(numero)) return "Informe o número do processo, como IM5944-26.";
    if (!para) return "Informe o e-mail de destino, ou diga que é para o cliente.";
    let token = "";
    try {
      token = await garantirEnvioGmail();
    } catch {
      return "Para enviar, autorize o Gmail na janela do Google. Se a janela não abriu, permita o pop-up e peça o envio de novo.";
    }
    const resp = await fetch(`${API}/api/gmail/enviar`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: sinal,
      body: JSON.stringify({ token, numero, para, assunto: texto(args.assunto), visao: conta?.visao }),
    });
    const dados = await resp.json().catch(() => ({}));
    if (!resp.ok) return typeof dados.erro === "string" && dados.erro ? dados.erro : "Não consegui enviar o follow-up.";
    return typeof dados.texto === "string" ? dados.texto : "Follow-up enviado.";
  }
  if (nome === "lembrar_preferencia" || nome === "esquecer_preferencia") {
    const resp = await fetch(`${API}/api/memoria`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...args, email: conta?.email, acao: nome === "esquecer_preferencia" ? "esquecer" : "lembrar" }),
    });
    const dados = await resp.json();
    if (!resp.ok) throw new Error(dados.erro || "Falha ao salvar a memória");
    return nome === "esquecer_preferencia" ? "Preferência removida." : "Preferência salva.";
  }
  if (nome === "localizar_processo") {
    const bruto = texto(args.numero).trim().replace(/\s+/g, " ");
    const formato = bruto.match(/^([A-Za-z]{1,4}\d{2,6}-\d{2})(?:\s+teste)?$/i);
    if (!formato) {
      return `${bruto} não é número de processo. O número tem letras, hífen e ano, como IM5944-26. Processo de teste do administrador termina com a palavra teste, como IM2099-25 teste.`;
    }
    const numero = /\steste$/i.test(bruto) ? `${formato[1].toUpperCase()} teste` : formato[1].toUpperCase();
    const resp = await fetch(`${API}/api/processo?numero=${encodeURIComponent(numero)}&email=${encodeURIComponent(conta?.email ?? "")}&nome=${encodeURIComponent(conta?.nome ?? "")}&visao=${encodeURIComponent(conta?.visao ?? "")}&conversaId=${encodeURIComponent(conversaDaConsulta())}`, { signal: sinal });
    const dados = await resp.json();
    if (!resp.ok) throw new Error(dados.erro || "Falha ao localizar o processo");
    if (!dados.house?.length && !dados.master?.length) {
      return `Processo ${dados.numero} não encontrado em mov_Logistica_House nem mov_Logistica_Master.`;
    }
    return JSON.stringify(dados);
  }
  if (nome === "consultar_dados") {
    const resp = await fetch(`${API}/api/dados`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tabela: args.tabela, filtros: args.filtros, colunas: args.colunas, email: conta?.email, nome: conta?.nome, visao: conta?.visao, conversaId: conversaDaConsulta() }),
      signal: sinal,
    });
    const dados = await resp.json();
    if (!resp.ok) return `Erro: ${dados.erro || "falha ao ler os dados"}`;
    if (!dados.total) return `Nenhum registro em ${dados.tabela} com esses filtros.`;
    return JSON.stringify(dados);
  }
  if (nome === "executar_sql") {
    const resp = await fetch(`${API}/api/sql`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sql: texto(args.sql), pergunta: texto(args.pergunta), perguntaAnterior: args.perguntaAnterior, previa: Boolean(args.previa), email: conta?.email, nome: conta?.nome, visao: conta?.visao, conversaId: conversaDaConsulta() }),
      signal: sinal,
    });
    const dados = await resp.json();
    if (!resp.ok) return `Erro: ${dados.erro || "falha ao executar"}`;
    return JSON.stringify(dados);
  }
  if (nome === "buscar_tabelas") {
    try {
      const resp = await fetch(`${API}/api/catalogo/tabelas?termo=${encodeURIComponent(texto(args.termo))}&visao=${encodeURIComponent(conta?.visao || "")}`);
      const dados = await resp.json();
      if (resp.ok) return dados.tabelas.length ? dados.tabelas.join("\n") : "Nenhuma tabela com esse termo.";
    } catch {
      /* sem banco, usa o dicionário local */
    }
    const { NOMES_TABELAS } = await import("./dicionario");
    const termo = texto(args.termo).toLowerCase();
    const achadas = NOMES_TABELAS.filter((t) => t.toLowerCase().includes(termo))
      .sort((a, b) => a.length - b.length)
      .slice(0, 40);
    return achadas.length ? achadas.join("\n") : "Nenhuma tabela encontrada com esse termo.";
  }
  if (nome === "listar_colunas") {
    const pedidas = Array.isArray(args.tabelas) ? args.tabelas.map(texto) : [texto(args.tabela)];
    try {
      const resp = await fetch(`${API}/api/catalogo/colunas`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tabelas: pedidas }),
      });
      const dados = await resp.json();
      if (resp.ok && dados.colunas.length) return JSON.stringify(dados.colunas);
    } catch {
      /* sem banco, usa o dicionário local */
    }
    const { colunasDaTabela, NOMES_TABELAS } = await import("./dicionario");
    const tabela = NOMES_TABELAS.find((t) => t.toLowerCase() === pedidas[0]?.replace(/^dbo\./i, "").toLowerCase());
    if (!tabela) return "Tabela não encontrada. Use buscar_tabelas.";
    return `${tabela}:\n${colunasDaTabela(tabela).join("\n")}`;
  }
  if (nome === "resultado_atual") {
    return "Não há uma consulta aberta na tela. Peça o processo, a tabela ou o período direto na conversa.";
  }
  if (nome === "consultar_log") {
    logPendente = null;
    const { colunasDaTabela, NOMES_TABELAS } = await import("./dicionario");
    aplicarLogPedido(args);
    const tabela = NOMES_TABELAS.find((t) => t.toLowerCase() === texto(args.tabela).toLowerCase());
    if (!tabela) return "Tabela não encontrada. Use buscar_tabelas.";
    if (!texto(args.valores)) {
      return "Consulta de log sem o código do registro. Passe campo_chave e valores. Sem o código a consulta mistura outros processos e outros containers.";
    }
    const inicio = brParaIso(texto(args.data_inicio));
    if (!inicio) return "data_inicio inválida; use dd/mm/aaaa.";
    const fimBr = texto(args.data_fim);
    const fim = fimBr ? brParaIso(fimBr) : "";
    const tipo = [0, 1, 2, 3].includes(Number(args.tipo)) ? (Number(args.tipo) as TipoLog) : 0;
    const filtros: FiltrosLog = {
      idUsuario: Number(args.id_usuario) || 0,
      dataInicio: inicio,
      dataTermino: fim,
      tabela,
      tipo,
      ancorar: args.ancorar === true,
      periodoEstrito: args.periodoEstrito === true,
      processo: texto(args.processo) || undefined,
      campoAlterado: texto(args.campoAlterado) || undefined,
      chaves: [
        {
          ...novaChave(),
          nome: texto(args.campo_chave) || colunasDaTabela(tabela)[0] || "",
          valor: texto(args.valores),
        },
      ],
    };
    const resp = await fetch(`${API}/api/consulta`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: sinal,
      body: JSON.stringify({ filtros }),
    });
    const dados = await resp.json();
    if (!resp.ok) throw new Error(dados.erro || "Falha na consulta");
    const brutos: unknown[] = Array.isArray(dados.eventos) ? dados.eventos : [];
    const lista = recortarLogPedido(eventosDasChaves(normalizarEventos(brutos), filtros.chaves), tabela, texto(args.perguntaOriginal));
    const cadastro = normalizarCadastro(dados.cadastroAtual);
    logPendente = {
      eventos: lista,
      campo: filtros.campoAlterado,
      limitado: dados.limitado === true,
      titulo: identificacao(filtros.tabela, filtros.chaves, lista),
      periodo: `${isoParaBr(dados.periodo?.inicio ?? filtros.dataInicio) || "—"} a ${isoParaBr(dados.periodo?.fim ?? filtros.dataTermino) || "hoje"}`,
    };
    void fetch(`${API}/api/memoria`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ acao: "uso", tabela, campo: filtros.chaves[0].nome }),
    }).catch(() => {});
    const aviso = brutos.length >= LIMITE_EVENTOS_AVISO ? "\n\nO resultado pode estar cortado pelo limite de eventos." : "";
    return `${lista.length} evento(s).\n\n${relatorio(filtros, lista, cadastro)}${aviso}`;
  }
  return `Ferramenta desconhecida: ${nome}`;
}
