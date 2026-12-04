// Browser Supabase client. Only the public URL and publishable/anon key are used; Row Level Security protects the data.
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
export const configured = Boolean(url && key);
export const supabase = createClient(url || "https://not-configured.invalid", key || "not-configured");
export const IMAGE_BUCKET = "destination-images";
