import { mountCentralSettingsApi, startAppSettingsBridge } from './centralSettings.js';
import { appSessions, startAppSessionBridge } from './centralSessions.js';
import { pedidoConferenciaFaturamento, textoConferencia } from "./porte/conferenciaFaturamento.js";
import { pedidoOperacional, textoOperacional } from "../shared/pedidosOperacionais.js";
import { agenteDaConversa, agenteDoPedido, pedidoPendenciasFinanceiras } from "../shared/agentesIa.js";
import { linkDosRascunhos } from "../shared/gmailLinks.js";
import { catalogoDosAgentes, contagemDosAgentes, etapasRecentesDosAgentes, registrarEtapaAgente } from "./agentesIa.js";
import { iniciarMonitorCatalogo, resumoCatalogo } from "./monitorCatalogo.js";
import { consultarProcedimentos } from "./procedimentos.js";
import { emailsAdmin } from "./env.js";
import { MODELO_OPENAI } from "./openai.js";
import { filaDeChaves } from "./filaIa.js";
import { listarSqlite, lerLinhaSqlite, lerTabelaSqlite } from "./sqliteVisao.js";
import { adotarTokenGoogle, apagarSessao, completarFotos, contaDoToken, puxarFotoDaConta, tokenGoogleDaSessao } from "./identidade.js";
import express from "express";
import { createHash, randomUUID } from "node:crypto";
import {destinoSqlHeadcargo,destinoSqlPrincipal,ambienteHeadcargo} from './ambienteHeadcargo.js';
import { criarPoolSql } from "./poolsSql.js";
import { consultarPricing } from "./porte/comercial.js";
import { instalarPonte, tratarErroCorpoPonte } from "./ponte/rotas.js";
import { FalhaPonte } from "./ponte/sessoes.js";
import { usuarioPonteDaConta } from "./ponte/identidade.js";
import { listarAtrasosDaCarteira, listarCarteiraAberta, listarProcessosWeb, panoramaDosProcessos, processoAutorizado } from "./porte/processo.js";
import { perguntaAtrasosDaCarteira, perguntaMeusProcessosAbertos } from "../shared/pedidoProcessosAbertos.js";
import { amostraModeloImpressao, camposNovosInvalidos, consultarModelosImpressao, htmlParaIa, lerSugestaoImpressao, selecionarLayoutCatalogo, testarSelectDeImpressao } from "./porte/modelosImpressao.js";
import { consultarCatalogoImpressao } from "./porte/catalogoImpressao.js";
import { chaveLayoutImpressao } from "./porte/modeloNativoImpressao.js";
import { layoutsImpressao } from "./porte/layoutsImpressao.js";
import {arquivosProcesso} from './porte/arquivos.js';
import { consultarInteligencia } from "./porte/inteligenciaProcesso.js";
import os from "os";
import sql from "mssql";
import { nomeProprio } from "./itensCarga.js";
import { montarSelect, montarXpaths, tabelasDaLinha } from "./query.js";
import { enriquecerNomes, nomearSql } from "./nomes.js";
import { compararComCadastro } from "./atual.js";
import { conversar, conversarPessoal, respostaSemModelo, sugerirLayoutIa } from "./ia.js";
import { atualizarRotinasPessoais, avisosPessoais, criarAcompanhamento, executarAcaoPessoal, lembretesPessoaisVencidos, meuDiaPessoal, tarefasNoMind } from "./pessoal.js";
import { criarRascunhoPessoal, lerEmailParaRascunho, mensagemPessoalGmail, prepararAcompanhamentoGmail, referenciaGmail } from "./pessoalGmail.js";
import { consultouNoTurno } from "./turnoConversa.js";
import { consultaDeAtividade, pedidoOrientacaoAtividades } from "./intencaoAtividade.js";
import { orientarAtividadesDaCarteira } from "./requisitosAtividade.js";
import { calendarioAtual, sqlDoPeriodo, sqlParaExecutar, sqlSemExcecao } from "./datasPedido.js";
import { numeroCitado } from "./headcargoDesktop.js";
import { operacoesBot, classificarResultado, textoTarefa } from "./operacoesBot.js";
import { instalarRotasBot } from "./rotasBot.js";
import { verificarPreenchimento } from "./inteligenciaOperacional.js";
import { executarNoDesktop } from "./filaDesktop.js";
import { textoCalculos } from "./calculos.js";
import { baixarAnexoGmail, novosDaCaixa, resumirGmail } from "./gmail.js";
import { confirmarArquivoGmail, prepararArquivoGmail } from "./gmailArquivo.js";
import { confirmarRegraGmail, prepararRegraGmail } from "./gmailRegras.js";
import { acessoGmailDuravel, apagarVinculoGmail, conectarGmailDuravel, entrarComGmailDuravel, gmailDuravelConfigurado } from "./gmailAutorizacao.js";
import { enviarFollowupGmail, enviarHtmlGmail } from "./emailFollowup.js";
import { pedidoPassagemDaConversa, pesquisarPassagens, respostaPassagemIncompleta } from "./passagens.js";
import { pedeHistorico, pedidoFichaCliente, pedidoRelacionamento, responderPorRegra } from "./regras.js";
import { executarFuncao, executarComandoBot, emailsDoProcesso, chaveConsulta, consultaEmCache, consultaFresca, guardarConsulta, perguntaMeuDia } from "./funcoes.js";
import { pedidoProjetoDaConversa } from "./projetoPedido.js";
import { favoritosDaCarteira, mudancasDosAcompanhados, painelDoUsuario, resumoInicial } from "./inicio.js";
import { consultarAvisosAcompanhamentos } from "./avisosAcompanhamentos.js";
import { apagarConta, fotoDaConta, fotoPadrao, listarContas, permissaoDe, registrarConta, registrarPrimeiroTour, salvarConta } from "./acesso.js";
import { atividadeComAcao, BOT_ATIVIDADES, limitarProcessos, PROCESSOS_CHAT, SETORES_PROCESSOS } from "./acessoProcessos.js";
import { acoesDaInteligencia, acoesPadraoDaInteligencia } from "./acessoInteligencia.js";
import { acessoEfetivoIa,capacidadesNoEscopo,permissaoDaFerramenta,permissaoDaRotaIa,podeEditarModelosPdf,podeVerCerebroIa,rotaForaDoChatDaQualidade } from "./niveisIa.js";
import { perfilDaConta } from "./setor.js";
import { filtrarLinhas, motivoBloqueio, recorteDaVisao } from "./recorte.js";
import { editar, esquecer, lembrar, lerMemoria, registrarUso } from "./memoria.js";
import {
  apagarGlossario,
  guardarReceitaServidor,
  inventarioAprendizado,
  editarUsuario,
  limparCacheAprendizado,
  esquecerUsuario,
  lembrarUsuario,
  listarGlossario,
  listarPreferencias,
  ordenarTabelas,
  pedidoCorrigidoDaConversa,
  placarAvaliacoes,
  salvarFavorito,
  camposLogDosFavoritos,
  salvarCamposLog,
  apagarFavorito,
  listarFavoritos,
  registrarAvaliacao,
  revisarAvaliacoes,
  observarConversa,
  receitaServidor,
  registrarCorrecao,
  registrarFalha,
  registrarUsoVisao,
  revisarFalhas,
  salvarGlossario,
} from "./aprendizado.js";
import { salvarConsulta } from "./consultas.js";
import {
  apagarChave,
  apagarConversa,
  apagarConversas,
  criarChave,
  criarConversa,
  lerConversa,
  lerConversaAlheia,
  listarChaves,
  listarConversas,
  caminhosRecentes,
  consultasRecentes,
  contarConversas,
  registrarConsultaFeita,
  registrarConsumo,
  resumoConsumo,
  salvarConversa,
} from "./conversas.js";
import { saldoIa } from "./saldoIa.js";

const app = express();

function origemPermitida(origem) {
  if (!origem) return "";
  let url;
  try {
    url = new URL(origem);
  } catch {
    return "";
  }
  const host = url.hostname;
  if (host === "localhost" || host === "127.0.0.1" || host === "maicon.conlinebr.com.br") return origem;
  if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host)) return origem;
  if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(host)) return origem;
  if (/^172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}$/.test(host)) return origem;
  return "";
}

app.use((req, res, next) => {
  const permitida = origemPermitida(req.headers.origin);
  if (permitida) {
    res.setHeader("Access-Control-Allow-Origin", permitida);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Google-Token, X-Maicon-Conta, X-Requested-With");
  res.setHeader("Access-Control-Expose-Headers", "X-Sessao");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
  if (req.method === "OPTIONS") {
    res.sendStatus(permitida ? 204 : 403);
    return;
  }
  next();
});
app.use(express.json({ limit: "4mb" }));
app.use(tratarErroCorpoPonte);
app.get("/api/ia/saude", (_req, res) => {
  const provedor = filaDeChaves([])[0]?.provedor;
  res.json({
    ok: true,
    commit: process.env.MAICON_GIT_SHA || "",
    recursos: { tarefasBot: true, requisitosAtividade: true, consultasMind: true },
    provedores: { openai: provedor === "openai" },
    modelo: provedor === "openai" ? MODELO_OPENAI : null,
  });
});

instalarPonte(app, {
  autorizarProcesso:async(conta,numero)=>{
    const pool=await conectarHeadcargo();
    try {
      const escopo=await contextoDosProcessos(pool,conta);
      if (escopo.soVinculados) await processoAutorizado(pool,numero,escopo);
    } finally {await pool.close().catch(()=>{});}
  },
  autenticar: async req => {
    const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "").trim();
    const conta = await contaDaRequisicao(req,token);
    if (permissaoDe(conta.email).removida) throw new FalhaPonte("Seu acesso ao Maicon foi removido.", 403);
    return conta;
  },
  identificar: async conta => {
    const pool = await conectarHeadcargo();
    try { return {...await usuarioPonteDaConta(pool, conta),ambiente:ambienteHeadcargo().homologacao?'homologacao':'producao'}; }
    finally { await pool.close().catch(() => {}); }
  },
});

mountCentralSettingsApi(app);
app.post('/api/central/settings/preview', async (req, res) => {
  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
  if (!process.env.MAICON_AGENT_TOKEN || token !== process.env.MAICON_AGENT_TOKEN) return res.status(401).json({ error: 'Token da central inválido' });
  const email = emailDaConta(req.body?.email);
  const conta = listarContas().find((item) => item.email === email);
  if (!conta) return res.status(404).json({ error: 'Conta não encontrada' });
  const campos = ['papel','nivelIa','setorManual','modalidadeManual','escopoProcessos','verChat','verPessoal','verInteligencia','verPendencias','verLog','verMemoria','verConsulta','fazerLog','fazerMemoria','fazerSql','fazerRelatorio','fazerExcel','ajustesInteligencia'];
  const ajustes = Object.fromEntries(campos.filter((campo) => Object.hasOwn(req.body?.values ?? {}, campo)).map((campo) => [campo, req.body.values[campo]]));
  const acesso = acessoEfetivoIa(conta.adminFixo ? conta : { ...conta, ...ajustes });
  let perfil = { encontrado: false, setor: 'geral', equipes: [], equipesDisponiveis: false };
  try { perfil = await perfilDaConta(await conectar(), email, conta.nome); } catch { /* a prévia segue sem o cadastro */ }
  const setor = acesso.papel === 'admin' ? perfil.setor : setorEfetivo(acesso, perfil.setor, '');
  const setorDaRegra = SETORES_PROCESSOS.includes(acesso.setorManual) || perfil.encontrado ? setor : '';
  const soVinculados = limitarProcessos(acesso, setorDaRegra);
  const permitidas = capacidadesNoEscopo(acesso, soVinculados, setor);
  res.set('Cache-Control', 'no-store').json({
    cargo: perfil.cargo ?? '', equipes: perfil.equipes ?? [], equipesDisponiveis: perfil.equipesDisponiveis === true,
    encontrado: perfil.encontrado, conflitoEquipes: Boolean(perfil.conflitoEquipes),
    fonteSetor: SETORES_PROCESSOS.includes(acesso.setorManual) ? 'manual' : perfil.fonteSetor ?? 'padrao',
    setor, modalidade: modalidadeEfetiva(acesso, perfil, setor), soVinculados,
    acoesInteligenciaPadrao: acoesPadraoDaInteligencia(acesso, setor),
    capacidades: Object.fromEntries(['verChat','verPessoal','verInteligencia','verPendencias','verLog','verMemoria','verConsulta','fazerLog','fazerMemoria','fazerSql','fazerRelatorio','fazerExcel'].map((campo) => [campo, Boolean(permitidas[campo])])),
  });
});
app.get("/api/login/google", (_req, res) => res.set("Cache-Control", "no-store").json({ oauthDuravel: gmailDuravelConfigurado() }));

function origemDaAutorizacaoGmail(req) {
  const origem = String(req.get("Origin") || "");
  return origemPermitida(origem) && new URL(origem).origin === origem && req.get("X-Requested-With") === "XmlHttpRequest" ? origem : "";
}

app.post("/api/login/google", async (req, res) => {
  res.set("Cache-Control", "no-store");
  const origem = origemDaAutorizacaoGmail(req);
  if (!origem) return res.status(403).json({ erro: "Entre com Google pela janela do Maicon." });
  try {
    res.json(await entrarComGmailDuravel(req.body?.codigo, origem));
  } catch (erro) {
    res.status(erro.status || 400).json({ erro: mensagemErro(erro) });
  }
});

app.use("/api", async (req, res, next) => {
  const header = String(req.headers.authorization ?? "");
  const token = /^Bearer\s+\S+/i.test(header) ? header.replace(/^Bearer\s+/i, "").trim() : "";
  try {
    req.conta = await contaDaRequisicao(req,token);
    if (req.conta.entregarSessao) res.setHeader("X-Sessao", req.conta.entregarSessao);
    next();
  } catch (erro) {
    if (["session_invalid", "session_account_mismatch", "session_revoked", "session_ended"].includes(erro?.code)) {
      return res.status(401).json({ erro: erro.message, code: erro.code });
    }
    res.status(503).json({ erro: "A verificação da sessão está temporariamente indisponível.", code: "session_unavailable" });
  }
});

app.use("/api", async (req,res,next)=>{
  const caminho=req.path.toLowerCase().replace(/\/+$/,"");
  const acesso=permissaoDe(req.conta.email);
  if (!permissaoDaRotaIa(acesso,caminho,req.method,req.body?.acao)) {
    return res.status(403).json({erro:"Seu nível de acesso não permite este recurso da IA.",removida:acesso.removida});
  }
  const chatPessoal = caminho === "/chat" && Array.isArray(req.body?.mensagens) && agenteDaConversa(req.body.mensagens) === "pessoal";
  if (acesso.papel !== "admin" && (rotaForaDoChatDaQualidade(caminho) || chatPessoal)) {
    const manual = SETORES_PROCESSOS.includes(acesso.setorManual);
    const setor = manual ? acesso.setorManual
      : (await conectar().then(pool => perfilDaConta(pool, req.conta.email, req.conta.nome)).catch(() => null))?.setor;
    if (setor === "qualidade") return res.status(403).json({ erro: "A área de Qualidade está disponível pelo chat." });
  }
  next();
});

function contaDaRequisicao(req,token) {
  const conta = req.get("X-Maicon-Conta");
  return contaDoToken(token,conta === undefined ? "" : decodeURIComponent(conta).trim() || "conta-inválida");
}

const poolPrincipal = criarPoolSql(destinoSqlPrincipal, "o banco principal do HeadCargo");
const poolHeadcargo = process.env.HC_AMBIENTE === "homologacao"
  ? criarPoolSql(destinoSqlHeadcargo, "a homologação do HeadCargo")
  : poolPrincipal;

function conectar() {
  return poolPrincipal.conectar();
}

function conectarHeadcargo() {
  return poolHeadcargo.conectar();
}

const motorBot = operacoesBot((etapa, conta) => executarNoDesktop(async () => {
  const acesso = permissaoDe(conta);
  if (acesso.removida || acesso.papel !== "admin") throw new Error("O solicitante não tem mais permissão para executar o bot.");
  const pool = await conectarHeadcargo();
  const resultado = classificarResultado(await executarComandoBot(pool, etapa, { email: conta, acesso, recorte: { visao: "atividades" } }), etapa);
  return etapa.acao === "preencher" ? verificarPreenchimento(pool, etapa, resultado) : resultado;
}));
instalarRotasBot(app, { motor: motorBot, acesso: permissaoDe, conectar: conectarHeadcargo });

function falhaDeConexao(erro) {
  const texto = String(erro?.code || "") + " " + String(erro?.message || erro);
  return /ETIMEOUT|ECONNRESET|ESOCKET|ECONNCLOSED|ENOTOPEN|connection is closed|timeout|socket/i.test(texto);
}

async function consultarSql(comando) {
  const conexao = poolPrincipal;
  let ultimo;
  for (let tentativa = 0; tentativa < 3; tentativa += 1) {
    const pool = await conexao.conectar();
    const pedido = pool.request();
    pedido.timeout = 180000;
    try {
      return await pedido.query(comando);
    } catch (erro) {
      ultimo = erro;
      if (!falhaDeConexao(erro) || tentativa === 2) throw erro;
      await conexao.renovar(pool);
    }
  }
  throw ultimo;
}

async function testar(_req, res) {
  let pool;
  try {
    pool = await conectar();
    const r = await pool
      .request()
      .query("Select DB_NAME() as Banco, SUSER_SNAME() as Login");
    res.json({ ok: true, ...r.recordset[0] });
  } catch (erro) {
    res.status(400).json({ ok: false, erro: mensagemErro(erro) });
  } finally {
    await pool?.close().catch(() => {});
  }
}

app.get("/api/sessao", (req, res) => res.set("Cache-Control", "no-store").json({ nome: req.conta.nome, email: req.conta.email }));

app.delete("/api/sessao", (req, res) => {
  appSessions.end(String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim());
  apagarSessao(req.conta.email);
  res.json({ ok: true });
});

app.get("/api/conexao/teste", testar);

app.post("/api/conexao/teste", testar);

async function contextoDosProcessos(pool, conta, visao, vinculo, recortePronto) {
  const acesso = permissaoDe(conta.email);
  if (acesso.removida) throw new FalhaPonte("Este acesso foi removido.",403);
  const admin = acesso.papel === "admin";
  const recorte = recortePronto ?? await recorteDoPedido(pool,conta.email,conta.nome,visao);
  const soVinculados = recorte.soVinculados;
  const exigePessoa=soVinculados||!admin&&recorte.visao==="pricing";
  const pessoa = vinculo?.idPessoa ?? (exigePessoa ? (await usuarioPonteDaConta(pool,conta)).idPessoa : undefined);
  return {admin,pessoa,modalidade:recorte.modalidade,recorte,soVinculados,
    acoesInteligencia:acoesDaInteligencia(acesso,recorte.visao)};
}

const consultaLegadaSemVinculo = "Esta consulta não está disponível com o acesso limitado a processos vinculados. Use a consulta de processos ou as ferramentas da Inteligência.";

app.use(["/api/consulta","/api/dados","/api/sql","/api/log/alertas"], async (req,res,next)=>{
  try {
    const acesso=permissaoDe(emailDaSessao(req));
    if (acesso.removida) return res.status(403).json({erro:"Seu acesso à IA foi removido."});
    if (acesso.papel==="admin") return next();
    const recorte=await recorteDoPedido(await conectar(),emailDaSessao(req),nomeDaSessao(req));
    if (recorte.soVinculados) return res.status(403).json({erro:consultaLegadaSemVinculo});
    next();
  } catch {
    res.status(503).json({erro:"Não foi possível verificar o acesso aos processos."});
  }
});

async function executarFuncaoComAcesso(pool, req, funcao, args, contexto) {
  const { recorte } = contexto;
  if (!permissaoDaFerramenta(contexto.acesso,funcao)) {
    throw new FalhaPonte("Sua conta não tem permissão para esta consulta.",403);
  }
  if ((recorte.visao === "atividades" || recorte.soVinculados) && (BOT_ATIVIDADES.has(funcao) || atividadeComAcao(funcao,args))) {
    throw new FalhaPonte("A área de Atividades está disponível para consulta.",403);
  }
  if (funcao==="inteligencia_maicon") {
    const escopo=await contextoDosProcessos(pool,req.conta,undefined,undefined,recorte);
    return {texto:JSON.stringify(await consultarInteligenciaComAcesso(pool,escopo,args,req))};
  }
  if (funcao==="pricing_headcargo") {
    if (recorte.visao!=="pricing") throw new FalhaPonte("A consulta está disponível no setor Pricing.",403);
    const escopo=await contextoDosProcessos(pool,req.conta,undefined,undefined,recorte);
    const resultado=await consultarPricing(pool,args,escopo);
    return {texto:JSON.stringify(resultado),linhas:resultado.linhas};
  }
  if (contexto.carteiraPessoal) {
    const vinculo = await usuarioPonteDaConta(pool, req.conta);
    const escopo = await contextoDosProcessos(pool, req.conta, undefined, vinculo, recorte);
    const quando = args.hoje === true ? "hoje" : args.quando;
    const linhas = await listarCarteiraAberta(pool, escopo, quando);
    if (!linhas.length) return { texto: "Você não tem processos em aberto neste recorte.", linhas };
    if (linhas.length === 1) {
      const [processo] = linhas;
      const detalhes = [processo.Numero_Processo, processo.Cliente, processo.Situacao,
        processo.Data_Abertura_Processo?.toISOString()].filter(Boolean).join(" · ");
      return { texto: `Seu processo em aberto\n\n${detalhes}`, linhas };
    }
    return { texto: "Seus processos em aberto", linhas };
  }
  if (funcao === "pendencias") {
    const vinculo = await usuarioPonteDaConta(pool, req.conta);
    if (args.escopo === "atrasadas" && args.carteira === true) {
      const escopo = await contextoDosProcessos(pool, req.conta, undefined, vinculo, recorte);
      const linhas = await listarAtrasosDaCarteira(pool, escopo);
      if (!linhas.length) return { texto: "Você não tem atividades em atraso nos seus processos em aberto.", linhas };
      if (linhas.length === 1) {
        const [processo] = linhas;
        const quantidade = processo.Atividades_Atrasadas;
        return { texto: `O processo **${processo.Numero_Processo}** tem ${quantidade} ${quantidade === 1 ? "atividade sua em atraso" : "atividades suas em atraso"}.`, linhas };
      }
      return { texto: `Encontrei **${linhas.length} processos em aberto** com atividades suas em atraso.`, linhas };
    }
    return executarFuncao(pool, funcao, args, { ...contexto, pessoa: vinculo.idPessoa });
  }
  if (!recorte.soVinculados) return executarFuncao(pool,funcao,args,contexto);
  if (!PROCESSOS_CHAT.has(funcao)) throw new FalhaPonte(consultaLegadaSemVinculo,403);
  if (["lembrar_preferencia","esquecer_preferencia"].includes(funcao)) return executarFuncao(pool,funcao,args,contexto);
  const escopo = await contextoDosProcessos(pool,req.conta,undefined,undefined,recorte);
  if (["buscar_processos","processos_abertos","processos_abertos_cliente"].includes(funcao)) {
    const { linhas,temMais } = await listarProcessosWeb(pool,{
      busca:funcao==="buscar_processos"?String(args.termo??args.busca??"").slice(0,120):"",
      cliente:funcao==="processos_abertos_cliente"?args.cliente:"",
      abertos:funcao!=="buscar_processos",
    },escopo);
    return { texto:linhas.length
      ? ["Processos vinculados",...linhas.slice(0,30).map(linha=>`- ${linha.Numero} · ${[linha.Cliente,linha.Situacao].filter(Boolean).join(" · ")}`),
        ...(temMais||linhas.length>30?["Refine a consulta para ver outros processos."]:[])].join("\n")
      : "Nenhum processo vinculado encontrado." };
  }
  if (funcao === "meu_dia") {
    return executarFuncao(pool,"pendencias",args,{...contexto,pessoa:escopo.pessoa});
  }
  if (["prazos","processos_parados"].includes(funcao)) {
    const resposta=await executarFuncao(pool,funcao,args,{...contexto,pessoa:escopo.pessoa});
    return {...resposta,sql:"",params:{}};
  }
  const processo=await processoAutorizado(pool,args.numero,escopo);
  return executarFuncao(pool,funcao,{...args,numero:processo.Numero_Processo},{...contexto,pergunta:"",pessoa:escopo.pessoa});
}

async function consultarInteligenciaComAcesso(pool,contexto,pedido,req) {
  if (!contexto.acoesInteligencia.includes(pedido?.acao)) throw new FalhaPonte("Esta ferramenta de Inteligência não está disponível para sua conta.",403);
  if (pedido.acao==="plantao" && pedido.modo==="minhaCarteira" && !contexto.pessoa) {
    const vinculo = await usuarioPonteDaConta(pool,req.conta);
    contexto = {...contexto,pessoa:vinculo.idPessoa};
  }
  if (pedido.acao==="fontes" && (pedido.incluirGmail || pedido.gmailToken)) {
    const gmailToken = await acessoGmailDuravel(emailDaSessao(req)).catch(() => "") || await tokenParaGmail(req,pedido.gmailToken);
    pedido={...pedido,gmailToken};
  }
  const resultado = await consultarInteligencia(pool, pedido, contexto);
  registrarConsultaDoPedido(req, `Inteligência · ${pedido.acao}`, null);
  return resultado;
}

async function sugerirLayoutImpressao(pedido, dados, conta, sinal, testarSelect) {
  const objetivo = typeof pedido.objetivo === "string" ? pedido.objetivo.trim() : "";
  if (!objetivo || objetivo.length > 2000) throw new FalhaPonte("Descreva o ajuste em até 2.000 caracteres.", 400);
  const { camposHeadCargo, relatorio, variante } = dados;
  const modo = pedido.modo === "montar" ? "montar" : "ajustar";
  const { imagens, ...referencia } = htmlParaIa(typeof pedido.html === "string" ? pedido.html : "", modo);
  const blocos = relatorio.secoes.map(secao => "tabela_" + secao.titulo.normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, ""));
  const dadosIa = {
    objetivo, modelo: relatorio.titulo, modalidade: dados.descricao, variante, modo, ...referencia,
    campos: camposHeadCargo.filter(campo => campo.mapeado !== false).map(({ nome, rotulo }) => `${nome} = ${rotulo}`),
    blocos: relatorio.secoes.length ? ["secoes", ...new Set(blocos)] : [],
    imagensDoModelo: (dados.imagensNativas ?? []).map((_, i) => `imagem_nativa_${i}`),
  };
  const prazo = AbortSignal.any([sinal, AbortSignal.timeout(90_000)]);
  const gerar = async (camposARever = []) => {
    const resposta = await sugerirLayoutIa({ ...dadosIa, camposARever }, prazo);
    if (resposta?.uso?.total > 0) registrarConsumo(conta.email, { ...resposta.uso, modelo: resposta.modelo || resposta.uso.modelo });
    return lerSugestaoImpressao(resposta?.content, camposHeadCargo, imagens);
  };
  const invalidos = proposta => camposNovosInvalidos(proposta.html, referencia.htmlAtual, camposHeadCargo);
  let proposta = await gerar();
  const primeiraRevisao = invalidos(proposta);
  if (primeiraRevisao.length) proposta = await gerar(primeiraRevisao);
  const restantes = invalidos(proposta);
  if (restantes.length) throw new FalhaPonte(`Não encontrei os campos no catálogo de impressão do HeadCargo: ${restantes.join(", ")}.`, 422);
  if (testarSelect && proposta.select) {
    prazo.throwIfAborted();
    proposta.teste = await testarSelect(proposta.select);
    const aereos = ["MAWB", "HAWB"].filter(nome => Object.hasOwn(proposta.teste.linha, nome));
    if (aereos.length && !/^(?:IA|EA|AN)\d/i.test(dados.numero)) {
      proposta.avisoConsulta = `${aereos.join(" e ")} só ${aereos.length === 1 ? "tem" : "têm"} valor em processos aéreos. ${dados.numero} usa outra modalidade.`;
    }
  }
  return proposta;
}

app.post("/api/modelos-impressao", async (req, res) => {
  if (!req.conta.email) return res.status(401).json({ erro: "Entre no Maicon para acessar os modelos de impressão." });
  const pedido = req.body || {};
  if (!["modelos-impressao", "previa-impressao", "catalogo-impressao", "abrir-layout", "dados-layout", "salvar-layout",
    "assistir-layout", "testar-select-layout"].includes(pedido.acao)) {
    return res.status(400).json({ erro: "Selecione uma ação de impressão válida." });
  }
  const cancelamento = new AbortController();
  res.on("close", () => { if (!res.writableFinished) cancelamento.abort(); });
  try {
    const pool = await poolPrincipal.conectar();
    res.set("Cache-Control", "no-store");
    if (pedido.acao === "catalogo-impressao") return res.json({ modelos: await consultarCatalogoImpressao(pool) });
    const temLayoutConline = (modelo, variante) => Boolean(layoutsImpressao().obter(modelo, variante).html);
    const recorte = await recorteDoPedido(pool, req.conta.email, req.conta.nome, pedido.visao);
    const acesso = permissaoDe(req.conta.email);
    const editar = podeEditarModelosPdf(acesso, recorte);
    if (!editar && ["abrir-layout", "salvar-layout", "dados-layout", "assistir-layout", "testar-select-layout"].includes(pedido.acao)) {
      throw new FalhaPonte("A edição de modelos é exclusiva do TI.", 403);
    }
    if (pedido.acao === "abrir-layout" || (pedido.exemplo === true && ["salvar-layout", "assistir-layout"].includes(pedido.acao))) {
      const modelo = await selecionarLayoutCatalogo(pool, pedido, temLayoutConline);
      if (pedido.acao === "assistir-layout") return res.json(await sugerirLayoutImpressao(pedido, amostraModeloImpressao(modelo), req.conta, cancelamento.signal));
      const layouts = layoutsImpressao();
      const chave = chaveLayoutImpressao(modelo.id, modelo.template);
      if (pedido.acao === "salvar-layout") {
        return res.json({ layout: layouts.salvar(chave, modelo.variante, pedido, req.conta.email) });
      }
      return res.json({ ...amostraModeloImpressao(modelo), editar, layout: layouts.obter(chave, modelo.variante) });
    }
    const contexto = await contextoDosProcessos(pool, req.conta, pedido.visao, undefined, recorte);
    if (pedido.acao === "assistir-layout") {
      const dados = await consultarModelosImpressao(pool, { ...pedido, acao: "dados-layout" }, contexto, temLayoutConline);
      const testar = async select => {
        const house = await processoAutorizado(pool, dados.numero, contexto);
        return testarSelectDeImpressao(pool, house.IdLogistica_House, select);
      };
      return res.json(await sugerirLayoutImpressao(pedido, dados, req.conta, cancelamento.signal, testar));
    }
    if (pedido.acao === "salvar-layout") {
      const { modelo } = await consultarModelosImpressao(pool, { ...pedido, acao: "selecionar-impressao" }, contexto, temLayoutConline);
      if (modelo.variante !== pedido.variante) {
        throw new FalhaPonte("A variante do processo mudou. Consulte o modelo novamente antes de salvar.", 409);
      }
      return res.json({ layout: layoutsImpressao().salvar(chaveLayoutImpressao(modelo.id, modelo.template), modelo.variante, pedido, req.conta.email) });
    }
    const resultado = await consultarModelosImpressao(pool, pedido, contexto, temLayoutConline);
    if (["modelos-impressao", "testar-select-layout"].includes(pedido.acao)) return res.json(resultado);
    res.json({ ...resultado, editar, layout: layoutsImpressao().obter(chaveLayoutImpressao(resultado.modelo, resultado.template), resultado.variante) });
  } catch (erro) {
    if (cancelamento.signal.aborted) return;
    if (pedido.acao === "assistir-layout" && !(erro instanceof FalhaPonte)) {
      const tempo = erro?.name === "TimeoutError";
      return res.status(tempo ? 504 : 503).json({
        erro: tempo ? "A IA levou mais de 90 segundos. Tente um pedido mais específico." : erro?.message || "A IA não respondeu agora. Tente novamente.",
      });
    }
    res.status(erro instanceof FalhaPonte ? erro.status : 503).json({
      erro: erro instanceof FalhaPonte ? erro.message : "Não foi possível consultar os modelos de impressão.",
    });
  }
});

app.post("/api/inteligencia", async (req,res) => {
  try {
    const pool = await conectar();
    const contexto = await contextoDosProcessos(pool, req.conta);
    res.setHeader("Cache-Control","no-store");
    res.json(await consultarInteligenciaComAcesso(pool,contexto,req.body || {},req));
  } catch (erro) {
    const armadores = req.body?.acao === "armadores_rota";
    const conexao = armadores && (falhaDeConexao(erro) || ["ENOTFOUND", "ECONNREFUSED", "EAI_AGAIN", "ELOGIN"].includes(erro?.code));
    if (armadores && !(erro instanceof FalhaPonte)) console.warn("[HeadCargo] Falha ao consultar armadores por rota.", erro?.code, erro?.number);
    res.status(erro instanceof FalhaPonte ? erro.status : 503).json({
      erro:erro instanceof FalhaPonte ? erro.message : conexao
        ? "Não foi possível conectar ao HeadCargo para consultar os armadores. Tente novamente em instantes."
        : armadores ? "A consulta de armadores falhou no HeadCargo. Tente novamente em instantes."
        : "Não foi possível consultar os dados desta ferramenta.",
    });
  }
});

app.get("/api/inteligencia/anexo", async (req,res) => {
  try {
    const pool = await conectar();
    const contexto = await contextoDosProcessos(pool,req.conta);
    if (!contexto.acoesInteligencia.some(acao=>acao==="fontes"||acao==="documentos")) {
      throw new FalhaPonte("Sua conta não tem acesso aos anexos da Inteligência.",403);
    }
    const arquivo = await arquivosProcesso(pool,{acao:"conteudo",numero:req.query.numero,arquivo:req.query.arquivo},contexto);
    res.set({"Cache-Control":"no-store","X-Content-Type-Options":"nosniff",
      "Content-Type":arquivo.tipo,"Content-Disposition":`attachment; filename="anexo"; filename*=UTF-8''${encodeURIComponent(arquivo.nome)}`});
    res.send(arquivo.conteudo);
  } catch (erro) {
    res.status(erro instanceof FalhaPonte ? erro.status : 503).json({
      erro:erro instanceof FalhaPonte ? erro.message : "Não foi possível abrir o anexo.",
    });
  }
});

app.get("/api/inicio", async (req, res) => {
  let pool;
  try {
    const email = emailDaSessao(req);
    pool = await conectar();
    const escopo=await contextoDosProcessos(pool,req.conta);
    res.json(await painelDoUsuario(pool,email,nomeDaSessao(req),escopo.admin,escopo.soVinculados?escopo:null));
  } catch (erro) {
    res.status(400).json({ erro: mensagemErro(erro) });
  } finally {
    await pool?.close().catch(() => {});
  }
});

app.get("/api/inicio/processos", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (!req.conta.email) return res.status(401).json({ erro: "Entre no Maicon para consultar os processos." });
  if (!permissaoDe(req.conta.email).verChat) return res.status(403).json({ erro: "Sua conta não tem acesso ao chat da IA." });
  try {
    const pool = await poolPrincipal.conectar();
    const vinculo = await usuarioPonteDaConta(pool, req.conta);
    const escopo = await contextoDosProcessos(pool, req.conta, typeof req.query.visao === "string" ? req.query.visao : undefined, vinculo);
    res.json(await panoramaDosProcessos(pool, escopo));
  } catch (erro) {
    if (erro instanceof FalhaPonte && erro.status === 403) {
      return res.status(403).json({ erro: "Não foi possível confirmar o vínculo da sua conta com o HeadCargo." });
    }
    console.warn("Resumo de processos indisponível", erro?.code ?? erro?.name ?? "erro");
    res.status(503).json({ erro: "Não foi possível atualizar o resumo dos processos." });
  }
});

async function tokenParaGmail(req, token = req.body?.token) {
  const enviado = String(token ?? "").trim();
  if (enviado) {
    const novo = await adotarTokenGoogle(emailDaSessao(req), enviado);
    if (novo) return novo;
  }
  return String(req.conta?.token ?? "");
}

async function lerGmailDaConta(req, consultar, precisaAutorizar) {
  const email = emailDaSessao(req);
  const duravel = await acessoGmailDuravel(email);
  if (!duravel) return consultar(await tokenParaGmail(req));
  let resultado = await consultar(duravel);
  if (!precisaAutorizar(resultado)) return resultado;
  const renovado = await acessoGmailDuravel(email, duravel);
  if (renovado && renovado !== duravel) {
    resultado = await consultar(renovado);
    if (!precisaAutorizar(resultado)) return resultado;
  }
  const token = await tokenParaGmail(req);
  return token && token !== duravel && token !== renovado ? consultar(token) : resultado;
}

app.post("/api/inicio/resumo", async (req, res) => {
  res.setHeader("Cache-Control","no-store");
  const email = emailDaSessao(req);
  const acesso = permissaoDe(email);
  let pool;
  try {
    pool = await conectar();
    const escopo=await contextoDosProcessos(pool,req.conta,req.body?.visao);
    res.json(await resumoInicial(pool, {
      email,
      nome: nomeDaSessao(req),
      token: await tokenParaGmail(req),
      visao: String(req.body?.visao ?? ""),
      admin: acesso.papel === "admin",
      setorManual: acesso.setorManual,
      modalidadeManual: acesso.modalidadeManual,
      escopo:escopo.soVinculados?escopo:null,
      contextoPricing:escopo.recorte.visao==="pricing"?escopo:null,
    }));
  } catch (erro) {
    res.status(400).json({ erro: mensagemErro(erro) });
  } finally {
    await pool?.close().catch(() => {});
  }
});

app.get("/api/inicio/mudancas", async (req, res) => {
  let pool;
  try {
    pool = await conectar();
    const escopo=await contextoDosProcessos(pool,req.conta);
    res.json(await mudancasDosAcompanhados(pool, emailDaSessao(req),escopo.soVinculados?escopo:null));
  } catch (erro) {
    console.error("mudancas dos acompanhados:", erro?.message || erro);
    res.json({ itens: [] });
  } finally {
    await pool?.close().catch(() => {});
  }
});

app.get("/api/inicio/acompanhamentos/avisos", async (req, res) => {
  res.set("Cache-Control", "no-store");
  try {
    const favoritos = listarFavoritos(emailDaSessao(req), true);
    if (!favoritos.length) return res.json({ avisos: [] });
    const pool = await conectar();
    const contexto = await contextoDosProcessos(pool, req.conta);
    res.json({ avisos: await consultarAvisosAcompanhamentos(pool, favoritos, contexto, req.query.desde) });
  } catch (erro) {
    res.status(erro instanceof FalhaPonte ? erro.status : 503).json({ erro: "Não consegui atualizar os avisos dos processos acompanhados." });
  }
});

app.get("/api/usuarios", async (_req, res) => {
  let pool;
  try {
    pool = await conectar();
    const resultado = await pool.request().query(
      `SELECT IdUsuario, Nome
       FROM sys_Usuario
       WHERE Nome IS NOT NULL AND LTRIM(RTRIM(Nome)) <> ''
       ORDER BY Nome`,
    );
    res.json({
      usuarios: resultado.recordset.map((linha) => ({
        id: Number(linha.IdUsuario) || 0,
        nome: String(linha.Nome ?? "").trim(),
      })),
    });
  } catch (erro) {
    res.status(400).json({ erro: mensagemErro(erro) });
  } finally {
    await pool?.close().catch(() => {});
  }
});

function valoresDoContainer(chaves) {
  const ids = [];
  const numeros = [];
  for (const chave of chaves ?? []) {
    const nome = String(chave?.nome ?? "");
    for (const parte of String(chave?.valor ?? "").split(/[,;]/)) {
      const valor = parte.trim();
      if (!valor) continue;
      if (/^number$/i.test(nome) || /^[A-Z]{4}\d{7}$/i.test(valor)) numeros.push(valor.toUpperCase());
      else if (/^\d+$/.test(valor)) ids.push(Number(valor));
    }
  }
  return { ids: [...new Set(ids)].slice(0, 40), numeros: [...new Set(numeros)].slice(0, 40) };
}

async function aberturaDosContainers(pool, chaves) {
  const { ids, numeros } = valoresDoContainer(chaves);
  if (!ids.length && !numeros.length) return null;
  const pedido = pool.request();
  const filtros = [];
  ids.forEach((id, i) => {
    pedido.input(`id${i}`, sql.Int, id);
    filtros.push(`C.IdLogistica_Maritima_Container = @id${i}`);
  });
  numeros.forEach((numero, i) => {
    pedido.input(`n${i}`, sql.VarChar(20), numero);
    filtros.push(`C.Number = @n${i}`);
  });
  const r = await pedido.query(`
    SELECT MIN(H.Data_Abertura_Processo) AS Abertura
    FROM mov_Logistica_Maritima_Container C
    JOIN mov_Logistica_House H ON H.IdLogistica_House = C.IdLogistica_House
    WHERE ${filtros.join(" OR ")}
  `);
  const abertura = r.recordset[0]?.Abertura;
  if (!abertura) return null;
  const inicio = new Date(abertura);
  if (Number.isNaN(inicio.getTime())) return null;
  const fim = new Date(inicio.getTime());
  fim.setDate(fim.getDate() + 75);
  return { inicio, fim };
}

const ABERTURA_POR_CHAVE = {
  idlogistica_house: "SELECT MIN(H.Data_Abertura_Processo) AS Abertura FROM mov_Logistica_House H WHERE H.IdLogistica_House IN (/*IDS*/)",
  idlogistica_master:
    "SELECT MIN(H.Data_Abertura_Processo) AS Abertura FROM mov_Logistica_House H WHERE H.IdLogistica_Master IN (/*IDS*/)",
  idlogistica_taxa:
    "SELECT MIN(H.Data_Abertura_Processo) AS Abertura FROM mov_Logistica_Taxa T JOIN mov_Logistica_House H ON H.IdLogistica_House = T.IdLogistica_House WHERE T.IdLogistica_Taxa IN (/*IDS*/)",
  idprojeto_atividade:
    "SELECT MIN(H.Data_Abertura_Processo) AS Abertura FROM mov_Logistica_House H WHERE H.IdProjeto_Atividade IN (/*IDS*/)",
};

function dataValida(valor) {
  if (!valor) return null;
  const data = new Date(valor);
  return Number.isNaN(data.getTime()) ? null : data;
}

async function aberturaDoProcesso(pool, processo, chaves) {
  const numeros = [...new Set([...String(processo ?? "").toUpperCase().matchAll(/\b([A-Z]{1,4}\d{2,6}-\d{2})(\s+TESTE\b)?/g)]
    .map(([, numero, teste]) => teste ? `${numero} teste` : numero))].slice(0, 20);
  if (numeros.length) {
    const pedido = pool.request();
    numeros.forEach((n, i) => pedido.input(`p${i}`, sql.VarChar(30), n));
    const r = await pedido.query(
      `SELECT MIN(Data_Abertura_Processo) AS Abertura FROM mov_Logistica_House WHERE Numero_Processo IN (${numeros.map((_, i) => `@p${i}`).join(", ")})`,
    );
    const abertura = dataValida(r.recordset[0]?.Abertura);
    if (abertura) return abertura;
  }
  for (const chave of chaves ?? []) {
    const consulta = ABERTURA_POR_CHAVE[String(chave?.nome ?? "").trim().toLowerCase()];
    const ids = String(chave?.valor ?? "")
      .split(/[,;]/)
      .map((v) => v.trim())
      .filter((v) => /^\d+$/.test(v))
      .slice(0, 40);
    if (!consulta || !ids.length) continue;
    const pedido = pool.request();
    ids.forEach((id, i) => pedido.input(`i${i}`, sql.Int, Number(id)));
    const r = await pedido.query(consulta.replace("/*IDS*/", ids.map((_, i) => `@i${i}`).join(", ")));
    const abertura = dataValida(r.recordset[0]?.Abertura);
    if (abertura) return abertura;
  }
  return null;
}

function fatiarPeriodo(inicio, fim, dias) {
  const partes = [];
  const limite = new Date(fim);
  let cursor = new Date(inicio);
  if (Number.isNaN(cursor.getTime()) || Number.isNaN(limite.getTime()) || cursor > limite) return partes;
  while (cursor <= limite) {
    const proximo = new Date(cursor);
    proximo.setDate(proximo.getDate() + dias - 1);
    const ate = proximo < limite ? proximo : new Date(limite);
    partes.push([new Date(cursor), ate]);
    cursor = new Date(ate);
    cursor.setDate(cursor.getDate() + 1);
  }
  return partes;
}

function fatiarDoFim(inicio, fim) {
  const partes = [];
  const limite = new Date(inicio);
  let ate = new Date(fim);
  if (Number.isNaN(limite.getTime()) || Number.isNaN(ate.getTime()) || limite > ate) return partes;
  let dias = 7;
  while (ate >= limite) {
    const de = new Date(ate);
    de.setDate(de.getDate() - dias + 1);
    partes.push([de > limite ? de : new Date(limite), new Date(ate)]);
    ate = new Date(de);
    ate.setDate(ate.getDate() - 1);
    dias = 21;
  }
  return partes;
}

function mapearEventos(recordset) {
  const eventos = [];
  const lote = randomUUID();
  for (const linha of recordset) {
    for (const tabela of tabelasDaLinha(linha)) {
      eventos.push({
        id: `${lote}-${eventos.length + 1}`,
        transacao: linha.Transacao == null ? undefined : `${lote}-${linha.Transacao}`,
        usuario: nomeProprio(linha.Usuario),
        dataInicioTransacao: iso(linha.Data_Inicio_Transacao),
        dataTerminoTransacao: iso(linha.Data_Termino_Transacao),
        tempoTransacao: Number(linha.Tempo_Transacao) || 0,
        usuarioWindows: linha.Usuario_Windows ?? "",
        computador: linha.Computador ?? "",
        tabela: tabela.nome,
        tipo: tabela.tipo,
        data: iso(tabela.data) || iso(linha.Data_Inicio_Transacao),
        indice: tabela.indice,
        campos: tabela.campos,
      });
    }
  }
  eventos.sort((a, b) => {
    const da = new Date(a.data || a.dataInicioTransacao).getTime();
    const db = new Date(b.data || b.dataInicioTransacao).getTime();
    return da - db || a.indice - b.indice;
  });
  return eventos;
}

async function lerEventosLog(pool, xpaths, inicio, fim, idUsuario) {
  const request = pool.request();
  request.timeout = 25000;
  request.input("Data_Inicio", sql.Date, inicio);
  request.input("Data_Termino", sql.Date, fim);
  request.input("IdUsuario", sql.Int, Number(idUsuario) || 0);
  const resultado = await request.query(montarSelect(xpaths));
  return mapearEventos(resultado.recordset);
}

function estourouTempo(erro) {
  return erro?.code === "ETIMEOUT" || /timeout/i.test(String(erro?.message ?? erro));
}

async function lerEventosComFolga(pool, xpaths, inicio, fim, idUsuario, profundidade = 0) {
  try {
    return await lerEventosLog(pool, xpaths, inicio, fim, idUsuario);
  } catch (erro) {
    const dias = Math.round((fim.getTime() - inicio.getTime()) / 86400000);
    if (!estourouTempo(erro) || dias < 2 || profundidade > 3) throw erro;
    const meio = new Date(inicio);
    meio.setDate(meio.getDate() + Math.ceil(dias / 2));
    const antes = new Date(meio);
    antes.setDate(antes.getDate() - 1);
    const esquerda = await lerEventosComFolga(pool, xpaths, inicio, antes, idUsuario, profundidade + 1);
    const direita = await lerEventosComFolga(pool, xpaths, meio, fim, idUsuario, profundidade + 1);
    return [...esquerda, ...direita];
  }
}

function chavesNumericas(chaves) {
  const pares = [];
  for (const chave of chaves ?? []) {
    const nome = String(chave?.nome ?? "").trim();
    if (!/^Id[A-Za-z0-9_]*$/.test(nome)) return [];
    const valores = String(chave?.valor ?? "")
      .split(/[,;]+/)
      .map((valor) => valor.trim())
      .filter(Boolean);
    if (!valores.length || valores.some((valor) => !/^\d+$/.test(valor))) return [];
    for (const valor of valores) pares.push({ nome, valor });
  }
  return pares;
}

function achouInclusao(eventos, pares) {
  return pares.every((par) =>
    eventos.some(
      (evento) =>
        evento.tipo === 1 &&
        (evento.campos ?? []).some((campo) => campo.nome === par.nome && String(campo.valor ?? "") === par.valor),
    ),
  );
}

async function lerEventosNoPeriodo(pool, xpaths, inicio, fim, idUsuario, tipo, chaves, tabela) {
  const doInicio = Number(tipo) === 1 && /^mov_logistica_(house|master)$/i.test(String(tabela ?? ""));
  const ordem = doInicio ? fatiarPeriodo(inicio, fim, 21) : fatiarDoFim(inicio, fim);
  const pares = Number(tipo) === 0 ? chavesNumericas(chaves) : [];
  const eventos = [];
  for (const [de, ate] of ordem) {
    const lote = await lerEventosComFolga(pool, xpaths, de, ate, idUsuario);
    if (Number(tipo) === 1) {
      if (lote.length) return lote;
      continue;
    }
    eventos.push(...lote);
    if (eventos.length >= 60) break;
    if (pares.length && achouInclusao(eventos, pares)) break;
  }
  return eventos;
}

app.post("/api/consulta", async (req, res) => {
  let pool;
  try {
    const filtros = req.body?.filtros ?? {};
    const xpaths = montarXpaths({
      tabela: filtros.tabela,
      tipo: filtros.tipo,
      chaves: filtros.chaves,
      campoAlterado: filtros.campoAlterado,
    });
    pool = await conectar();
    const container = /maritima_container/i.test(String(filtros.tabela ?? ""));
    const hoje = new Date();
    const periodoEstrito = filtros.periodoEstrito === true;
    const inicioPedido = filtros.dataInicio ? new Date(`${filtros.dataInicio}T00:00:00`) : null;
    const fimPedido = filtros.dataTermino ? new Date(`${filtros.dataTermino}T00:00:00`) : hoje;
    let ancora = null;
    const abertura = periodoEstrito ? null : await aberturaDoProcesso(pool, filtros.processo, filtros.chaves).catch(() => null);
    if (abertura) {
      const inicioAncora = new Date(abertura);
      inicioAncora.setDate(inicioAncora.getDate() - 1);
      ancora = { inicio: inicioAncora, fim: hoje };
    } else if (container && !periodoEstrito) {
      ancora = await aberturaDosContainers(pool, filtros.chaves);
    }
    const inicio = filtros.ancorar && ancora ? ancora.inicio : inicioPedido ?? new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - 21);
    const fim = filtros.ancorar && ancora ? ancora.fim : fimPedido;
    let eventos = await lerEventosNoPeriodo(pool, xpaths, inicio, fim, filtros.idUsuario, filtros.tipo, filtros.chaves, filtros.tabela);
    let periodo = { inicio, fim };
    const janelaDiferente = ancora && (!filtros.ancorar || inicio.getTime() !== ancora.inicio.getTime());
    if (!eventos.length && ancora && janelaDiferente) {
      eventos = await lerEventosNoPeriodo(pool, xpaths, ancora.inicio, ancora.fim, filtros.idUsuario, filtros.tipo, filtros.chaves, filtros.tabela);
      periodo = ancora;
    }
    const cadastroAtual = await compararComCadastro(pool, {
      tabela: filtros.tabela,
      chaves: filtros.chaves,
      eventos,
    });
    await enriquecerNomes(pool, eventos, cadastroAtual);
    res.json({
      eventos,
      xpath: xpaths.join(" | "),
      cadastroAtual,
      periodo: { inicio: periodo.inicio.toISOString().slice(0, 10), fim: periodo.fim.toISOString().slice(0, 10) },
      abertura: abertura ? abertura.toISOString().slice(0, 10) : null,
      limitado: eventos.length >= 60,
    });
  } catch (erro) {
    res.status(400).json({ erro: mensagemErro(erro) });
  } finally {
    await pool?.close().catch(() => {});
  }
});

const CAMPOS_ALERTA_LOG = new Map([
  ["IdVendedor", "Vendedor"],
  ["IdCliente", "Cliente"],
  ["IdStatus_Processo_Logistico", "Situação do processo"],
  ["Data_Previsao_Chegada_Navio", "Previsão de chegada do navio"],
  ["Data_Previsao_Entrega", "Previsão de entrega"],
]);
const opcoesAlertaLog = [...CAMPOS_ALERTA_LOG].map(([nome, rotulo]) => ({ nome, rotulo }));

app.get("/api/log/alertas", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  try {
    const acompanhados = camposLogDosFavoritos(emailDaSessao(req));
    if (!req.query.processo && !acompanhados.length) return res.json({ alertas: [] });
    const pool = await conectar();
    const contexto = await contextoDosProcessos(pool, req.conta);
    if (req.query.processo) {
      const house = await processoAutorizado(pool, req.query.processo, contexto);
      const numero = String(house.Numero_Processo).trim().toUpperCase();
      return res.json({ opcoes: opcoesAlertaLog, campos: Object.keys(acompanhados.find((item) => item.processo === numero)?.campos ?? {}) });
    }
    const porId = new Map();
    for (const item of acompanhados) {
      try {
        const house = await processoAutorizado(pool, item.processo, contexto);
        const id = String(house.IdLogistica_House);
        if (/^\d+$/.test(id)) porId.set(id, item);
      } catch (erro) {
        if (!(erro instanceof FalhaPonte) || ![403, 404].includes(erro.status)) throw erro;
      }
    }
    const nomes = [...new Set([...porId.values()].flatMap((item) => Object.keys(item.campos)))].filter((campo) => CAMPOS_ALERTA_LOG.has(campo));
    if (!nomes.length) return res.json({ alertas: [] });
    const xpath = montarXpaths({ tabela: "mov_Logistica_House", tipo: 3, chaves: [{ nome: "IdLogistica_House", valor: [...porId.keys()].join(",") }] })[0];
    const campos = nomes.map((nome) => `@Nome="${nome}"`).join(" or ");
    const agora = new Date();
    const inicio = new Date(Math.max(agora.getTime() - 7 * 86400000, Math.min(...[...porId.values()]
      .flatMap((item) => Object.values(item.campos)).map(Date.parse).filter(Number.isFinite))));
    const eventos = await lerEventosLog(pool, [`${xpath}[Campo[${campos}]]`], inicio, agora, 0);
    const alertas = eventos.reverse().flatMap((evento) => {
      const item = porId.get(evento.campos.find((campo) => campo.nome === "IdLogistica_House")?.valor);
      if (!item) return [];
      const quando = evento.dataInicioTransacao || evento.data;
      return evento.campos.filter((campo) => Object.hasOwn(item.campos, campo.nome) && CAMPOS_ALERTA_LOG.has(campo.nome) &&
        campo.valorAnterior !== undefined && campo.valorAnterior !== campo.valor && Date.parse(quando) >= Date.parse(item.campos[campo.nome]))
        .map((campo) => ({ processo: item.processo, campo: campo.nome, rotulo: CAMPOS_ALERTA_LOG.get(campo.nome), quando,
          anterior:campo.valorAnterior, atual:campo.valor,
          id: createHash("sha256").update(JSON.stringify([item.processo, campo.nome, quando, evento.indice, campo.valorAnterior, campo.valor])).digest("hex") }));
    });
    res.json({ alertas: [...new Map(alertas.map((item) => [item.id, item])).values()].slice(0, 30) });
  } catch (erro) {
    res.status(erro instanceof FalhaPonte ? erro.status : 503).json({ erro: mensagemErro(erro) });
  }
});

app.post("/api/log/alertas", async (req, res) => {
  try {
    const { processo, campos } = req.body ?? {};
    if (!Array.isArray(campos) || campos.length > CAMPOS_ALERTA_LOG.size || campos.some((campo) => !CAMPOS_ALERTA_LOG.has(campo))) {
      return res.status(400).json({ erro: "Selecione campos válidos para acompanhar." });
    }
    const pool = await conectar();
    const house = await processoAutorizado(pool, processo, await contextoDosProcessos(pool, req.conta));
    const numero = String(house.Numero_Processo).trim().toUpperCase();
    if (!/^[A-Z]{1,4}\d{2,6}-\d{2}$/.test(numero)) return res.status(400).json({ erro: "Selecione um processo da operação para acompanhar." });
    salvarCamposLog(emailDaSessao(req), numero, [...new Set(campos)]);
    res.json({ ok: true });
  } catch (erro) {
    res.status(erro instanceof FalhaPonte ? erro.status : 503).json({ erro: mensagemErro(erro) });
  }
});

async function escreverAosPoucos(enviar, texto) {
  const partes = String(texto).match(/\s+|\S+/g) ?? [String(texto)];
  let bloco = "";
  for (const parte of partes) {
    bloco += parte;
    if (bloco.length >= 16 || parte.includes("\n")) {
      enviar({ tipo: "texto", texto: bloco });
      bloco = "";
      await new Promise((resolver) => setTimeout(resolver, 18));
    }
  }
  if (bloco) enviar({ tipo: "texto", texto: bloco });
}

function numeroPedidoRota(mensagens) {
  const usuarios = (Array.isArray(mensagens) ? mensagens : []).filter((item) => item?.role === "user");
  const ultimo = String(usuarios.at(-1)?.content ?? "");
  const numero = numeroCitado(ultimo);
  if (!numero) return "";
  const contexto = usuarios.slice(-3).map((item) => String(item.content ?? "")).join("\n");
  const soNumero = ultimo.trim().length <= numero.length + 8;
  if (pedeHistorico(ultimo)) return "";
  if (/\batividad/i.test(ultimo)) return "";
  if (/rota|navio|rastre/i.test(ultimo) || (soNumero && /rota|navio|rastre/i.test(contexto))) return numero;
  return "";
}

function termoDaPessoa(texto) {
  const limpo = String(texto ?? "").trim();
  const login = limpo.match(/^([a-z0-9]+(?:[._][a-z0-9]+)+)$/i);
  if (login) return login[1];
  const naoPessoa = /^(hoje|ontem|agora|todos|todas|tarefa|tarefas|atividade|atividades|projeto|projetos|processo|processos|log|monitoramento|monitoramentos|embarque|desembarque|entrega|proposta|taxa|taxas|fatura|faturas|cliente|clientes|navio|rota|sistema|tabela|campo|semana|m[eê]s|dia)$/i;
  const re = /\b(?:da|do|de)\s+([\p{L}][\p{L}.-]{1,40}(?:\s+[\p{L}][\p{L}.-]{1,40})?)/giu;
  for (const achado of limpo.matchAll(re)) {
    const nome = achado[1].replace(/\s+(?:de|do|da|hoje|ontem)$/iu, "").trim();
    if (nome && !naoPessoa.test(nome)) return nome;
  }
  return "";
}

function pedidoLogDePessoa(mensagens) {
  const falas = (Array.isArray(mensagens) ? mensagens : [])
    .filter((item) => item?.role === "user")
    .map((item) => String(item.content ?? "").trim())
    .filter(Boolean);
  const ultimo = falas.at(-1) ?? "";
  if (!ultimo || /\b[A-Za-z]{1,4}\d{2,6}-\d{2}\b/.test(ultimo)) return null;
  if (/monitorament|projeto de tarefas|\batividades?\b/i.test(ultimo)) return null;
  const contexto = falas.slice(-4).join("\n");
  if (!/hist[oó]rico|\blog\b|altera/i.test(contexto)) return null;
  const usuario = termoDaPessoa(ultimo);
  if (!usuario) return null;
  return { usuario, hoje: /\bhoje\b/i.test(contexto) };
}

function pedidoPreencherCampo(mensagens) {
  const usuarios = (Array.isArray(mensagens) ? mensagens : []).filter((item) => item?.role === "user");
  let frase = String(usuarios.at(-1)?.content ?? "");
  const anterior = String(usuarios.at(-2)?.content ?? "");
  if (/^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(frase.trim()) && /\b(pr[e]?ench|digit|coloque|ponha|informe)\w*/i.test(anterior)) {
    frase = `${anterior} ${frase.trim()}`;
  }
  if (!/\b(pr[e]?ench|digit|coloque|ponha|informe)\w*/i.test(frase)) return null;
  const numero = numeroCitado(frase);
  if (!numero || !/\steste$/i.test(numero)) return null;
  const data = frase.match(/\b(\d{1,2}\/\d{1,2}\/\d{2,4})\b/);
  const aspas = frase.match(/[“"]([^”"]{1,80})[”"]/);
  const valor = String(data?.[1] || aspas?.[1] || "").trim();
  let campo = frase
    .replace(/\b(preencha|preencher|preenche|prencha|prenche|digite|digita|digita[ae]|coloque|ponha|informe|informar)\b/gi, " ")
    .replace(/\b(nesse|neste|desse|deste)\s+processo\b/gi, " ")
    .replace(/\bprocesso\b/gi, " ")
    .replace(/\baqui\b/gi, " ")
    .replace(/\bcom\b/gi, " ")
    .replace(new RegExp(numero.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "ig"), " ");
  if (valor) campo = campo.replace(valor, " ");
  campo = campo.replace(/^\s*(?:a|o|as|os)\s+/i, "").replace(/\s+/g, " ").trim();
  if (campo.length < 3) return null;
  return { numero, campo, valor };
}

function pedidoModalAtividade(mensagens) {
  const usuarios = (Array.isArray(mensagens) ? mensagens : []).filter((item) => item?.role === "user");
  const ultimo = String(usuarios.at(-1)?.content ?? "").trim().toUpperCase();
  if (!/^(IM|IA|EM|EA)$/.test(ultimo)) return null;
  const anterior = String(usuarios.at(-2)?.content ?? "");
  if (!anterior) return null;
  const args = { modalidade: ultimo };
  if (/gatilh/i.test(anterior)) return { nome: "gatilhos_atividade", args };
  if (/monitorament/i.test(anterior)) return { nome: "monitores_campo", args };
  if (/projeto de tarefas/i.test(anterior)) return { nome: "projeto_tarefas", args };
  return null;
}

function pedidoContinuacao(mensagens) {
  const lista = Array.isArray(mensagens) ? mensagens : [];
  const usuarios = lista.filter((item) => item?.role === "user");
  const ultimo = String(usuarios.at(-1)?.content ?? "");
  const numero = numeroCitado(ultimo);
  if (!numero || ultimo.trim().length > numero.length + 8) return null;
  let assunto = "";
  for (let i = usuarios.length - 2; i >= 0; i--) {
    const texto = String(usuarios[i]?.content ?? "");
    const achado = numeroCitado(texto);
    const soNumero = achado && texto.trim().length <= achado.length + 8;
    if (!soNumero && texto.trim()) {
      assunto = texto;
      break;
    }
  }
  if (!assunto) return null;
  const n = numero;
  if (/documento|anexo/i.test(assunto) && /e-?mail/i.test(assunto)) {
    return { nome: "emails_gmail", args: { processo: n, documentos: true } };
  }
  if (/campo(?:s)? livres?/i.test(assunto) && !/quem (?:alter|inclu|mud)|hist[oó]rico/i.test(assunto)) {
    return { nome: "documental_ce", args: { foco: "campos", numero: n } };
  }
  if (/documental/i.test(assunto) && /atividade|envolvid|liberad|falta para concluir/i.test(assunto)) {
    return { nome: "documental_ce", args: { foco: "processo", caso: "ambos", numero: n } };
  }
  if (pedeHistorico(assunto)) return null;
  if (/follow[\s-]?up/i.test(assunto) && !/\benvi|\bmand|\bencaminh/i.test(assunto)) return { nome: "modelo_followup", args: { numero: n } };
  if (/rota|navio|rastre/i.test(assunto) && !/\batividad/i.test(assunto)) return { nome: "rota_processo", args: { numero: n } };
  if (/acompanhament/i.test(assunto)) return { nome: "acompanhamentos_processo", args: { numero: n } };
  if (/proposta|oferta/i.test(assunto)) return { nome: "proposta_processo", args: { numero: n } };
  if (/\btaxas?\b/i.test(assunto)) return { nome: "taxas_processo", args: { numero: n } };
  if (/o que mudou|últimos 30 dias|ultimos 30 dias/i.test(assunto)) return { nome: "o_que_mudou", args: { numero: n } };
  if (/resumo/i.test(assunto)) return { nome: "resumo_processo", args: { numero: n } };
  return null;
}

app.post("/api/procedimentos", async (req, res) => {
  const pergunta = typeof req.body?.pergunta === "string" ? req.body.pergunta.trim() : "";
  if (!pergunta || pergunta.length > 1000) return res.status(400).json({ erro: "Informe uma pergunta de até 1.000 caracteres." });
  const selecionado = req.body?.selecionado;
  if (selecionado !== undefined && typeof selecionado !== "string") {
    return res.status(400).json({ erro: "Selecione um procedimento válido." });
  }
  const email = emailDaSessao(req);
  const controle = new AbortController();
  res.on("close", () => {
    if (!res.writableEnded) controle.abort();
  });
  res.set("Cache-Control", "no-store");
  try {
    const resultado = await consultarProcedimentos(email, pergunta, selecionado, controle.signal, (uso) => {
      try {
        registrarConsumo(email, { ...uso, modelo: "openai" });
      } catch {
        console.warn("Não foi possível gravar o consumo do Maicon Procedimentos.");
      }
    });
    if (controle.signal.aborted) return;
    registrarEtapaAgente("qualidade", "Sirius", "Consulta concluída");
    res.json(resultado);
  } catch (e) {
    if (controle.signal.aborted) return;
    if ([400, 403, 503].includes(e.status)) {
      const etapa = e.code === "vinculo_sirius_recusado" ? "Vínculo recusado pelo Sirius"
        : e.status === 403 ? "Acesso sem vínculo" : "Consulta indisponível";
      registrarEtapaAgente("qualidade", "Sirius", etapa);
      return res.status(e.status).json({ erro: e.message });
    }
    registrarEtapaAgente("qualidade", "Sirius", "Falha na consulta");
    res.status(502).json({ erro: "Não foi possível consultar o Sirius agora. Tente novamente em instantes." });
  }
});

app.get("/api/pessoal/lembretes", (req, res) => {
  const email = emailDaSessao(req);
  if (!email) return res.status(401).json({ erro: "Entre no Maicon para ver seus lembretes." });
  res.set("Cache-Control", "no-store").json({ lembretes: lembretesPessoaisVencidos(email), avisos: avisosPessoais(email) });
});

app.post("/api/pessoal/emails", async (req, res) => {
  const email = emailDaSessao(req);
  if (!email) return res.status(401).json({ erro: "Entre no Maicon para ver seus e-mails." });
  try {
    const lido = await lerGmailDaConta(req, novosDaCaixa, resultado => resultado.expirado);
    res.set("Cache-Control", "no-store").json({ autorizado: lido.autorizado === true, emails: lido.emails });
  } catch {
    res.status(502).json({ erro: "Não consegui consultar o Gmail agora." });
  }
});

app.post("/api/pessoal", async (req, res) => {
  const email = emailDaSessao(req);
  if (!email) return res.status(401).json({ erro: "Entre no Maicon para usar o agente pessoal." });
  try {
    res.set("Cache-Control", "no-store");
    const dados = req.body ?? {};
    const { acao, emailId } = dados;
    const usarGmail = async executar => {
      const duravel = await acessoGmailDuravel(email);
      if (!duravel) return executar(await tokenParaGmail(req));
      try { return await executar(duravel); }
      catch (erro) {
        if (!["gmail_auth_required", "gmail_modify_required"].includes(erro.code)) throw erro;
        const renovado = await acessoGmailDuravel(email, duravel);
        const atual = await tokenParaGmail(req);
        if (atual && atual !== duravel && erro.code === "gmail_modify_required") return executar(atual);
        if (renovado || atual) return executar(renovado || atual);
        throw erro;
      }
    };
    if (acao === "meu_dia") {
      const carregar = token => meuDiaPessoal(email, token, dados.incluirChamados !== false);
      let dia;
      try {
        dia = await lerGmailDaConta(req, carregar, resultado => resultado.gmailLeituraPendente);
      } catch {
        // Uma falha temporária ao renovar o Gmail não deve bloquear as tarefas nem pedir consentimento.
        dia = await carregar(await tokenParaGmail(req).catch(() => ""));
        delete dia.gmailLeituraPendente;
      }
      return res.json(dia.gmailLeituraPendente ? { ...dia, oauthDuravel: gmailDuravelConfigurado() } : dia);
    }
    if (acao === "acompanhar") return res.json(criarAcompanhamento(email, await usarGmail(token => prepararAcompanhamentoGmail(token, emailId)), dados));
    if (acao === "origem_gmail") {
      const origem = referenciaGmail(await usarGmail(token => mensagemPessoalGmail(token, emailId)));
      return res.json({ messageId: origem.messageId, assunto: origem.assunto });
    }
    if (acao === "contexto_rascunho") return res.json(await usarGmail(token => lerEmailParaRascunho(token, emailId)));
    if (acao === "rascunho") {
      const resultado = await usarGmail(token => criarRascunhoPessoal(token, emailId, dados.texto));
      resultado.rascunho.link = linkDosRascunhos(email);
      return res.json(resultado);
    }
    const origem = acao === "criar" && emailId ? referenciaGmail(await usarGmail(token => mensagemPessoalGmail(token, emailId))) : null;
    res.json(executarAcaoPessoal(email, acao, dados, origem));
  } catch (erro) {
    res.status(erro.status || 400).json({ erro: mensagemErro(erro), code: erro.code, oauthDuravel: gmailDuravelConfigurado() });
  }
});

app.post("/api/chat", async (req, res) => {
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();
  const enviar = (evento) => res.write(`data: ${JSON.stringify(evento)}\n\n`);
  const controle = new AbortController();
  let encerrado = false;
  const pulso = setInterval(() => res.write(": conectado\n\n"), 15000);
  res.on("close", () => {
    clearInterval(pulso);
    if (!encerrado) controle.abort();
  });
  try {
    const emailChat = emailDaSessao(req);
    const acessoChat = permissaoDe(emailChat);
    if (acessoChat.removida) {
      encerrado = true;
      enviar({ tipo: "erro", erro: "Seu acesso à IA foi removido." });
      res.end();
      return;
    }
    if (req.body?.relatorio && !acessoChat.fazerRelatorio) {
      encerrado = true;
      enviar({ tipo: "erro", erro: "Seu acesso não permite ver nem extrair relatórios." });
      res.end();
      return;
    }
    const mensagens = Array.isArray(req.body?.mensagens) ? req.body.mensagens : [];
    const areaAtividades=req.body?.visao==="atividades";
    const jaConsultou = consultouNoTurno(mensagens);
    const agente = req.body?.apresentacao ? null : agenteDaConversa(mensagens);
    if (agente === "pessoal") {
      if (!emailChat) throw new Error("Entre no Maicon para usar o agente pessoal.");
      if (!acessoChat.verPessoal) throw new Error("Seu acesso não permite usar o Maicon Pessoal.");
      const corrigido = pedidoCorrigidoDaConversa(mensagens);
      if (corrigido) registrarCorrecao(emailChat, corrigido, mensagens.findLast(item => item?.role === "user")?.content, "pessoal");
      const mensagem = await conversarPessoal(mensagens, texto => enviar({ tipo: "texto", texto }), {
        email: emailChat, acesso: acessoChat, sinal: controle.signal,
      });
      if (mensagem.uso?.total > 0) registrarConsumo(emailChat, { ...mensagem.uso, modelo: mensagem.modelo || mensagem.uso.modelo }, req.body?.conversaId);
      const { uso, ...visivel } = mensagem;
      encerrado = true;
      enviar({ tipo: "fim", mensagem: acessoChat.papel === "admin" ? mensagem : visivel });
      res.end();
      return;
    }
    const pedido = [...mensagens].reverse().find((m) => m.role === "user")?.content;
    const pedidoDireto = !jaConsultou && !req.body?.relatorio && !req.body?.apresentacao && pedidoOperacional(mensagens);
    if (pedidoDireto) {
      let texto;
      if (Object.hasOwn(pedidoDireto,"numero") && !pedidoDireto.numero) {
        texto = "Qual é o número do processo?";
      } else {
        const pool = await conectar();
        const contexto = await contextoDosProcessos(pool,req.conta,req.body?.visao);
        if (pedidoDireto.acao==="alertaChegada") {
          if (!permissaoDaRotaIa(acessoChat,"/log/alertas","POST") || contexto.soVinculados) throw new FalhaPonte("Esta conta não tem acesso aos alertas do Log.",403);
          const processo = await processoAutorizado(pool,pedidoDireto.numero,contexto);
          const numero = String(processo.Numero_Processo).trim().toUpperCase();
          if (!/^[A-Z]{1,4}\d{2,6}-\d{2}$/.test(numero)) throw new FalhaPonte("Selecione um processo da operação para acompanhar.");
          if (!/^[IE]M/.test(numero)) throw new FalhaPonte("O alerta de previsão de chegada está disponível para processos marítimos.");
          salvarCamposLog(emailChat,numero,["Data_Previsao_Chegada_Navio"],true);
          texto = `Vou acompanhar a previsão de chegada do navio de [${numero}](/inteligencia?ferramenta=mapa&processo=${encodeURIComponent(numero)}). As mudanças aparecerão nos avisos do Log.`;
        } else if (pedidoDireto.acao === "atividadesSituacao") {
          if (!permissaoDaFerramenta(acessoChat, "andamento_atividade")) throw new FalhaPonte("Sua conta não tem permissão para esta consulta.", 403);
          const processo = await processoAutorizado(pool, pedidoDireto.numero, contexto);
          const resultado = await executarFuncao(pool, "andamento_atividade", { ...pedidoDireto, numero: processo.Numero_Processo }, {
            email: emailChat, papel: acessoChat.papel, acesso: acessoChat, recorte: contexto.recorte,
          });
          texto = resultado.texto;
        } else {
          texto = textoOperacional(await consultarInteligenciaComAcesso(pool,contexto,pedidoDireto,req));
          if (agente) registrarEtapaAgente(agente, "Inteligência", "Consulta concluída");
        }
      }
      encerrado = true;
      enviar({tipo:"fim",mensagem:{role:"assistant",content:texto}});
      res.end();
      return;
    }
    const conferencia = !jaConsultou && !req.body?.relatorio && pedidoConferenciaFaturamento(mensagens);
    if (conferencia) {
      let texto = "Qual é o número do processo que você quer conferir antes de faturar?";
      if (conferencia.numero) {
        const pool = await conectar();
        const contexto = await contextoDosProcessos(pool,req.conta,req.body?.visao);
        const resultado = await consultarInteligenciaComAcesso(pool,contexto,{acao:"custos",numero:conferencia.numero},req);
        texto = textoConferencia(resultado,conferencia.numero);
      }
      encerrado = true;
      enviar({tipo:"fim",mensagem:{role:"assistant",content:texto}});
      res.end();
      return;
    }
    const respostaDireta = !req.body?.relatorio && !req.body?.completo && !req.body?.apresentacao && !jaConsultou && respostaSemModelo(pedido);
    if (respostaDireta) {
      const texto = respostaDireta;
      encerrado = true;
      enviar({ tipo: "texto", texto });
      enviar({ tipo: "fim", mensagem: { role: "assistant", content: texto } });
      res.end();
      return;
    }
    if (pedido && !consultaDeAtividade(pedido) && !areaAtividades && !req.body?.relatorio && acessoChat.papel === "admin") {
      const preenchimento = pedidoPreencherCampo(mensagens);
      const tarefaPendente = motorBot.listar(emailChat).some((t) => ["aguardando", "pausada", "revisao", "falhou"].includes(t.estado) && t.etapas.some((e) => e.numero.toLowerCase() === preenchimento?.numero?.toLowerCase()));
      if (preenchimento && !tarefaPendente) {
        let texto = `Diga o valor que o bot deve digitar em ${preenchimento.campo} no processo ${preenchimento.numero}. Ele procura esse campo na tela do HeadCargo.`;
        if (preenchimento.valor) {
          const poolPreencher = await conectarHeadcargo();
          try {
            const r = await executarFuncao(poolPreencher, "comando_bot", { ...preenchimento, acao: "preencher" }, { email: emailChat, acesso: acessoChat, recorte: { visao: "atividades" } });
            texto = r.texto;
            if (r.tarefaId) texto = textoTarefa(await motorBot.aguardar(r.tarefaId, emailChat, { sinal: controle.signal, progresso: (status) => enviar({ tipo: "status", texto: status }) }));
          } finally {
            await poolPreencher.close().catch(() => {});
          }
        }
        encerrado = true;
        await escreverAosPoucos(enviar, texto);
        enviar({ tipo: "fim", mensagem: { role: "assistant", content: texto } });
        res.end();
        return;
      }
    }
    const recorteChat=acessoChat.papel==="admin" ? null : await recorteDoPedido(await conectar(),emailChat,nomeDaSessao(req));
    const soVinculados=Boolean(recorteChat?.soVinculados);
    const visaoDaRota = recorteChat?.visao ?? setorEfetivo(acessoChat, "geral", req.body?.visao);
    const financeiro = !jaConsultou && !req.body?.relatorio && !req.body?.apresentacao
      ? pedidoPendenciasFinanceiras(pedido, visaoDaRota) : null;
    if (financeiro) {
      const recorte = recorteChat ?? recorteDaVisao(visaoDaRota);
      if (recorte.soVinculados) throw new FalhaPonte(consultaLegadaSemVinculo, 403);
      const resultado = await executarFuncaoComAcesso(await conectar(), req, "painel_financeiro",
        { foco: "pendencias_cliente", cliente: financeiro.cliente }, { recorte, email: emailChat, acesso: acessoChat });
      registrarConsultaDoPedido(req, "painel_financeiro", resultado.sql || null);
      registrarEtapaAgente("financeiro", "HeadCargo", "Pendências financeiras do cliente");
      encerrado = true;
      enviar({ tipo: "fim", mensagem: { role: "assistant", content: resultado.texto, agente: "financeiro" } });
      res.end();
      return;
    }
    const areaPricing=recorteChat?.visao==="pricing"||acessoChat.papel==="admin"&&req.body?.visao==="pricing";
    if (!areaPricing && !soVinculados && !jaConsultou && pedido && !req.body?.relatorio) {
      const direta = await responderPorRegra(conectar, pedido, acessoChat.papel === "admin");
      if (direta) {
        registrarConsultaDoPedido(req, "consulta_de_processo", null);
        encerrado = true;
        await escreverAosPoucos(enviar, direta);
        enviar({ tipo: "fim", mensagem: { role: "assistant", content: direta } });
        res.end();
        return;
      }
      const continua = pedidoContinuacao(mensagens);
      const numeroRota = continua ? "" : numeroPedidoRota(mensagens);
      if (continua) {
        const poolDoc = await conectar();
        try {
          const resultado = await executarFuncao(poolDoc, continua.nome, continua.args, {
            recorte: {},
            email: emailChat,
            nome: nomeDaSessao(req),
            acesso: acessoChat,
          });
          const texto = typeof resultado?.texto === "string" ? resultado.texto : "";
          if (texto) {
            registrarConsultaDoPedido(req, continua.nome, resultado.sql || null);
            encerrado = true;
            await escreverAosPoucos(enviar, texto);
            enviar({ tipo: "fim", mensagem: { role: "assistant", content: texto } });
            res.end();
            return;
          }
        } finally {
          await poolDoc.close().catch(() => {});
        }
      }
      const modalAtividade = pedidoModalAtividade(mensagens);
      if (modalAtividade && acessoChat.papel === "admin" && !areaAtividades) {
        const poolModal = await conectar();
        try {
          const resultado = await executarFuncao(poolModal, modalAtividade.nome, modalAtividade.args, {
            recorte: { visao: "atividades" },
            email: emailChat,
            nome: nomeDaSessao(req),
            papel: acessoChat.papel,
            acesso: acessoChat,
          });
          const texto = typeof resultado?.texto === "string" ? resultado.texto : "";
          if (texto) {
            encerrado = true;
            await escreverAosPoucos(enviar, texto);
            enviar({ tipo: "fim", mensagem: { role: "assistant", content: texto } });
            res.end();
            return;
          }
        } finally {
          await poolModal.close().catch(() => {});
        }
      }
      if (numeroRota) {
        const poolRota = await conectar();
        try {
          const resultado = await executarFuncao(poolRota, "rota_processo", { numero: numeroRota }, {
            recorte: {},
            email: emailChat,
            nome: nomeDaSessao(req),
            acesso: acessoChat,
          });
          const texto = typeof resultado?.texto === "string" ? resultado.texto : "";
          if (texto) {
            encerrado = true;
            await escreverAosPoucos(enviar, texto);
            enviar({ tipo: "fim", mensagem: { role: "assistant", content: texto } });
            res.end();
            return;
          }
        } finally {
          await poolRota.close().catch(() => {});
        }
      }
    }
    let perfil = { encontrado: false, setor: "geral", cargo: "", semComissao: false, papeis: [] };
    try {
      const poolSetor = await conectar();
      try {
        perfil = await perfilDaConta(poolSetor, emailChat, nomeDaSessao(req));
      } finally {
        await poolSetor.close().catch(() => {});
      }
    } catch {
      perfil = { encontrado: false, setor: "geral", cargo: "", semComissao: false, papeis: [] };
    }
    const pedida = String(req.body?.visao ?? "");
    const visao = recorteChat?.visao ?? setorEfetivo(acessoChat, perfil.setor, pedida);
    const ultimaPergunta = [...mensagens].reverse().find((m) => m.role === "user")?.content ?? "";
    const anterior = mensagens.filter((m) => m.role === "user").slice(-2, -1)[0]?.content;
    const corrigido = pedidoCorrigidoDaConversa(mensagens);
    if (corrigido && acessoChat.verMemoria && !soVinculados) registrarCorrecao(emailChat, corrigido, ultimaPergunta, visao);
    const pedeMonitoramento = /monitorament/i.test(ultimaPergunta) && /tarefa|atividade/i.test(ultimaPergunta);
    if (!jaConsultou && pedeMonitoramento && visao === "ti" && !req.body?.relatorio) {
      const poolMonitor = await conectar();
      try {
        const resultado = await executarFuncao(poolMonitor, "monitoramentos_alterados", { dias: 7 }, {
          recorte: recorteDaVisao(visao, perfil),
          email: emailChat,
          nome: nomeDaSessao(req),
          acesso: acessoChat,
        });
        const texto = typeof resultado?.texto === "string" ? resultado.texto : "";
        if (texto) {
          encerrado = true;
          await escreverAosPoucos(enviar, texto);
          enviar({ tipo: "fim", mensagem: { role: "assistant", content: texto } });
          res.end();
          return;
        }
      } finally {
        await poolMonitor.close().catch(() => {});
      }
    }
    if (!soVinculados && !jaConsultou && perguntaMeuDia(ultimaPergunta) && !req.body?.relatorio && !req.body?.apresentacao) {
      const poolDia = await conectar();
      try {
        const resultado = await executarFuncao(poolDia, "meu_dia", {}, {
          recorte: recorteDaVisao(visao, perfil),
          email: emailChat,
          nome: nomeDaSessao(req),
          acesso: acessoChat,
        });
        const texto = typeof resultado?.texto === "string" ? resultado.texto : "";
        if (texto) {
          encerrado = true;
          await escreverAosPoucos(enviar, texto);
          enviar({ tipo: "fim", mensagem: { role: "assistant", content: texto } });
          res.end();
          return;
        }
      } finally {
        await poolDia.close().catch(() => {});
      }
    }
    const faltaPassagem = !jaConsultou && !req.body?.relatorio && !req.body?.apresentacao ? respostaPassagemIncompleta(ultimaPergunta) : "";
    if (faltaPassagem) {
      encerrado = true;
      await escreverAosPoucos(enviar, faltaPassagem);
      enviar({ tipo: "fim", mensagem: { role: "assistant", content: faltaPassagem } });
      res.end();
      return;
    }
    const pedidoVoo = !jaConsultou && !req.body?.relatorio && !req.body?.apresentacao ? pedidoPassagemDaConversa(mensagens) : null;
    if (pedidoVoo) {
      const texto = await pesquisarPassagens(pedidoVoo);
      encerrado = true;
      await escreverAosPoucos(enviar, texto);
      enviar({ tipo: "fim", mensagem: { role: "assistant", content: texto } });
      res.end();
      return;
    }
    const fichaCliente = !jaConsultou && !req.body?.relatorio && !req.body?.apresentacao ? pedidoFichaCliente(mensagens) : null;
    const relacaoClientes = !fichaCliente && !jaConsultou && !req.body?.relatorio && !req.body?.apresentacao ? pedidoRelacionamento(ultimaPergunta) : null;
    if (!areaPricing && !soVinculados && relacaoClientes) {
      const poolRelacao = await conectar();
      try {
        const resultado = await executarFuncao(poolRelacao, "relacionamento_clientes", { nivel: relacaoClientes.niveis.join(",") }, {
          recorte: recorteDaVisao(visao, perfil),
          email: emailChat,
          nome: nomeDaSessao(req),
          acesso: acessoChat,
        });
        const texto = typeof resultado?.texto === "string" ? resultado.texto : "";
        if (texto) {
          encerrado = true;
          await escreverAosPoucos(enviar, texto);
          enviar({ tipo: "fim", mensagem: { role: "assistant", content: texto } });
          res.end();
          return;
        }
      } finally {
        await poolRelacao.close().catch(() => {});
      }
    }
    if (!areaPricing && fichaCliente?.perguntar) {
      const texto = "Qual cliente você quer na ficha?";
      encerrado = true;
      await escreverAosPoucos(enviar, texto);
      enviar({ tipo: "fim", mensagem: { role: "assistant", content: texto } });
      res.end();
      return;
    }
    if (!areaPricing && !soVinculados && fichaCliente?.cliente) {
      const poolFicha = await conectar();
      try {
        const resultado = await executarFuncao(poolFicha, "processos_abertos_cliente", { cliente: fichaCliente.cliente }, {
          recorte: recorteDaVisao(visao, perfil),
          email: emailChat,
          nome: nomeDaSessao(req),
          acesso: acessoChat,
        });
        const texto = typeof resultado?.texto === "string" ? resultado.texto : "";
        if (texto) {
          encerrado = true;
          await escreverAosPoucos(enviar, texto);
          enviar({ tipo: "fim", mensagem: { role: "assistant", content: texto } });
          res.end();
          return;
        }
      } finally {
        await poolFicha.close().catch(() => {});
      }
    }
    const pedidoLog = pedidoLogDePessoa(mensagens);
    if (!jaConsultou && pedidoLog && visao === "ti" && !req.body?.relatorio) {
      const poolLog = await conectar();
      try {
        const resultado = await executarFuncao(poolLog, "log_recente", pedidoLog, {
          recorte: recorteDaVisao(visao, perfil),
          email: emailChat,
          nome: nomeDaSessao(req),
          acesso: acessoChat,
        });
        const texto = typeof resultado?.texto === "string" ? resultado.texto : "";
        if (texto) {
          encerrado = true;
          await escreverAosPoucos(enviar, texto);
          enviar({ tipo: "fim", mensagem: { role: "assistant", content: texto } });
          res.end();
          return;
        }
      } finally {
        await poolLog.close().catch(() => {});
      }
    }
    const projetoPedido = acessoChat.papel === "admin" && !req.body?.relatorio && !req.body?.apresentacao ? pedidoProjetoDaConversa(mensagens) : null;
    if (projetoPedido) {
      const poolProjeto = await conectar();
      try {
        const recorte = await recorteDoPedido(poolProjeto, emailChat, nomeDaSessao(req), String(req.body?.visao ?? ""));
        const resultado = await executarFuncao(poolProjeto, "projeto_tarefas", projetoPedido, {
          recorte,
          email: emailChat,
          nome: nomeDaSessao(req),
          papel: acessoChat.papel,
          acesso: acessoChat,
        });
        const texto = typeof resultado?.texto === "string" ? resultado.texto : "";
        if (texto) {
          encerrado = true;
          enviar({ tipo: "texto", texto });
          enviar({ tipo: "fim", mensagem: { role: "assistant", content: texto } });
          res.end();
          return;
        }
      } finally {
        await poolProjeto.close().catch(() => {});
      }
    }
    const orientacao = !jaConsultou && !req.body?.relatorio && !req.body?.apresentacao
      ? pedidoOrientacaoAtividades(ultimaPergunta, anterior) : null;
    let diagnosticoAtividades;
    if (orientacao && permissaoDaFerramenta(acessoChat, "pendencias")) {
      enviar({ tipo: "status", texto: "Conferindo os requisitos das suas atividades…" });
      const pool = await conectar();
      const vinculo = await usuarioPonteDaConta(pool, req.conta);
      const escopo = await contextoDosProcessos(pool, req.conta, pedida, vinculo, recorteChat);
      diagnosticoAtividades = await orientarAtividadesDaCarteira(pool, escopo, orientacao);
      if (agente) registrarEtapaAgente(agente, "HeadCargo", "Requisitos de atividades conferidos");
    }
    const mensagem = await conversar(mensagens, (texto) => enviar({ tipo: "texto", texto }), {
      completo: Boolean(req.body?.completo),
      relatorio: Boolean(req.body?.relatorio),
      etapa: ["consulta", "previa", "relatorio", "resposta"].includes(req.body?.etapa) ? req.body.etapa : "",
      sqlAprovado: String(req.body?.sqlAprovado || "").slice(0, 8000),
      apresentacao: Boolean(req.body?.apresentacao),
      sinal: controle.signal,
      papel: acessoChat.papel,
      acesso: acessoChat,
      soVinculados,
      acoesInteligencia:acoesDaInteligencia(acessoChat,visao),
      email: emailChat,
      setor: visao === "tudo" ? "admin" : visao,
      modalidade: modalidadeEfetiva(acessoChat, perfil, visao),
      diagnosticoAtividades,
      agente,
    });
    if (agente && !mensagem?.tool_calls?.length && mensagem?.uso?.total > 0) {
      registrarEtapaAgente(agente, "Modelo de linguagem", "Resposta redigida no chat");
    }
    if (acessoChat.fazerMemoria) gravarPreferenciaDita(emailChat, mensagem?.content, ultimaPergunta);
    if (mensagem?.uso?.total > 0) registrarConsumo(emailChat, { ...mensagem.uso, modelo: mensagem.modelo || mensagem.uso.modelo }, req.body?.conversaId);
    encerrado = true;
    const visivel = acessoChat.papel === "admin" || !mensagem?.uso
      ? mensagem
      : (({ uso: _uso, ...resto }) => resto)(mensagem);
    enviar({ tipo: "fim", mensagem: visivel });
    res.end();
  } catch (erro) {
    encerrado = true;
    if (!res.writableEnded) {
      if (erro?.name !== "AbortError") enviar({ tipo: "erro", erro: mensagemErro(erro) });
      res.end();
    }
  }
});

const ATALHOS_PRONTOS = [
  ["monitoramentos_alterados", { dias: 7 }, "ti"],
  ["painel_ti", { horas: 24 }, "ti"],
  ["log_recente", { horas: 24 }, "ti"],
  ["log_recente", { horas: 24, tipo: 2 }, "ti"],
  ["fila_setor", {}, "tudo"],
  ["processos_parados", { dias: 7 }, "tudo"],
  ["processos_parados", { dias: 7 }, "operacional"],
  ["prazos", { dias: 7 }, "tudo"],
  ["prazos", { dias: 7 }, "operacional"],
  ["documental_ce", { foco: "fila", caso: "ce" }, "documental"],
  ["documental_ce", { foco: "fila", caso: "im" }, "documental"],
];

function chaveAtalho(conexao, nome, args, visao) {
  const ambiente = conexao === poolPrincipal ? "principal" : "homologacao";
  return `${ambiente}:${chaveConsulta(nome, args, visao)}`;
}

async function calcularAtalho(nome, args, visao, conexao = poolPrincipal) {
  const pool = await conexao.conectar();
  const recorte = recorteDaVisao(visao, { semComissao: false });
  return executarFuncao(pool, nome, args, {
    recorte,
    email: "",
    nome: "",
    acesso: { papel: "admin", fazerLog: true },
    contas: nome === "painel_ti" ? listarContas() : [],
  });
}

let aquecendo = false;
async function aquecerAtalhos() {
  if (aquecendo) return;
  aquecendo = true;
  try {
    for (const [nome, args, visao] of ATALHOS_PRONTOS) {
      const chave = chaveAtalho(poolPrincipal, nome, args, visao);
      try {
        guardarConsulta(chave, await calcularAtalho(nome, args, visao));
      } catch (erro) {
        console.error(`Atalho ${nome}:`, erro?.message || erro);
      }
    }
    console.log("Atalhos prontos.");
  } finally {
    aquecendo = false;
  }
}

app.post("/api/ia/funcoes", async (req, res) => {
  try {
    const pergunta = String(req.body?.pergunta || "");
    const perguntaPessoal = perguntaMeusProcessosAbertos(pergunta);
    const atrasosDaCarteira = perguntaAtrasosDaCarteira(pergunta, req.body?.perguntaAnterior);
    const funcao = atrasosDaCarteira ? "pendencias" : perguntaPessoal ? "processos_abertos" : String(req.body?.funcao ?? "");
    const args = atrasosDaCarteira ? { escopo: "atrasadas", carteira: true } : perguntaPessoal ? {} : req.body?.args ?? {};
    if (funcao === "montar_proposta" && pedidoFichaCliente([
      { role: "user", content: req.body?.perguntaAnterior },
      { role: "user", content: pergunta },
    ])) {
      return res.status(400).json({ erro: "O pedido é de ficha do cliente. Use a consulta de ficha." });
    }
    const agente = agenteDoPedido(pergunta, req.body?.perguntaAnterior);
    if (agente && (BOT_ATIVIDADES.has(funcao) || atividadeComAcao(funcao, args) || funcao === "enviar_followup")) {
      return res.status(403).json({ erro: "Esta consulta do agente setorial está disponível somente para leitura." });
    }
    const carteiraPessoal = funcao === "processos_abertos" && (perguntaPessoal || args.escopo === "meus");
    const visaoPedida = String(req.body?.visao ?? "");
    const email = emailDaSessao(req);
    const acesso = permissaoDe(email);
    const visaoCache = !carteiraPessoal && !atrasosDaCarteira && acesso.papel === "admin" ? visaoPedida : "";
    const consultaDoBot = ["comando_bot", "painel_excecoes"].includes(funcao);
    const conexao = consultaDoBot ? poolHeadcargo : poolPrincipal;
    const chave = chaveAtalho(conexao, funcao, args, visaoCache);
    const guardado = visaoCache ? consultaEmCache(chave) : null;
    if (guardado?.valor) {
      if (typeof guardado.valor?.sql === "string") registrarConsultaDoPedido(req, funcao, guardado.valor.sql);
      if (!consultaFresca(guardado) && !guardado.atualizando) {
        guardado.atualizando = true;
        calcularAtalho(funcao, args, visaoCache, conexao)
          .then((valor) => guardarConsulta(chave, valor))
          .catch(() => {})
          .finally(() => {
            const atual = consultaEmCache(chave);
            if (atual) atual.atualizando = false;
          });
      }
      if (agente) registrarEtapaAgente(agente, "Consulta armazenada", funcao);
      res.json(guardado.valor);
      return;
    }
    let resultado;
    let ultimoErro;
    for (let tentativa = 0; tentativa < 3; tentativa += 1) {
      const pool = await conexao.conectar();
      try {
        const recorte = await recorteDoPedido(pool, email, nomeDaSessao(req), visaoPedida);
        resultado = await executarFuncaoComAcesso(pool, req, funcao, args, {
          recorte,
          email,
          nome: nomeDaSessao(req),
          acesso,
          carteiraPessoal,
          contas: funcao === "painel_ti" ? listarContas() : [],
          pergunta,
          gmailToken: funcao === "montar_proposta" ? await acessoGmailDuravel(emailDaSessao(req)).catch(() => "") || await tokenParaGmail(req) : "",
        });
        const visaoReal = recorte.visao === "tudo" ? "tudo" : recorte.visao;
        if (!carteiraPessoal && !recorte.soVinculados && ATALHOS_PRONTOS.some(([nome, , visao]) => nome === funcao && visao === visaoReal)) {
          guardarConsulta(chaveAtalho(conexao, funcao, args, visaoReal), resultado);
        }
        const areaUso = visaoReal && visaoReal !== "tudo" ? visaoReal : visaoPedida || "geral";
        const tabelasUso = new Set();
        if (args?.tabela) tabelasUso.add(String(args.tabela));
        const sqlTexto = typeof args?.sql === "string" ? args.sql : "";
        for (const achado of sqlTexto.matchAll(/\b(?:FROM|JOIN)\s+([A-Za-z_][A-Za-z0-9_]*)/gi)) tabelasUso.add(achado[1]);
        for (const tabela of tabelasUso) registrarUsoVisao(areaUso, tabela, args?.campo);
        if (typeof resultado?.sql === "string") registrarConsultaDoPedido(req, funcao, resultado.sql);
        if (agente) registrarEtapaAgente(agente, "HeadCargo", funcao);
        res.json(resultado);
        return;
      } catch (erro) {
        ultimoErro = erro;
        if (!falhaDeConexao(erro) || tentativa === 2) throw erro;
        await conexao.renovar(pool);
      }
    }
    throw ultimoErro;
  } catch (erro) {
    res.status(400).json({ erro: mensagemErro(erro) });
  }
});

app.get("/api/processo", async (req, res) => {
  let pool;
  try {
    const numeroBruto = String(req.query.numero ?? "").trim().replace(/\s+/g, " ");
    const formato = numeroBruto.match(/^([A-Za-z]{1,4}\d{2,6}-\d{2})(?:\s+teste)?$/i);
    if (!formato) throw new Error("Número de processo inválido.");
    const codigo = formato[1].toUpperCase();
    let numero = /\steste$/i.test(numeroBruto) ? `${codigo} teste` : codigo;
    const admin = permissaoDe(emailDaSessao(req)).papel === "admin";
    if (/\steste$/i.test(numero) && !admin) throw new Error("Processo de teste só pode ser pedido por um administrador.");
    pool = await conectar();
    const escopo = await contextoDosProcessos(pool,req.conta,req.query.visao);
    if (escopo.soVinculados) {
      const house=await processoAutorizado(pool,numero,escopo);
      return res.json({numero,house:filtrarLinhas([house],escopo.recorte),master:[]});
    }
    const sqlHouse =
      `SELECT DISTINCT TOP 5
    Lhs.IdLogistica_House AS IdLogistica_House,
    Lhs.IdLogistica_Master AS IdLogistica_Master,
    Lhs.IdProjeto_Atividade AS IdProjeto_Atividade,
    Lhs.Numero_Processo AS Numero_Processo,
    Lhs.Referencia_Cliente AS Referencia_Cliente,
    Lhs.Data_Abertura_Processo AS Data_Abertura,
    Cli.Nome AS Cliente,
    Imp.Nome AS Importador,
    Exp.Nome AS Exportador,
    Ven.Nome AS Vendedor,
    Sta.Descricao AS Situacao
FROM mov_Logistica_House Lhs
LEFT OUTER JOIN cad_Pessoa Cli ON Cli.IdPessoa = Lhs.IdCliente
LEFT OUTER JOIN cad_Pessoa Imp ON Imp.IdPessoa = Lhs.IdImportador
LEFT OUTER JOIN cad_Pessoa Exp ON Exp.IdPessoa = Lhs.IdExportador
LEFT OUTER JOIN cad_Pessoa Ven ON Ven.IdPessoa = Lhs.IdVendedor
LEFT OUTER JOIN cad_Status_Processo_Logistico Sta ON Sta.IdStatus_Processo_Logistico = Lhs.IdStatus_Processo_Logistico
WHERE Lhs.Numero_Processo = @n`;
    const consultar = async (valor) => {
      const houseReq = pool.request();
      houseReq.input("n", sql.VarChar(40), valor);
      const house = await houseReq.query(sqlHouse);
      const masterReq = pool.request();
      masterReq.input("n", sql.VarChar(40), valor);
      const master = await masterReq.query(
        `Select Top 5 IdLogistica_Master, Numero_Processo
         From mov_Logistica_Master Where Numero_Processo = @n`,
      );
      return { house, master };
    };
    let encontrado = await consultar(numero);
    if (!encontrado.house.recordset.length && !encontrado.master.recordset.length && admin && !/\steste$/i.test(numero)) {
      const teste = await consultar(`${numero} teste`);
      if (teste.house.recordset.length || teste.master.recordset.length) {
        numero = `${numero} teste`;
        encontrado = teste;
      }
    }
    salvarConsulta(sqlHouse, "localizar_processo");
    registrarConsultaDoPedido(req, "localizar_processo", sqlHouse);
    const recorte = await recorteDoPedido(pool, emailDaSessao(req), nomeDaSessao(req), req.query.visao);
    const houseFiltrado = filtrarLinhas(encontrado.house.recordset, recorte);
    res.json({
      numero,
      sql: sqlHouse.replace("@n", `N'${numero.replace(/'/g, "''")}'`),
      house: houseFiltrado,
      master: encontrado.master.recordset,
    });
  } catch (erro) {
    res.status(400).json({ erro: mensagemErro(erro) });
  } finally {
    await pool?.close().catch(() => {});
  }
});

const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;
const OCULTAS = /^(xml|Dados|Dados_Arquivo|Dados_Registro|Hash|Senha.*|Arquivo|Imagem|Foto)$/i;
const LIMITE_LINHAS_DADOS = 20;

app.post("/api/dados", async (req, res) => {
  let pool;
  try {
    const tabela = String(req.body?.tabela ?? "").trim();
    if (!IDENT.test(tabela)) throw new Error("Tabela inválida.");
    const filtros = Array.isArray(req.body?.filtros) ? req.body.filtros : [];
    if (!filtros.length) throw new Error("Informe ao menos um filtro campo = valor.");
    pool = await conectar();

    const colsReq = pool.request();
    colsReq.input("t", sql.NVarChar(128), tabela);
    const cols = await colsReq.query(
      `Select Column_Name as Nome, Data_Type as Tipo From Information_Schema.Columns Where Table_Name = @t Order By Ordinal_Position`,
    );
    if (!cols.recordset.length) throw new Error(`Tabela ${tabela} não existe.`);
    const existentes = new Map(cols.recordset.map((c) => [c.Nome.toLowerCase(), c]));

    const pedidas = (Array.isArray(req.body?.colunas) ? req.body.colunas : [])
      .map((c) => existentes.get(String(c).trim().toLowerCase())?.Nome)
      .filter(Boolean)
      .filter((n) => !OCULTAS.test(n) && !/binary|image/i.test(existentes.get(n.toLowerCase()).Tipo))
      .slice(0, 8);
    if (!pedidas.length) {
      throw new Error("Informe até 8 colunas de negócio. Não peça a tabela inteira nem uma lista de códigos Id*.");
    }
    const selecionadas = pedidas;
    const recorte = await recorteDoPedido(pool, emailDaSessao(req), nomeDaSessao(req), req.body?.visao);
    const bloqueio = motivoBloqueio(selecionadas.join(" "), recorte);
    if (bloqueio) throw new Error(bloqueio);

    const consulta = pool.request();
    const where = [];
    const whereVisivel = [];
    filtros.forEach((f, i) => {
      const col = existentes.get(String(f?.campo ?? "").trim().toLowerCase());
      if (!col) throw new Error(`Campo ${f?.campo} não existe em ${tabela}.`);
      const valor = String(f?.valor ?? "").trim();
      if (!valor) throw new Error(`Valor vazio para ${col.Nome}.`);
      consulta.input(`f${i}`, sql.NVarChar(200), valor);
      const literal = `N'${valor.replace(/'/g, "''")}'`;
      where.push(f?.contem ? `Tab.[${col.Nome}] Like '%' + @f${i} + '%'` : `Tab.[${col.Nome}] = @f${i}`);
      whereVisivel.push(f?.contem ? `Tab.${col.Nome} Like '%' + ${literal} + '%'` : `Tab.${col.Nome} = ${literal}`);
    });
    const comando = `SELECT TOP ${LIMITE_LINHAS_DADOS}
    ${selecionadas.map((n) => `Tab.[${n}]`).join(",\n    ")}
FROM [${tabela}] Tab
WHERE ${where.join("\n    AND ")}`;
    const r = await consulta.query(comando.replace(/\n/g, " "));
    const sqlVisivel = `SELECT TOP ${LIMITE_LINHAS_DADOS}
    ${selecionadas.map((n) => `Tab.${n} AS ${n}`).join(",\n    ")}
FROM ${tabela} Tab
WHERE ${whereVisivel.join("\n    AND ")}`;
    salvarConsulta(sqlVisivel, "consultar_dados");
    registrarConsultaDoPedido(req, "consultar_dados", sqlVisivel);

    const linhas = r.recordset.map((linha, i) => ({
      id: String(i + 1),
      campos: selecionadas.map((nome) => ({ nome, valor: linha[nome] == null ? "" : linha[nome] instanceof Date ? iso(linha[nome]) : String(linha[nome]).trim() })),
    }));
    await enriquecerNomes(pool, linhas, null);
    res.json({
      tabela,
      sql: sqlVisivel,
      total: linhas.length,
      limite: LIMITE_LINHAS_DADOS,
      linhas: filtrarLinhas(
        linhas.map((l) =>
          Object.fromEntries(
            l.campos
              .filter((c) => c.valor !== "")
              .map((c) => [c.nome, c.valorExibicao ? `${c.valorExibicao} (${c.valor})` : c.valor]),
          ),
        ),
        recorte,
      ),
    });
  } catch (erro) {
    res.status(400).json({ erro: mensagemErro(erro) });
  } finally {
    await pool?.close().catch(() => {});
  }
});

app.get("/api/catalogo/tabelas", async (req, res) => {
  let pool;
  try {
    const termo = String(req.query.termo ?? "").trim();
    if (!/^[A-Za-z0-9_]{2,60}$/.test(termo)) throw new Error("Termo inválido (use letras, números ou _).");
    pool = await conectar();
    const r = pool.request();
    r.input("termo", sql.NVarChar(80), `%${termo}%`);
    const tabelas = await r.query(
      `Select TABLE_NAME as Tabela From INFORMATION_SCHEMA.TABLES
       Where TABLE_TYPE = 'BASE TABLE' And TABLE_SCHEMA = 'dbo' And TABLE_NAME Like @termo
       Order By TABLE_NAME`,
    );
    const visao = String(req.query.visao ?? "geral");
    res.json({ tabelas: ordenarTabelas(visao, tabelas.recordset.map((t) => t.Tabela)) });
  } catch (erro) {
    res.status(400).json({ erro: mensagemErro(erro) });
  } finally {
    await pool?.close().catch(() => {});
  }
});

app.post("/api/catalogo/colunas", async (req, res) => {
  let pool;
  try {
    const tabelas = (Array.isArray(req.body?.tabelas) ? req.body.tabelas : [])
      .map((t) => String(t).trim().replace(/^dbo\./i, ""))
      .filter((t) => IDENT.test(t))
      .slice(0, 6);
    if (!tabelas.length) throw new Error("Informe ao menos uma tabela.");
    pool = await conectar();
    const r = pool.request();
    const ph = tabelas.map((t, i) => {
      r.input(`t${i}`, sql.NVarChar(128), t);
      return `@t${i}`;
    });
    const colunas = await r.query(
      `Select c.TABLE_NAME as Tabela, c.COLUMN_NAME as Coluna, c.DATA_TYPE as Tipo,
         c.CHARACTER_MAXIMUM_LENGTH as Tamanho, c.IS_NULLABLE as Nulo,
         Case When pk.COLUMN_NAME Is Not Null Then 'PK' Else '' End as Chave,
         fk.REFERENCED_TABLE as Ref_Tabela, fk.REFERENCED_COLUMN as Ref_Coluna
       From INFORMATION_SCHEMA.COLUMNS c
       Left Join (
         Select ku.TABLE_SCHEMA, ku.TABLE_NAME, ku.COLUMN_NAME
         From INFORMATION_SCHEMA.TABLE_CONSTRAINTS tc
         Join INFORMATION_SCHEMA.KEY_COLUMN_USAGE ku
           On tc.CONSTRAINT_NAME = ku.CONSTRAINT_NAME And tc.TABLE_SCHEMA = ku.TABLE_SCHEMA
         Where tc.CONSTRAINT_TYPE = 'PRIMARY KEY'
       ) pk On pk.TABLE_SCHEMA = c.TABLE_SCHEMA And pk.TABLE_NAME = c.TABLE_NAME And pk.COLUMN_NAME = c.COLUMN_NAME
       Left Join (
         Select OBJECT_SCHEMA_NAME(fk.parent_object_id) as TABLE_SCHEMA, OBJECT_NAME(fk.parent_object_id) as TABLE_NAME,
           pc.name as COLUMN_NAME, OBJECT_NAME(fk.referenced_object_id) as REFERENCED_TABLE, rc.name as REFERENCED_COLUMN
         From sys.foreign_keys fk
         Join sys.foreign_key_columns fkc On fkc.constraint_object_id = fk.object_id
         Join sys.columns pc On pc.object_id = fkc.parent_object_id And pc.column_id = fkc.parent_column_id
         Join sys.columns rc On rc.object_id = fkc.referenced_object_id And rc.column_id = fkc.referenced_column_id
       ) fk On fk.TABLE_SCHEMA = c.TABLE_SCHEMA And fk.TABLE_NAME = c.TABLE_NAME And fk.COLUMN_NAME = c.COLUMN_NAME
       Where c.TABLE_SCHEMA = 'dbo' And c.TABLE_NAME In (${ph.join(",")})
       Order By c.TABLE_NAME, c.ORDINAL_POSITION`,
    );
    res.json({ colunas: colunas.recordset });
  } catch (erro) {
    res.status(400).json({ erro: mensagemErro(erro) });
  } finally {
    await pool?.close().catch(() => {});
  }
});

const LIMITE_LINHAS_SQL = 5000;

function registrarConsultaDoPedido(req, origem, sql) {
  try {
    registrarConsultaFeita({
      email: emailDaSessao(req),
      conversaId: req.body?.conversaId || req.query?.conversaId,
      origem,
      sql,
    });
  } catch {
    /* o registro da consulta não impede a resposta */
  }
}

app.post("/api/sql", async (req, res) => {
  let pool;
  try {
    const pedido = String(req.body?.pergunta ?? "");
    const adminSql = permissaoDe(emailDaSessao(req)).papel === "admin";
    const base = sqlSemExcecao(sqlDoPeriodo(String(req.body?.sql ?? ""), pedido, calendarioAtual()), pedido, { admin: adminSql });
    const texto = sqlParaExecutar(base, pedido, Boolean(req.body?.previa));
    if (!texto) throw new Error("SQL vazio.");
    if (/\blimit\s+\d/i.test(texto)) throw new Error("No SQL Server use TOP, não LIMIT.");
    if (/select\s+(top\s+\d+\s+)?\*\s+from/i.test(texto)) {
      throw new Error("Não use SELECT *. Leia as colunas com listar_colunas e selecione só as necessárias.");
    }
    pool = await conectar();
    const recorte = await recorteDoPedido(pool, emailDaSessao(req), nomeDaSessao(req), req.body?.visao);
    const bloqueio = motivoBloqueio(texto, recorte);
    if (bloqueio) throw new Error(bloqueio);
    const nomeado = await nomearSql(pool, texto).catch(() => texto);
    let r;
    let sqlExecutado = nomeado;
    try {
      r = await consultarSql(nomeado);
    } catch (erro) {
      if (nomeado !== texto) {
        sqlExecutado = texto;
        r = await consultarSql(texto);
      } else if (/cannot be selected as DISTINCT/i.test(erro?.message || "")) {
        sqlExecutado = texto.replace(/\bdistinct\b/i, "");
        r = await consultarSql(sqlExecutado);
      } else {
        throw erro;
      }
    }
    salvarConsulta(sqlExecutado, "executar_sql");
    registrarConsultaDoPedido(req, "executar_sql", sqlExecutado);
    const agente = agenteDoPedido(pedido, req.body?.perguntaAnterior);
    if (agente) registrarEtapaAgente(agente, "HeadCargo", "Consulta de dados executada");
    const linhas = filtrarLinhas(
      (r.recordset ?? []).map((l) =>
        Object.fromEntries(Object.entries(l).map(([k, v]) => [k, v instanceof Date ? iso(v) : v])),
      ),
      recorte,
    );
    const calculos = textoCalculos(linhas, {
      truncado: linhas.length > LIMITE_LINHAS_SQL,
      janela: /\bover\s*\(/i.test(sqlExecutado),
    });
    res.json({
      sql: sqlExecutado,
      total: linhas.length,
      truncado: linhas.length > LIMITE_LINHAS_SQL,
      ...(calculos ? { calculos } : {}),
      linhas: linhas.slice(0, LIMITE_LINHAS_SQL),
    });
  } catch (erro) {
    res.status(400).json({ erro: mensagemErro(erro) });
  } finally {
    await pool?.close().catch(() => {});
  }
});

app.get("/api/ia/consumo", (req, res) => {
  if (!soAdmin(emailDaSessao(req))) return res.status(403).json({ erro: "Só o administrador vê o consumo." });
  res.json(resumoConsumo("openai"));
});

app.get("/api/ia/saldo", async (req, res) => {
  if (!soAdmin(emailDaSessao(req))) return res.status(403).json({ erro: "Só o administrador vê o consumo." });
  res.json(await saldoIa());
});

function modalidadeEfetiva(acesso, perfil, visao) {
  if (acesso?.papel === "admin") return "";
  const manual = String(acesso?.modalidadeManual ?? "auto");
  if (manual === "todas") return "";
  if (["IA", "EA", "IM", "EM"].includes(manual)) return manual;
  if (visao !== perfil?.setor || !["operacional","documental"].includes(visao)) return "";
  const detectada = String(perfil?.modalidade ?? "");
  return ["IA", "EA", "IM", "EM"].includes(detectada) ? detectada : "";
}

function setorEfetivo(acesso, perfilSetor, visaoPedida) {
  if (acesso?.papel === "admin") {
    const pedida = String(visaoPedida ?? "");
    return SETORES_PROCESSOS.includes(pedida) || pedida==="tudo" ? pedida : "tudo";
  }
  if (SETORES_PROCESSOS.includes(acesso?.setorManual)) return acesso.setorManual;
  return perfilSetor || "geral";
}

function setorCadastrado(acesso, perfil) {
  if (SETORES_PROCESSOS.includes(acesso.setorManual)) return acesso.setorManual;
  return perfil.encontrado ? perfil.setor : "geral";
}

function emailDaConta(valor) {
  const email = String(valor ?? "").trim().toLowerCase();
  if (!email || !email.includes("@") || email.length > 180) return "";
  return email;
}

function emailDaSessao(req) {
  return req.conta.email;
}

function nomeDaSessao(req) {
  return req.conta.nome;
}

async function recorteDoPedido(pool, email, nome, visaoPedida) {
  const conta = emailDaConta(email);
  const acesso = conta ? permissaoDe(conta) : { papel: "usuario" };
  let perfil = { setor: "geral", semComissao: false };
  if (conta) {
    try {
      perfil = await perfilDaConta(pool, conta, nome);
    } catch {
      perfil = { setor: "geral", semComissao: false };
    }
  }
  const pedida = String(visaoPedida ?? "");
  const visao = setorEfetivo(acesso, perfil.setor, pedida);
  const setorManual = SETORES_PROCESSOS.includes(acesso.setorManual);
  let setorDaRegra = setorManual || perfil.encontrado ? visao : "";
  if (acesso.papel!=="admin" && !setorManual && setorDaRegra==="gerencia" && acesso.escopoProcessos!=="amplo") {
    const vinculo=await usuarioPonteDaConta(pool,{email:conta,nome}).catch(()=>null);
    if (!vinculo || vinculo.idPessoa!==perfil.idPessoa) setorDaRegra="";
  }
  const setorCadastro = setorCadastrado(acesso, perfil);
  return { ...recorteDaVisao(visao, perfil), setorCadastro, modalidade: modalidadeEfetiva(acesso, perfil, visao),
    soVinculados: limitarProcessos(acesso,setorDaRegra) };
}

app.get("/api/conversas", (req, res) => {
  const email = emailDaSessao(req);
  res.json({ conversas: listarConversas(email, req.query.q, permissaoDe(email).verPessoal ? undefined : false) });
});

app.post("/api/conversas", (req, res) => {
  const email = emailDaSessao(req);
  const titulo = String(req.body?.titulo ?? "Nova conversa");
  if (!permissaoDe(email).verPessoal && agenteDoPedido(titulo) === "pessoal") {
    return res.status(403).json({ erro: "Seu acesso não permite usar o Maicon Pessoal." });
  }
  res.json(criarConversa(email, titulo));
});

app.get("/api/conversas/:id", (req, res) => {
  const email = emailDaSessao(req);
  const conversa = lerConversa(req.params.id, email, permissaoDe(email).verPessoal) || (soAdmin(email) ? lerConversaAlheia(req.params.id) : null);
  if (!conversa) return res.status(404).json({ erro: "Conversa não encontrada." });
  res.json(conversa);
});

app.put("/api/conversas/:id", (req, res) => {
  const email = emailDaSessao(req);
  const lista = Array.isArray(req.body?.mensagens) ? req.body.mensagens : [];
  let salva;
  try {
    salva = salvarConversa(req.params.id, email, req.body?.titulo, lista, permissaoDe(email).verPessoal, req.body?.preservarAnterior === true);
  } catch (erro) {
    if (erro.status !== 403) throw erro;
    return res.status(403).json({ erro: erro.message });
  }
  if (!salva) return res.status(404).json({ erro: "Conversa não encontrada." });
  try {
    const perguntasDoChat = lista.filter((item) => !item?.procedimentos);
    if (!salva.pessoal && perguntasDoChat.length && req.body?.visao !== "qualidade") {
      observarConversa(email, req.body?.visao, perguntasDoChat);
    }
  } catch {
    /* a conversa já foi salva; a lição pode entrar na próxima leitura */
  }
  res.json(salva);
});

app.delete("/api/conversas", (req, res) => {
  const email = emailDaSessao(req);
  apagarConversas(email, permissaoDe(email).verPessoal);
  res.json({ ok: true });
});

app.delete("/api/conversas/:id", (req, res) => {
  const email = emailDaSessao(req);
  if (!apagarConversa(req.params.id, email, permissaoDe(email).verPessoal)) return res.status(404).json({ erro: "Conversa não encontrada." });
  res.json({ ok: true });
});

app.get("/api/acesso", async (req, res) => {
  let email;
  let acesso;
  try {
    email = emailDaSessao(req);
    acesso = permissaoDe(email);
    registrarConta(email, nomeDaSessao(req), req.conta?.foto || req.query?.foto || "");
  } catch (erro) {
    res.status(400).json({ erro: mensagemErro(erro) });
    return;
  }
  if (acesso.removida) return res.status(403).json({ erro: "Seu acesso à IA foi removido.", removida: true });
  let perfil = { encontrado: false, setor: "geral", cargo: "", semComissao: false, papeis: [] };
  let pool;
  try {
    pool = await conectar();
    perfil = await perfilDaConta(pool, email, nomeDaSessao(req));
  } catch {
    perfil = { encontrado: false, setor: "geral", cargo: "", semComissao: false, papeis: [] };
  } finally {
    await pool?.close().catch(() => {});
  }
  const setor = acesso.papel === "admin" ? perfil.setor : setorEfetivo(acesso, perfil.setor, "");
  const modalidade = modalidadeEfetiva(acesso, perfil, setor);
  const setorDaRegra=SETORES_PROCESSOS.includes(acesso.setorManual)||perfil.encontrado?setor:"";
  const soVinculados=limitarProcessos(acesso,setorDaRegra);
  let foto = fotoDaConta(email);
  const tokenGoogle = String(req.conta?.token || "").trim();
  if (tokenGoogle && (!foto || fotoPadrao(foto))) {
    foto = (await puxarFotoDaConta(email, tokenGoogle)) || foto;
  }
  const { idPessoa:_idPessoa,...perfilVisivel }=perfil;
  res.set("Cache-Control","no-store").json({ ...perfilVisivel, ...capacidadesNoEscopo(acesso,soVinculados,setor), email, setor, modalidade, papel: acesso.papel, foto,
    verCerebroIa: podeVerCerebroIa(acesso, { visao: "ti", setorCadastro: setorCadastrado(acesso, perfil) }),
    editarModelosPdf: podeEditarModelosPdf(acesso, { visao: "ti", setorCadastro: setorCadastrado(acesso, perfil) }),
    acoesInteligencia:acoesDaInteligencia(acesso,setor) });
});

app.post("/api/tour/primeiro-acesso", (req, res) => {
  const email = emailDaSessao(req);
  if (!email) return res.status(401).json({ erro: "Entre no Maicon para iniciar o tour." });
  res.set("Cache-Control", "no-store").json({ abrir: registrarPrimeiroTour(email) });
});

async function testarConexaoSql(abrir, prazo = 4000) {
  const inicio = Date.now();
  let relogio;
  const limite = new Promise((_, falhar) => { relogio = setTimeout(() => falhar(new Error("tempo")), prazo); });
  try {
    const pool = await Promise.race([abrir(), limite]);
    await Promise.race([pool.request().query("SELECT 1 AS ok"), limite]);
    return { estado: "ok", detalhe: `Respondeu em ${Date.now() - inicio} ms.` };
  } catch (erro) {
    return { estado: "erro", detalhe: erro?.message === "tempo" ? "Não respondeu dentro de 4 segundos." : "Falhou no teste de conexão." };
  } finally {
    clearTimeout(relogio);
  }
}

app.get("/api/ia/cerebro", async (req, res) => {
  res.set("Cache-Control", "no-store");
  const email = emailDaSessao(req);
  if (!email) return res.status(401).json({ erro: "Entre no Maicon para abrir o MAICON MIND UNIVERSE." });
  try {
    const acesso = permissaoDe(email);
    const perfil = acesso.papel === "admin" || SETORES_PROCESSOS.includes(acesso.setorManual)
      ? {} : await perfilDaConta(await conectar(), email, nomeDaSessao(req));
    const recorte = { visao: setorEfetivo(acesso, perfil.setor, req.query.visao), setorCadastro: setorCadastrado(acesso, perfil) };
    if (!podeVerCerebroIa(acesso, recorte)) {
      return res.status(403).json({ erro: "Esta visão é exclusiva do TI." });
    }
    const provedor = filaDeChaves([])[0]?.provedor;
    const sql = destinoSqlPrincipal();
    const headcargoConfigurado = !!(sql.servidor && sql.banco && sql.usuario && sql.senha);
    const botEmHomologacao = poolHeadcargo !== poolPrincipal;
    const [principal, bot] = await Promise.all([
      headcargoConfigurado ? testarConexaoSql(conectar) : null,
      botEmHomologacao ? testarConexaoSql(conectarHeadcargo) : null,
    ]);
    const nomeProvedor = provedor === "openai" ? "OpenAI" : null;
    res.json({
      atualizado: new Date().toISOString(),
      modelo: provedor === "openai" ? MODELO_OPENAI : null,
      provedor: nomeProvedor,
      headcargoConfigurado,
      botEmHomologacao,
      saude: {
        headcargo: principal ?? { estado: "erro", detalhe: "Configuração do SQL Server incompleta." },
        bot: bot ? (bot.estado === "ok" ? { estado: "aviso", detalhe: `Executando na homologação · ${bot.detalhe.toLowerCase()}` } : bot)
          : principal ?? { estado: "erro", detalhe: "Depende da conexão com o HeadCargo." },
        gmail: req.conta?.token ? { estado: "ok", detalhe: "Autorização do Google ativa nesta sessão." } : { estado: "inativo", detalhe: "Esta conta ainda não autorizou o Gmail." },
        modelo: nomeProvedor ? { estado: "ok", detalhe: `Chave ativa da ${nomeProvedor}.` } : { estado: "erro", detalhe: "Nenhuma chave de IA ativa no servidor." },
      },
      memoria: lerMemoria().preferencias,
      agentes: catalogoDosAgentes(),
      catalogoHeadcargo: resumoCatalogo(),
      etapasAgentes: etapasRecentesDosAgentes(),
      contagemAgentes: contagemDosAgentes(),
      totalConversas: contarConversas(email, false),
      conversas: listarConversas(email, "", false),
      caminhos: caminhosRecentes(email, 8, false),
      ...(acesso.verPessoal ? {
        totalConversasPessoais: contarConversas(email, true),
        conversasPessoais: listarConversas(email, "", true),
        caminhosPessoais: caminhosRecentes(email, 8, true),
        tarefasPessoais: tarefasNoMind(email),
      } : {}),
      consultas: consultasRecentes(email, acesso.verPessoal),
      ...inventarioAprendizado(email, 90),
    });
  } catch {
    res.status(503).json({ erro: "Não foi possível carregar as conexões e os aprendizados." });
  }
});

app.get("/api/contas", async (req, res) => {
  const email = emailDaSessao(req);
  if (permissaoDe(email).papel !== "admin") return res.status(403).json({ erro: "Só o administrador gerencia as contas." });
  const atuais = listarContas();
  const faltam = atuais.filter((conta) => !conta.foto).map((conta) => conta.email);
  if (faltam.length) {
    try {
      await completarFotos(faltam);
    } catch {
      /* a lista segue com a inicial quando o Google não responde */
    }
  }
  res.set("Cache-Control", "no-store").json({ contas: faltam.length ? listarContas() : atuais });
});

app.post("/api/contas/previa-acesso",async (req,res)=>{
  if (!soAdmin(emailDaSessao(req))) return res.status(403).json({erro:"Só o administrador pode consultar permissões de outras contas."});
  const email=emailDaConta(req.body?.email);
  const conta=listarContas().find(item=>item.email===email);
  if (!conta) return res.status(404).json({erro:"Conta não encontrada."});
  const campos=["papel","nivelIa","setorManual","modalidadeManual","escopoProcessos","verChat","verPessoal","verInteligencia",
    "verPendencias","verLog","verMemoria","verConsulta","fazerLog","fazerMemoria","fazerSql","fazerRelatorio","fazerExcel","ajustesInteligencia"];
  const ajustes=Object.fromEntries(campos.filter(campo=>Object.hasOwn(req.body?.ajustes??{},campo))
    .map(campo=>[campo,req.body.ajustes[campo]]));
  const acesso=acessoEfetivoIa(conta.adminFixo?conta:{...conta,...ajustes});
  let perfil={encontrado:false,setor:"geral",equipes:[],equipesDisponiveis:false};
  try { perfil=await perfilDaConta(await conectar(),email,conta.nome); }
  catch { /* a prévia mostra que não foi possível verificar o cadastro */ }
  const setor=acesso.papel==="admin"?perfil.setor:setorEfetivo(acesso,perfil.setor,"");
  const setorDaRegra=SETORES_PROCESSOS.includes(acesso.setorManual)||perfil.encontrado?setor:"";
  const soVinculados=limitarProcessos(acesso,setorDaRegra);
  const permitidas=capacidadesNoEscopo(acesso,soVinculados,setor);
  res.set("Cache-Control","no-store").json({
    cargo:perfil.cargo??"", equipes:perfil.equipes??[], equipesDisponiveis:perfil.equipesDisponiveis===true,
    encontrado:perfil.encontrado,conflitoEquipes:Boolean(perfil.conflitoEquipes),
    fonteSetor:SETORES_PROCESSOS.includes(acesso.setorManual)?"manual":perfil.fonteSetor??"padrao",
    setor,modalidade:modalidadeEfetiva(acesso,perfil,setor),
    soVinculados,
    semComissao:recorteDaVisao(acesso.papel==="admin"?"tudo":setor,perfil).semComissao,
    acoesInteligenciaPadrao:acoesPadraoDaInteligencia(acesso,setor),
    acoesInteligencia:acoesDaInteligencia(acesso,setor),
    capacidades:Object.fromEntries(["verChat","verPessoal","verInteligencia","verPendencias","verLog","verMemoria","verConsulta","fazerLog","fazerMemoria","fazerSql","fazerRelatorio","fazerExcel"].map(campo=>[campo,Boolean(permitidas[campo])])),
  });
});

app.delete("/api/contas", (req, res) => {
  const email = emailDaSessao(req);
  if (permissaoDe(email).papel !== "admin") return res.status(403).json({ erro: "Só o administrador gerencia as contas." });
  if (emailDaConta(req.query.email) === email) return res.status(400).json({ erro: "Você não pode remover a própria conta." });
  try {
    const contas = apagarConta(req.query.email);
    apagarVinculoGmail(req.query.email);
    res.json({ contas });
  } catch (erro) {
    res.status(400).json({ erro: mensagemErro(erro) });
  }
});

app.put("/api/contas", (req, res) => {
  const email = emailDaSessao(req);
  if (permissaoDe(email).papel !== "admin") return res.status(403).json({ erro: "Só o administrador gerencia as contas." });
  try {
    res.json({ contas: salvarConta(req.body?.email, req.body ?? {}) });
  } catch (erro) {
    res.status(400).json({ erro: mensagemErro(erro) });
  }
});


app.get("/api/chaves", (req, res) => {
  const email = emailDaSessao(req);
  res.json({ chaves: listarChaves(email) });
});

app.post("/api/chaves", (req, res) => {
  const email = emailDaSessao(req);
  if (permissaoDe(email).papel !== "admin") return res.status(403).json({ erro: "Só o administrador gerencia as chaves." });
  try {
    res.json({ chaves: criarChave(email, req.body ?? {}) });
  } catch (erro) {
    res.status(400).json({ erro: mensagemErro(erro) });
  }
});

app.delete("/api/chaves/:id", (req, res) => {
  const email = emailDaSessao(req);
  if (permissaoDe(email).papel !== "admin") return res.status(403).json({ erro: "Só o administrador gerencia as chaves." });
  if (!apagarChave(req.params.id, email)) return res.status(404).json({ erro: "Chave não encontrada." });
  res.json({ chaves: listarChaves(email) });
});

app.get("/api/sqlite", (req, res) => {
  if (permissaoDe(emailDaSessao(req)).papel !== "admin") return res.status(403).json({ erro: "Só o administrador vê o SQLite." });
  res.json({ bancos: listarSqlite() });
});

app.get("/api/sqlite/linhas", (req, res) => {
  if (permissaoDe(emailDaSessao(req)).papel !== "admin") return res.status(403).json({ erro: "Só o administrador vê o SQLite." });
  try {
    res.json(lerTabelaSqlite(req.query.arquivo, req.query.tabela, req.query.pagina));
  } catch (erro) {
    res.status(400).json({ erro: mensagemErro(erro) });
  }
});

app.get("/api/sqlite/linha", (req, res) => {
  if (permissaoDe(emailDaSessao(req)).papel !== "admin") return res.status(403).json({ erro: "Só o administrador vê o SQLite." });
  try {
    res.json(lerLinhaSqlite(req.query.arquivo, req.query.tabela, req.query.linha));
  } catch (erro) {
    res.status(400).json({ erro: mensagemErro(erro) });
  }
});

function gravarPreferenciaDita(email, texto, pergunta) {
  const dito = String(texto ?? "");
  if (!email || !/salvei|guardei|anotei|prefer[eê]ncia salva/i.test(dito)) return;
  const regra = dito.replace(/^[\s\S]*?prefer[eê]ncia:\s*/i, "").replace(/\s+/g, " ").trim().slice(0, 400);
  const observacao = regra && regra.length < dito.length ? regra : String(pergunta ?? "").replace(/\s+/g, " ").trim().slice(0, 400);
  if (!observacao) return;
  try {
    lembrarUsuario(email, { termo: observacao.slice(0, 80), observacao });
  } catch {
    /* a memória da conversa não pode derrubar a resposta */
  }
}

function soAdmin(email) {
  return permissaoDe(email).papel === "admin";
}

async function pendenciasDosEmails(numeros, conta) {
  const lista = [...new Set((numeros ?? []).map((item) => String(item).trim()).filter(Boolean))].slice(0, 12);
  if (!lista.length) return "#### Pendências no processo\n\nNenhum número de processo apareceu nesses e-mails.";
  const pool = await conectar();
  const escopo=await contextoDosProcessos(pool,conta);
  if (escopo.soVinculados) {
    for (let i=lista.length-1;i>=0;i--) {
      try { await processoAutorizado(pool,lista[i],escopo); }
      catch (erro) {
        if (!(erro instanceof FalhaPonte)) throw erro;
        lista.splice(i,1);
      }
    }
    if (!lista.length) return "";
  }
  const pedido = pool.request();
  lista.forEach((numero, indice) => pedido.input(`n${indice}`, sql.VarChar(30), numero));
  const filtro = lista.map((_, indice) => `@n${indice}`).join(", ");
  const r = await pedido.query(`
    SELECT Lhs.Numero_Processo, Tar.Descricao AS Atividade, Res.Nome AS Responsavel
    FROM mov_Atividade Ati
    JOIN mov_Logistica_House Lhs ON Lhs.IdProjeto_Atividade = Ati.IdProjeto_Atividade
    LEFT JOIN cad_Tarefa Tar ON Tar.IdTarefa = Ati.IdTarefa
    LEFT JOIN cad_Pessoa Res ON Res.IdPessoa = Ati.IdResponsavel
    WHERE Lhs.Numero_Processo IN (${filtro})
      AND Ati.Data_Termino IS NULL
      AND Ati.Situacao NOT IN (4, 6)
      AND Lhs.Data_Fechamento_Processo IS NULL
    ORDER BY Lhs.Numero_Processo, Tar.Descricao`);
  if (!r.recordset.length) return `#### Pendências no processo\n\nNenhuma atividade aberta em ${lista.join(", ")}.`;
  const porProcesso = new Map();
  for (const linha of r.recordset) {
    const numero = String(linha.Numero_Processo);
    const atual = porProcesso.get(numero) ?? [];
    atual.push(`- ${String(linha.Atividade ?? "Atividade").trim()}${linha.Responsavel ? ` · ${String(linha.Responsavel).trim()}` : ""}`);
    porProcesso.set(numero, atual);
  }
  const blocos = [...porProcesso.entries()].map(([numero, itens]) => `- **${numero}**\n${itens.map((item) => `  ${item}`).join("\n")}`);
  return `#### Pendências no processo\n\n${blocos.join("\n")}`;
}

function saudacaoDoDia(nome) {
  const hora = new Date().getHours();
  const periodo = hora < 12 ? "Bom dia" : hora < 18 ? "Boa tarde" : "Boa noite";
  const primeiro = String(nome ?? "").trim().split(" ")[0];
  return primeiro ? `${periodo}, ${primeiro}.` : `${periodo}.`;
}

app.post("/api/gmail/resumo", async (req, res) => {
  try {
    res.set("Cache-Control", "no-store");
    const visao = String(req.body?.visao ?? "");
    const resumir = token => resumirGmail(token, visao, req.body?.processo, Boolean(req.body?.documentos), req.body?.busca);
    const lido = await lerGmailDaConta(req, resumir, resultado => resultado.autorizar);
    if (lido.autorizar) return res.status(403).json({ erro: lido.texto, code: "gmail_auth_required", oauthDuravel: gmailDuravelConfigurado() });
    let pendencias = "";
    if (lido.processos?.length) {
      try {
        pendencias = await pendenciasDosEmails(lido.processos,req.conta);
      } catch {
        pendencias = "#### Pendências no processo\n\nNão consegui consultar as atividades desses processos agora.";
      }
    }
    const corpo = [lido.texto, pendencias].filter(Boolean).join("\n\n");
    const texto = req.body?.entrada ? `${saudacaoDoDia(nomeDaSessao(req))}\n\nSeparei o que chegou na caixa e o que ficou parado.\n\n${corpo}` : corpo;
    res.json({ texto, mensagensGmail: lido.mensagensGmail });
  } catch (erro) {
    res.status(erro.status || 400).json({ erro: mensagemErro(erro) });
  }
});

async function guardarAutorizacaoGmail(req, res, somenteLeitura) {
  res.set("Cache-Control", "no-store");
  const origem = origemDaAutorizacaoGmail(req);
  if (!origem) {
    return res.status(403).json({ erro: "Autorize o Gmail pela janela do Maicon." });
  }
  const email = emailDaSessao(req);
  if (!email) return res.status(401).json({ erro: "Entre no Maicon para autorizar seu Gmail." });
  try {
    await conectarGmailDuravel(email, req.body?.codigo, origem, !somenteLeitura && req.body?.configuracao === true, somenteLeitura);
    res.json({ ok: true });
  } catch (erro) {
    res.status(erro.status || 400).json({ erro: mensagemErro(erro) });
  }
}

app.post("/api/gmail/leitura/autorizacao", (req, res) => guardarAutorizacaoGmail(req, res, true));
app.post("/api/pessoal/gmail/arquivo/autorizacao", (req, res) => guardarAutorizacaoGmail(req, res, false));

app.post("/api/pessoal/gmail/arquivo/previa", async (req, res) => {
  res.set("Cache-Control", "no-store");
  try {
    const email = emailDaSessao(req);
    const previa = await prepararArquivoGmail(email, await acessoGmailDuravel(email) || await tokenParaGmail(req), req.body?.ids);
    res.json({ previa });
  } catch (erro) {
    res.status(erro.status || 502).json({ erro: mensagemErro(erro), code: erro.code, oauthDuravel: gmailDuravelConfigurado() });
  }
});

app.post("/api/pessoal/gmail/regra/previa", (req, res) => {
  res.set("Cache-Control", "no-store");
  try {
    res.json({ previa: prepararRegraGmail(emailDaSessao(req), req.body) });
  } catch (erro) {
    res.status(erro.status || 502).json({ erro: mensagemErro(erro) });
  }
});

async function confirmarAlteracaoGmail(req, res, executar) {
  res.set("Cache-Control", "no-store");
  try {
    const email = emailDaSessao(req);
    const duravel = await acessoGmailDuravel(email);
    const confirmar = token => executar(email, token, req.body?.previa);
    const faltaPermissao = erro => ["gmail_modify_required", "gmail_settings_required"].includes(erro.code);
    const resultado = await confirmar(duravel || await tokenParaGmail(req)).catch(async erro => {
      if (!duravel || !faltaPermissao(erro)) throw erro;
      const renovado = await acessoGmailDuravel(email, duravel);
      if (renovado && renovado !== duravel) {
        try { return await confirmar(renovado); }
        catch (falha) { if (!faltaPermissao(falha)) throw falha; }
      }
      const atual = await tokenParaGmail(req);
      if (atual && atual !== duravel && atual !== renovado) return confirmar(atual);
      throw erro;
    });
    res.json(resultado);
  } catch (erro) {
    res.status(erro.status || 502).json({ erro: mensagemErro(erro), code: erro.code, oauthDuravel: gmailDuravelConfigurado() });
  }
}

app.post("/api/pessoal/gmail/arquivo", (req, res) => confirmarAlteracaoGmail(req, res, confirmarArquivoGmail));
app.post("/api/pessoal/gmail/regra", (req, res) => confirmarAlteracaoGmail(req, res, confirmarRegraGmail));

app.get("/api/followup/emails", async (req, res) => {
  let pool;
  try {
    pool = await conectar();
    const escopo=await contextoDosProcessos(pool,req.conta);
    if (escopo.soVinculados) await processoAutorizado(pool,req.query?.numero,escopo);
    const emails = await emailsDoProcesso(pool, req.query?.numero, { acesso: permissaoDe(emailDaSessao(req)) });
    res.json({ emails });
  } catch (erro) {
    res.status(400).json({ erro: mensagemErro(erro) });
  } finally {
    await pool?.close().catch(() => {});
  }
});

app.post("/api/gmail/enviar", async (req, res) => {
  let pool;
  try {
    const token = await tokenParaGmail(req);
    const htmlPronto = String(req.body?.html ?? "");
    if (htmlPronto.trim() && String(req.body?.assunto ?? "").trim()) {
      const cco = String(req.body?.cco ?? "").trim();
      const enviado = await enviarHtmlGmail(token, {
        para: req.body?.para || (cco ? emailDaSessao(req) : ""),
        cco,
        assunto: req.body?.assunto,
        html: htmlPronto,
        texto: req.body?.texto,
        numero: req.body?.numero,
      });
      res.json({
        texto: enviado.cco.length
          ? `Enviei a cotação em Cco para ${enviado.cco.join(", ")}. Uma cópia foi para ${enviado.para.join(", ")}.`
          : `Enviei o e-mail para ${enviado.para.join(", ")}.`,
        ...enviado,
      });
      return;
    }
    const visao = String(req.body?.visao ?? "");
    const semStatus = Boolean(req.body?.semStatus) || visao === "operacional";
    let modelo = req.body?.modelo && typeof req.body.modelo === "object" ? req.body.modelo : null;
    if (!modelo) {
      pool = await conectar();
      const escopo=await contextoDosProcessos(pool,req.conta);
      if (escopo.soVinculados) await processoAutorizado(pool,req.body?.numero,escopo);
      const gerado = await executarFuncao(pool, "modelo_followup", { numero: req.body?.numero }, { email: emailDaSessao(req), recorte: {}, acesso: permissaoDe(emailDaSessao(req)) });
      const bruto = String(gerado?.texto ?? "");
      const json = bruto.match(/```modelo\s*([\s\S]*?)```/i)?.[1];
      if (!json) {
        res.status(400).json({ erro: bruto || "Não encontrei o processo." });
        return;
      }
      modelo = JSON.parse(json);
    }
    const enviado = await enviarFollowupGmail(token, modelo, {
      para: req.body?.para,
      assunto: req.body?.assunto,
      semStatus,
    });
    res.json({
      texto: `Enviei o follow-up ${enviado.numero} para ${enviado.para.join(", ")}. O corpo do e-mail está no modelo da ficha.`,
      ...enviado,
    });
  } catch (erro) {
    res.status(400).json({ erro: mensagemErro(erro) });
  } finally {
    await pool?.close().catch(() => {});
  }
});

app.post("/api/gmail/anexo", async (req, res) => {
  try {
    const consultar = async token => {
      try { return { buffer: await baixarAnexoGmail(token, req.body?.mensagem, req.body?.anexo) }; }
      catch (erro) { if (erro.code === "gmail_auth_required") return { erro }; throw erro; }
    };
    const { buffer, erro } = await lerGmailDaConta(req, consultar, resultado => Boolean(resultado.erro));
    if (erro) throw erro;
    const nome = String(req.body?.nome || "documento").replace(/[\r\n"]/g, "").replace(/[\\/:*?<>|]/g, "-").slice(0, 160) || "documento";
    const ascii = nome.replace(/[^\x20-\x7E]/g, "_");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Type", "application/octet-stream");
    res.setHeader("Content-Disposition", `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(nome)}`);
    res.send(buffer);
  } catch (erro) {
    res.status(erro.status || 400).json({ erro: mensagemErro(erro) });
  }
});

app.get("/api/favoritos", async (req, res) => {
  try {
    const pool=await conectar();
    const escopo=await contextoDosProcessos(pool,req.conta);
    res.json({favoritos:await favoritosDaCarteira(pool,emailDaSessao(req),escopo.soVinculados?escopo:null)});
  } catch (erro) {
    res.status(erro instanceof FalhaPonte?erro.status:503).json({erro:mensagemErro(erro)});
  }
});

app.post("/api/favoritos", async (req, res) => {
  try {
    const pool=await conectar();
    const escopo=await contextoDosProcessos(pool,req.conta);
    const numero = String(req.body?.processo ?? "").trim().toUpperCase();
    if (escopo.soVinculados) await processoAutorizado(pool,numero,escopo);
    const { recordset: [referencia] } = await pool.request().input("numero",sql.VarChar(30),numero).query(`
      SELECT MAX(A.IdAcompanhamento) AS ultimo
      FROM mov_Logistica_House H JOIN mov_Acompanhamento A ON A.IdProjeto_Atividade=H.IdProjeto_Atividade
      WHERE H.Numero_Processo=@numero`);
    salvarFavorito(emailDaSessao(req),numero,referencia?.ultimo ?? 0);
    res.json({favoritos:await favoritosDaCarteira(pool,emailDaSessao(req),escopo.soVinculados?escopo:null)});
  } catch (erro) {
    res.status(erro instanceof FalhaPonte?erro.status:400).json({ erro: mensagemErro(erro) });
  }
});

app.delete("/api/favoritos", (req, res) => {
  apagarFavorito(emailDaSessao(req), req.body?.processo);
  res.json({ ok:true });
});

app.get("/api/memoria", (req, res) => {
  const memoria = lerMemoria();
  const email = emailDaSessao(req);
  const daPessoa = listarPreferencias(email);
  const termos = new Set(daPessoa.map((item) => item.termo));
  res.json({
    ...memoria,
    preferencias: [...daPessoa, ...memoria.preferencias.filter((item) => !termos.has(item.termo))],
    glossario: listarGlossario(),
  });
});

app.post("/api/memoria", (req, res) => {
  try {
    const { acao, ...dados } = req.body ?? {};
    if (acao === "uso") {
      registrarUso(dados);
      if (dados.visao) registrarUsoVisao(dados.visao, dados.tabela, dados.campo);
      return res.json({ ok: true });
    }
    const email = emailDaSessao(req);
    if (acao === "esquecer") {
      const salvo = esquecerUsuario(email, dados.termo);
      if (soAdmin(email)) esquecer(dados.termo);
      return res.json(salvo);
    }
    if (acao === "editar") {
      const salvo = editarUsuario(email, dados.indice, dados);
      if (soAdmin(email)) editar(dados.indice, dados);
      return res.json(salvo);
    }
    const salvo = lembrarUsuario(email, dados);
    if (soAdmin(email)) lembrar(dados);
    res.json(salvo);
  } catch (erro) {
    res.status(400).json({ erro: mensagemErro(erro) });
  }
});

app.post("/api/memoria/importar", (req, res) => {
  try {
    const email = emailDaSessao(req);
    if (!soAdmin(email)) return res.status(403).json({ erro: "Só o administrador grava memória." });
    const corpo = req.body ?? {};
    const preferencias = Array.isArray(corpo.preferencias) ? corpo.preferencias.slice(0, 500) : [];
    const glossario = Array.isArray(corpo.glossario) ? corpo.glossario.slice(0, 500) : [];
    if (!preferencias.length && !glossario.length) {
      return res.status(400).json({ erro: "Esse arquivo não tem preferências nem glossário." });
    }
    let gravadas = 0;
    for (const bruto of preferencias) {
      const item = {
        termo: String(bruto?.termo ?? "").trim(),
        tabela: String(bruto?.tabela ?? "").trim(),
        campo: String(bruto?.campo ?? "").trim(),
        observacao: String(bruto?.observacao ?? "").trim(),
      };
      if (!item.termo && !item.observacao) continue;
      lembrarUsuario(email, item);
      lembrar(item);
      gravadas += 1;
    }
    let termos = 0;
    for (const bruto of glossario) {
      const termo = String(bruto?.termo ?? "").trim();
      const significado = String(bruto?.significado ?? "").trim();
      if (!termo || !significado) continue;
      salvarGlossario(termo, significado);
      termos += 1;
    }
    if (!gravadas && !termos) return res.status(400).json({ erro: "Nenhuma memória válida nesse arquivo." });
    limparCacheAprendizado();
    res.json({ ok: true, preferencias: gravadas, glossario: termos });
  } catch (erro) {
    res.status(400).json({ erro: mensagemErro(erro) });
  }
});

app.get("/api/glossario", (_req, res) => res.json({ glossario: listarGlossario() }));

app.post("/api/glossario", (req, res) => {
  try {
    if (!soAdmin(emailDaSessao(req))) return res.status(403).json({ erro: "Só o administrador grava memória." });
    res.json({ glossario: salvarGlossario(req.body?.termo, req.body?.significado) });
    limparCacheAprendizado();
  } catch (erro) {
    res.status(400).json({ erro: mensagemErro(erro) });
  }
});

app.delete("/api/glossario", (req, res) => {
  if (!soAdmin(emailDaSessao(req))) return res.status(403).json({ erro: "Só o administrador grava memória." });
  res.json({ glossario: apagarGlossario(req.query.termo) });
});

app.get("/api/receitas", (req, res) => {
  const receita = receitaServidor(emailDaSessao(req), req.query.visao, req.query.pergunta);
  res.json({ receita });
});

app.post("/api/receitas", (req, res) => {
  guardarReceitaServidor(emailDaSessao(req), req.body?.visao, req.body?.pergunta, req.body?.ferramentas);
  res.json({ ok: true });
});

app.post("/api/falhas", (req, res) => {
  registrarFalha(emailDaSessao(req), req.body?.visao, req.body?.pergunta, req.body?.motivo);
  res.json({ ok: true });
});

app.get("/api/revisao", (req, res) => {
  if (permissaoDe(emailDaSessao(req)).papel !== "admin") return res.status(403).json({ erro: "Só o administrador vê a revisão." });
  res.json({ falhas: revisarFalhas(7), avaliacoes: revisarAvaliacoes(7), placar: placarAvaliacoes(30) });
});

app.post("/api/avaliacao", (req, res) => {
  try {
    registrarAvaliacao(emailDaSessao(req), req.body ?? {});
    res.json({ ok: true });
  } catch (erro) {
    res.status(400).json({ erro: mensagemErro(erro) });
  }
});

app.use("/api", (_req, res) => res.status(404).json({ erro: "Esta função não está disponível nesta versão do servidor. Atualize o Maicon e tente novamente." }));
app.use((erro, req, res, next) => {
  if (!req.path.startsWith("/api/")) return next(erro);
  const status = erro?.type === "entity.too.large" ? 413 : erro instanceof SyntaxError ? 400 : 500;
  return res.status(status).json({ erro: status === 413 ? "O arquivo enviado excedeu o limite do servidor." : status === 400 ? "Os dados enviados não estão em um formato válido." : "Não foi possível processar a solicitação." });
});

function iso(valor) {
  if (!valor) return "";
  const d = valor instanceof Date ? valor : new Date(valor);
  return Number.isNaN(d.getTime()) ? String(valor) : d.toISOString();
}

function mensagemErro(erro) {
  const texto = erro?.message || String(erro);
  const destino = "banco principal";
  if (/ELOGIN|Login failed/i.test(texto)) {
    return `Login recusado em ${destino}. Confira SQL_USER e SQL_PASSWORD nas variáveis do Coolify.`;
  }
  if (/ETIMEOUT|Timeout|failed to complete in/i.test(texto)) {
    return "A consulta demorou demais. Tente um período menor ou menos códigos de uma vez.";
  }
  if (/ECONNREFUSED|Could not connect|Failed to connect|ESOCKET|ENOTFOUND|EAI_AGAIN/i.test(texto)) {
    return `Não conectou no SQL Server ${destino}. Confira SQL_SERVER e SQL_PORT nas variáveis do Coolify.`;
  }
  if (/database is locked|SQLITE_BUSY/i.test(texto)) {
    return "O arquivo local de contas está ocupado. Tente de novo em alguns segundos.";
  }
  if (/high demand|try again later|overloaded/i.test(texto)) {
    return "O modelo está sobrecarregado agora. Tente de novo em alguns segundos.";
  }
  return texto;
}

const porta = Number(process.env.PORT || 8787);
const server = app.listen(porta, "0.0.0.0", () => {
  const ips = Object.values(os.networkInterfaces())
    .flat()
    .filter((e) => e && e.family === "IPv4" && !e.internal)
    .map((e) => e.address);
  console.log(`Administradores: ${emailsAdmin().length}`);
  console.log(`SQL somente leitura: MAICON IA no banco principal; bot em ${poolHeadcargo === poolPrincipal ? "produção" : "homologação"}`);
  const provedorIa = filaDeChaves([])[0]?.provedor;
  console.log(`Modelo do chat: ${provedorIa === "openai" ? MODELO_OPENAI : "não configurado"}`);
  console.log(`API de log em http://localhost:${porta}`);
  for (const ip of ips) console.log(`API na rede em http://${ip}:${porta}`);
  startAppSessionBridge();
  startAppSettingsBridge();
  iniciarMonitorCatalogo(conectar, etapa => registrarEtapaAgente("catalogo", "Catálogo HeadCargo", etapa));
  const rodarRotinasPessoais = () => void atualizarRotinasPessoais(
    async email => await acessoGmailDuravel(email).catch(() => "") || tokenGoogleDaSessao(email),
    email => permissaoDe(email).verPessoal,
  ).catch(erro => console.warn("Falha ao atualizar as rotinas pessoais:", erro?.code || erro?.name || "erro"));
  rodarRotinasPessoais();
  setInterval(rodarRotinasPessoais, 60_000).unref();
  void aquecerAtalhos();
  setInterval(() => void aquecerAtalhos(), 2 * 60 * 1000);
});
server.on("error", (erro) => {
  console.error(erro?.code === "EADDRINUSE" ? `Porta ${porta} já está em uso.` : erro);
  process.exit(1);
});
server.ref();
