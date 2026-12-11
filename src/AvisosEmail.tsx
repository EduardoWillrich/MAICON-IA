export type AvisoEmail = { id: string; de: string; assunto: string };

export function AvisosEmail({ itens, ocupado, aoResumir, aoDispensar }: {
  itens: AvisoEmail[];
  ocupado: boolean;
  aoResumir: () => void;
  aoDispensar: () => void;
}) {
  return <>
    <ul className="chat-notificacoes-lista">
      {itens.map(item => <li className="chat-notificacoes-item" key={item.id}>
        <strong>{item.de}</strong>
        <span>{item.assunto}</span>
      </li>)}
    </ul>
    <div className="chat-notificacoes-acoes">
      <button type="button" onClick={aoDispensar}>Dispensar</button>
      <button type="button" className="chat-notificacoes-acao" disabled={ocupado} onClick={aoResumir}>Resumir</button>
    </div>
  </>;
}
