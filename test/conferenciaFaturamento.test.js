import test from "node:test";
import assert from "node:assert/strict";
import { conferirTaxas, pedidoConferenciaFaturamento, textoConferencia } from "../server/porte/conferenciaFaturamento.js";
import { consultarInteligencia } from "../server/porte/inteligenciaProcesso.js";

const processo = {Numero_Processo:"IM6631-26",IdOferta_Frete:10,IdLogistica_House:20};
const capatazia = {Taxa:"Capatazia",lancamento:1,cotacao:2,vinculos:1,custoOferta:103.10,
  moedaCustoOferta:"BRL","Moeda de custo":"BRL","Custo no processo":130.10,"Diferença de custo":27,
  cobrancaOferta:0,moedaCobrancaOferta:"USD","Moeda da cobrança":"USD","Cobrança no processo":0,"Diferença de cobrança":0};

test("confere custo e cobrança separadamente e compara apenas na mesma moeda",()=>{
  const {revisoes}=conferirTaxas([capatazia],processo);
  assert.deepEqual(revisoes,[{Taxa:"Capatazia",Tipo:"Custo",Revisar:"Valor divergente",Cotado:"BRL 103,10",Lançado:"BRL 130,10",Diferença:"BRL 27,00"}]);
  const moeda=conferirTaxas([{...capatazia,moedaCustoOferta:"USD","Diferença de custo":null}],processo).revisoes[0];
  assert.deepEqual([moeda.Cotado,moeda.Lançado,moeda.Diferença,moeda.Revisar],["USD 103,10","BRL 130,10","—","Moedas diferentes"]);
});

test("separa taxas sem correspondência, valores ausentes, possíveis duplicidades e rateios",()=>{
  for (const [ajuste,motivo] of [
    [{lancamento:null},"Cotada sem lançamento vinculado"],
    [{cotacao:null},"Lançada sem cotação vinculada disponível"],
    [{custoOferta:null},"Valor ausente na oferta"],
    [{"Custo no processo":null},"Valor ausente no processo"],
    [{vinculos:2},"Conferir rateio entre lançamentos da mesma taxa cotada"],
  ]) {
    const revisao=conferirTaxas([{...capatazia,...ajuste}],processo).revisoes[0];
    assert.equal(revisao.Revisar,motivo);
    assert.equal(revisao.Diferença,"—");
  }
  assert.ok(conferirTaxas([{...capatazia,"Ocorrências iguais":2}],processo).revisoes.some(r=>r.Revisar.includes("duplicado")));
  assert.match(conferirTaxas([],processo).resposta,/Não encontrei taxas/);
  assert.match(conferirTaxas([],{...processo,IdOferta_Frete:null}).resposta,/não tem oferta vinculada/);
  assert.match(conferirTaxas([{...capatazia,"Custo no processo":103.10,"Diferença de custo":0}],processo).resposta,/coincidem/);
});

test("a pergunta antes de faturar aceita o processo no próximo turno e preserva pedidos de outros assuntos",()=>{
  const pedido=(...textos)=>pedidoConferenciaFaturamento(textos.map(content=>({role:"user",content})));
  assert.deepEqual(pedido("Posso faturar esse embarque?"),{numero:""});
  assert.deepEqual(pedido("Posso faturar esse embarque?","IM6631-26"),{numero:"IM6631-26"});
  assert.deepEqual(pedido("Abra IM6631-26","Posso faturar esse embarque?"),{numero:"IM6631-26"});
  assert.equal(pedido("Quanto foi faturado no mês?"),null);
  assert.equal(pedido("Quais as taxas do processo IM6631-26?"),null);
});

test("usa a oferta do processo autorizado, inclui taxas só cotadas e respeita a permissão financeira",async()=>{
  const pool={request(){const params={};return {
    input(k,_t,v){params[k]=v;return this;},
    async query(sql){
      if(sql.includes("FROM mov_Logistica_House H")) return {recordset:[processo]};
      assert.equal(params.house,20);
      if(sql.includes("FULL JOIN Cotadas")){
        assert.equal(params.oferta,10);
        assert.match(sql,/WHERE O.IdOferta_Frete=@oferta AND ISNULL\(O.Restrita,0\)=0/);
        return {recordset:[capatazia]};
      }
      return {recordset:[]};
    },
  };}};
  const pedido={acao:"custos",numero:processo.Numero_Processo};
  const r=await consultarInteligencia(pool,pedido,{admin:true});
  assert.match(textoConferencia(r,pedido.numero),/Capatazia.*BRL 27,00/);
  await assert.rejects(consultarInteligencia(pool,pedido,{pessoa:12,recorte:{financeiro:false}}),{status:403});
});
