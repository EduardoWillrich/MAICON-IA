function caixaGmail(conta) {
  const caixa = new URL("https://mail.google.com/mail/u/");
  if (conta) caixa.searchParams.set("authuser", conta);
  return caixa;
}

export function linkDoEmail(conta, { messageId, assunto } = {}) {
  const caixa = caixaGmail(conta);
  const id = String(messageId ?? "").trim().replace(/^<([^<>]+)>$/, "$1");
  const titulo = String(assunto ?? "").replace(/[\x00-\x1f"]/g, " ").replace(/\s+/g, " ").trim();
  const busca = /^[^\s<>"@]+@[^\s<>"@]+$/.test(id) ? `rfc822msgid:${id}` : titulo && titulo !== "(sem assunto)" ? `subject:"${titulo}"` : "";
  if (busca) caixa.hash = `search/${encodeURIComponent(`in:anywhere ${busca}`)}`;
  return caixa.href;
}

export function linkDosRascunhos(conta) {
  const caixa = caixaGmail(conta);
  caixa.hash = "drafts";
  return caixa.href;
}

export function linkDeComposicaoGmail(conta, { cco, assunto, corpo }) {
  const caixa = caixaGmail(conta);
  caixa.searchParams.set("tf", "cm");
  if (cco.length) caixa.searchParams.set("bcc", cco.join(","));
  caixa.searchParams.set("su", assunto.replace(/[\x00-\x1f\x7f]+/g, " ").trim());
  if (corpo) caixa.searchParams.set("body", corpo);
  return caixa.href;
}
