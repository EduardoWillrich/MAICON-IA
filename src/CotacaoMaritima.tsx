import { useMemo, useState } from "react";
import { linkDeComposicaoGmail } from "../shared/gmailLinks.js";
import { contextoDaSessao } from "./sessao";
import { garantirEnvioGmail } from "./tokenGmail";
import logoConlineVermelha from "./assets/conline-logo-vermelha.png";
import { CAMPOS_COTACAO, corpoDaCotacao, htmlDaCotacao, type CamposCotacao, type ModeloCotacaoMaritima, type RotaMaritima } from "./modeloCotacaoMaritima";

const EMAIL_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function ModeloCotacaoNoChat({modelo,abrirGmail}:{modelo:ModeloCotacaoMaritima;abrirGmail:boolean}) {
  const {armador,assunto}=modelo;
  const [lista,setLista]=useState<string[]>(()=>[...modelo.destinatarios]);
  const [novo,setNovo]=useState("");
  const [campos,setCampos]=useState<CamposCotacao>({mercadoria:"",equipamento:"",peso:"",embarque:""});
  const [enviando,setEnviando]=useState(false);
  const [aviso,setAviso]=useState("");
  const html=useMemo(()=>htmlDaCotacao(modelo,campos),[modelo,campos]);
  const corpo=corpoDaCotacao(modelo,campos);
  const link=abrirGmail ? linkDeComposicaoGmail(contextoDaSessao().email,{cco:lista,assunto,corpo}) : "";

  function acrescentar() {
    const email=novo.trim().toLowerCase();
    if (!EMAIL_VALIDO.test(email)) { setAviso("Informe um e-mail válido."); return; }
    setLista(atual=>atual.includes(email) ? atual : [...atual,email]);
    setNovo("");
    setAviso("");
  }

  async function enviar() {
    if (!lista.length) { setAviso("Adicione ao menos um e-mail."); return; }
    setEnviando(true);
    setAviso("");
    try {
      const token=await garantirEnvioGmail();
      const resp=await fetch("/api/gmail/enviar",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({token,cco:lista.join(", "),assunto,html,texto:corpo}),
      });
      const dados=await resp.json().catch(()=>({}));
      if (!resp.ok) throw new Error(typeof dados.erro==="string" ? dados.erro : "Não consegui enviar.");
      setAviso(typeof dados.texto==="string" ? dados.texto : "Cotação enviada.");
    } catch (erro) {
      const mensagem=erro instanceof Error ? erro.message : "Não consegui enviar.";
      setAviso(mensagem==="GMAIL_SEM_ENVIO" ? "Autorize o envio na janela do Google e tente de novo." : mensagem);
    } finally { setEnviando(false); }
  }

  return <article className="chat-modelo chat-cotacao" aria-label={`Cotação para ${armador}`}>
    {abrirGmail && <>
      <div className="chat-modelo-destinos">
        <strong>Cco · contatos de cotação</strong>
        {!lista.length && <em>Sem contato de cotação cadastrado. Adicione um e-mail.</em>}
        {lista.map(email=><span key={email}>
          <b>{email}</b>
          <button type="button" aria-label={`Remover ${email}`} onClick={()=>setLista(atual=>atual.filter(item=>item!==email))}>×</button>
        </span>)}
        <input type="email" value={novo} placeholder="adicionar e-mail" aria-label="Adicionar e-mail"
          onChange={evento=>setNovo(evento.target.value)}
          onKeyDown={evento=>{ if (evento.key==="Enter") { evento.preventDefault(); acrescentar(); } }} />
      </div>
      <div className="chat-cotacao-campos">
        {CAMPOS_COTACAO.map(({chave,rotulo,exemplo})=><label key={chave}>
          <span>{rotulo}</span>
          <input value={campos[chave]} placeholder={exemplo} maxLength={120}
            onChange={evento=>{ const valor=evento.target.value; setCampos(atual=>({...atual,[chave]:valor})); }} />
        </label>)}
      </div>
      <div className="chat-modelo-acoes">
        {link && <a className="chat-acao" href={link} target="_blank" rel="noopener noreferrer">Abrir no Gmail como texto</a>}
        <button type="button" disabled={enviando} onClick={()=>void enviar()}>{enviando ? "Enviando…" : "Enviar cotação"}</button>
        {aviso && <p role="status">{aviso}</p>}
      </div>
    </>}
    <iframe className="chat-modelo-html" sandbox="allow-same-origin" title={assunto}
      srcDoc={html.replaceAll('src="cid:logo-conline"',`src="${logoConlineVermelha}"`)}
      onLoad={evento=>{
        const quadro=evento.currentTarget;
        const altura=quadro.contentDocument?.documentElement?.scrollHeight || 0;
        if (altura>200) quadro.style.height=`${altura+8}px`;
      }} />
  </article>;
}

export function AcoesCotacaoMaritima({destinatarios,rota}:{destinatarios:readonly string[];rota?:RotaMaritima}) {
  const [mensagem,setMensagem]=useState("");
  if (!destinatarios.length) return null;
  const assunto=rota ? `Cotação marítima · ${rota.origem} → ${rota.destino}` : "Cotação marítima";
  const cotacao=linkDeComposicaoGmail(contextoDaSessao().email,{cco:destinatarios,assunto});

  async function copiar() {
    try {
      await navigator.clipboard.writeText(destinatarios.join(", "));
      setMensagem("E-mails copiados");
    } catch {
      setMensagem("Não consegui copiar. Selecione os endereços na lista.");
    }
  }

  return <div className="ma-int-consultas ma-int-destinatarios">
    <button type="button" onClick={()=>void copiar()}>Copiar e-mails de cotação ({destinatarios.length})</button>
    <a className="chat-acao" href={cotacao} target="_blank" rel="noopener noreferrer">Preparar e-mail em Cco</a>
    {mensagem&&<span role="status">{mensagem}</span>}
  </div>;
}
