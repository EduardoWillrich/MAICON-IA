import test from "node:test";
import assert from "node:assert/strict";
import {consultarPricing} from "../server/porte/comercial.js";
import {classificarCargo} from "../server/setor.js";
import {recorteDaVisao} from "../server/recorte.js";
import {ferramentaDaVisao} from "../server/funcoes.js";

function simularPool(...respostas) {
  const chamadas=[];
  return {chamadas,pool:{request(){
    const parametros={};
    return {
      input(nome,_tipo,valor){parametros[nome]=valor;return this;},
      async query(sql){chamadas.push({sql,parametros});return {recordset:respostas.shift()??[]};},
    };
  }}};
}

const contexto={pessoa:42,soVinculados:true};

test("Pricing é distinto de Inside e usa consultas comerciais sem comissão",()=>{
  assert.equal(classificarCargo("Analista de Pricing"),"pricing");
  assert.equal(classificarCargo("Inside Sales"),"inside");
  assert.equal(recorteDaVisao("pricing").semComissao,true);
  assert.equal(ferramentaDaVisao("pricing_headcargo","pricing"),true);
  assert.equal(ferramentaDaVisao("pricing_headcargo","operacional"),false);
  assert.equal(ferramentaDaVisao("executar_sql","pricing"),false);
});

test("o vencimento da oferta e a busca por rota usam filtros parametrizados e a carteira vinculada",async()=>{
  const {pool,chamadas}=simularPool([{Oferta:"OF-1",Situacao:2}]);
  const resposta=await consultarPricing(pool,{acao:"vencimentos",origem:"Santos%",dias:14},contexto);
  assert.equal(resposta.linhas[0].Situacao,"Aprovada");
  assert.equal(chamadas[0].parametros.origem,"%Santos[%]%");
  assert.equal(chamadas[0].parametros.pessoa,42);
  assert.equal(chamadas[0].parametros.dias,14);
  assert.match(chamadas[0].sql,/O.Data_Validade<DATEADD\(day,@dias\+1/);
  assert.match(chamadas[0].sql,/P.IdResponsavel=@pessoa/);
  assert.match(chamadas[0].sql,/H.IdVendedor = @pessoa/);
});

test("comparação mantém moedas e não inclui taxas restritas nem identificadores internos",async()=>{
  const taxas=[{Oferta:"OF-1",Taxa:"Frete","Moeda do pagamento":"USD",Pagamento:350,
    "Moeda do recebimento":"BRL",Recebimento:1500}];
  const {pool,chamadas}=simularPool([
    {IdOferta_Frete:51,Oferta:"OF-1",Situacao:5},{IdOferta_Frete:52,Oferta:"OF-2",Situacao:2},
  ],taxas,[{Oferta:"OF-1","Master no destino":10}]);
  const resposta=await consultarPricing(pool,{acao:"comparar",ofertas:["OF-1","OF-2"]},contexto);
  assert.equal(chamadas[0].parametros.oferta1,"OF-2");
  assert.equal(chamadas[1].parametros.id0,51);
  assert.match(chamadas[1].sql,/ISNULL\(T.Restrita,0\)=0/);
  assert.deepEqual(resposta.tabelas[0].linhas,taxas);
  assert.ok(!Object.hasOwn(resposta.linhas[0],"IdOferta_Frete"));
  assert.equal(resposta.tabelas[1].linhas[0]["Master no destino"],10);
});

test("uma oferta indisponível interrompe a comparação antes de ler valores",async()=>{
  const {pool,chamadas}=simularPool([{IdOferta_Frete:51,Oferta:"OF-1"}]);
  await assert.rejects(consultarPricing(pool,{acao:"comparar",ofertas:["OF-1","OF-2"]},contexto),{status:404});
  assert.equal(chamadas.length,1);
});
