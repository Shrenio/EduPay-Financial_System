import React, { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  KeyRound,
  LayoutDashboard,
  PlusCircle,
  Webhook,
} from 'lucide-react';
import {
  formatTaka,
  GlassButton,
  GlassCard,
  NavItem,
  PortalLogin,
  PortalShell,
  supabase,
  styles,
  useButtonAction,
  usePortalSession,
  useSidebar,
} from '../../packages/ui/src';

type MerchantSection = 'OVERVIEW' | 'INTENTS' | 'DEVELOPER';

const NAV_ITEMS: NavItem<MerchantSection>[] = [
  { id: 'OVERVIEW', label: 'Overview', icon: <LayoutDashboard size={17} /> },
  { id: 'INTENTS', label: 'Payment Links', icon: <PlusCircle size={17} /> },
  { id: 'DEVELOPER', label: 'API & Webhooks', icon: <KeyRound size={17} /> },
];

export function MerchantPortal({ onBackGateway }: { onBackGateway: () => void }) {
  const { session, saveSession, logout } = usePortalSession('edupay_merchant_session');
  const { section, setSection, navOpen, openNav, closeNav } = useSidebar<MerchantSection>('OVERVIEW');
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const [apiKeyInput, setApiKeyInput] = useState('edupay_test_canteen_key_2026');
  const [orderRefInput, setOrderRefInput] = useState(`ORD-${Math.floor(1000 + Math.random() * 9000)}`);
  const [amountTakaInput, setAmountTakaInput] = useState('250');

  const [authMode, setAuthMode] = useState<'LOGIN' | 'APPLY'>('LOGIN');
  const [applyBizName, setApplyBizName] = useState('');
  const [applyBizType, setApplyBizType] = useState('SCHOOL');
  const [applyEmail, setApplyEmail] = useState('');
  const [applyPass, setApplyPass] = useState('');
  const [applyWebhook, setApplyWebhook] = useState('');

  const [webhookUrlInput, setWebhookUrlInput] = useState('https://shrenio.com/api/webhooks/edupay');
  const [generatedCreds, setGeneratedCreds] = useState<{
    api_key: string;
    webhook_secret: string;
    webhook_url: string;
  } | null>(null);

  const loadAction = useButtonAction(async (tok = session?.token) => {
    if (!tok) return;
    setErr(null);
    const { data: res, error } = await supabase.rpc('get_merchant_portal_data', { p_token: tok });
    if (error) {
      if (error.message.includes('Unauthorized') || error.message.includes('expired')) {
        logout();
        setData(null);
      } else {
        setErr(error.message);
      }
      return;
    }
    setData(res);
  });

  useEffect(() => {
    if (session) loadAction.run(session.token);
  }, [session?.token]);

  const applyAction = useButtonAction(async () => {
    setErr(null);
    setMsg(null);
    const { data: res, error } = await supabase.rpc('apply_as_merchant', {
      p_business_name: applyBizName.trim(),
      p_business_type: applyBizType,
      p_email: applyEmail.trim(),
      p_password: applyPass,
      p_webhook_url: applyWebhook.trim() || null,
    });
    if (error) throw new Error(error.message);
    if (!res?.success) throw new Error(res?.message || 'Application failed');
    setMsg(res.message);
    setAuthMode('LOGIN');
  });

  const intentAction = useButtonAction(async () => {
    setMsg(null);
    setErr(null);
    const minor = Math.round(Number(amountTakaInput || 0) * 100);
    const { data: res, error } = await supabase.rpc('create_aggregator_payment_intent', {
      p_api_key: apiKeyInput,
      p_amount_minor: minor,
      p_merchant_order_ref: orderRefInput,
    });
    if (error) throw new Error(error.message);
    setMsg(`Intent Created: ${res.intent_id}`);
    setOrderRefInput(`ORD-${Math.floor(1000 + Math.random() * 9000)}`);
    await loadAction.run(session?.token);
  });

  const keyAction = useButtonAction(async () => {
    if (!session) return;
    setErr(null);
    setMsg(null);
    const { data: res, error } = await supabase.rpc('merchant_generate_api_key', {
      p_token: session.token,
      p_webhook_url: webhookUrlInput.trim() || null,
    });
    if (error) throw new Error(error.message);
    if (!res?.success) throw new Error(res?.message || 'Failed to generate API key');
    setGeneratedCreds({
      api_key: res.api_key,
      webhook_secret: res.webhook_secret,
      webhook_url: res.webhook_url,
    });
    setApiKeyInput(res.api_key);
    setMsg('New Live API Key generated! Copy and paste it into Shrenio now.');
    await loadAction.run(session.token);
  });

  if (!session) {
    if (authMode === 'APPLY') {
      return (
        <div style={styles.loginWrap}>
          <GlassCard style={styles.loginCard}>
            <div style={styles.loginBrandRow}>
              <img src="/edupay-logo-icon.jpeg" alt="EduPay" style={styles.logoImg} />
              <div>
                <div style={styles.loginTitle}>Apply as Merchant / School</div>
                <div style={styles.muted}>Submit KYB for EduPay Aggregator API</div>
              </div>
            </div>

            {applyAction.error && <div style={styles.errorBanner}>{applyAction.error}</div>}
            {msg && <div style={styles.successBanner}>{msg}</div>}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                applyAction.run();
              }}
              style={styles.form}
            >
              <label style={styles.label}>
                Institution / Business Name
                <input
                  style={styles.input}
                  placeholder="e.g. Shrenio Academy"
                  value={applyBizName}
                  onChange={(e) => setApplyBizName(e.target.value)}
                  required
                />
              </label>
              <label style={styles.label}>
                Category
                <select style={styles.input} value={applyBizType} onChange={(e) => setApplyBizType(e.target.value)}>
                  <option value="SCHOOL">School / EdTech (Shrenio)</option>
                  <option value="MERCHANT">Merchant / Store</option>
                  <option value="CANTEEN">Campus Canteen</option>
                </select>
              </label>
              <label style={styles.label}>
                Portal Email
                <input
                  style={styles.input}
                  type="email"
                  placeholder="billing@shrenio.com"
                  value={applyEmail}
                  onChange={(e) => setApplyEmail(e.target.value)}
                  required
                />
              </label>
              <label style={styles.label}>
                Portal Password (min 8 chars)
                <input
                  style={styles.input}
                  type="password"
                  minLength={8}
                  value={applyPass}
                  onChange={(e) => setApplyPass(e.target.value)}
                  required
                />
              </label>
              <label style={styles.label}>
                Webhook URL (optional)
                <input
                  style={styles.input}
                  type="url"
                  placeholder="https://shrenio.com/api/webhooks/edupay"
                  value={applyWebhook}
                  onChange={(e) => setApplyWebhook(e.target.value)}
                />
              </label>

              <GlassButton type="submit" variant="lime" loading={applyAction.loading}>
                Submit Merchant Application →
              </GlassButton>
            </form>

            <button style={styles.linkBackBtn} onClick={() => setAuthMode('LOGIN')}>
              ← Already registered? Sign In
            </button>
          </GlassCard>
        </div>
      );
    }

    return (
      <PortalLogin
        role="MERCHANT"
        title="Merchant & School Portal"
        subtitle="EduPay Aggregator Dashboard"
        onBackGateway={onBackGateway}
        onSuccess={saveSession}
        extraAction={
          <button
            type="button"
            style={{ ...styles.linkBackBtn, color: '#0D3822', fontWeight: 700, marginTop: 4, width: '100%' }}
            onClick={() => {
              setErr(null);
              setMsg(null);
              setAuthMode('APPLY');
            }}
          >
            New School / Merchant (e.g. Shrenio)? Apply for EduPay API →
          </button>
        }
      />
    );
  }

  const merchant = data?.merchant;
  const apiKeys = data?.api_keys || [];
  const intents = data?.intents || [];
  const webhooks = data?.webhooks || [];

  return (
    <PortalShell
      portalLabel="MERCHANT PORTAL"
      userEmail={session.user.email}
      navItems={NAV_ITEMS}
      activeSection={section}
      onSelectSection={setSection}
      navOpen={navOpen}
      onOpenNav={openNav}
      onCloseNav={closeNav}
      onLogout={() => {
        logout();
        setData(null);
      }}
      topbarTitle={merchant?.business_name || 'Merchant Dashboard'}
      topbarExtra={
        <span style={{ ...styles.badge, ...(merchant?.kyb_status === 'VERIFIED' ? styles.badgeGreen : styles.badgeAmber) }}>
          KYB: {merchant?.kyb_status || 'PENDING'}
        </span>
      }
      onRefresh={() => loadAction.run(session.token)}
      refreshing={loadAction.loading}
    >
      {(err || intentAction.error || keyAction.error) && (
        <div style={styles.errorBanner}>{err || intentAction.error || keyAction.error}</div>
      )}
      {msg && <div style={styles.successBanner}>{msg}</div>}

      {section === 'OVERVIEW' && (
        <div style={styles.kpiGrid}>
          <GlassCard style={styles.kpiCard}>
            <div style={styles.kpiLabel}>Settlement Balance</div>
            <div style={styles.kpiVal}>{formatTaka(merchant?.settlement_balance_minor)}</div>
            <div style={styles.kpiSub}>{merchant?.merchant_code}</div>
          </GlassCard>
          <GlassCard style={styles.kpiCard}>
            <div style={styles.kpiLabel}>Payment Intents</div>
            <div style={styles.kpiVal}>{intents.length}</div>
            <div style={styles.kpiSub}>{intents.filter((i: any) => i.status === 'SUCCEEDED').length} Succeeded</div>
          </GlassCard>
          <GlassCard style={styles.kpiCard}>
            <div style={styles.kpiLabel}>Webhook Outbox</div>
            <div style={styles.kpiVal}>{webhooks.length}</div>
            <div style={styles.kpiSub}>HMAC-SHA256 Signed</div>
          </GlassCard>
        </div>
      )}

      {(section === 'OVERVIEW' || section === 'INTENTS') && (
        <>
          <GlassCard style={styles.panel}>
            <h3 style={styles.panelTitle}>
              <PlusCircle size={16} /> Create Payment Intent
            </h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                intentAction.run();
              }}
              style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr auto', gap: 10, alignItems: 'end' }}
            >
              <label style={styles.label}>
                API Key
                <input style={styles.input} value={apiKeyInput} onChange={(e) => setApiKeyInput(e.target.value)} required />
              </label>
              <label style={styles.label}>
                Order Ref
                <input style={styles.input} value={orderRefInput} onChange={(e) => setOrderRefInput(e.target.value)} required />
              </label>
              <label style={styles.label}>
                Amount (৳)
                <input style={styles.input} type="number" min="1" value={amountTakaInput} onChange={(e) => setAmountTakaInput(e.target.value)} required />
              </label>
              <GlassButton type="submit" variant="lime" loading={intentAction.loading}>
                Generate Intent →
              </GlassButton>
            </form>
          </GlassCard>

          <GlassCard style={styles.panel}>
            <h3 style={styles.panelTitle}>Payment Intents</h3>
            <div style={styles.tableWrap}>
              <table style={styles.table}>
                <thead>
                  <tr>
                    <th style={styles.th}>Order Ref</th>
                    <th style={styles.th}>Amount</th>
                    <th style={styles.th}>Connector</th>
                    <th style={styles.th}>Status</th>
                    <th style={styles.th}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {intents.map((i: any) => (
                    <tr key={i.id}>
                      <td style={styles.td}>
                        <strong>{i.merchant_order_ref}</strong>
                        <div style={styles.muted}>{i.id}</div>
                      </td>
                      <td style={styles.td}><strong>{formatTaka(i.amount_minor)}</strong></td>
                      <td style={styles.td}>{i.connector}</td>
                      <td style={styles.td}>
                        <span style={{ ...styles.badge, ...(i.status === 'SUCCEEDED' ? styles.badgeGreen : styles.badgeAmber) }}>
                          {i.status}
                        </span>
                      </td>
                      <td style={styles.td}>
                        {i.status === 'PENDING' && (
                          <button
                            style={styles.btnApprove}
                            onClick={() => {
                              const url = `/pay?intent_id=${i.id}&ref=${encodeURIComponent(i.merchant_order_ref)}&amt=${i.amount_minor}&mrc=${encodeURIComponent(merchant?.business_name || 'Merchant')}`;
                              window.location.href = url;
                            }}
                          >
                            <ArrowUpRight size={14} /> Open Checkout
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </GlassCard>
        </>
      )}

      {(section === 'OVERVIEW' || section === 'DEVELOPER') && (
        <div style={styles.twoCol}>
          <GlassCard style={styles.panel}>
            <h3 style={styles.panelTitle}>
              <KeyRound size={16} /> API Credentials
            </h3>
            {generatedCreds && (
              <div style={{ background: '#ECFCCB', border: '1px solid #84CC16', borderRadius: 10, padding: 12, fontSize: 12 }}>
                <div style={{ fontWeight: 700, color: '#0D3822', marginBottom: 6 }}>
                  Copy to Shrenio (shown once):
                </div>
                <div style={{ wordBreak: 'break-all', marginBottom: 4 }}>
                  <strong>API Key:</strong> <code>{generatedCreds.api_key}</code>
                </div>
                <div style={{ wordBreak: 'break-all' }}>
                  <strong>Webhook Secret:</strong> <code>{generatedCreds.webhook_secret}</code>
                </div>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                keyAction.run();
              }}
              style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}
            >
              <input
                style={{ ...styles.input, flex: 1, minWidth: 200 }}
                type="url"
                placeholder="https://shrenio.com/api/webhooks/edupay"
                value={webhookUrlInput}
                onChange={(e) => setWebhookUrlInput(e.target.value)}
              />
              <GlassButton
                type="submit"
                variant="lime"
                loading={keyAction.loading}
                disabled={merchant?.kyb_status !== 'VERIFIED'}
              >
                Generate / Rotate Live Key
              </GlassButton>
            </form>

            {merchant?.kyb_status !== 'VERIFIED' && (
              <div style={styles.muted}>
                KYB Status: <strong>{merchant?.kyb_status || 'PENDING'}</strong> — Super Admin approval required before generating API keys.
              </div>
            )}

            {apiKeys.map((k: any) => (
              <div key={k.id} style={styles.keyBox}>
                <div><strong>Key Prefix:</strong> <code>{k.key_prefix}_***</code></div>
                <div style={styles.muted}>Webhook URL: {k.webhook_url}</div>
                <span style={{ ...styles.badge, ...styles.badgeGreen, alignSelf: 'flex-start' }}>
                  {k.is_active ? 'ACTIVE' : 'REVOKED'}
                </span>
              </div>
            ))}
          </GlassCard>

          <GlassCard style={styles.panel}>
            <h3 style={styles.panelTitle}>
              <Webhook size={16} /> HMAC Webhook Outbox
            </h3>
            <div style={styles.tableWrap}>
              <table style={styles.table}>
                <thead>
                  <tr>
                    <th style={styles.th}>Event</th>
                    <th style={styles.th}>Signature</th>
                    <th style={styles.th}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {webhooks.map((w: any) => (
                    <tr key={w.id}>
                      <td style={styles.td}><code>{w.event_type}</code></td>
                      <td style={styles.td}><code>{String(w.signature_hmac).slice(0, 18)}...</code></td>
                      <td style={styles.td}><span style={{ ...styles.badge, ...styles.badgeAmber }}>{w.delivery_status}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </GlassCard>
        </div>
      )}
    </PortalShell>
  );
}
