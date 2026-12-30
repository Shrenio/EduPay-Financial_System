import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL || 'https://pesjylsttncjinknveot.supabase.co';
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_XyAP1BVqUVbjx9_HcNdrEw_g5_WvTNj';

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
});

// Helper shortcuts for our domain schemas
export const partiesDb = supabase.schema('parties');
export const accountsDb = supabase.schema('accounts');
export const ledgerDb = supabase.schema('ledger');
export const paymentsDb = supabase.schema('payments');
export const educationDb = supabase.schema('education_pay');
