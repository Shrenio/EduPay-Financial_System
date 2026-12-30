import React, { useEffect, useRef, useState } from 'react';
import { animate, motion, MotionConfig, useInView } from 'motion/react';
import {
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Code2,
  Lock,
  ShieldCheck,
  Smartphone,
  Store,
  Wallet,
} from 'lucide-react';
import { GlassButton, supabase, styles, useButtonAction } from '../../packages/ui/src';

const CHANNELS = [
  { name: 'EduPay Wallet', fee: '0.9% – 1.2%', tag: 'Instant PIN', color: '#0D3822', bg: '#ECFDF5', desc: 'Direct parent & student wallet checkout with 6-digit PIN.' },
  { name: 'bKash', fee: '1.5% – 1.8%', tag: 'MFS', color: '#E2136E', bg: '#FDF2F8', desc: 'Bangladesh’s #1 MFS checkout with instant TrxID capture.' },
  { name: 'Nagad', fee: '1.4% – 1.7%', tag: 'MFS', color: '#EA580C', bg: '#FFF7ED', desc: 'Fast Nagad wallet payments for tuition & campus fees.' },
  { name: 'Rocket & Upay', fee: '1.5%', tag: 'MFS', color: '#7E22CE', bg: '#FAF5FF', desc: 'DBBL Rocket & UCB Upay rails for nationwide guardians.' },
  { name: 'Visa & Mastercard', fee: '1.9% – 2.25%', tag: 'Cards', color: '#1D4ED8', bg: '#EFF6FF', desc: 'Local & international debit, credit, and prepaid cards.' },
  { name: 'Bangla QR', fee: '1.0%', tag: 'NPSB', color: '#059669', bg: '#ECFDF5', desc: 'Interoperable scan-to-pay for campus canteens & counters.' },
];

const STATS = [
  { num: 6, suffix: '+ Rails', label: 'EduPay, bKash, Nagad, Rocket & Cards' },
  { num: 100, suffix: '% Balanced', label: 'Double-Entry PostgreSQL Ledger' },
  { value: 'HMAC-SHA256', label: 'Signed Real-Time Webhooks' },
  { num: 5, suffix: '-Min KYB', label: 'Fast School & Merchant Approval' },
];

function CountUp({ to, suffix }: { to: number; suffix: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.5 });
  const [val, setVal] = useState(0);

  useEffect(() => {
    if (!inView) return;
    const ctrl = animate(0, to, {
      duration: 1.1,
      ease: 'easeOut',
      onUpdate: (v) => setVal(Math.round(v)),
    });
    return () => ctrl.stop();
  }, [inView, to]);

  return (
    <span ref={ref}>
      {val}
      {suffix}
    </span>
  );
}

const PLANS = [
  {
    name: 'Starter School',
    price: '৳ 0',
    period: 'Setup Fee • No Monthly Charge',
    popular: false,
    features: [
      'Hosted Checkout (/pay) for Fee Links',
      'EduPay Wallet, bKash & Nagad Support',
      'Weekly Bank Settlement (BEFTN)',
      'Digital Receipt & Transaction History',
    ],
  },
  {
    name: 'Growth (Shrenio)',
    price: '৳ 1,999',
    period: 'One-Time Integration Fee',
    popular: true,
    features: [
      'Live API Keys + HMAC-SHA256 Webhooks',
      'Direct Shrenio Tuition Auto-Sync',
      '0.9% EduPay Wallet / 1.5% MFS Rate',
      '3-Day Automated Settlement',
    ],
  },
  {
    name: 'Enterprise Campus',
    price: 'Custom',
    period: 'Universities & Multi-Branch',
    popular: false,
    features: [
      'Multi-Store / Multi-Campus Routing',
      'Daily Settlement & Custom MDR',
      'Dedicated Sandbox & Technical Support',
      'Full Double-Entry Audit Export',
    ],
  },
];

export function LandingPage({
  onGoMerchant,
  onGoCompany,
}: {
  onGoMerchant: () => void;
  onGoCompany: () => void;
}) {
  const [bizName, setBizName] = useState('');
  const [bizType, setBizType] = useState('SCHOOL');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [webhookUrl, setWebhookUrl] = useState('');
  const [applySuccess, setApplySuccess] = useState<string | null>(null);
  const [demoMethod, setDemoMethod] = useState<'EduPay' | 'bKash' | 'Nagad' | 'Card'>('EduPay');

  const applyAction = useButtonAction(async () => {
    setApplySuccess(null);
    const { data, error } = await supabase.rpc('apply_as_merchant', {
      p_business_name: bizName.trim(),
      p_business_type: bizType,
      p_email: email.trim(),
      p_password: password,
      p_webhook_url: webhookUrl.trim() || null,
    });
    if (error) throw new Error(error.message);
    if (!data?.success) throw new Error(data?.message || 'Application failed');
    setApplySuccess(data.message);
    setBizName('');
    setEmail('');
    setPassword('');
    setWebhookUrl('');
  });

  const demoAccent =
    demoMethod === 'bKash'
      ? '#E2136E'
      : demoMethod === 'Nagad'
      ? '#EA580C'
      : demoMethod === 'Card'
      ? '#1D4ED8'
      : '#0D3822';

  return (
    <MotionConfig reducedMotion="user">
    <div className="lp-root" style={lp.page}>
      {/* Sticky Navbar */}
      <header style={lp.navbar}>
        <div style={lp.navInner}>
          <a href="/" style={lp.brandLink}>
            <img src="/edupay-logo-icon.jpeg" alt="EduPay" style={lp.navLogoIcon} />
            <span style={lp.navBrandText}>
              Edu<span style={{ color: '#0D3822' }}>Pay</span>
            </span>
          </a>

          <nav style={lp.navLinks}>
            <a href="#channels" style={lp.navLink}>Payment Methods</a>
            <a href="#developers" style={lp.navLink}>Developers</a>
            <a href="#pricing" style={lp.navLink}>Pricing</a>
            <a href="#apply" style={lp.navLink}>Apply Now</a>
          </nav>

          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <button style={lp.btnGhost} onClick={onGoCompany}>
              Company Admin
            </button>
            <button style={lp.btnPrimary} onClick={onGoMerchant}>
              Merchant Portal
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section style={lp.hero}>
        <div style={lp.heroGrid}>
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: 'easeOut' }}
            style={{ display: 'flex', flexDirection: 'column', gap: 18 }}
          >
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.05 }}
              style={lp.heroBadge}
            >
              <span style={lp.heroBadgeDot} />
              <span>Shrenio LTD • Bangladesh Payment Aggregator</span>
            </motion.div>
            <motion.h1
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.12 }}
              style={lp.h1}
            >
              The Payment Gateway Built for <span style={{ color: '#059669' }}>Schools &amp; Merchants</span> in Bangladesh.
            </motion.h1>
            <motion.p
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.2 }}
              style={lp.lead}
            >
              Accept EduPay Wallet, bKash, Nagad, Rocket, and Visa/Mastercard through one unified checkout.
              Automated tuition reconciliation for Shrenio campuses, instant digital receipts, and bank-grade double-entry ledger.
            </motion.p>
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.28 }}
              style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 4 }}
            >
              <GlassButton
                variant="forest"
                onClick={() => document.getElementById('apply')?.scrollIntoView({ behavior: 'smooth' })}
                icon={<ArrowRight size={15} />}
                style={{ padding: '13px 22px', fontSize: 14 }}
              >
                Apply as School / Merchant
              </GlassButton>
              <button style={lp.btnOutlineLg} onClick={onGoMerchant}>
                <Store size={15} /> Merchant Sign In
              </button>
            </motion.div>
            <div style={lp.heroMeta}>
              <span><Check size={14} color="#059669" /> Shrenio Ready API</span>
              <span><Check size={14} color="#059669" /> Zero-Drift Ledger</span>
              <span><Check size={14} color="#059669" /> Instant Receipt</span>
            </div>
          </motion.div>

          {/* Interactive Checkout Preview with Motion Float */}
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 24 }}
            animate={{ opacity: 1, scale: 1, y: [0, -8, 0] }}
            transition={{
              opacity: { duration: 0.55, delay: 0.15 },
              scale: { duration: 0.55, delay: 0.15 },
              y: { duration: 5.5, repeat: Infinity, ease: 'easeInOut', delay: 0.6 },
            }}
            style={lp.previewBackdrop}
          >
            <div style={lp.previewCard}>
              <div style={lp.previewHeader}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <img src="/edupay-logo-icon.jpeg" alt="EduPay" style={{ width: 32, height: 32, borderRadius: 8 }} />
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 800, color: '#0F172A' }}>Manikganj Queens School</div>
                    <div style={{ fontSize: 11, color: '#64748B' }}>Invoice #INV-2027-041 • Monthly Tuition</div>
                  </div>
                </div>
                <span style={lp.previewBadge}>Hosted /pay</span>
              </div>

              <div style={lp.previewAmountBox}>
                <div style={{ fontSize: 11, color: '#64748B', fontWeight: 700, letterSpacing: 0.5 }}>TOTAL PAYABLE</div>
                <div style={{ fontSize: 32, fontWeight: 900, color: '#0D3822', marginTop: 2 }}>৳ 2,500.00</div>
              </div>

              <div style={{ fontSize: 11, fontWeight: 700, color: '#475569', marginBottom: 8 }}>
                SELECT PAYMENT RAIL
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6, marginBottom: 16 }}>
                {(['EduPay', 'bKash', 'Nagad', 'Card'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setDemoMethod(m)}
                    style={{
                      padding: '9px 4px',
                      borderRadius: 8,
                      fontSize: 12,
                      fontWeight: 800,
                      cursor: 'pointer',
                      border: demoMethod === m ? `2px solid ${demoAccent}` : '1px solid #E2E8F0',
                      background: demoMethod === m ? '#F8FAFC' : '#FFFFFF',
                      color: demoMethod === m ? demoAccent : '#475569',
                    }}
                  >
                    {m}
                  </button>
                ))}
              </div>

              <div style={{ ...lp.previewFakeBtn, background: demoAccent }}>
                <Lock size={14} /> Pay ৳ 2,500.00 via {demoMethod}
              </div>
              <div style={{ textAlign: 'center', fontSize: 11, color: '#94A3B8', marginTop: 10 }}>
                Secured by EduPay Aggregator Core • Instant Webhook
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Metrics Trust Strip */}
      <section style={lp.statsStrip}>
        <div style={lp.statsGrid}>
          {STATS.map((s, idx) => (
            <motion.div
              key={s.label}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.45, delay: idx * 0.08 }}
              style={lp.statItem}
            >
              <div style={lp.statVal}>
                {'num' in s && s.num !== undefined ? <CountUp to={s.num} suffix={s.suffix || ''} /> : s.value}
              </div>
              <div style={lp.statLabel}>{s.label}</div>
            </motion.div>
          ))}
        </div>
      </section>

      {/* Color-Coded Payment Channels */}
      <section id="channels" style={lp.sectionWhite}>
        <div style={lp.container}>
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.5 }}
            style={lp.sectionHeader}
          >
            <span style={lp.eyebrow}>PAYMENT CHANNELS</span>
            <h2 style={lp.h2}>Every Popular Payment Method in Bangladesh</h2>
          </motion.div>
          <div style={lp.threeCol}>
            {CHANNELS.map((c, idx) => (
              <motion.div
                key={c.name}
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.45, delay: idx * 0.07 }}
                whileHover={{ y: -6, boxShadow: '0 16px 32px rgba(13, 56, 34, 0.12)' }}
                style={lp.cleanCard}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ ...lp.iconSquare, background: c.bg }}>
                    <Wallet size={17} color={c.color} />
                  </div>
                  <span style={{ ...lp.tagPill, color: c.color, background: c.bg }}>{c.tag}</span>
                </div>
                <div style={{ fontSize: 16, fontWeight: 800, color: '#0F172A', marginTop: 10 }}>{c.name}</div>
                <div style={{ fontSize: 13, color: '#64748B', lineHeight: 1.5 }}>{c.desc}</div>
                <div style={{ fontSize: 12, color: '#0F172A', fontWeight: 700, marginTop: 'auto', paddingTop: 10, borderTop: '1px solid #F1F5F9' }}>
                  Gateway Fee: <span style={{ color: c.color }}>{c.fee}</span>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Developer & Shrenio API Section */}
      <section id="developers" style={lp.devSection}>
        <div style={{ ...lp.container, ...lp.applyGrid, alignItems: 'center' }}>
          <motion.div
            initial={{ opacity: 0, x: -24 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.55 }}
            style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
          >
            <span style={{ ...lp.eyebrow, color: '#A8F53B' }}>DEVELOPER-FIRST AGGREGATOR</span>
            <h2 style={{ ...lp.h2, color: '#FFFFFF' }}>Connect Shrenio or Any Website in Minutes</h2>
            <p style={{ fontSize: 14, color: 'rgba(255,255,255,0.78)', lineHeight: 1.65 }}>
              Generate your live API key from `/merchant`, create a Payment Intent for any student invoice, and redirect
              payers to EduPay Hosted Checkout. Every completed payment fires an HMAC-SHA256 webhook.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 4 }}>
              <div style={lp.devPoint}><Code2 size={16} color="#A8F53B" /> 1. Create Intent with `edupay_live_...` API Key</div>
              <div style={lp.devPoint}><Lock size={16} color="#A8F53B" /> 2. Payer completes via EduPay PIN, bKash, or Nagad</div>
              <div style={lp.devPoint}><ShieldCheck size={16} color="#A8F53B" /> 3. Verify `payment.succeeded` HMAC-SHA256 webhook</div>
            </div>
          </motion.div>

          <motion.pre
            initial={{ opacity: 0, x: 24 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.55 }}
            style={lp.codeBlock}
          >
{`// 1. Create School Fee Intent (Shrenio Backend)
const { data } = await supabase.rpc('create_aggregator_payment_intent', {
  p_api_key: process.env.EDUPAY_LIVE_KEY,
  p_amount_minor: 250000, // ৳ 2,500.00
  p_merchant_order_ref: 'FEE-INV-2027-041'
});

// 2. Redirect parent to Hosted Checkout
window.location.href = \`https://pay.edupay.bd/pay?intent_id=\${data.intent_id}\`;`}
          </motion.pre>
        </div>
      </section>

      {/* Pricing Tiers */}
      <section id="pricing" style={lp.sectionMuted}>
        <div style={lp.container}>
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.5 }}
            style={lp.sectionHeader}
          >
            <span style={lp.eyebrow}>PRICING PACKAGES</span>
            <h2 style={lp.h2}>Transparent Rates for Schools &amp; Businesses</h2>
          </motion.div>
          <div style={lp.threeCol}>
            {PLANS.map((p, idx) => (
              <motion.div
                key={p.name}
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.45, delay: idx * 0.08 }}
                whileHover={{ y: -6, boxShadow: '0 18px 36px rgba(13, 56, 34, 0.12)' }}
                style={{
                  ...lp.cleanCard,
                  border: p.popular ? '2px solid #0D3822' : '1px solid #E2E8F0',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ fontSize: 16, fontWeight: 800, color: '#0F172A' }}>{p.name}</div>
                  {p.popular && <span style={lp.popularBadge}>Most Popular</span>}
                </div>
                <div style={{ fontSize: 32, fontWeight: 900, color: '#0D3822', marginTop: 6 }}>{p.price}</div>
                <div style={{ fontSize: 12, color: '#64748B', paddingBottom: 12, borderBottom: '1px solid #F1F5F9' }}>
                  {p.period}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: '8px 0', flex: 1 }}>
                  {p.features.map((f) => (
                    <div key={f} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 13, color: '#334155' }}>
                      <CheckCircle2 size={15} color="#059669" style={{ flexShrink: 0, marginTop: 2 }} />
                      <span>{f}</span>
                    </div>
                  ))}
                </div>
                <button
                  style={p.popular ? lp.btnPrimaryFull : lp.btnOutlineFull}
                  onClick={() => document.getElementById('apply')?.scrollIntoView({ behavior: 'smooth' })}
                >
                  Choose {p.name}
                </button>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Quick Apply Section */}
      <section id="apply" style={lp.sectionWhite}>
        <div style={{ ...lp.container, ...lp.applyGrid }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <span style={lp.eyebrow}>MERCHANT ONBOARDING</span>
            <h2 style={lp.h2}>Apply for an EduPay Merchant Account</h2>
            <p style={{ fontSize: 14, color: '#475569', lineHeight: 1.65 }}>
              Register your school or business to receive API credentials. After verification by EduPay Company
              Admin, you can generate live API keys and connect Shrenio or your website immediately.
            </p>
            <div style={lp.stepsList}>
              <div style={lp.stepItem}><Building2 size={16} color="#0D3822" /> 1. Submit institution &amp; portal login details</div>
              <div style={lp.stepItem}><ShieldCheck size={16} color="#0D3822" /> 2. KYB verification in /edupaycompany</div>
              <div style={lp.stepItem}><Smartphone size={16} color="#0D3822" /> 3. Generate API key in /merchant for Shrenio</div>
            </div>
          </div>

          <div style={lp.cleanCard}>
            {applyAction.error && <div style={{ ...styles.errorBanner, marginBottom: 10 }}>{applyAction.error}</div>}
            {applySuccess && <div style={{ ...styles.successBanner, marginBottom: 10 }}>{applySuccess}</div>}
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
                  placeholder="e.g. Manikganj Queens School"
                  value={bizName}
                  onChange={(e) => setBizName(e.target.value)}
                  required
                />
              </label>
              <label style={styles.label}>
                Category
                <select style={styles.input} value={bizType} onChange={(e) => setBizType(e.target.value)}>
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
                  placeholder="accounts@school.edu.bd"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </label>
              <label style={styles.label}>
                Portal Password (min 8 chars)
                <input
                  style={styles.input}
                  type="password"
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </label>
              <label style={styles.label}>
                Webhook URL (optional)
                <input
                  style={styles.input}
                  type="url"
                  placeholder="https://shrenio.com/api/webhooks/edupay"
                  value={webhookUrl}
                  onChange={(e) => setWebhookUrl(e.target.value)}
                />
              </label>
              <GlassButton type="submit" variant="forest" loading={applyAction.loading} style={{ padding: '12px 18px' }}>
                Submit Application →
              </GlassButton>
            </form>
          </div>
        </div>
      </section>

      <footer style={lp.footer}>
        <div style={lp.footerGrid}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <img src="/edupay-logo-icon.jpeg" alt="EduPay" style={{ width: 28, height: 28, borderRadius: 6 }} />
              <span style={{ fontSize: 17, fontWeight: 900, color: '#0F172A' }}>EduPay</span>
            </div>
            <div style={{ fontSize: 13, color: '#475569', maxWidth: 340, lineHeight: 1.55 }}>
              A product of <strong>Shrenio LTD</strong> — Education-first digital wallet &amp; payment aggregator for
              Bangladeshi schools and merchants.
            </div>
          </div>

          <div style={lp.footCol}>
            <div style={lp.footHead}>Platform</div>
            <a href="#channels" style={lp.footLink}>Payment Methods</a>
            <a href="#developers" style={lp.footLink}>Developer API</a>
            <a href="#pricing" style={lp.footLink}>Pricing Packages</a>
            <a href="#apply" style={lp.footLink}>Merchant Onboarding</a>
          </div>

          <div style={lp.footCol}>
            <div style={lp.footHead}>Portals</div>
            <button style={lp.footBtn} onClick={onGoMerchant}>Merchant Portal (/merchant)</button>
            <button style={lp.footBtn} onClick={onGoCompany}>Company Admin (/edupaycompany)</button>
          </div>

          <div style={lp.footCol}>
            <div style={lp.footHead}>Company &amp; Security</div>
            <span style={lp.footLink}>Operated by Shrenio LTD</span>
            <span style={lp.footLink}>Double-Entry Ledger Core</span>
            <span style={lp.footLink}>HMAC-SHA256 Signed Webhooks</span>
          </div>
        </div>

        <div style={lp.footerBottom}>
          <div>© 2027 <strong>Shrenio LTD</strong>. All rights reserved.</div>
          <div>Developed by <strong>Atul Paul</strong></div>
        </div>
      </footer>
    </div>
    </MotionConfig>
  );
}

const lp: Record<string, React.CSSProperties> = {
  page: { minHeight: '100vh', background: '#FFFFFF', color: '#0F172A' },
  navbar: { position: 'sticky', top: 0, zIndex: 30, background: 'rgba(255,255,255,0.96)', backdropFilter: 'blur(10px)', borderBottom: '1px solid #E2E8F0' },
  navInner: { width: '100%', maxWidth: 1360, margin: '0 auto', padding: '14px clamp(20px, 4vw, 48px)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' },
  brandLink: { display: 'flex', alignItems: 'center', gap: 10, textDecoration: 'none' },
  navLogoIcon: { width: 34, height: 34, borderRadius: 8, objectFit: 'cover' },
  navBrandText: { fontSize: 20, fontWeight: 900, color: '#0F172A', letterSpacing: -0.5 },
  navLinks: { display: 'flex', gap: 24, alignItems: 'center' },
  navLink: { color: '#475569', textDecoration: 'none', fontSize: 14, fontWeight: 600 },
  btnGhost: { background: 'transparent', border: '1px solid #CBD5E1', color: '#0F172A', borderRadius: 8, padding: '8px 14px', fontSize: 13, fontWeight: 700, cursor: 'pointer' },
  btnPrimary: { background: '#0D3822', border: 'none', color: '#FFFFFF', borderRadius: 8, padding: '9px 16px', fontSize: 13, fontWeight: 700, cursor: 'pointer' },
  btnOutlineLg: { display: 'inline-flex', alignItems: 'center', gap: 8, background: '#FFFFFF', border: '1px solid #CBD5E1', color: '#0F172A', borderRadius: 99, padding: '12px 20px', fontSize: 14, fontWeight: 700, cursor: 'pointer' },
  hero: { width: '100%', minHeight: 'calc(100svh - 73px)', display: 'flex', alignItems: 'center', background: 'radial-gradient(circle at 82% 28%, rgba(168, 245, 59, 0.16) 0%, rgba(248, 250, 252, 0.9) 45%, #FFFFFF 100%)', borderBottom: '1px solid #E2E8F0', padding: '56px clamp(20px, 4vw, 48px)' },
  heroGrid: { width: '100%', maxWidth: 1360, margin: '0 auto', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 420px), 1fr))', gap: 56, alignItems: 'center' },
  heroBadge: { display: 'inline-flex', alignItems: 'center', gap: 8, background: '#F0FDF4', border: '1px solid #BBF7D0', color: '#0D3822', padding: '5px 12px', borderRadius: 99, fontSize: 12, fontWeight: 700, alignSelf: 'flex-start' },
  heroBadgeDot: { width: 8, height: 8, borderRadius: 99, background: '#16A34A' },
  eyebrow: { fontSize: 11, fontWeight: 800, color: '#059669', letterSpacing: 1 },
  h1: { fontSize: 'clamp(32px, 3.6vw, 48px)', fontWeight: 900, lineHeight: 1.13, letterSpacing: -0.9, color: '#0F172A' },
  lead: { fontSize: 16, color: '#475569', lineHeight: 1.65, maxWidth: 560 },
  heroMeta: { display: 'flex', gap: 18, flexWrap: 'wrap', fontSize: 13, fontWeight: 600, color: '#334155', marginTop: 4 },
  previewBackdrop: { background: 'linear-gradient(135deg, #0D3822 0%, #145333 100%)', padding: 18, borderRadius: 22, boxShadow: '0 24px 48px rgba(13, 56, 34, 0.18)' },
  previewCard: { background: '#FFFFFF', borderRadius: 16, padding: 22 },
  previewHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 12, borderBottom: '1px solid #F1F5F9' },
  previewBadge: { background: '#F1F5F9', color: '#334155', fontSize: 11, fontWeight: 700, padding: '4px 8px', borderRadius: 6 },
  previewAmountBox: { background: '#F8FAFC', borderRadius: 10, padding: 14, textAlign: 'center', margin: '12px 0' },
  previewFakeBtn: { color: '#FFFFFF', borderRadius: 10, padding: '12px', textAlign: 'center', fontWeight: 700, fontSize: 13, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 },
  statsStrip: { width: '100%', background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', padding: '28px clamp(20px, 4vw, 48px)' },
  statsGrid: { width: '100%', maxWidth: 1360, margin: '0 auto', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: 20 },
  statItem: { display: 'flex', flexDirection: 'column', gap: 2 },
  statVal: { fontSize: 20, fontWeight: 900, color: '#0D3822' },
  statLabel: { fontSize: 12, color: '#64748B', fontWeight: 600 },
  sectionWhite: { width: '100%', background: '#FFFFFF', padding: '72px clamp(20px, 4vw, 48px)' },
  sectionMuted: { width: '100%', background: '#F8FAFC', borderTop: '1px solid #E2E8F0', borderBottom: '1px solid #E2E8F0', padding: '72px clamp(20px, 4vw, 48px)' },
  devSection: { width: '100%', background: '#0D3822', color: '#FFFFFF', padding: '72px clamp(20px, 4vw, 48px)' },
  devPoint: { display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, fontWeight: 600, color: '#E2E8F0' },
  codeBlock: { background: '#071F13', border: '1px solid rgba(255,255,255,0.14)', borderRadius: 14, padding: 20, fontSize: 12, lineHeight: 1.6, color: '#E2E8F0', overflowX: 'auto', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' },
  container: { width: '100%', maxWidth: 1360, margin: '0 auto' },
  sectionHeader: { marginBottom: 22 },
  h2: { fontSize: 26, fontWeight: 900, color: '#0F172A', marginTop: 4, letterSpacing: -0.4 },
  threeCol: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))', gap: 20 },
  cleanCard: { background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 14, padding: 20, display: 'flex', flexDirection: 'column', gap: 8 },
  iconSquare: { width: 36, height: 36, borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center' },
  tagPill: { fontSize: 11, fontWeight: 700, padding: '3px 9px', borderRadius: 99 },
  popularBadge: { fontSize: 11, fontWeight: 700, color: '#FFFFFF', background: '#0D3822', padding: '4px 10px', borderRadius: 99 },
  btnPrimaryFull: { width: '100%', background: '#0D3822', color: '#FFFFFF', border: 'none', borderRadius: 8, padding: '11px', fontWeight: 700, fontSize: 13, cursor: 'pointer', marginTop: 8 },
  btnOutlineFull: { width: '100%', background: '#FFFFFF', color: '#0F172A', border: '1px solid #CBD5E1', borderRadius: 8, padding: '11px', fontWeight: 700, fontSize: 13, cursor: 'pointer', marginTop: 8 },
  applyGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 380px), 1fr))', gap: 48, alignItems: 'start' },
  stepsList: { display: 'flex', flexDirection: 'column', gap: 10, marginTop: 6 },
  stepItem: { display: 'flex', alignItems: 'center', gap: 10, fontSize: 14, fontWeight: 600, color: '#1E293B' },
  footer: { width: '100%', background: '#F8FAFC', borderTop: '1px solid #E2E8F0', padding: '104px clamp(20px, 4vw, 48px) 48px', minHeight: 380 },
  footerGrid: { width: '100%', maxWidth: 1360, margin: '0 auto', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: 40, paddingBottom: 56, borderBottom: '1px solid #E2E8F0' },
  footCol: { display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'flex-start' },
  footHead: { fontSize: 12, fontWeight: 800, color: '#0F172A', textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 4 },
  footLink: { color: '#475569', textDecoration: 'none', fontSize: 13, fontWeight: 600 },
  footBtn: { background: 'none', border: 'none', color: '#0D3822', fontWeight: 700, fontSize: 13, cursor: 'pointer', padding: 0 },
  footerBottom: { width: '100%', maxWidth: 1360, margin: '28px auto 0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, fontSize: 13, color: '#64748B' },
};
