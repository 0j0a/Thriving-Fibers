// Creates the shared Supabase client. The library itself is loaded as a
// pinned <script> in index.html and exposes window.supabase.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';

let client = null;

export function createSupabaseClient() {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    throw new Error('Add your Supabase project URL and public anon key to js/config.js to enable authentication.');
  }
  if (!/^https?:$/.test(window.location.protocol)) {
    throw new Error('Open Thri-Fi from its local or deployed web server to use authentication.');
  }
  if (!window.supabase || typeof window.supabase.createClient !== 'function') {
    throw new Error('The Supabase client could not load. Check your internet connection and reload.');
  }
  client = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { detectSessionInUrl: true }
  });
  return client;
}

export function getSupabase() {
  if (!client) throw new Error('Supabase is not ready yet.');
  return client;
}
