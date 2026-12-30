import React, { useEffect, useState } from 'react';
import {
  Activity,
  Building2,
  CheckCircle2,
  LayoutDashboard,
  ShieldCheck,
  UserPlus,
  XCircle,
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

type AdminSection = 'OVERVIEW' | 'KYB' | 'LEDGER' | 'ADMINS';

const NAV_ITEMS: NavItem<AdminSection>[] = [
  { id: 'OVERVIEW', label: 'Overview', icon: <LayoutDashboard size={17} /> },
  { id: 'KYB', label: 'Merchant KYB', icon: <Building2 size={17} /> },
  { id: 'LEDGER', label: 'Ledger Audit', icon: <Activity size={17} /> },
  { id: 'ADMINS', label: 'Super Admins', icon: <UserPlus size={17} /> },
];

export function CompanyPortal({ onBackGateway }: { onBackGateway: () => void }) {
  const { session, saveSession, logout } = usePortalSession('edupay_admin_session');
  const { section, setSection, navOpen, openNav, closeNav } = useSidebar<AdminSection>('OVERVIEW');
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  const [adminMsg, setAdminMsg] = useState<string | null>(null);
  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminPass, setNewAdminPass] = useState('');

  const loadAction = useButtonAction(async (tok = session?.token) => {
    if (!tok) return;
    setErr(null);
    const { data: res, error } = await supabase.rpc('get_super_admin_dashboard', { p_token: tok });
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

  const kybAction = useButtonAction(async (merchantId: string, status: 'VERIFIED' | 'REJECTED') => {
    if (!session) return;
    const { error } = await supabase.rpc('approve_merchant_kyb', {
      p_token: session.token,
      p_merchant_id: merchantId,
      p_kyb_status: status,
    });
    if (error) throw new Error(error.message);
    await loadAction.run(session.token);
  });

  const createAdminAction = useButtonAction(async () => {
    if (!session) return;
    setAdminMsg(null);
    const { data: res, error } = await supabase.rpc('create_super_admin', {
      p_token: session.token,
      p_email: newAdminEmail,
      p_password: newAdminPass,
      p_full_name: newAdminName,
    });
    if (error) throw new Error(error.message);
    if (!res?.success) throw new Error(res?.message || 'Failed to create super admin');
    setAdminMsg(res.message || `Super Admin created: ${res.email}`);
    setNewAdminName('');
    setNewAdminEmail('');
    setNewAdminPass('');
  });

  if (!session) {
    return (
      <PortalLogin
        role="SUPER_ADMIN"
        title="EduPay Company Portal"
        subtitle="BrainCampus Financial Operations"
        onBackGateway={onBackGateway}
        onSuccess={saveSession}
      />
    );
  }

  const trial = data?.trial_balance;
  const merchants = data?.merchants || [];
  const txns = data?.recent_transactions || [];

  return (
    <PortalShell
      portalLabel="COMPANY ADMIN"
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
      topbarTitle="EduPay Company Operations"
      topbarExtra={
        <span style={{ ...styles.badge, ...styles.badgeGreen }}>
          <ShieldCheck size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />
          {session.user.full_name}
        </span>
      }
      onRefresh={() => loadAction.run(session.token)}
      refreshing={loadAction.loading}
    >
      {(err || kybAction.error || createAdminAction.error) && (
        <div style={styles.errorBanner}>{err || kybAction.error || createAdminAction.error}</div>
      )}

      {section === 'OVERVIEW' && (
        <div style={styles.kpiGrid}>
          <GlassCard style={styles.kpiCard}>
            <div style={styles.kpiLabel}>General Ledger Status</div>
            <div style={{ ...styles.kpiVal, color: trial?.is_balanced ? '#059669' : '#DC2626' }}>
              {trial ? (trial.is_balanced ? '100% BALANCED' : 'UNBALANCED') : '—'}
            </div>
            <div style={styles.kpiSub}>Imbalance: {formatTaka(trial?.imbalance_difference_minor)}</div>
          </GlassCard>
          <GlassCard style={styles.kpiCard}>
            <div style={styles.kpiLabel}>Total Posted Debits = Credits</div>
            <div style={styles.kpiVal}>{formatTaka(trial?.total_debits_minor)}</div>
            <div style={styles.kpiSub}>Zero-drift double-entry ledger</div>
          </GlassCard>
          <GlassCard style={styles.kpiCard}>
            <div style={styles.kpiLabel}>Registered Merchants</div>
            <div style={styles.kpiVal}>{merchants.length}</div>
            <div style={styles.kpiSub}>
              {merchants.filter((m: any) => m.kyb_status === 'VERIFIED').length} KYB Verified
            </div>
          </GlassCard>
          <GlassCard style={styles.kpiCard}>
            <div style={styles.kpiLabel}>Recent Ledger Txns</div>
            <div style={styles.kpiVal}>{txns.length}</div>
            <div style={styles.kpiSub}>Live PostgreSQL records</div>
          </GlassCard>
        </div>
      )}

      {(section === 'OVERVIEW' || section === 'KYB') && (
        <GlassCard style={styles.panel}>
          <h3 style={styles.panelTitle}>Merchant & School KYB Registry</h3>
          <div style={styles.tableWrap}>
            <table style={styles.table}>
              <thead>
                <tr>
                  <th style={styles.th}>Merchant / School</th>
                  <th style={styles.th}>Applicant &amp; NID</th>
                  <th style={styles.th}>Addresses &amp; Web</th>
                  <th style={styles.th}>Settlement</th>
                  <th style={styles.th}>KYB Status</th>
                  <th style={styles.th}>Super Admin Action</th>
                </tr>
              </thead>
              <tbody>
                {merchants.map((m: any) => (
                  <tr key={m.id}>
                    <td style={styles.td}>
                      <strong>{m.business_name}</strong>
                      <div style={styles.muted}>{m.business_type} • <code>{m.merchant_code}</code></div>
                      {m.company_info && <div style={styles.muted}>{m.company_info}</div>}
                    </td>
                    <td style={styles.td}>
                      <div><strong>{m.owner_full_name || '—'}</strong></div>
                      <div style={styles.muted}>{m.mobile_number || '—'} • {m.contact_email || '—'}</div>
                      <div style={styles.muted}>NID: {m.nid_number || '—'}</div>
                    </td>
                    <td style={styles.td}>
                      <div style={styles.muted}>Present: {m.present_address || '—'}</div>
                      <div style={styles.muted}>Permanent: {m.permanent_address || '—'}</div>
                      {m.website_url && <div style={styles.muted}>Web: {m.website_url}</div>}
                    </td>
                    <td style={styles.td}><strong>{formatTaka(m.settlement_balance_minor)}</strong></td>
                    <td style={styles.td}>
                      <span style={{ ...styles.badge, ...(m.kyb_status === 'VERIFIED' ? styles.badgeGreen : styles.badgeAmber) }}>
                        {m.kyb_status}
                      </span>
                    </td>
                    <td style={styles.td}>
                      <div style={{ display: 'flex', gap: 8 }}>
                        <button
                          style={styles.btnApprove}
                          disabled={kybAction.loading}
                          onClick={() => kybAction.run(m.id, 'VERIFIED')}
                        >
                          <CheckCircle2 size={14} /> Approve
                        </button>
                        <button
                          style={styles.btnReject}
                          disabled={kybAction.loading}
                          onClick={() => kybAction.run(m.id, 'REJECTED')}
                        >
                          <XCircle size={14} /> Reject
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </GlassCard>
      )}

      {(section === 'OVERVIEW' || section === 'LEDGER') && (
        <GlassCard style={styles.panel}>
          <h3 style={styles.panelTitle}>Global Financial Transactions</h3>
          <div style={styles.tableWrap}>
            <table style={styles.table}>
              <thead>
                <tr>
                  <th style={styles.th}>Reference</th>
                  <th style={styles.th}>Type</th>
                  <th style={styles.th}>Channel</th>
                  <th style={styles.th}>Amount</th>
                  <th style={styles.th}>Status</th>
                </tr>
              </thead>
              <tbody>
                {txns.map((t: any) => (
                  <tr key={t.id}>
                    <td style={styles.td}><code>{t.reference}</code></td>
                    <td style={styles.td}>{t.type}</td>
                    <td style={styles.td}>{t.channel}</td>
                    <td style={styles.td}><strong>{formatTaka(t.amount_minor)}</strong></td>
                    <td style={styles.td}><span style={{ ...styles.badge, ...styles.badgeGreen }}>{t.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </GlassCard>
      )}

      {section === 'ADMINS' && (
        <GlassCard style={{ ...styles.panel, maxWidth: 480 }}>
          <h3 style={styles.panelTitle}>
            <UserPlus size={16} /> Add Company Super Admin
          </h3>
          {adminMsg && <div style={styles.successBanner}>{adminMsg}</div>}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createAdminAction.run();
            }}
            style={styles.form}
          >
            <label style={styles.label}>
              Full Name
              <input style={styles.input} value={newAdminName} onChange={(e) => setNewAdminName(e.target.value)} required />
            </label>
            <label style={styles.label}>
              Company Email
              <input style={styles.input} type="email" value={newAdminEmail} onChange={(e) => setNewAdminEmail(e.target.value)} required />
            </label>
            <label style={styles.label}>
              Password (min 8 chars)
              <input style={styles.input} type="password" minLength={8} value={newAdminPass} onChange={(e) => setNewAdminPass(e.target.value)} required />
            </label>
            <GlassButton type="submit" variant="lime" loading={createAdminAction.loading}>
              Create Super Admin →
            </GlassButton>
          </form>
        </GlassCard>
      )}
    </PortalShell>
  );
}
