import { supabase } from './supabase';
import { getAuthSession } from './authService';
import { Transaction, TransactionType } from '../types/wallet';

export interface WalletState {
  balanceMinor: number;
  balanceTaka: number;
  userName: string;
  userPhone: string;
  dueAmountMinor: number;
  dueAmountTaka: number;
  dueTitle: string;
  transactions: Transaction[];
  error?: string;
}

let cachedBalanceMinor: number = 0;

function mapTxnType(dbType: string): TransactionType {
  if (dbType === 'cash_in') return 'ADD_MONEY';
  if (dbType === 'fee') return 'SCHOOL_FEE';
  if (dbType === 'p2p') return 'SEND_MONEY';
  return 'MERCHANT_PAY';
}

const LABEL_MAP: Record<string, string> = {
  cash_in: 'Top Up Bank Transfer',
  fee: 'Dhaka City Model School',
  p2p: 'Allowance to Anirban',
  merchant: 'Campus Canteen & Store',
};

export async function fetchWalletData(): Promise<WalletState> {
  const session = getAuthSession();
  if (!session?.partyId) {
    return {
      balanceMinor: 0,
      balanceTaka: 0,
      userName: '',
      userPhone: '',
      dueAmountMinor: 0,
      dueAmountTaka: 0,
      dueTitle: 'Not signed in',
      transactions: [],
    };
  }
  try {
    const { data, error } = await supabase.rpc('get_wallet_summary', {
      p_party_id: session.partyId,
    });

    if (!error && data?.balance_minor != null) {
      cachedBalanceMinor = Number(data.balance_minor);
    }

    const balanceMinor = cachedBalanceMinor;
    const dueAmountMinor = Number(data?.due_amount_minor ?? 0);
    const rawTxns = Array.isArray(data?.transactions) ? data.transactions : [];

    const transactions: Transaction[] = rawTxns.map((t: any) => {
      const dateStr = t.completed_at
        ? new Date(t.completed_at).toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          })
        : 'Just now';

      return {
        id: String(t.id),
        type: mapTxnType(t.transaction_type),
        title: LABEL_MAP[t.transaction_type] || String(t.transaction_type).toUpperCase(),
        subtitle: `${String(t.channel || 'MOBILE').toUpperCase()}`,
        amountPoisha: Number(t.amount_minor || 0),
        currency: 'BDT',
        status: 'SUCCESS',
        timestamp: dateStr,
        referenceId: String(t.public_reference || t.id).slice(0, 24),
        feePoisha: 0,
      };
    });

    return {
      balanceMinor,
      balanceTaka: balanceMinor / 100,
      userName: session?.fullName || 'Atul Paul',
      userPhone: session?.phone || '+880 1700-000000',
      dueAmountMinor,
      dueAmountTaka: dueAmountMinor / 100,
      dueTitle: dueAmountMinor > 0 ? 'Tuition Fee Due' : 'All Dues Cleared',
      transactions,
    };
  } catch (err: any) {
    return {
      balanceMinor: cachedBalanceMinor,
      balanceTaka: cachedBalanceMinor / 100,
      userName: session?.fullName || 'Atul Paul',
      userPhone: session?.phone || '+880 1700-000000',
      dueAmountMinor: 0,
      dueAmountTaka: 0,
      dueTitle: 'Offline / Retry',
      transactions: [],
      error: err?.message || 'Unable to reach server',
    };
  }
}

export async function executeFeePayment(
  amountMinor: number,
  feeTitle: string,
  pin: string,
  intentId?: string
): Promise<{
  success: boolean;
  newBalanceMinor: number;
  reference?: string;
  transactionId?: string;
  isDuplicate?: boolean;
  error?: string;
}> {
  const session = getAuthSession();
  if (!session?.partyId) return { success: false, newBalanceMinor: 0, error: 'Please log in first' };
  const idempotencyKey = `fee-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
  try {
    const { data, error } = await supabase.rpc('execute_school_fee_payment', {
      p_amount_minor: amountMinor,
      p_intent_id: intentId ?? null,
      p_idempotency_key: idempotencyKey,
      p_pin: pin,
      p_note: feeTitle,
      p_party_id: session.partyId,
    });

    if (error) {
      return { success: false, newBalanceMinor: cachedBalanceMinor, error: error.message };
    }

    if (data?.success) {
      if (data.new_balance_minor != null) {
        cachedBalanceMinor = Number(data.new_balance_minor);
      } else {
        cachedBalanceMinor = Math.max(0, cachedBalanceMinor - amountMinor);
      }
      return {
        success: true,
        newBalanceMinor: cachedBalanceMinor,
        reference: data.reference,
        transactionId: data.transaction_id,
        isDuplicate: Boolean(data.duplicate_request),
      };
    }

    return {
      success: false,
      newBalanceMinor: cachedBalanceMinor,
      error: data?.message || 'Payment rejected by server',
    };
  } catch (err: any) {
    return {
      success: false,
      newBalanceMinor: cachedBalanceMinor,
      error: err?.message || 'Network connection failed',
    };
  }
}

export async function executeAddMoney(
  amountMinor: number,
  source: string = 'Bank Transfer'
): Promise<{ success: boolean; newBalanceMinor: number; reference?: string; error?: string }> {
  const session = getAuthSession();
  if (!session?.partyId) return { success: false, newBalanceMinor: 0, error: 'Please log in first' };
  try {
    const { data, error } = await supabase.rpc('add_money_to_wallet', {
      p_amount_minor: amountMinor,
      p_source: source,
      p_party_id: session.partyId,
    });

    if (error) {
      return { success: false, newBalanceMinor: cachedBalanceMinor, error: error.message };
    }

    if (data?.new_balance_minor != null) {
      cachedBalanceMinor = Number(data.new_balance_minor);
      return {
        success: true,
        newBalanceMinor: cachedBalanceMinor,
        reference: data.reference,
      };
    }

    return { success: false, newBalanceMinor: cachedBalanceMinor, error: 'Add money failed' };
  } catch (err: any) {
    return {
      success: false,
      newBalanceMinor: cachedBalanceMinor,
      error: err?.message || 'Network error',
    };
  }
}

export async function executeSendMoney(
  amountMinor: number,
  recipientPhone: string,
  note: string = 'P2P Transfer',
  pin: string = ''
): Promise<{
  success: boolean;
  newBalanceMinor: number;
  reference?: string;
  transactionId?: string;
  isDuplicate?: boolean;
  error?: string;
}> {
  const session = getAuthSession();
  if (!session?.partyId) return { success: false, newBalanceMinor: 0, error: 'Please log in first' };
  const idempotencyKey = `p2p-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
  try {
    const { data, error } = await supabase.rpc('execute_p2p_transfer', {
      p_amount_minor: amountMinor,
      p_recipient_phone: recipientPhone,
      p_idempotency_key: idempotencyKey,
      p_note: note,
      p_pin: pin,
      p_sender_party_id: session.partyId,
    });

    if (error) {
      return { success: false, newBalanceMinor: cachedBalanceMinor, error: error.message };
    }

    if (data?.success) {
      if (data.new_balance_minor != null) {
        cachedBalanceMinor = Number(data.new_balance_minor);
      } else {
        cachedBalanceMinor = Math.max(0, cachedBalanceMinor - amountMinor);
      }
      return {
        success: true,
        newBalanceMinor: cachedBalanceMinor,
        reference: data.reference,
        transactionId: data.transaction_id,
        isDuplicate: Boolean(data.duplicate_request),
      };
    }

    return {
      success: false,
      newBalanceMinor: cachedBalanceMinor,
      error: data?.message || 'P2P transfer could not be completed',
    };
  } catch (err: any) {
    return {
      success: false,
      newBalanceMinor: cachedBalanceMinor,
      error: err?.message || 'Network error',
    };
  }
}

export async function executeCampusQRPayment(
  amountMinor: number,
  qrCode: string = 'BC-QR-CANTEEN-01',
  pin: string,
  note: string = 'Campus Canteen Payment'
): Promise<{
  success: boolean;
  newBalanceMinor: number;
  reference?: string;
  transactionId?: string;
  error?: string;
}> {
  const session = getAuthSession();
  if (!session?.partyId) return { success: false, newBalanceMinor: 0, error: 'Please log in first' };
  const idempotencyKey = `qr-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
  try {
    const { data, error } = await supabase.rpc('execute_campus_qr_payment', {
      p_amount_minor: amountMinor,
      p_qr_code: qrCode,
      p_idempotency_key: idempotencyKey,
      p_pin: pin,
      p_note: note,
      p_party_id: session.partyId,
    });

    if (error) {
      return { success: false, newBalanceMinor: cachedBalanceMinor, error: error.message };
    }

    if (data?.success) {
      if (data.new_balance_minor != null) {
        cachedBalanceMinor = Number(data.new_balance_minor);
      } else {
        cachedBalanceMinor = Math.max(0, cachedBalanceMinor - amountMinor);
      }
      return {
        success: true,
        newBalanceMinor: cachedBalanceMinor,
        reference: data.reference,
        transactionId: data.transaction_id,
      };
    }

    return { success: false, newBalanceMinor: cachedBalanceMinor, error: data?.message || 'Payment failed' };
  } catch (err: any) {
    return {
      success: false,
      newBalanceMinor: cachedBalanceMinor,
      error: err?.message || 'Network error',
    };
  }
}

export async function changeTransactionPin(
  oldPin: string,
  newPin: string
): Promise<{ success: boolean; message: string }> {
  const session = getAuthSession();
  if (!session?.partyId) return { success: false, message: 'Please log in first' };
  try {
    const { data, error } = await supabase.rpc('set_transaction_pin', {
      p_old_pin: oldPin,
      p_new_pin: newPin,
      p_party_id: session.partyId,
    });
    if (error) return { success: false, message: error.message };
    return { success: Boolean(data?.success), message: data?.message || 'PIN update failed' };
  } catch (err: any) {
    return { success: false, message: err?.message || 'Network error' };
  }
}
