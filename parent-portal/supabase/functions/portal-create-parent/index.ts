import { createClient } from "npm:@supabase/supabase-js@2.121.0";
import { createParentHandler } from "./handler.mjs";

const url=Deno.env.get("SUPABASE_URL");
const secret=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
if(!url || !secret) throw new Error("Supabase server environment is missing.");
const service=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}});
Deno.serve(createParentHandler(service));
