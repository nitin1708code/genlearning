import { createClient } from "@supabase/supabase-js";
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const configured = Boolean(url && key && !url.includes("YOUR_PROJECT"));
export const supabase = configured ? createClient(url,key,{
  auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,storageKey:"gen-parent-portal-supabase"}
}) : null;
export function requireSupabase() {
  if(!supabase) throw new Error("Add your Supabase URL and publishable key to parent-portal/.env.local, then restart npm run dev.");
  return supabase;
}
