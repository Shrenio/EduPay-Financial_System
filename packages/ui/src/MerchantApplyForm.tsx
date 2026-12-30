import React, { useState } from 'react';
import { GlassButton } from './GlassyUI';
import { styles } from './GlassyUI';
import { useButtonAction } from './hooks';
import { supabase } from './supabase';

/** Shared KYB merchant/school registration form used by LandingPage & MerchantPortal. */
export function MerchantApplyForm({ onSuccess }: { onSuccess?: (msg: string) => void }) {
  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [nid, setNid] = useState('');
  const [presentAddress, setPresentAddress] = useState('');
  const [permanentAddress, setPermanentAddress] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [bizName, setBizName] = useState('');
  const [bizType, setBizType] = useState('SCHOOL');
  const [companyInfo, setCompanyInfo] = useState('');
  const [webhookUrl, setWebhookUrl] = useState('');
  const [password, setPassword] = useState('');
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const applyAction = useButtonAction(async () => {
    setSuccessMsg(null);
    const { data, error } = await supabase.rpc('apply_as_merchant', {
      p_business_name: bizName.trim(),
      p_business_type: bizType,
      p_email: email.trim(),
      p_password: password,
      p_webhook_url: webhookUrl.trim() || null,
      p_full_name: fullName.trim(),
      p_mobile_number: mobile.trim(),
      p_nid_number: nid.trim(),
      p_present_address: presentAddress.trim(),
      p_permanent_address: permanentAddress.trim(),
      p_website_url: websiteUrl.trim() || null,
      p_company_info: companyInfo.trim() || null,
    });
    if (error) throw new Error(error.message);
    if (!data?.success) throw new Error(data?.message || 'Application failed');
    setSuccessMsg(data.message);
    setFullName('');
    setMobile('');
    setEmail('');
    setNid('');
    setPresentAddress('');
    setPermanentAddress('');
    setWebsiteUrl('');
    setBizName('');
    setCompanyInfo('');
    setWebhookUrl('');
    setPassword('');
    onSuccess?.(data.message);
  });

  return (
    <>
      {applyAction.error && <div style={{ ...styles.errorBanner, marginBottom: 10 }}>{applyAction.error}</div>}
      {successMsg && <div style={{ ...styles.successBanner, marginBottom: 10 }}>{successMsg}</div>}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          applyAction.run();
        }}
        style={styles.form}
      >
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <label style={styles.label}>
            Full Name *
            <input
              style={styles.input}
              placeholder="e.g. Atul Paul"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
            />
          </label>
          <label style={styles.label}>
            Mobile Number *
            <input
              style={styles.input}
              type="tel"
              placeholder="017XXXXXXXX"
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              required
            />
          </label>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <label style={styles.label}>
            Email Address *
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
            NID Number *
            <input
              style={styles.input}
              placeholder="10, 13, or 17 digits"
              value={nid}
              onChange={(e) => setNid(e.target.value.replace(/\D/g, ''))}
              required
            />
          </label>
        </div>

        <label style={styles.label}>
          Present Address *
          <input
            style={styles.input}
            placeholder="House, Road, Thana, District"
            value={presentAddress}
            onChange={(e) => setPresentAddress(e.target.value)}
            required
          />
        </label>

        <label style={styles.label}>
          Permanent Address *
          <input
            style={styles.input}
            placeholder="Village/Ward, Post Office, District"
            value={permanentAddress}
            onChange={(e) => setPermanentAddress(e.target.value)}
            required
          />
        </label>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <label style={styles.label}>
            Company / School Name *
            <input
              style={styles.input}
              placeholder="e.g. Manikganj Queens School"
              value={bizName}
              onChange={(e) => setBizName(e.target.value)}
              required
            />
          </label>
          <label style={styles.label}>
            Category *
            <select style={styles.input} value={bizType} onChange={(e) => setBizType(e.target.value)}>
              <option value="SCHOOL">School / EdTech (Shrenio)</option>
              <option value="MERCHANT">Merchant / Store</option>
              <option value="CANTEEN">Campus Canteen</option>
            </select>
          </label>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <label style={styles.label}>
            Website URL
            <input
              style={styles.input}
              type="url"
              placeholder="https://queensschool.edu.bd"
              value={websiteUrl}
              onChange={(e) => setWebsiteUrl(e.target.value)}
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
        </div>

        <label style={styles.label}>
          Company / School Information
          <textarea
            style={{ ...styles.input, minHeight: 64, resize: 'vertical' }}
            placeholder="EIIN / Trade License, student count, or brief business details"
            value={companyInfo}
            onChange={(e) => setCompanyInfo(e.target.value)}
          />
        </label>

        <label style={styles.label}>
          Portal Password (min 8 chars) *
          <input
            style={styles.input}
            type="password"
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </label>

        <GlassButton type="submit" variant="forest" loading={applyAction.loading} style={{ padding: '12px 18px' }}>
          Submit Merchant Application →
        </GlassButton>
      </form>
    </>
  );
}
