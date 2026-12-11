import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { criarRascunhoPessoal, emailsParaMeuDia, houveRespostaGmail, lerEmailParaRascunho, prepararAcompanhamentoGmail } from "../server/pessoalGmail.js";

test("Meu dia inclui mensagens lidas e não lidas de toda a caixa de entrada", async t => {
  const mensagens = [
    { id: "mensagem-cliente", assunto: "Retorno sobre o embarque", de: "Cliente <cliente@test.invalid>", labelIds: ["INBOX"] },
    { id: "mensagem-sirius", assunto: "Novo chamado Sirius", de: "Sirius <sirius@test.invalid>", labelIds: ["INBOX", "UNREAD"] },
    { id: "mensagem-fornecedor", assunto: "Informativo de dezembro", de: "Fornecedor <fornecedor@test.invalid>", labelIds: ["INBOX", "CATEGORY_UPDATES"] },
  ];
  t.mock.method(globalThis, "fetch", async url => {
    const alvo = new URL(url);
    if (alvo.pathname.endsWith("/messages")) {
      assert.equal(alvo.searchParams.get("q"), "in:inbox");
      return Response.json({ messages: mensagens.map(({ id }) => ({ id })) });
    }
    const mensagem = mensagens.find(item => alvo.pathname.endsWith(`/${item.id}`));
    assert.ok(mensagem);
    return Response.json({ ...mensagem, payload: { headers: [
      { name: "Subject", value: mensagem.assunto }, { name: "From", value: mensagem.de },
    ] } });
  });
  const resultado = await emailsParaMeuDia("token");
  assert.deepEqual(resultado.map(item => item.assunto), mensagens.map(item => item.assunto));
});

test("Meu dia relê a caixa imediatamente quando o token muda e diferencia falha temporária", t => {
  const pasta = mkdtempSync(join(tmpdir(), "maicon-caixa-teste-"));
  t.after(() => rmSync(pasta, { recursive: true, force: true }));
  const script = `
    import assert from 'node:assert/strict';
    import './server/conversas.js';
    const { meuDiaPessoal, executarAcaoPessoal } = await import('./server/pessoal.js');
    const email = 'leitura@test.invalid';
    executarAcaoPessoal(email, 'criar', { titulo: 'Responder ao cliente' });
    let consultas = 0;
    globalThis.fetch = async (url, { headers }) => {
      const token = headers.Authorization.replace('Bearer ', '');
      if (token === 'expirado') return Response.json({}, { status: 401 });
      if (token === 'temporario') return Response.json({}, { status: 503 });
      assert.equal(token, 'renovado');
      if (new URL(url).pathname.endsWith('/messages')) {
        consultas++;
        return Response.json({ messages: [{ id: 'mensagem-1' }] });
      }
      return Response.json({ id: 'mensagem-1', payload: { headers: [{ name: 'Subject', value: 'Embarque' }] } });
    };
    const expirado = await meuDiaPessoal(email, 'expirado', false);
    assert.equal(expirado.gmailLeituraPendente, true);
    assert.equal(expirado.emails, null);
    assert.equal(expirado.tarefas[0].titulo, 'Responder ao cliente');
    const renovado = await meuDiaPessoal(email, 'renovado', false);
    assert.equal(renovado.gmailLeituraPendente, undefined);
    assert.equal(renovado.emails[0].assunto, 'Embarque');
    await meuDiaPessoal(email, 'renovado', false);
    assert.equal(consultas, 1);
    const indisponivel = await meuDiaPessoal(email, 'temporario', false);
    assert.equal(indisponivel.emails, null);
    assert.equal(indisponivel.gmailLeituraPendente, undefined);
  `;
  const resultado = spawnSync(process.execPath, ["--input-type=module", "-e", script], {
    encoding: "utf8", env: { ...process.env, MAICON_DATA_DIR: pasta },
  });
  assert.equal(resultado.status, 0, resultado.stderr);
});

test("o contexto do rascunho lê apenas a mensagem selecionada no Gmail", async t => {
  const id = "mensagem-01";
  const corpo = Buffer.from("Pode conferir a documentação do embarque?").toString("base64url");
  const chamadas = [];
  t.mock.method(globalThis, "fetch", async (url, opcoes) => {
    const alvo = new URL(url);
    chamadas.push(alvo.pathname);
    assert.equal(alvo.searchParams.get("format"), "full");
    assert.equal(opcoes.method, undefined);
    return Response.json({ id, threadId: "thread-01", payload: {
      headers: [{ name: "Subject", value: "Documentação" }, { name: "From", value: "Cliente <cliente@test.invalid>" }],
      mimeType: "text/plain", body: { data: corpo },
    } });
  });
  assert.deepEqual(await lerEmailParaRascunho("token", id), { contextoRascunho: {
    emailId: id, assunto: "Documentação", remetente: "Cliente <cliente@test.invalid>", texto: "Pode conferir a documentação do embarque?",
  } });
  assert.deepEqual(chamadas, ["/gmail/v1/users/me/messages/mensagem-01"]);
});
import { linkDeComposicaoGmail, linkDoEmail, linkDosRascunhos } from "../shared/gmailLinks.js";
import { ocultarIdsPessoais } from "../shared/conversaPessoal.js";

test("a exibição de históricos pessoais oculta IDs e mantém referências de trabalho", () => {
  assert.equal(ocultarIdsPessoais("Me lembre de responder o e-mail selecionado (ID 1a22dace057f76eb) até amanhã."),
    "Me lembre de responder o e-mail selecionado até amanhã.");
  assert.equal(ocultarIdsPessoais("Processo IM1234-26 e chamado #3938\n- **ID da tarefa**: `1`"), "Processo IM1234-26 e chamado #3938");
  assert.equal(ocultarIdsPessoais("Edite a rotina 5 (Revisão) para sexta."), "Edite a rotina (Revisão) para sexta.");
  assert.equal(ocultarIdsPessoais("| ID da tarefa | 1 |"), "");
});

test("links do Maicon selecionam a conta e pesquisam pelo cabeçalho Message-ID", () => {
  const conta = "ana+trabalho@test.invalid";
  const email = new URL(linkDoEmail(conta, { messageId: "<chamado-42@sirius.test>", assunto: "Chamado #42" }));
  assert.equal(email.origin, "https://mail.google.com");
  assert.equal(email.pathname, "/mail/u/");
  assert.equal(email.searchParams.get("authuser"), conta);
  assert.equal(decodeURIComponent(email.hash), "#search/in:anywhere rfc822msgid:chamado-42@sirius.test");
  const antigo = new URL(linkDoEmail(conta, { messageId: "1878fb42cc174337", assunto: 'Retorno "Sirius"' }));
  assert.equal(decodeURIComponent(antigo.hash), '#search/in:anywhere subject:"Retorno Sirius"');
  assert.equal(new URL(linkDoEmail(conta)).hash, "");
  assert.equal(new URL(linkDosRascunhos(conta)).hash, "#drafts");
});

test("o link de cotação abre a composição do Gmail com os armadores apenas em Cco", () => {
  const conta = "ana+trabalho@test.invalid";
  const cco = ["cotacao+maritimo@armador.test", "frete@outro-armador.test"];
  const link = new URL(linkDeComposicaoGmail(conta, { cco, assunto: "Cotação marítima · Itajaí\r\n→ Xangai" }));
  assert.equal(link.origin, "https://mail.google.com");
  assert.equal(link.pathname, "/mail/u/");
  assert.equal(link.searchParams.get("authuser"), conta);
  assert.equal(link.searchParams.get("tf"), "cm");
  assert.deepEqual(link.searchParams.get("bcc").split(","), cco);
  assert.equal(link.searchParams.get("su"), "Cotação marítima · Itajaí → Xangai");
  assert.equal(link.searchParams.has("to"), false);
  assert.equal(link.searchParams.has("cc"), false);
});

test("rotinas respeitam São Paulo e a conversa pessoal continua no SQLite após reiniciar", () => {
  const pasta = mkdtempSync(join(tmpdir(), "maicon-pessoal-teste-"));
  function executar(script) {
    const resultado = spawnSync(process.execPath, ["--input-type=module", "-e", script], {
      encoding: "utf8", env: { ...process.env, MAICON_DATA_DIR: pasta },
    });
    assert.equal(resultado.status, 0, resultado.stderr);
  }
  try {
    executar(`
      import assert from 'node:assert/strict';
      const email = 'ana@test.invalid';
      const { criarConversa, salvarConversa } = await import('./server/conversas.js');
      const { atualizarRotinasPessoais, criarAcompanhamento, executarAcaoPessoal, horarioDaRotina } = await import('./server/pessoal.js');
      const { id } = criarConversa(email, 'Maicon Pessoal');
      salvarConversa(id, email, 'Maicon Pessoal', [{ role: 'user', content: 'Maicon Pessoal' }, { role: 'assistant', content: 'Oi!' }]);
      const prazo = new Date(Date.now() + 3600000).toISOString().replace(/\\.\\d+Z$/, 'Z');
      executarAcaoPessoal(email, 'criar', { titulo: 'Responder cliente', conversaId: id, prazo, processo: 'IM1234-26', chamado: '42' }, { id: 'mensagem-1' });
      executarAcaoPessoal(email, 'criar_rotina', { titulo: 'Dia de trabalho', tipo: 'meu_dia', dias: [1], hora: '08:00' });
      criarAcompanhamento(email, { id: 'mensagem-1', threadId: 'thread-123', assunto: 'Cliente', depoisDe: 1000, destinatarios: ['cliente@test.invalid'] }, { prazo });
      assert.equal(horarioDaRotina([1], '08:00', new Date('2026-12-07T11:00:00Z')), '2026-12-07 08:00');
      assert.equal(horarioDaRotina([1], '08:00', new Date('2026-12-07T10:59:00Z')), '2026-11-30 08:00');
      let consultas = 0;
      globalThis.fetch = async (url) => {
        consultas++;
        if (url.includes('/threads/')) return Response.json({ messages: [{ internalDate: '2000', labelIds: ['INBOX'], payload: { headers: [{ name: 'From', value: 'Cliente <cliente@test.invalid>' }] } }] });
        return Response.json({});
      };
      const depois = new Date(Date.now() + 9 * 86400000);
      await atualizarRotinasPessoais(async () => 'token-simulado', () => false, depois);
      assert.equal(consultas, 0);
      await atualizarRotinasPessoais(async () => 'token-simulado', () => true, depois);
      assert.equal(consultas, 2);
      await atualizarRotinasPessoais(async () => 'token-simulado', () => true, depois);
      assert.equal(consultas, 2);
    `);
    executar(`
      import assert from 'node:assert/strict';
      const { listarConversas, lerConversa } = await import('./server/conversas.js');
      const { tarefasNoMind, executarAcaoPessoal } = await import('./server/pessoal.js');
      const email = 'ana@test.invalid';
      const [historico] = listarConversas(email, '', true);
      assert.equal(lerConversa(historico.id, email).mensagens[1].content, 'Oi!');
      assert.equal(lerConversa(historico.id, 'outra@test.invalid'), null);
      const [tarefa] = tarefasNoMind(email);
      assert.equal(tarefa.conversaId, historico.id);
      assert.equal(tarefa.emailId, 'mensagem-1');
      assert.equal(tarefa.processo, 'IM1234-26');
      assert.equal(tarefa.chamado, '42');
      assert.deepEqual(tarefasNoMind('outra@test.invalid'), []);
      assert.equal(executarAcaoPessoal(email, 'listar_rotinas').rotinas[0].resultado.tarefas[0].titulo, 'Responder cliente');
      assert.equal(executarAcaoPessoal(email, 'listar_acompanhamentos').acompanhamentos[0].estado, 'respondido');
    `);
  } finally { rmSync(pasta, { recursive: true, force: true }); }
});

test("acompanhamento distingue a resposta do destinatário de respostas automáticas, enviadas e atrasadas", () => {
  const mensagem = (internalDate, labelIds, from, auto = "") => ({ internalDate, labelIds, payload: { headers: [
    { name: "From", value: from }, { name: "Auto-Submitted", value: auto },
  ] } });
  const esperados = ["cliente@test.invalid"];
  const outras = [mensagem(2000, ["SENT"], "cliente@test.invalid"), mensagem(3000, [], "outra@test.invalid"),
    mensagem(4000, [], "cliente@test.invalid", "auto-replied"), mensagem(6000, [], "cliente@test.invalid")];
  assert.equal(houveRespostaGmail(outras, 1000, 5000, esperados), false);
  assert.equal(houveRespostaGmail([...outras, mensagem(4500, ["INBOX"], "Cliente <cliente@test.invalid>")], 1000, 5000, esperados), true);
});

test("é possível acompanhar um e-mail recebido antes mesmo de enviar uma resposta", async t => {
  const mensagem = (id, instante, rotulo, campos) => ({ id, threadId: "thread-123", internalDate: String(instante),
    labelIds: [rotulo], payload: { headers: Object.entries(campos).map(([name, value]) => ({ name, value })) } });
  const recebida = mensagem("recebida-1", 2000, "INBOX", {
    Subject: "Documentação do embarque", From: "Cliente <cliente@test.invalid>", "Reply-To": "Operação <operacao@test.invalid>",
  });
  const anterior = mensagem("enviada-01", 1000, "SENT", { To: "anterior@test.invalid" });
  const enviada = mensagem("enviada-02", 4000, "SENT", { To: "operacao@test.invalid", Cc: "time@test.invalid" });
  const retorno = mensagem("recebida-2", 5000, "INBOX", { From: "operacao@test.invalid" });
  let mensagens = [recebida];
  t.mock.method(globalThis, "fetch", async (url, opcoes) => {
    const alvo = new URL(url);
    assert.equal(alvo.searchParams.get("format"), "metadata");
    assert.equal(opcoes.method, undefined);
    if (alvo.pathname.endsWith("/messages/recebida-1")) return Response.json(recebida);
    if (alvo.pathname.endsWith("/messages/enviada-01")) return Response.json(anterior);
    assert.ok(alvo.pathname.endsWith("/threads/thread-123"));
    return Response.json({ messages: mensagens });
  });

  const acompanhamento = await prepararAcompanhamentoGmail("token", recebida.id);
  assert.equal(acompanhamento.threadId, recebida.threadId);
  assert.equal(acompanhamento.id, recebida.id);
  assert.equal(acompanhamento.depoisDe, 2000);
  assert.deepEqual(acompanhamento.destinatarios, ["cliente@test.invalid", "operacao@test.invalid"]);
  assert.equal(houveRespostaGmail(mensagens, acompanhamento.depoisDe, 6000, acompanhamento.destinatarios), false);
  assert.equal(houveRespostaGmail([...mensagens, retorno], acompanhamento.depoisDe, 6000, acompanhamento.destinatarios), true);

  mensagens = [anterior, recebida];
  assert.equal((await prepararAcompanhamentoGmail("token", recebida.id)).depoisDe, 2000);
  mensagens = [anterior, recebida, enviada, retorno];
  const aposEnvio = await prepararAcompanhamentoGmail("token", recebida.id);
  assert.equal(aposEnvio.depoisDe, 4000);
  assert.deepEqual(aposEnvio.destinatarios, ["operacao@test.invalid", "time@test.invalid"]);
  const envioSelecionado = await prepararAcompanhamentoGmail("token", anterior.id);
  assert.equal(envioSelecionado.depoisDe, 1000);
  assert.deepEqual(envioSelecionado.destinatarios, ["anterior@test.invalid"]);
});

test("a resposta ao e-mail fica apenas como rascunho na conversa original", async t => {
  const chamadas = [];
  t.mock.method(globalThis, "fetch", async (url, opcoes) => {
    chamadas.push(new URL(url).pathname);
    if (!opcoes.method) return Response.json({ id: "mensagem-1", threadId: "thread-123", payload: { headers: [
      { name: "From", value: "Cliente <cliente@test.invalid>" }, { name: "Message-ID", value: "<origem@test.invalid>" },
      { name: "Subject", value: "Chamado Sirius" },
    ] } });
    assert.equal(opcoes.method, "POST");
    const { message } = JSON.parse(opcoes.body);
    assert.equal(message.threadId, "thread-123");
    const mime = Buffer.from(message.raw, "base64url").toString();
    assert.match(mime, /To: cliente@test.invalid/);
    assert.match(mime, /In-Reply-To: <origem@test.invalid>/);
    return Response.json({ id: "rascunho-1" });
  });
  assert.equal((await criarRascunhoPessoal("teste", "mensagem-1", "Vou verificar.")).rascunho.id, "rascunho-1");
  assert.deepEqual(chamadas, ["/gmail/v1/users/me/messages/mensagem-1", "/gmail/v1/users/me/drafts"]);
});
