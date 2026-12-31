import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";

test("Supabase schema enforces portal permissions and transactional writes", async t => {
  const db=new PGlite();
  const admin=randomUUID(),parent=randomUUID(),other=randomUUID(),stranger=randomUUID();
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create schema auth;
      create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}',email_confirmed_at timestamptz);
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
      $$;
      grant usage on schema auth to authenticated,anon;
      grant execute on function auth.uid() to authenticated,anon;
    `);
    await db.exec(await readFile(new URL("../supabase/setup.sql",import.meta.url),"utf8"));
    for(const [id,email,name] of [[admin,"admin@test.example","Admin"],[parent,"parent@test.example","Parent"],[other,"other@test.example","Other"],[stranger,"stranger@test.example","Stranger"]]) {
      await db.query("insert into auth.users(id,email,raw_user_meta_data,email_confirmed_at) values($1,$2,$3,now())",[id,email,{name,role:"admin"}]);
    }
    await db.query("update public.portal_profiles set role='admin' where id=$1",[admin]);
    const asUser=async(id,role="authenticated")=>{
      await db.exec("reset role");
      await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id || ""]);
      await db.exec("set role "+role);
    };
    const read=sql=>db.query(sql);
    let child,thread;
    await t.test("user-editable metadata cannot grant admin and direct writes are denied",async()=>{
      await asUser(parent);
      assert.equal((await read("select role from portal_profiles")).rows[0].role,"parent");
      await assert.rejects(read("update portal_profiles set role='admin'"),/permission denied/);
      await assert.rejects(db.query("select portal_add_student($1)",[{}]),/Administrator access required/);
      await assert.rejects(read("insert into portal_students(name) values('forged')"),/permission denied/);
    });
    await t.test("admin creation links guardian atomically and invalid requests do not leave orphans",async()=>{
      await asUser(admin);
      const payload={name:"Aarav",admission_code:"TEST-01",grade:"10",board:"CBSE",batch:"B",email:"parent@test.example"};
      child=(await db.query("select portal_add_student($1) as id",[payload])).rows[0].id;
      assert.equal((await read("select * from portal_guardians")).rows.length,1);
      await assert.rejects(db.query("select portal_add_student($1)",[{...payload,admission_code:"FAIL",email:"missing@test.example"}]),/guardian account/);
      await assert.rejects(db.query("select portal_add_student($1)",[payload]),/duplicate key/);
      assert.equal((await read("select * from portal_students")).rows.length,1);
    });
    await t.test("parents only see linked children and cannot claim a guessed child",async()=>{
      await asUser(parent);
      assert.equal((await read("select * from portal_students")).rows.length,1);
      const key=randomUUID();
      thread=(await db.query("select portal_write_question($1,$2,$3,$4) as id",[child,"Maths","Explain fractions",key])).rows[0].id;
      assert.equal((await db.query("select portal_write_question($1,$2,$3,$4) as id",[child,"Maths","Explain fractions",key])).rows[0].id,thread);
      assert.equal((await read("select * from portal_conversations")).rows.length,1);
      await asUser(stranger);
      assert.equal((await read("select * from portal_students")).rows.length,0);
      await assert.rejects(db.query("select portal_write_question($1,$2,$3,$4)",[child,"Maths","Guessed child",randomUUID()]),/Student unavailable/);
    });
    await t.test("second guardian cannot see the first guardian's conversation or replies",async()=>{
      await db.exec("reset role");
      await db.query("insert into portal_guardians(user_id,student_id,verified_by) values($1,$2,$3)",[other,child,admin]);
      await asUser(other);
      assert.equal((await read("select * from portal_students")).rows.length,1);
      assert.equal((await read("select * from portal_conversations")).rows.length,0);
      assert.equal((await read("select * from portal_messages")).rows.length,0);
      await assert.rejects(db.query("select portal_write_reply($1,$2,$3)",[thread,"Not my conversation",randomUUID()]),/Conversation unavailable/);
    });
    await t.test("replies and statuses commit together, duplicate requests do not duplicate messages",async()=>{
      await asUser(admin);
      const key=randomUUID();
      await db.query("select portal_write_reply($1,$2,$3)",[thread,"Start with the denominator",key]);
      await db.query("select portal_write_reply($1,$2,$3)",[thread,"Start with the denominator",key]);
      assert.equal((await read("select * from portal_messages")).rows.length,1);
      assert.equal((await read("select status from portal_conversations")).rows[0].status,"answered");
      await asUser(parent);
      assert.equal((await read("select * from portal_messages")).rows[0].name,"Admin");
      await assert.rejects(db.query("select portal_write_reply($1,$2,$3)",[thread," ",randomUUID()]),/check constraint/);
      assert.equal((await read("select status from portal_conversations")).rows[0].status,"answered");
      await db.query("select portal_write_reply($1,$2,$3)",[thread,"Thank you, another question",randomUUID()]);
      assert.equal((await read("select status from portal_conversations")).rows[0].status,"submitted");
    });
    await t.test("suspension and guardian revocation immediately block existing identities",async()=>{
      await db.exec("reset role");
      await db.query("update portal_profiles set active=false where id=$1",[parent]);
      await asUser(parent);
      assert.equal((await read("select * from portal_students")).rows.length,0);
      assert.equal((await read("select * from portal_messages")).rows.length,0);
      await assert.rejects(db.query("select portal_write_reply($1,$2,$3)",[thread,"No access",randomUUID()]),/Account unavailable/);
      await db.exec("reset role");
      await db.query("update portal_profiles set active=true where id=$1",[parent]);
      await db.query("update portal_guardians set active=false where user_id=$1",[parent]);
      await asUser(parent);
      assert.equal((await read("select * from portal_conversations")).rows.length,0);
      await assert.rejects(db.query("select portal_write_reply($1,$2,$3)",[thread,"Revoked link",randomUUID()]),/Conversation unavailable/);
    });
    await t.test("anonymous requests have no access to data or write functions",async()=>{
      await asUser(null,"anon");
      await assert.rejects(read("select * from portal_students"),/permission denied/);
      await assert.rejects(db.query("select portal_add_student($1)",[{}]),/permission denied/);
      await db.exec("reset role");
      const {rows}=await read("select relname,relrowsecurity from pg_class where relnamespace='public'::regnamespace and relkind='r' and relname like 'portal_%'");
      assert.equal(rows.length,5);
      assert.ok(rows.every(row=>row.relrowsecurity));
    });
  } finally {await db.close();}
});
