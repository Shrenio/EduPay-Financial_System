import React, { useEffect, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import {
  formatTaka,
  GlassButton,
  GlassCard,
  supabase,
  styles,
  useButtonAction,
} from '../../packages/ui/src';

function appendCallbackParams(baseUrl: string, params: Record<string, string>) {
  const url = new URL(baseUrl, window.location.origin);
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  return url.toString();
}

export function HostedCheckout({ onBackMerchant }: { onBackMerchant: () => void }) {
  const qs = new URLSearchParams(window.location.search);
  const intentId = qs.get('intent_id') || '';
  const [info, setInfo] = useState<{
    merchant_name: string;
    merchant_order_ref: string;
    amount_minor: number;
    status: string;
    return_url?: string | null;
    fail_url?: string | null;
    cancel_url?: string | null;
  }>({
    merchant_name: qs.get('mrc') || 'EduPay Merchant',
    merchant_order_ref: qs.get('ref') || 'ORDER',
    amount_minor: Number(qs.get('amt') || 0),
    status: 'PENDING',
  });
  const [connector, setConnector] = useState<'edupay_wallet' | 'bkash' | 'nagad' | 'card'>('edupay_wallet');
  const [payerIdentifier, setPayerIdentifier] = useState('');
  const [externalRef, setExternalRef] = useState('');
  const [pin, setPin] = useState('');
  const [receipt, setReceipt] = useState<{ reference: string; new_balance_minor: number } | null>(null);

  useEffect(() => {
    if (!intentId) return;
    supabase.rpc('get_checkout_intent', { p_intent_id: intentId }).then(({ data }) => {
      if (data?.intent_id) setInfo(data);
    });
  }, [intentId]);

  const payAction = useButtonAction(async () => {
    if (!intentId) throw new Error('Missing intent_id in URL');
    if (!payerIdentifier.trim()) {
      throw new Error(connector === 'edupay_wallet' ? 'Enter your EduPay Phone or Email' : 'Enter your payer number or email');
    }
    if (connector === 'edupay_wallet' && !/^\d{6}$/.test(pin)) {
      throw new Error('Enter your 6-digit EduPay Transaction PIN');
    }
    if (connector !== 'edupay_wallet' && !externalRef.trim()) {
      throw new Error('Enter Transaction ID / Reference');
    }
    const { data, error } = await supabase.rpc('confirm_aggregator_payment', {
      p_intent_id: intentId,
      p_connector: connector,
      p_pin: connector === 'edupay_wallet' ? pin : null,
      p_payer_identifier: payerIdentifier.trim(),
      p_external_ref: connector !== 'edupay_wallet' ? externalRef.trim() : null,
    });
    if (error) throw new Error(error.message);
    if (data?.success === false) throw new Error(data.message || 'Payment declined');
    setReceipt({ reference: data.reference, new_balance_minor: data.new_balance_minor });
    setInfo((prev) => ({ ...prev, status: 'SUCCEEDED' }));

    if (info.return_url) {
      const target = appendCallbackParams(info.return_url, {
        intent_id: intentId,
        status: 'SUCCEEDED',
        order_ref: info.merchant_order_ref,
        reference: data.reference || '',
      });
      setTimeout(() => {
        window.location.href = target;
      }, 1400);
    }
  });

  return (
    <div style={styles.loginWrap}>
      <GlassCard style={{ ...styles.loginCard, maxWidth: 440 }}>
        <div style={styles.loginBrandRow}>
          <img src="/edupay-logo-icon.jpeg" alt="EduPay" style={styles.logoImg} />
          <div>
            <div style={styles.loginTitle}>EduPay Hosted Checkout</div>
            <div style={styles.muted}>{info.merchant_name} • {info.merchant_order_ref}</div>
          </div>
        </div>

        <div style={{ background: '#F4F6F4', borderRadius: 14, padding: 16, textAlign: 'center' }}>
          <div style={styles.muted}>Payable Amount</div>
          <div style={{ fontSize: 30, fontWeight: 900, color: '#0D3822', marginTop: 4 }}>
            {formatTaka(info.amount_minor)}
          </div>
        </div>

        {payAction.error && <div style={styles.errorBanner}>{payAction.error}</div>}

        {receipt || info.status === 'SUCCEEDED' ? (
          <div style={{ ...styles.successBanner, textAlign: 'center' }}>
            <CheckCircle2 size={28} color="#059669" style={{ marginBottom: 6 }} />
            <div style={{ fontWeight: 800, fontSize: 15 }}>Payment Succeeded!</div>
            {receipt && (
              <div style={{ fontSize: 12, marginTop: 6 }}>
                Ref: <strong>{receipt.reference}</strong>
                {connector === 'edupay_wallet' && (
                  <>
                    <br />
                    Remaining Wallet Balance: <strong>{formatTaka(receipt.new_balance_minor)}</strong>
                  </>
                )}
              </div>
            )}
            {info.return_url && (
              <div style={{ marginTop: 10 }}>
                <div style={{ fontSize: 11, color: '#065F46', marginBottom: 6 }}>
                  Redirecting back to {info.merchant_name}...
                </div>
                <GlassButton
                  variant="forest"
                  onClick={() => {
                    window.location.href = appendCallbackParams(info.return_url!, {
                      intent_id: intentId,
                      status: 'SUCCEEDED',
                      order_ref: info.merchant_order_ref,
                      reference: receipt?.reference || '',
                    });
                  }}
                >
                  Return to {info.merchant_name} →
                </GlassButton>
              </div>
            )}
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              payAction.run();
            }}
            style={styles.form}
          >
            <div style={styles.label}>
              Select Payment Method
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 4 }}>
                {[
                  { id: 'edupay_wallet', label: 'EduPay Wallet' },
                  { id: 'bkash', label: 'bKash' },
                  { id: 'nagad', label: 'Nagad' },
                  { id: 'card', label: 'Visa / Master' },
                ].map((m) => (
                  <button
                    type="button"
                    key={m.id}
                    onClick={() => setConnector(m.id as 'edupay_wallet' | 'bkash' | 'nagad' | 'card')}
                    style={{
                      padding: '10px',
                      borderRadius: 10,
                      border: connector === m.id ? '2px solid #0D3822' : '1px solid #CBD5E1',
                      background: connector === m.id ? '#ECFCCB' : '#FFFFFF',
                      fontWeight: 700,
                      fontSize: 12,
                      color: '#0D3822',
                      cursor: 'pointer',
                    }}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <label style={styles.label}>
              {connector === 'edupay_wallet'
                ? 'EduPay Phone or Email'
                : connector === 'card'
                ? 'Cardholder Email or Phone'
                : `${connector === 'bkash' ? 'bKash' : 'Nagad'} Account Number`}
              <input
                style={styles.input}
                type="text"
                placeholder={connector === 'edupay_wallet' ? '017XXXXXXXX or user@mail.com' : '017XXXXXXXX'}
                value={payerIdentifier}
                onChange={(e) => setPayerIdentifier(e.target.value)}
                required
              />
            </label>

            {connector === 'edupay_wallet' ? (
              <label style={styles.label}>
                Enter 6-Digit EduPay Transaction PIN
                <input
                  style={styles.input}
                  type="password"
                  maxLength={6}
                  placeholder="••••••"
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                  required
                />
              </label>
            ) : (
              <label style={styles.label}>
                {connector === 'card' ? 'Card Auth / Bank Ref' : `${connector === 'bkash' ? 'bKash' : 'Nagad'} TrxID`}
                <input
                  style={styles.input}
                  type="text"
                  placeholder="e.g. TRX9A8B7C6D"
                  value={externalRef}
                  onChange={(e) => setExternalRef(e.target.value)}
                  required
                />
              </label>
            )}

            <GlassButton type="submit" variant="lime" loading={payAction.loading}>
              Confirm & Pay {formatTaka(info.amount_minor)} →
            </GlassButton>
          </form>
        )}

        {(info.cancel_url || info.fail_url) && info.status !== 'SUCCEEDED' && (
          <button
            style={{ ...styles.linkBackBtn, color: '#DC2626' }}
            onClick={() => {
              const target = appendCallbackParams((info.cancel_url || info.fail_url)!, {
                intent_id: intentId,
                status: 'CANCELLED',
                order_ref: info.merchant_order_ref,
              });
              window.location.href = target;
            }}
          >
            Cancel &amp; Return to {info.merchant_name}
          </button>
        )}

        <button style={styles.linkBackBtn} onClick={onBackMerchant}>
          ← Back to Merchant Portal
        </button>
      </GlassCard>
    </div>
  );
}
