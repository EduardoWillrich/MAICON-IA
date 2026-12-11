import test from "node:test";
import assert from "node:assert/strict";
import {perfilDaEquipe} from "../server/equipeTarefa.js";
import {perfilDaConta} from "../server/setor.js";
import {limitarProcessos} from "../server/acessoProcessos.js";
import {acessoEfetivoIa, capacidadesNoEscopo, permissaoDaFerramenta, permissaoDaRotaIa, podeEditarModelosPdf, podeVerCerebroIa, rotaForaDoChatDaQualidade} from "../server/niveisIa.js";
import {acoesDaInteligencia} from "../server/acessoInteligencia.js";

test("Qualidade mantém o chat de procedimentos com setor manual ou detectado", () => {
  const base = { papel: "usuario", nivelIa: "analise", verPessoal: true, ajustesInteligencia: { mapa: true } };
  for (const acesso of [
    acessoEfetivoIa({ ...base, setorManual: "qualidade" }),
    capacidadesNoEscopo(acessoEfetivoIa(base), false, "qualidade"),
  ]) {
    assert.equal(acesso.verChat, true);
    assert.equal(permissaoDaRotaIa(acesso, "/procedimentos", "POST"), true);
    assert.equal(permissaoDaRotaIa(acesso, "/inicio", "GET"), false);
    assert.equal(acesso.verPessoal, false);
    assert.equal(acesso.fazerRelatorio, false);
    assert.deepEqual(acoesDaInteligencia(acesso, "qualidade"), []);
  }
  assert.equal(rotaForaDoChatDaQualidade("/inicio/resumo"), true);
  assert.equal(rotaForaDoChatDaQualidade("/procedimentos"), false);
  assert.equal(capacidadesNoEscopo(acessoEfetivoIa({ ...base, papel: "admin" }), false, "qualidade").verPendencias, true);
  assert.equal(acessoEfetivoIa({ ...base, nivelIa: "bloqueado", setorManual: "qualidade" }).verChat, false);
});

test("Equipes de tarefas reais definem o setor e a modalidade do cadastro autenticado",async()=>{
  const pool={request(){
    return {input(){return this;},async query(sql){
      if (sql.includes("U.Nome AS Usuario")) return {recordset:[{IdPessoa:25,Usuario:"usuario"}]};
      if (sql.includes("cad_Cargo")) return {recordset:[{Cargo:"Analista"}]};
      if (sql.includes("cad_Equipe_Tarefa_Membro")) return {recordset:[{nome:"ANALISTA IA",codigo:"1.2.4",lider:1}]};
      if (sql.includes("sys_Papel_Membro")) return {recordset:[]};
      throw new Error("Consulta inesperada");
    }};
  }};
  const perfil=await perfilDaConta(pool,"usuario@example.invalid");
  assert.equal(perfil.setor,"operacional");
  assert.equal(perfil.modalidade,"IA");
  assert.equal(perfil.fonteSetor,"equipe");
  assert.equal(perfil.equipes[0].lider,true);
  assert.ok(limitarProcessos({papel:"usuario"},perfil.setor));
});

test("equipes inativas e de metas não alteram o setor e conflitos usam o cargo",()=>{
  const equipes=[{nome:"PRICING EA",codigo:"INATIVO"},{nome:"META PRICING",codigo:"000094"}];
  assert.equal(perfilDaEquipe(equipes,"geral").setor,"geral");
  const conflito=perfilDaEquipe([...equipes,{nome:"PRICINGS",codigo:"1.1.7"},{nome:"DOCUMENTAL IM",codigo:"1.2.7"}],"comercial");
  assert.equal(conflito.setor,"comercial");
  assert.equal(conflito.conflitoEquipes,true);
  assert.equal(perfilDaEquipe([{nome:"SUPERUSER",codigo:"0",lider:true}],"geral").setor,"geral");
  assert.equal(perfilDaEquipe([{nome:"GERENCIA COMERCIAL",codigo:"1.1.2",lider:true}],"geral").setor,"comercial");
});

test("níveis e escopo impedem ações diretas e separam chat e Inteligência",()=>{
  const consulta=acessoEfetivoIa({papel:"usuario",nivelIa:"consulta",fazerSql:true,fazerMemoria:true});
  assert.equal(consulta.fazerRelatorio,false);
  assert.equal(permissaoDaRotaIa(consulta,"/chat","POST"),true);
  assert.ok(!permissaoDaRotaIa(consulta,"/modelos-impressao","POST"));
  const analise=acessoEfetivoIa({papel:"usuario",nivelIa:"analise"});
  assert.ok(permissaoDaRotaIa(analise,"/modelos-impressao","POST"));
  assert.ok(!permissaoDaRotaIa(consulta,"/sql","POST"));
  assert.ok(!permissaoDaFerramenta(consulta,"lembrar_preferencia"));
  const semChat=acessoEfetivoIa({papel:"usuario",verChat:false,verInteligencia:true});
  assert.equal(permissaoDaRotaIa(semChat,"/ia/funcoes","POST"),false);
  assert.equal(permissaoDaRotaIa(semChat,"/inteligencia","POST"),true);
  assert.ok(!permissaoDaRotaIa({...semChat,fazerRelatorio:true},"/modelos-impressao","POST"));
  const bloqueado=acessoEfetivoIa({papel:"usuario",nivelIa:"bloqueado",verChat:true});
  assert.ok(!permissaoDaRotaIa(bloqueado,"/inteligencia","POST"));
  assert.ok(!permissaoDaRotaIa(bloqueado,"/inicio/resumo","POST"));
  assert.ok(permissaoDaRotaIa(bloqueado,"/acesso","GET"));
  assert.equal(capacidadesNoEscopo({fazerSql:true,verLog:true,fazerLog:true},true).fazerSql,false);
});

test("o editor PDF usa a visão TI de administradores e o setor confirmado das demais contas", () => {
  const admin = acessoEfetivoIa({ papel: "admin" });
  const analise = acessoEfetivoIa({ papel: "usuario", nivelIa: "analise" });
  const consulta = acessoEfetivoIa({ papel: "usuario", nivelIa: "consulta" });
  assert.equal(podeEditarModelosPdf(admin, { visao: "ti", setorCadastro: "geral" }), true);
  assert.equal(podeEditarModelosPdf(admin, { visao: "gerencia", setorCadastro: "geral" }), false);
  assert.equal(podeEditarModelosPdf(analise, { visao: "ti", setorCadastro: "operacional" }), false);
  assert.equal(podeEditarModelosPdf(analise, { visao: "ti", setorCadastro: "ti" }), true);
  assert.equal(podeEditarModelosPdf(consulta, { visao: "ti", setorCadastro: "ti" }), false);
});

test("a permissão do Maicon Pessoal se aplica às rotas pessoais e preserva o chat comum", () => {
  for (const papel of ["usuario", "admin"]) {
    const acesso = acessoEfetivoIa({ papel, nivelIa: "consulta", verPessoal: false });
    assert.equal(permissaoDaRotaIa(acesso, "/chat", "POST"), true);
    for (const rota of ["/pessoal", "/pessoal/lembretes", "/pessoal/emails", "/pessoal/gmail/regra"]) {
      assert.equal(permissaoDaRotaIa(acesso, rota, "POST"), false);
      assert.equal(permissaoDaRotaIa({ ...acesso, verPessoal: true }, rota, "POST"), true);
    }
  }
  assert.equal(acessoEfetivoIa({ papel: "usuario", verChat: false, verPessoal: true }).verPessoal, false);
  assert.equal(acessoEfetivoIa({ papel: "usuario", nivelIa: "bloqueado", verPessoal: true }).verPessoal, false);
  assert.equal(acessoEfetivoIa({ papel: "admin", adminFixo: true, verPessoal: false }).verPessoal, true);
});

test("o Cérebro da IA usa a visão TI do admin e o setor cadastrado das demais contas", () => {
  const admin = acessoEfetivoIa({ papel: "admin" });
  const visaoTi = { visao: "ti", setorCadastro: "geral" };
  const setorTi = { visao: "geral", setorCadastro: "ti" };
  assert.equal(podeVerCerebroIa(admin, { visao: "gerencia", setorCadastro: "geral" }), false);
  assert.equal(podeVerCerebroIa(admin, visaoTi), true);
  assert.equal(podeVerCerebroIa({ verInteligencia: true }, visaoTi), false);
  assert.equal(podeVerCerebroIa({ verInteligencia: true }, setorTi), true);
  assert.equal(podeVerCerebroIa({ verInteligencia: false }, setorTi), false);
  assert.equal(podeVerCerebroIa({ verInteligencia: true, removida: true }, setorTi), false);
});
