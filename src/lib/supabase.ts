import { createClient } from '@supabase/supabase-js';
import { extensionStorage } from './storage';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  throw new Error('Faltan las variables de configuración de Supabase.');
}

export const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: {
    storage: extensionStorage,
    storageKey: 'notesbar-auth-session',
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});
