import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
test('configuração central usa permissões nativas, protege admin fixo e oculta chaves',()=>{
  const root=mkdtempSync(path.join(tmpdir(),'central-settings-native-'));
  try{
    const code=`
      import assert from 'node:assert/strict';
      const {createAppSettingsAdapter}=await import('./server/centralSettings.js');
      const {permissaoDe}=await import('./server/acesso.js');
      const adapter=createAppSettingsAdapter({appRoot:process.env.MAICON_DATA_DIR});
      adapter.apply({type:'permissions.upsert',email:'pessoa@test.invalid',values:{nome:'Pessoa',nivelIa:'bloqueado',verChat:false,setorManual:'operacional',modalidadeManual:'IM',escopoProcessos:'vinculados',ajustesInteligencia:{documentos:false}}},'one');
      assert.equal(permissaoDe('pessoa@test.invalid').verChat,false);
      let snapshot=adapter.snapshot('test-signing-key');
      const person=snapshot.permissions.users.find(u=>u.email==='pessoa@test.invalid');
      assert.equal(person.values.modalidadeManual,'IM');
      assert.equal(person.values.escopoProcessos,'vinculados');
      assert.equal(person.values.verPessoal,true);
      adapter.apply({type:'permissions.upsert',email:'pessoa@test.invalid',values:{nivelIa:'consulta',verPessoal:false}},'pessoal');
      assert.equal(permissaoDe('pessoa@test.invalid').verChat,true);
      assert.equal(permissaoDe('pessoa@test.invalid').verPessoal,false);
      assert.equal(adapter.snapshot('test-signing-key').permissions.users.find(u=>u.email==='pessoa@test.invalid').values.verPessoal,false);
      assert.throws(()=>adapter.apply({type:'permissions.upsert',email:'fixed@test.invalid',values:{papel:'usuario'}},'two'));
      adapter.apply({type:'provider-key.create',owner:'pessoa@test.invalid',provider:'openai',label:'Teste',secret:'NATIVE_SECRET_NEVER_EXPORT'},'three');
      snapshot=adapter.snapshot('test-signing-key');
      assert.equal(snapshot.provider_keys.length,1);
      assert.ok(!JSON.stringify(snapshot).includes('NATIVE_SECRET_NEVER_EXPORT'));
      adapter.apply({type:'provider-key.remove',owner:'pessoa@test.invalid',id:snapshot.provider_keys[0].id},'four');
      assert.equal(adapter.snapshot('test-signing-key').provider_keys.length,0);
    `;
    const result=spawnSync(process.execPath,['--input-type=module','-e',code],{cwd:process.cwd(),env:{...process.env,MAICON_DATA_DIR:root,MAICON_ADMINS:'fixed@test.invalid'},encoding:'utf8'});
    assert.equal(result.status,0,result.stderr);
  }finally{rmSync(root,{recursive:true,force:true});}
});
