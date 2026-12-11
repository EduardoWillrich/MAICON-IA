import type { MouseEvent, ReactNode } from "react";
import { linkDoEmail } from "../shared/gmailLinks.js";
import { contextoDaSessao, lerTokenGmailValido, sessaoAindaAtual } from "./sessao";

export function EmailOriginal({ email, id, messageId, assunto, api = "", children }: {
  email: string; id: string; messageId?: string; assunto?: string; api?: string; children: ReactNode;
}) {
  const link = linkDoEmail(email, { messageId, assunto });
  async function abrir(evento: MouseEvent<HTMLAnchorElement>) {
    if (messageId || evento.ctrlKey || evento.metaKey || evento.altKey || evento.shiftKey || evento.button !== 0) return;
    const janela = window.open("", "_blank");
    if (!janela) return;
    evento.preventDefault();
    janela.opener = null;
    const sessao = contextoDaSessao();
    let destino = link;
    try {
      const token = lerTokenGmailValido();
      const resposta = await fetch(`${api}/api/pessoal`, {
        method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(9000),
        body: JSON.stringify({ acao: "origem_gmail", emailId: id, ...(token ? { token } : {}) }),
      });
      if (resposta.ok && sessaoAindaAtual(sessao)) destino = linkDoEmail(email, await resposta.json());
    } catch { /* usa a pesquisa pelo assunto ou abre a caixa da conta */ }
    if (!janela.closed) janela.location.replace(destino);
  }
  return <a href={link} target="_blank" rel="noreferrer" onClick={abrir}>{children}</a>;
}
