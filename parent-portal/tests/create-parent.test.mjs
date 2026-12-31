import test from "node:test";
import assert from "node:assert/strict";
import { createParentHandler } from "../supabase/functions/portal-create-parent/handler.mjs";
const body={name:" Rajesh Sharma ",email:"PARENT@example.test ",password:"temporary-password-123",verified:true};
function fixture({role="admin",active=true,authError=null,profileError=null,createError=null}={}) {
  const state={created:[]};
  const service={
    auth:{
      async getUser(token){assert.equal(token,"valid-session");return {data:{user:authError?null:{id:"admin-id"}},error:authError};},
      admin:{async createUser(payload){state.created.push(payload);return {data:createError?null:{user:{id:"parent-id"}},error:createError};}}
    },
    from(table){
      assert.equal(table,"portal_profiles");
      return {select(){return {eq(key,value){assert.equal(key,"id");assert.equal(value,"admin-id");return {async maybeSingle(){return {data:{role,active},error:profileError};}};}};}};
    }
  };
  const handler=createParentHandler(service);
  const request=(payload=body,authorization="Bearer valid-session")=>handler(new Request("https://example.test/portal-create-parent",{
    method:"POST",headers:{"Content-Type":"application/json",...(authorization?{Authorization:authorization}:{})},body:JSON.stringify(payload)
  }));
  return {handler,request,state};
}
test("only authenticated, active database administrators can create parent accounts",async()=>{
  for(const options of [{role:"parent"},{active:false},{authError:{message:"expired"}},{profileError:{message:"database offline"}}]){
    const {request,state}=fixture(options);
    const response=await request({...body,role:"admin"});
    assert.equal(response.status,options.authError?401:options.profileError?503:403);
    assert.equal(state.created.length,0);
  }
  const {request,state}=fixture();
  assert.equal((await request(body,null)).status,401);
  assert.equal(state.created.length,0);
});
test("admin provisions a confirmed parent with a password without leaking it or granting roles",async()=>{
  const {request,state}=fixture();
  const response=await request({...body,role:"admin",app_metadata:{role:"admin"}});
  assert.equal(response.status,201);
  assert.deepEqual(state.created[0],{email:"parent@example.test",password:body.password,email_confirm:true,user_metadata:{name:"Rajesh Sharma"}});
  const text=await response.text();
  assert.ok(!text.includes(body.password));
  assert.deepEqual(JSON.parse(text),{parent:{id:"parent-id",name:"Rajesh Sharma",email:"parent@example.test"}});
  assert.equal(response.headers.get("Cache-Control"),"no-store");
});
test("invalid inputs and unverified identity never create an Auth account",async()=>{
  const {request,state}=fixture();
  for(const patch of [{name:" "},{email:"invalid"},{password:"short"},{password:"é".repeat(40)},{verified:false},{name:"x".repeat(121)}]){
    assert.equal((await request({...body,...patch})).status,400);
  }
  assert.equal((await request(null)).status,400);
  assert.equal(state.created.length,0);
});
test("existing email reports conflict without resetting the account password",async()=>{
  const {request,state}=fixture({createError:{code:"email_exists"}});
  const response=await request();
  assert.equal(response.status,409);
  assert.match((await response.json()).message,/password has not been changed/);
  assert.equal(state.created.length,1);
});
test("CORS preflight, payload limits and provider errors return controlled responses",async()=>{
  const {handler,request,state}=fixture();
  assert.equal((await handler(new Request("https://example.test",{method:"OPTIONS"}))).status,204);
  assert.equal((await handler(new Request("https://example.test"))).status,405);
  assert.equal((await request({...body,name:"x".repeat(5000)})).status,413);
  assert.equal(state.created.length,0);
  const unavailable=fixture({createError:{message:"internal secret diagnostic"}});
  const response=await unavailable.request();
  assert.equal(response.status,503);
  assert.ok(!(await response.text()).includes("internal secret diagnostic"));
});
