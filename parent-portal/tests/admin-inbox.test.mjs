import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';

test('admin inbox joins every family to student IDs while parent queries stay private',async()=>{
 const db=new PGlite();
 const admin=randomUUID(),parents=[randomUUID(),randomUUID()];
 try{
  await db.exec(`create role anon; create role authenticated; create schema auth;
   create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}',email_confirmed_at timestamptz);
   create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
   grant usage on schema auth to authenticated,anon; grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(await readFile(new URL('../supabase/setup.sql',import.meta.url),'utf8'));
  for(const [i,id] of [admin,...parents].entries())await db.query('insert into auth.users(id,email,raw_user_meta_data,email_confirmed_at) values($1,$2,$3,now())',[id,`family${i}@example.test`,{name:`Family ${i}`}]);
  await db.query("update portal_profiles set role='admin' where id=$1",[admin]);
  async function asUser(id){await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);await db.exec('set role authenticated');}
  const children=[],threads=[];
  for(let i=0;i<2;i++){
   await asUser(admin);
   const child=(await db.query('select portal_add_student($1) as id',[{name:`Student ${i}`,admission_code:`GL-${i}`,grade:'10',board:'CBSE',batch:'A',email:`family${i+1}@example.test`}])).rows[0].id;
   children.push(child);await asUser(parents[i]);
   threads.push((await db.query('select portal_write_question($1,$2,$3,$4) as id',[child,`Topic ${i}`,'Question',randomUUID()])).rows[0].id);
  }
  const inbox=`select c.id,c.status,s.admission_code,p.name as parent_name from portal_conversations c join portal_students s on s.id=c.student_id join portal_profiles p on p.id=c.creator_id order by s.admission_code`;
  await asUser(admin);
  const rows=(await db.query(inbox)).rows;
  assert.deepEqual(rows.map(r=>[r.admission_code,r.parent_name]),[['GL-0','Family 1'],['GL-1','Family 2']]);
  await db.query('select portal_write_reply($1,$2,$3)',[threads[0],'Admin answer',randomUUID()]);
  assert.equal((await db.query("select count(*)::int as n from portal_conversations where status='submitted'")).rows[0].n,1);
  assert.equal((await db.query("select count(*)::int as n from portal_conversations where status='answered'")).rows[0].n,1);
  for(let i=0;i<2;i++){
   await asUser(parents[i]);
   const visible=(await db.query(inbox)).rows;
   assert.equal(visible.length,1);assert.equal(visible[0].admission_code,`GL-${i}`);
  }
 }finally{await db.close();}
});
