import { createClient } from '@supabase/supabase-js';

const url = (import.meta as any).env?.VITE_SUPABASE_URL || '';
const anonKey = (import.meta as any).env?.VITE_SUPABASE_ANON_KEY || '';

export const supabase = createClient(url, anonKey);

export const formatTaka = (minor: number | string | null | undefined) => {
  const val = Number(minor || 0) / 100;
  return `৳ ${val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

export interface PortalSession {
  token: string;
  user: {
    id: string;
    email: string;
    full_name: string;
    role: 'SUPER_ADMIN' | 'MERCHANT';
    merchant_id?: string;
  };
}
