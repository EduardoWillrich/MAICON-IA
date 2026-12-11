import test from "node:test";
import assert from "node:assert/strict";
import { pedidoOperacional, textoOperacional } from "../shared/pedidosOperacionais.js";
import { consultarInteligencia } from "../server/porte/inteligenciaProcesso.js";
import { exigirSomenteLeitura } from "../server/seguranca.js";
import { PDFDocument } from "pdf-lib";

const pedido = (...falas) => pedidoOperacional(falas.map(content=>({role:"user",content})));

test("reconhece os cinco fluxos e retoma o processo informado na conversa",()=>{
  assert.equal(pedido("Vou sair de férias. O que a Ana precisa saber da minha carteira?").modo,"minhaCarteira");
  assert.equal(pedido("Esse draft bate com o processo?","IM6631-26").numero,"IM6631-26");
  assert.equal(pedido("Confira o draft \"draft MBL.pdf\" no IM6631-26").referencia,"draft MBL.pdf");
  assert.deepEqual(pedido("Abra IM6631-26","Me avise se a previsão de chegada mudar de novo"),{acao:"alertaChegada",numero:"IM6631-26"});
  assert.equal(pedido("Me avise se a previsão de chegada do IM6631-26 e do IM6632-26 mudar").numero,"");
  assert.equal(pedido("Não me avise se a previsão de chegada mudar"),null);
  assert.equal(pedido("O cliente perguntou por que a entrega atrasou. Me ajuda a responder?").modo,"retornoEntrega");
  assert.equal(pedido("Quais cargas chegam nos próximos três dias e ainda estão sem confirmação documental?").dias,3);
  assert.equal(pedido("Qual a previsão de chegada do IM6631-26?"),null);
});

test("a origem do acompanhamento retoma o processo mostrado e pode pedir desambiguação", async () => {
  const conversa = [
    { role: "user", content: "Mostre os acompanhamentos." },
    { role: "assistant", content: "**Processo IM7028-26**\n\nConfirmação do embarque." },
    { role: "user", content: "qual atividade gerou esse acompanhamento?" },
  ];
  const origem = pedidoOperacional(conversa);
  assert.equal(origem.modo, "origemAcompanhamento");
  assert.equal(origem.numero, "IM7028-26");
  assert.equal(pedido("Quais são as atividades pendentes e os acompanhamentos?"), null);
  const retomado = pedidoOperacional([...conversa,
    { role: "assistant", content: "Qual acompanhamento no processo IM7028-26?" },
    { role: "user", content: "10/12/2026" },
  ]);
  assert.equal(retomado.numero, "IM7028-26");
  assert.equal(retomado.data, "10/12/2026");
  assert.equal(pedido("Qual atividade gerou esse acompanhamento?", "IM7028-26", "10/12/2026").modo, "origemAcompanhamento");

  async function consultar(temVinculo, notas) {
    const pool = { request() { const params = {}; return {
      input(k, _tipo, v) { params[k] = v; return this; },
      async query(sql) {
        exigirSomenteLeitura(sql);
        if (params.numero) return { recordset: [{ IdProjeto_Atividade: 33, Numero_Processo: params.numero }] };
        if (sql.includes("COL_LENGTH")) return { recordset: [{ TemAtividade: temVinculo ? 4 : null }] };
        assert.equal(params.projeto, 33);
        assert.equal(params.data, "10/12/2026");
        assert.equal(sql.includes("Ati.IdAtividade = A.IdAtividade"), temVinculo);
        return { recordset: notas };
      },
    }; } };
    return textoOperacional(await consultarInteligencia(pool, retomado, { admin: true }));
  }
  assert.match(await consultar(true, [{ Titulo: "Aviso", Codigo: "0018", Atividade: "CONFIRMAR EMBARQUE" }]), /0018 · CONFIRMAR EMBARQUE/);
  assert.match(await consultar(false, [{ Titulo: "Aviso" }]), /não registra um vínculo/);
  assert.match(await consultar(false, [{ Titulo: "A" }, { Titulo: "B" }]), /mais de um acompanhamento/);
});

test("draft compara o PDF do próprio processo e localiza a evidência na página",async()=>{
  const doc=await PDFDocument.create();
  const pagina=doc.addPage();
  pagina.drawText("Consignee: Empresa Exemplo\nPort of loading: Santos\nTotal packages: 8",{x:25,y:780,lineHeight:20});
  const pdf=Buffer.from(await doc.save());
  const pool={request(){const params={};return {input(k,_tipo,v){params[k]=v;return this;},async query(sql){
    exigirSomenteLeitura(sql);
    if(sql.includes("FROM mov_Logistica_House H") && params.numero) return {recordset:[{IdLogistica_House:20,IdProjeto_Atividade:33,Numero_Processo:"IM6631-26"}]};
    if(sql.includes("H.Consignee")) return {recordset:[{Consignee:"Empresa Exemplo",Origem:"Santos",Destino:"Lisboa",Quantidade_Volumes:9}]};
    if(sql.includes("C.Number")) return {recordset:[]};
    assert.equal(params.projeto,33);
    if(sql.includes("GROUP BY")) return {recordset:[]};
    if(sql.includes("COUNT_BIG")) return {recordset:[{Total:1}]};
    if(sql.includes("AS disponivel")) return {recordset:[{id:19,nome:"Draft MBL.pdf",ativo:true,disponivel:1,tamanho:pdf.length}]};
    return {recordset:sql.includes("AS Conteudo")?[{Conteudo:pdf}]:[{Nome:"Draft MBL.pdf",Tamanho:pdf.length}]};
  }};}};
  const r=await consultarInteligencia(pool,{acao:"documentos",modo:"draft",numero:"IM6631-26"},{admin:true});
  assert.deepEqual(r.linhas.find(l=>l.Campo==="Volumes"),{Campo:"Volumes",Draft:"8",Cadastro:"9",Página:1,Situação:"Revisar diferença"});
});

test("retorno traz a data e explica apenas um motivo de atraso explicitamente reconhecido",async()=>{
  const rascunho = async Motivo=>{
    const pool={request(){return {input(){return this;},async query(sql){
      exigirSomenteLeitura(sql);
      return {recordset:[sql.includes("AS Motivo") ? {Previsao:new Date("2026-12-03Z"),Motivo} :
        {IdLogistica_House:20,Numero_Processo:"IM6631-26"}]};
    }};}};
    return textoOperacional(await consultarInteligencia(pool,{acao:"fontes",modo:"retornoEntrega",numero:"IM6631-26"},{admin:true}));
  };
  assert.match(await rascunho("Motivo do atraso da entrega: condições climáticas. Comissão R$ 300."),/03\/12\/2026.*condições climáticas/);
  assert.doesNotMatch(await rascunho("Motivo do atraso da entrega: condições climáticas. Comissão R$ 300."),/comissão|300/i);
  assert.match(await rascunho("Motivo do atraso da entrega: possível congestionamento portuário."),/em apuração/);
});

test("fila usa o último trecho e passagem de turno mantém filtro de vínculo",async()=>{
  const consultas=[];
  const pool={request(){const params={};return {input(k,_tipo,v){params[k]=v;return this;},async query(sql){
    exigirSomenteLeitura(sql); consultas.push({sql,params}); return {recordset:[]};
  }};}};
  await consultarInteligencia(pool,{acao:"documentos",modo:"filaChegadas",dias:3},{admin:false,pessoa:42});
  await consultarInteligencia(pool,{acao:"plantao",modo:"minhaCarteira"},{admin:true,pessoa:42});
  assert.match(consultas[0].sql,/ORDER BY X\.Sequencia DESC,X\.IdLogistica_Viagem DESC\) V/);
  assert.match(consultas[0].sql,/%confirm%doc%/);
  assert.equal(consultas[0].params.pessoa,42);
  assert.match(consultas[1].sql,/AND \(H.IdVendedor = @pessoa/);
  assert.doesNotMatch(consultas[1].sql,/Data_Abertura_Processo>=@de/);
});
