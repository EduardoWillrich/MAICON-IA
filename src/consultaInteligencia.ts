class FalhaConsulta extends Error {}

const mensagemInterrupcao = "A conexão com o Maicon foi interrompida. Tente enviar a consulta novamente.";
const aguardando = [650, 1800];

function aguardar(ms:number, sinal:AbortSignal) {
  return new Promise<void>((resolve,reject)=>{
    sinal.throwIfAborted();
    const timer=setTimeout(()=>{
      sinal.removeEventListener("abort",cancelar);
      resolve();
    },ms);
    function cancelar() {
      clearTimeout(timer);
      reject(sinal.reason);
    }
    sinal.addEventListener("abort",cancelar,{once:true});
  });
}

export async function consultaInteligencia<T>(
  pedido:object,
  {sinal, prazo=80_000}:{sinal?:AbortSignal;prazo?:number}={},
):Promise<T> {
  const limite=AbortSignal.timeout(prazo);
  const controle=sinal?AbortSignal.any([sinal,limite]):limite;
  const corpo=JSON.stringify(pedido);
  try {
    for(let tentativa=0;;tentativa++) {
      try {
        const r=await fetch("/api/inteligencia",{
          method:"POST",headers:{"Content-Type":"application/json"},body:corpo,signal:controle,
        });
        const dados=await r.json().catch(()=>null);
        controle.throwIfAborted();
        if(!r.ok&&typeof dados?.erro==="string"&&dados.erro)throw new FalhaConsulta(dados.erro);
        if(r.status===401||r.status===403)throw new FalhaConsulta(
          r.status===401?"Sua sessão terminou. Entre novamente no Maicon.":"Sua conta não tem acesso a esta consulta.",
        );
        if(!r.ok&&r.status<500)throw new FalhaConsulta("Não foi possível realizar esta consulta.");
        if(!r.ok||!dados||typeof dados!=="object"||Array.isArray(dados))throw new Error(mensagemInterrupcao);
        return dados as T;
      } catch(erro) {
        controle.throwIfAborted();
        if(erro instanceof FalhaConsulta)throw erro;
        if(tentativa===aguardando.length)throw new FalhaConsulta(mensagemInterrupcao);
        await aguardar(aguardando[tentativa],controle);
      }
    }
  } catch(erro) {
    if(sinal?.aborted)throw sinal.reason;
    if(limite.aborted)throw new FalhaConsulta("A consulta demorou demais. Tente novamente em instantes.");
    throw erro;
  }
}
