import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

// Without env vars (e.g. local dev with no .env) export null instead of
// crashing the whole app at import time.
export const supabase = url && key ? createClient(url, key) : null
