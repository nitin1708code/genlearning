import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';

test('coaching publishing enforces parent audience, draft privacy, removal and admin-only writes',async()=>{
 const db=new PGlite(),admin=randomUUID(),parent=randomUUID(),other=randomUUID(),unlinked=randomUUID();
 try{
  await db.exec(`create role anon; create role authenticated; create schema auth;
   create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}',email_confirmed_at timestamptz);
   create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
   grant usage on schema auth to authenticated,anon; grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(await readFile(new URL('../supabase/setup.sql',import.meta.url),'utf8'));
  await db.exec(await readFile(new URL('../supabase/migrations/20270102131022_coaching_updates.sql',import.meta.url),'utf8'));
  for(const [i,id] of [admin,parent,other,unlinked].entries())await db.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())',[id,`updates${i}@example.test`]);
  await db.query("update portal_profiles set role='admin' where id=$1",[admin]);
  async function asUser(id){await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);await db.exec('set role authenticated');}
  await asUser(admin);
  async function child(code,grade,batch,email){return (await db.query('select portal_add_student($1) as id',[{name:code,admission_code:code,grade,board:'CBSE',batch,email}])).rows[0].id;}
  const a=await child('A','10','A','updates1@example.test'),b=await child('B','11','B','updates1@example.test'),c=await child('C','10','B','updates2@example.test');
  for(const [title,grade,batch,status] of [['Global',null,null,'published'],['Class10','10',null,'published'],['BatchA','10','A','published'],['Class11','11',null,'published'],['Secret',null,null,'draft']]){
   await db.query('insert into portal_announcements(title,body,grade,batch,status) values($1,$2,$3,$4,$5)',[title,'Details',grade,batch,status]);
  }
  const titles=async(id)=>(await db.query('select title from portal_student_updates($1) order by title',[id])).rows.map(r=>r.title);
  await asUser(parent);
  assert.deepEqual(await titles(a),['BatchA','Class10','Global']);
  assert.deepEqual(await titles(b),['Class11','Global']);
  assert.deepEqual(await titles(c),[]);
  assert.equal((await db.query('select * from portal_announcements')).rows.length,4);
  await assert.rejects(db.query("insert into portal_announcements(title,body) values('Forbidden','No')"),/row-level security/);
  assert.equal((await db.query("update portal_announcements set title='Hacked' returning id")).rows.length,0);
  await assert.rejects(db.query('delete from portal_announcements'),/permission denied/);
  await asUser(other);assert.deepEqual(await titles(c),['Class10','Global']);
  await asUser(unlinked);assert.equal((await db.query('select * from portal_announcements')).rows.length,0);
  await asUser(admin);
  await assert.rejects(db.query("insert into portal_announcements(title,body,batch) values('Bad','Details','A')"),/check constraint/);
  await assert.rejects(db.query("insert into portal_announcements(title,body) values('   ','Details')"),/check constraint/);
  await db.query("update portal_announcements set deleted_at=now() where title='Global'");
  await db.query("update portal_announcements set status='draft' where title='Class10'");
  await asUser(parent);assert.deepEqual(await titles(a),['BatchA']);
  await asUser(admin);
  await db.query("update portal_announcements set status='draft',deleted_at=null where title='Global'");
  assert.equal((await db.query("select published_at from portal_announcements where title='Global'")).rows[0].published_at,null);
  await asUser(parent);assert.deepEqual(await titles(a),['BatchA']);
  await asUser(admin);await db.query("update portal_announcements set status='published',body='Edited details' where title='Global'");
  assert.ok((await db.query("select published_at from portal_announcements where title='Global'")).rows[0].published_at);
  await asUser(parent);assert.deepEqual(await titles(a),['BatchA','Global']);
  await db.exec('reset role');await db.query('update portal_guardians set active=false where user_id=$1',[parent]);
  await asUser(parent);assert.equal((await db.query('select * from portal_announcements')).rows.length,0);
  await db.exec('reset role');await db.query('update portal_profiles set active=false where id=$1',[other]);
  await asUser(other);assert.deepEqual(await titles(c),[]);
  await db.exec('reset role;set role anon');await assert.rejects(db.query('select * from portal_announcements'),/permission denied/);
  await assert.rejects(db.query('select * from portal_student_updates($1)',[a]),/permission denied/);
 }finally{await db.close();}
});
