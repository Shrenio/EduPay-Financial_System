import React, { useState } from 'react';
import { Lock, LogOut, Menu, RefreshCw, X } from 'lucide-react';
import { PortalSession, supabase } from './supabase';
import { useButtonAction } from './hooks';

export function GlassCard({
  children,
  variant = 'light',
  style,
}: {
  children: React.ReactNode;
  variant?: 'light' | 'dark';
  style?: React.CSSProperties;
}) {
  const base: React.CSSProperties =
    variant === 'dark'
      ? {
          background: 'rgba(13, 56, 34, 0.58)',
          backdropFilter: 'blur(16px)',
          WebkitBackdropFilter: 'blur(16px)',
          border: '1px solid rgba(255, 255, 255, 0.16)',
          boxShadow: '0 20px 44px rgba(0, 0, 0, 0.25)',
          borderRadius: 20,
          color: '#FFFFFF',
        }
      : {
          background: 'rgba(255, 255, 255, 0.86)',
          backdropFilter: 'blur(14px)',
          WebkitBackdropFilter: 'blur(14px)',
          border: '1px solid rgba(229, 234, 229, 0.9)',
          boxShadow: '0 10px 30px rgba(13, 56, 34, 0.06)',
          borderRadius: 18,
        };
  return <div style={{ ...base, ...style }}>{children}</div>;
}

export function GlassButton({
  children,
  variant = 'lime',
  loading = false,
  icon,
  style,
  disabled,
  type = 'button',
  onClick,
}: {
  children: React.ReactNode;
  variant?: 'lime' | 'forest' | 'glass' | 'danger';
  loading?: boolean;
  icon?: React.ReactNode;
  style?: React.CSSProperties;
  disabled?: boolean;
  type?: 'button' | 'submit' | 'reset';
  onClick?: () => void;
}) {
  const variantStyles: Record<string, React.CSSProperties> = {
    lime: { background: '#A8F53B', color: '#0D3822', border: 'none' },
    forest: { background: '#0D3822', color: '#A8F53B', border: 'none' },
    glass: {
      background: 'rgba(255, 255, 255, 0.12)',
      backdropFilter: 'blur(10px)',
      color: '#FFFFFF',
      border: '1px solid rgba(255, 255, 255, 0.22)',
    },
    danger: { background: '#FEF2F2', color: '#DC2626', border: '1px solid #FECACA' },
  };
  return (
    <button
      type={type}
      disabled={disabled || loading}
      onClick={onClick}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        borderRadius: 99,
        padding: '10px 16px',
        fontWeight: 800,
        fontSize: 13,
        cursor: disabled || loading ? 'not-allowed' : 'pointer',
        opacity: disabled || loading ? 0.68 : 1,
        ...variantStyles[variant],
        ...style,
      }}
    >
      {icon}
      {loading ? 'Processing...' : children}
    </button>
  );
}

export interface NavItem<T extends string> {
  id: T;
  label: string;
  icon: React.ReactNode;
}

export function PortalShell<T extends string>({
  portalLabel,
  userEmail,
  navItems,
  activeSection,
  onSelectSection,
  navOpen,
  onOpenNav,
  onCloseNav,
  onLogout,
  topbarTitle,
  topbarExtra,
  onRefresh,
  refreshing,
  children,
}: {
  portalLabel: string;
  userEmail: string;
  navItems: NavItem<T>[];
  activeSection: T;
  onSelectSection: (s: T) => void;
  navOpen: boolean;
  onOpenNav: () => void;
  onCloseNav: () => void;
  onLogout: () => void;
  topbarTitle: string;
  topbarExtra?: React.ReactNode;
  onRefresh: () => void;
  refreshing?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div style={styles.shell}>
      <div className={`ep-backdrop ${navOpen ? 'open' : ''}`} onClick={onCloseNav} />

      <aside className={`ep-sidebar ${navOpen ? 'open' : ''}`} style={styles.sidebar}>
        <div style={styles.brandbar}>
          <img src="/edupay-logo-icon.jpeg" alt="EduPay" style={styles.logoImg} />
          <div>
            <div style={styles.brandName}>EduPay</div>
            <div style={styles.brandRole}>{portalLabel}</div>
          </div>
          <button className="ep-mobile-btn" style={{ marginLeft: 'auto' }} onClick={onCloseNav} aria-label="Close menu">
            <X size={18} />
          </button>
        </div>

        <nav style={styles.navList}>
          {navItems.map((n) => (
            <button
              key={n.id}
              onClick={() => onSelectSection(n.id)}
              style={{
                ...styles.navItem,
                ...(activeSection === n.id ? styles.navItemActive : {}),
              }}
            >
              {n.icon}
              <span>{n.label}</span>
            </button>
          ))}
        </nav>

        <div style={styles.sidebarFooter}>
          <div style={styles.userEmail}>{userEmail}</div>
          <GlassButton variant="glass" onClick={onLogout} icon={<LogOut size={14} />} style={{ borderRadius: 10 }}>
            Sign Out
          </GlassButton>
        </div>
      </aside>

      <div style={styles.mainCol}>
        <header style={styles.topbar}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button className="ep-mobile-btn" onClick={onOpenNav} aria-label="Open menu">
              <Menu size={18} />
            </button>
            <div style={styles.topbarTitle}>{topbarTitle}</div>
          </div>
          <div style={styles.topbarRight}>
            {topbarExtra}
            <button style={styles.topbarRefresh} onClick={onRefresh} disabled={refreshing}>
              <RefreshCw size={14} />
              <span>{refreshing ? 'Syncing...' : 'Refresh'}</span>
            </button>
          </div>
        </header>

        <main style={styles.contentArea}>{children}</main>
      </div>
    </div>
  );
}

export function PortalLogin({
  role,
  title,
  subtitle,
  onSuccess,
  onBackGateway,
  extraAction,
}: {
  role: 'SUPER_ADMIN' | 'MERCHANT';
  title: string;
  subtitle: string;
  onSuccess: (s: PortalSession) => void;
  onBackGateway: () => void;
  extraAction?: React.ReactNode;
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const { loading, error, run } = useButtonAction(async () => {
    const { data, error: rpcErr } = await supabase.rpc('portal_login', {
      p_email: email,
      p_password: password,
      p_expected_role: role,
    });
    if (rpcErr) throw new Error(rpcErr.message);
    if (!data?.success) throw new Error(data?.message || 'Login failed');
    onSuccess({ token: data.token, user: data.user });
  });

  return (
    <div style={styles.loginWrap}>
      <GlassCard style={styles.loginCard}>
        <div style={styles.loginBrandRow}>
          <img src="/edupay-logo-icon.jpeg" alt="EduPay" style={styles.logoImg} />
          <div>
            <div style={styles.loginTitle}>{title}</div>
            <div style={styles.muted}>{subtitle}</div>
          </div>
        </div>

        {error && <div style={styles.errorBanner}>{error}</div>}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            run();
          }}
          style={styles.form}
        >
          <label style={styles.label}>
            Email Address
            <input
              style={styles.input}
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </label>
          <label style={styles.label}>
            Password
            <input
              style={styles.input}
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </label>

          <GlassButton type="submit" variant="lime" loading={loading} icon={<Lock size={15} />}>
            Sign In Securely →
          </GlassButton>
        </form>

        {extraAction}

        <button style={styles.linkBackBtn} onClick={onBackGateway}>
          ← Back to EduPay Home
        </button>
      </GlassCard>
    </div>
  );
}

export const styles: Record<string, React.CSSProperties> = {
  loginWrap: { minHeight: '100vh', background: 'linear-gradient(135deg, #072214 0%, #0D3822 55%, #124B2E 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 },
  loginCard: { width: '100%', maxWidth: 420, padding: 28, display: 'flex', flexDirection: 'column', gap: 16 },
  loginBrandRow: { display: 'flex', alignItems: 'center', gap: 12 },
  loginTitle: { fontSize: 18, fontWeight: 800, color: '#0F172A' },
  linkBackBtn: { background: 'none', border: 'none', color: '#64748B', fontSize: 12, fontWeight: 700, cursor: 'pointer', alignSelf: 'center' },

  shell: { display: 'flex', height: '100vh', overflow: 'hidden', background: '#F4F6F4' },
  sidebar: { width: 240, height: '100vh', overflowY: 'auto', background: '#0D3822', color: '#FFFFFF', display: 'flex', flexDirection: 'column', padding: '18px 14px', flexShrink: 0 },
  brandbar: { display: 'flex', alignItems: 'center', gap: 10, padding: '4px 6px 20px', borderBottom: '1px solid rgba(255,255,255,0.1)', marginBottom: 16 },
  logoImg: { width: 36, height: 36, borderRadius: 10, objectFit: 'cover', background: '#FFFFFF', flexShrink: 0 },
  logoFull: { height: 40, borderRadius: 10, objectFit: 'contain', background: '#FFFFFF', padding: '4px 10px', flexShrink: 0 },
  brandName: { fontSize: 16, fontWeight: 800, color: '#FFFFFF' },
  brandRole: { fontSize: 10, fontWeight: 800, color: '#A8F53B', letterSpacing: 0.6 },
  navList: { display: 'flex', flexDirection: 'column', gap: 6, flex: 1 },
  navItem: { display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 12, border: 'none', background: 'transparent', color: 'rgba(255,255,255,0.78)', fontSize: 13, fontWeight: 600, cursor: 'pointer', textAlign: 'left' },
  navItemActive: { background: '#A8F53B', color: '#0D3822', fontWeight: 800 },
  sidebarFooter: { borderTop: '1px solid rgba(255,255,255,0.1)', paddingTop: 14, display: 'flex', flexDirection: 'column', gap: 8 },
  userEmail: { fontSize: 11, color: 'rgba(255,255,255,0.7)', wordBreak: 'break-all' },

  mainCol: { flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, height: '100vh', overflow: 'hidden' },
  topbar: { height: 64, flexShrink: 0, background: 'rgba(255,255,255,0.9)', backdropFilter: 'blur(12px)', borderBottom: '1px solid #E5EAE5', padding: '0 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  topbarTitle: { fontSize: 17, fontWeight: 800, color: '#0F172A' },
  topbarRight: { display: 'flex', alignItems: 'center', gap: 12 },
  topbarRefresh: { display: 'flex', alignItems: 'center', gap: 6, background: '#F4F6F4', border: '1px solid #E5EAE5', color: '#0D3822', padding: '7px 14px', borderRadius: 99, fontWeight: 700, fontSize: 12, cursor: 'pointer' },
  contentArea: { flex: 1, overflowY: 'auto', padding: 24, display: 'flex', flexDirection: 'column', gap: 20 },

  errorBanner: { background: '#FEF2F2', border: '1px solid #FECACA', color: '#991B1B', padding: 12, borderRadius: 12, fontSize: 13 },
  successBanner: { background: '#ECFDF5', border: '1px solid #A7F3D0', color: '#065F46', padding: 12, borderRadius: 12, fontSize: 13 },
  kpiGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 16 },
  kpiCard: { padding: 18 },
  kpiLabel: { fontSize: 12, color: '#64748B', fontWeight: 600 },
  kpiVal: { fontSize: 22, fontWeight: 800, color: '#0D3822', margin: '6px 0 4px' },
  kpiSub: { fontSize: 12, color: '#64748B' },
  twoCol: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16 },
  panel: { padding: 20, display: 'flex', flexDirection: 'column', gap: 14 },
  panelTitle: { fontSize: 15, fontWeight: 800, color: '#0F172A', display: 'flex', alignItems: 'center', gap: 8 },
  tableWrap: { overflowX: 'auto' },
  table: { width: '100%', borderCollapse: 'collapse', fontSize: 13 },
  th: { textAlign: 'left', padding: '10px 12px', borderBottom: '1px solid #E5EAE5', color: '#64748B', fontWeight: 700, fontSize: 12 },
  td: { padding: '12px', borderBottom: '1px solid #F1F5F9', verticalAlign: 'middle' },
  muted: { fontSize: 11, color: '#64748B', marginTop: 2 },
  badge: { display: 'inline-block', padding: '4px 10px', borderRadius: 99, fontSize: 11, fontWeight: 800 },
  badgeGreen: { background: '#ECFDF5', color: '#059669' },
  badgeAmber: { background: '#FEF3C7', color: '#B45309' },
  btnApprove: { display: 'inline-flex', alignItems: 'center', gap: 4, background: '#0D3822', color: '#A8F53B', border: 'none', padding: '6px 12px', borderRadius: 8, fontWeight: 700, fontSize: 12, cursor: 'pointer' },
  btnReject: { display: 'inline-flex', alignItems: 'center', gap: 4, background: '#FEF2F2', color: '#DC2626', border: '1px solid #FECACA', padding: '6px 12px', borderRadius: 8, fontWeight: 700, fontSize: 12, cursor: 'pointer' },
  form: { display: 'flex', flexDirection: 'column', gap: 12 },
  label: { display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, fontWeight: 700, color: '#334155' },
  input: { padding: '10px 12px', borderRadius: 10, border: '1px solid #CBD5E1', fontSize: 13 },
  limeBtn: { background: '#A8F53B', color: '#0D3822', border: 'none', borderRadius: 99, padding: '12px 18px', fontWeight: 800, fontSize: 13, cursor: 'pointer' },
  keyBox: { background: '#F4F6F4', borderRadius: 12, padding: 14, display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 },
};
