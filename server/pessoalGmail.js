import { chamarGmail } from "./gmailArquivo.js";
import { corpoDoEmail } from "./gmail.js";

const idGmail = /^[A-Za-z0-9_-]{8,64}$/;
const cabecalho = (mensagem, nome) => String(mensagem.payload?.headers?.find(item => item.name?.toLowerCase() === nome)?.value ?? "").replace(/[\r\n]+/g, " ").trim();
const metadados = "format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Reply-To&metadataHeaders=Message-ID&metadataHeaders=References&metadataHeaders=To&metadataHeaders=Cc&metadataHeaders=Auto-Submitted";
const enderecos = valor => [...new Set(valor.toLowerCase().match(/[a-z0-9.!#$%&'*+\/=?^_`{|}~-]+@[a-z0-9.-]+\.[a-z]{2,}/g) ?? [])];

function validarId(id) {
  if (typeof id !== "string" || !idGmail.test(id)) throw new Error("Selecione uma mensagem do Gmail.");
  return id;
}

async function dadosGmail(token, caminho, opcoes, codigo) {
  const resposta = await chamarGmail(token, caminho, opcoes, codigo);
  const dados = await resposta.json().catch(() => null);
  if (!dados) throw new Error("O Gmail retornou uma resposta incompleta.");
  return dados;
}

export async function mensagemPessoalGmail(token, id, codigo) {
  return dadosGmail(token, `/messages/${validarId(id)}?${metadados}`, undefined, codigo);
}

export function referenciaGmail(mensagem) {
  const id = validarId(mensagem.id);
  const threadId = idGmail.test(mensagem.threadId ?? "") ? mensagem.threadId : id;
  return { id, threadId, messageId: cabecalho(mensagem, "message-id"), assunto: cabecalho(mensagem, "subject").slice(0, 160) || "(sem assunto)",
    de: cabecalho(mensagem, "from").slice(0, 120), quando: Number(mensagem.internalDate) || 0 };
}

export async function lerEmailParaRascunho(token, id) {
  const mensagem = await dadosGmail(token, `/messages/${validarId(id)}?format=full`);
  if (mensagem.labelIds?.includes("SENT")) throw new Error("Selecione um e-mail recebido para preparar a resposta.");
  const origem = referenciaGmail(mensagem);
  return { contextoRascunho: { emailId: origem.id, assunto: origem.assunto, remetente: origem.de, texto: corpoDoEmail(mensagem, 3600) } };
}

async function caixaPessoal(token, consulta, limite) {
  const { messages = [] } = await dadosGmail(token, `/messages?maxResults=${limite}&q=${encodeURIComponent(consulta)}`);
  const emails = await Promise.all(messages.slice(0, limite).map(async item => {
    try { return referenciaGmail(await mensagemPessoalGmail(token, item.id)); }
    catch (erro) { if (erro.status === 404) return null; throw erro; }
  }));
  return emails.filter(Boolean);
}

export function emailsParaMeuDia(token) {
  return caixaPessoal(token, "in:inbox", 12);
}

export async function chamadosDoGmail(token) {
  const emails = await caixaPessoal(token, 'newer_than:30d {subject:Sirius label:"Chamados Sirius"}', 20);
  const vistos = new Set();
  return emails.sort((a, b) => b.quando - a.quando).filter(item => {
    const chave = item.assunto.match(/(?:chamado|ticket|#)\s*[#:[(\s-]*(\d+)/i)?.[1] ?? item.threadId;
    if (vistos.has(chave)) return false;
    vistos.add(chave);
    return !/\b(?:conclu[ií]d[oa]|encerrad[oa]|resolvid[oa]|cancelad[oa])\b/i.test(item.assunto);
  }).slice(0, 8);
}

export async function lerThreadPessoal(token, threadId) {
  const { messages } = await dadosGmail(token, `/threads/${validarId(threadId)}?${metadados}`);
  if (!Array.isArray(messages)) throw new Error("O Gmail não retornou as mensagens desta conversa.");
  return messages;
}

export async function prepararAcompanhamentoGmail(token, mensagemId) {
  const selecionada = await mensagemPessoalGmail(token, mensagemId);
  const origem = referenciaGmail(selecionada);
  if (selecionada.labelIds?.includes("DRAFT")) throw new Error("Selecione um e-mail enviado ou recebido para acompanhar a resposta.");
  if (!(origem.quando > 0)) throw new Error("O Gmail não informou a data do e-mail selecionado.");
  const enviada = selecionada.labelIds?.includes("SENT") ? selecionada : (await lerThreadPessoal(token, origem.threadId))
    .filter(item => item.labelIds?.includes("SENT") && Number(item.internalDate) > origem.quando)
    .sort((a, b) => Number(b.internalDate) - Number(a.internalDate))[0];
  const contatos = enviada ? `${cabecalho(enviada, "to")},${cabecalho(enviada, "cc")}`
    : `${cabecalho(selecionada, "from")},${cabecalho(selecionada, "reply-to")}`;
  return { ...origem, depoisDe: enviada ? Number(enviada.internalDate) : origem.quando, destinatarios: enderecos(contatos) };
}

export function houveRespostaGmail(mensagens, depoisDe, ate, destinatarios = []) {
  return mensagens.some(item => Number(item.internalDate) > depoisDe && Number(item.internalDate) <= ate &&
    /^(?:no)?$/i.test(cabecalho(item, "auto-submitted")) &&
    (!destinatarios.length || enderecos(cabecalho(item, "from")).some(email => destinatarios.includes(email))) &&
    !item.labelIds?.some(rotulo => rotulo === "SENT" || rotulo === "DRAFT" || rotulo === "SPAM" || rotulo === "TRASH"));
}

export async function criarRascunhoPessoal(token, mensagemId, texto) {
  const mensagem = await mensagemPessoalGmail(token, mensagemId, "gmail_modify_required");
  const origem = referenciaGmail(mensagem);
  if (mensagem.labelIds?.includes("SENT")) throw new Error("Selecione um e-mail recebido para preparar a resposta.");
  const remetente = cabecalho(mensagem, "reply-to") || cabecalho(mensagem, "from");
  const para = remetente.match(/<([^<>]+)>\s*$/)?.[1] ?? remetente;
  if (!/^[^@\s<>,;]+@[^@\s<>,;]+\.[^@\s<>,;]+$/.test(para)) throw new Error("O Gmail não informou um endereço de resposta válido.");
  if (typeof texto !== "string" || !texto.trim() || texto.length > 10000) throw new Error("Informe o texto do rascunho, com até 10 mil caracteres.");
  const respostaA = cabecalho(mensagem, "message-id");
  if (!/^<[^<>\s]+>$/.test(respostaA)) throw new Error("Não encontrei o identificador do e-mail para criar uma resposta na mesma conversa.");
  const original = cabecalho(mensagem, "subject");
  const assunto = /^re:/i.test(original) ? original : `Re: ${original}`;
  const referencia = [...(cabecalho(mensagem, "references").match(/<[^<>\s]+>/g) ?? []).slice(-8), respostaA].join(" ");
  const palavrasMime = [];
  let parte = "";
  for (const caractere of assunto) {
    if (Buffer.byteLength(parte + caractere) > 42) { palavrasMime.push(parte); parte = ""; }
    parte += caractere;
  }
  if (parte) palavrasMime.push(parte);
  const assuntoMime = palavrasMime.map(palavra => `=?UTF-8?B?${Buffer.from(palavra).toString("base64")}?=`).join("\r\n ");
  const mime = [`To: ${para}`, `Subject: ${assuntoMime}`,
    `In-Reply-To: ${respostaA}`, `References: ${referencia}`, "MIME-Version: 1.0", "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64", "", Buffer.from(texto.trim(), "utf8").toString("base64").match(/.{1,76}/g).join("\r\n")].join("\r\n");
  const rascunho = await dadosGmail(token, "/drafts", { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message: { threadId: origem.threadId, raw: Buffer.from(mime).toString("base64url") } }) }, "gmail_modify_required");
  if (!rascunho.id) throw new Error("O Gmail não confirmou o rascunho.");
  return { rascunho: { id: rascunho.id, assunto, threadId: origem.threadId } };
}
