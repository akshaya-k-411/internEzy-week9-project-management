import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

console.log("Supabase URL:", supabaseUrl ? "Loaded" : "Missing");
console.log("Supabase Key:", supabaseKey ? "Loaded" : "Missing");

if (!supabaseUrl || !supabaseKey) {
  throw new Error("Check your .env file and restart Vite.");
}

export const supabase = createClient(supabaseUrl, supabaseKey);