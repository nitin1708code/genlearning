import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { randomUUID } from 'node:crypto';

test('first admin activation requires the designated verified email and is consumed only once',async()=>{
 const db=new PGlite();
 try {
  await db.exec(`create role anon; create role authenticated; create schema auth;
   create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}',email_confirmed_at timestamptz);
   create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
   grant usage on schema auth to authenticated,anon;
   grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(await readFile(new URL('../supabase/setup.sql',import.meta.url),'utf8'));
  const bootstrap=(await readFile(new URL('../supabase/bootstrap-admin.sql',import.meta.url),'utf8')).replaceAll('YOUR_ADMIN_EMAIL','owner@example.test');
  await db.exec(bootstrap);
  const other=randomUUID(),owner=randomUUID();
  await db.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())',[other,'someone@example.test']);
  await db.query('insert into auth.users(id,email) values($1,$2)',[owner,'owner@example.test']);
  assert.equal((await db.query("select count(*)::int as count from portal_profiles where role='admin'")).rows[0].count,0);
  await db.query('update auth.users set email_confirmed_at=now() where id=$1',[owner]);
  assert.equal((await db.query('select role from portal_profiles where id=$1',[owner])).rows[0].role,'admin');
  assert.equal((await db.query('select consumed_by from portal_private.admin_bootstrap')).rows[0].consumed_by,owner);
  await db.query("update portal_profiles set role='parent' where id=$1",[owner]);
  await db.query('update auth.users set email_confirmed_at=now() where id=$1',[owner]);
  assert.equal((await db.query('select role from portal_profiles where id=$1',[owner])).rows[0].role,'parent');
  await db.exec('set role authenticated');
  await assert.rejects(db.query('select * from portal_private.admin_bootstrap'),/permission denied/);
 } finally {await db.close();}
});
