import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

test("a autorização do Gmail fica vinculada à conta e renova após expirar", () => {
  const pasta = mkdtempSync(join(tmpdir(), "maicon-gmail-autorizacao-"));
  try {
    const script = `
      import assert from 'node:assert/strict';
      const escopo = 'https://www.googleapis.com/auth/gmail.modify';
      const leitura = 'https://www.googleapis.com/auth/gmail.readonly';
      const ana = 'ana@test.invalid';
      const bia = 'bia@test.invalid';
      const { acessoGmailDuravel, conectarGmailDuravel, entrarComGmailDuravel } = await import('./server/gmailAutorizacao.js');
      const { abrirSqlite } = await import('./server/sqlite.js');
      let renovacoes = 0;
      let renovacoesLeitura = 0;
      let revogado = false;
      const agora = Date.now();
      Date.now = () => agora;
      globalThis.fetch = async (url, opcoes) => {
        if (url.endsWith('/userinfo')) {
          return Response.json({ email: opcoes.headers.Authorization === 'Bearer inicial' ? ana : bia, email_verified: true });
        }
        assert.equal(url, 'https://oauth2.googleapis.com/token');
        assert.equal(opcoes.body.get('client_id'), 'cliente-teste');
        if (opcoes.body.get('grant_type') === 'authorization_code') {
          assert.equal(opcoes.body.get('redirect_uri'), 'https://maicon.conlinebr.com.br');
          const codigo = opcoes.body.get('code');
          if (codigo === 'codigo-leitura') return Response.json({ access_token: 'leitura', refresh_token: 'refresh-leitura', expires_in: 3600, scope: leitura });
          const token = codigo === 'codigo-ana' ? 'inicial' : 'alheio';
          return Response.json({ access_token: token, refresh_token: 'refresh-google', expires_in: 3600, scope: escopo });
        }
        if (opcoes.body.get('refresh_token') === 'refresh-leitura') {
          renovacoesLeitura++;
          if (renovacoesLeitura === 1) return new Response(null, { status: 503 });
          return Response.json({ access_token: 'leitura-renovada', expires_in: 3600, scope: leitura });
        }
        assert.equal(opcoes.body.get('refresh_token'), 'refresh-google');
        renovacoes++;
        if (revogado) return Response.json({ error: 'invalid_grant' }, { status: 400 });
        return Response.json({ access_token: 'renovado', expires_in: 3600, scope: escopo });
      };
      await assert.rejects(conectarGmailDuravel(ana, 'codigo-bia', 'https://maicon.conlinebr.com.br'), /mesma conta/);
      assert.equal(await acessoGmailDuravel(ana), '');
      await conectarGmailDuravel(ana, 'codigo-ana', 'https://maicon.conlinebr.com.br');
      const db = abrirSqlite('sessoes.sqlite');
      const { renovacao } = db.prepare('SELECT renovacao FROM gmail_autorizacoes WHERE email = ?').get(ana);
      assert.ok(!renovacao.includes('refresh-google'));
      assert.equal(await acessoGmailDuravel(ana), 'inicial');
      assert.equal(await acessoGmailDuravel(bia), '');
      await assert.rejects(conectarGmailDuravel(bia, 'codigo-leitura', 'https://maicon.conlinebr.com.br'), /arquivar/);
      const login = await entrarComGmailDuravel('codigo-leitura', 'https://maicon.conlinebr.com.br');
      assert.equal(login.usuario.email, bia);
      assert.equal(login.token, 'leitura');
      assert.ok(!JSON.stringify(login).includes('refresh-leitura'));
      assert.equal(await acessoGmailDuravel(bia), 'leitura');
      assert.equal(renovacoes, 0);
      Date.now = () => agora + 3600 * 1000;
      assert.deepEqual(await Promise.all([acessoGmailDuravel(ana), acessoGmailDuravel(ana)]), ['renovado', 'renovado']);
      assert.equal(renovacoes, 1);
      assert.deepEqual(await Promise.all([acessoGmailDuravel(bia), acessoGmailDuravel(bia)]), ['leitura-renovada', 'leitura-renovada']);
      assert.equal(renovacoesLeitura, 2);
      revogado = true;
      assert.equal(await acessoGmailDuravel(ana, 'renovado'), '');
      assert.equal(await acessoGmailDuravel(ana), '');
      assert.equal(renovacoes, 2);
    `;
    const resultado = spawnSync(process.execPath, ["--input-type=module", "-e", script], {
      encoding: "utf8", env: { ...process.env, MAICON_DATA_DIR: pasta, VITE_GOOGLE_CLIENT_ID: "cliente-teste", GOOGLE_OAUTH_CLIENT_SECRET: "segredo-teste" },
    });
    assert.equal(resultado.status, 0, resultado.stderr);
  } finally {
    rmSync(pasta, { recursive: true, force: true });
  }
});
