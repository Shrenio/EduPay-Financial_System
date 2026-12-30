import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { supabase } from './supabase';

export interface AuthUser {
  partyId: string;
  fullName: string;
  phone: string;
  email: string;
}

const SESSION_KEY = 'edupay_auth_session_v1';
let currentUser: AuthUser | null = null;
const listeners = new Set<(user: AuthUser | null) => void>();

function notify() {
  listeners.forEach((cb) => cb(currentUser));
}

async function persistSession(user: AuthUser | null) {
  try {
    if (Platform.OS === 'web') {
      if (user) localStorage.setItem(SESSION_KEY, JSON.stringify(user));
      else localStorage.removeItem(SESSION_KEY);
      return;
    }
    if (user) await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify(user));
    else await SecureStore.deleteItemAsync(SESSION_KEY);
  } catch {
    // Ignore storage errors
  }
}

export async function hydrateAuthSession(): Promise<AuthUser | null> {
  try {
    const raw =
      Platform.OS === 'web'
        ? localStorage.getItem(SESSION_KEY)
        : await SecureStore.getItemAsync(SESSION_KEY);
    if (raw) {
      currentUser = JSON.parse(raw);
      notify();
    }
  } catch {
    currentUser = null;
  }
  return currentUser;
}

export function getAuthSession(): AuthUser | null {
  return currentUser;
}

export function subscribeAuth(cb: (user: AuthUser | null) => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function logoutAccount() {
  currentUser = null;
  persistSession(null);
  notify();
}

export async function requestSignupOtp(
  phone: string,
  email: string
): Promise<{ success: boolean; devOtp?: string; message: string }> {
  try {
    const { data, error } = await supabase.rpc('mobile_request_signup_otp', {
      p_phone: phone,
      p_email: email,
    });
    if (error) return { success: false, message: error.message };
    if (!data?.success) return { success: false, message: data?.message || 'Failed to send OTP' };
    return { success: true, devOtp: data.dev_otp, message: data.message };
  } catch (err: any) {
    return { success: false, message: err?.message || 'Network error' };
  }
}

export async function signupAccount(params: {
  fullName: string;
  phone: string;
  email: string;
  otp: string;
  pin: string;
}): Promise<{ success: boolean; message?: string }> {
  try {
    const { data, error } = await supabase.rpc('mobile_signup', {
      p_full_name: params.fullName,
      p_phone: params.phone,
      p_email: params.email,
      p_otp: params.otp,
      p_pin: params.pin,
    });
    if (error) return { success: false, message: error.message };
    if (!data?.success) return { success: false, message: data?.message || 'Signup failed' };

    currentUser = {
      partyId: data.user.party_id,
      fullName: data.user.full_name,
      phone: data.user.phone,
      email: data.user.email,
    };
    await persistSession(currentUser);
    notify();
    return { success: true };
  } catch (err: any) {
    return { success: false, message: err?.message || 'Network error' };
  }
}

export async function loginAccount(
  identifier: string,
  pin: string
): Promise<{ success: boolean; message?: string }> {
  try {
    const { data, error } = await supabase.rpc('mobile_login', {
      p_identifier: identifier,
      p_pin: pin,
    });
    if (error) return { success: false, message: error.message };
    if (!data?.success) return { success: false, message: data?.message || 'Invalid credentials' };

    currentUser = {
      partyId: data.user.party_id,
      fullName: data.user.full_name,
      phone: data.user.phone,
      email: data.user.email,
    };
    await persistSession(currentUser);
    notify();
    return { success: true };
  } catch (err: any) {
    return { success: false, message: err?.message || 'Network error' };
  }
}
