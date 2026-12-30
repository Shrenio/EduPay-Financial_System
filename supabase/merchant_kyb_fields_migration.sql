-- ============================================================================
-- EDUPAY MERCHANT / SCHOOL KYB REGISTRATION FIELDS MIGRATION
-- Adds Full Name, Mobile, Email, NID, Present/Permanent Address, Website, Info
-- ============================================================================

BEGIN;

ALTER TABLE parties.merchants
    ADD COLUMN IF NOT EXISTS owner_full_name VARCHAR(120),
    ADD COLUMN IF NOT EXISTS mobile_number VARCHAR(32),
    ADD COLUMN IF NOT EXISTS contact_email TEXT,
    ADD COLUMN IF NOT EXISTS nid_number VARCHAR(32),
    ADD COLUMN IF NOT EXISTS present_address TEXT,
    ADD COLUMN IF NOT EXISTS permanent_address TEXT,
    ADD COLUMN IF NOT EXISTS website_url TEXT,
    ADD COLUMN IF NOT EXISTS company_info TEXT;

-- ----------------------------------------------------------------------------
-- 1. UPDATE apply_as_merchant WITH FULL KYB FIELDS
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.apply_as_merchant CASCADE;
CREATE OR REPLACE FUNCTION public.apply_as_merchant(
    p_business_name VARCHAR,
    p_business_type VARCHAR,
    p_email TEXT,
    p_password TEXT,
    p_webhook_url TEXT DEFAULT NULL,
    p_full_name VARCHAR DEFAULT NULL,
    p_mobile_number VARCHAR DEFAULT NULL,
    p_nid_number VARCHAR DEFAULT NULL,
    p_present_address TEXT DEFAULT NULL,
    p_permanent_address TEXT DEFAULT NULL,
    p_website_url TEXT DEFAULT NULL,
    p_company_info TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public', 'parties', 'accounts', 'ledger', 'payments', 'extensions'
AS $$
DECLARE
    v_clean_email TEXT := LOWER(TRIM(COALESCE(p_email, '')));
    v_clean_mobile VARCHAR(32) := REGEXP_REPLACE(TRIM(COALESCE(p_mobile_number, '')), '[\s-]', '', 'g');
    v_clean_nid VARCHAR(32) := REGEXP_REPLACE(TRIM(COALESCE(p_nid_number, '')), '[\s-]', '', 'g');
    v_party_id UUID := uuid_generate_v4();
    v_merchant_id UUID := uuid_generate_v4();
    v_acc_id UUID := uuid_generate_v4();
    v_ledger_id UUID := uuid_generate_v4();
    v_suffix VARCHAR(12);
    v_code VARCHAR(32);
BEGIN
    IF LENGTH(TRIM(COALESCE(p_full_name, ''))) < 2 THEN
        RETURN jsonb_build_object('success', FALSE, 'message', 'Full Name is required');
    END IF;
    IF v_clean_mobile !~ '^(\+?88)?01[3-9][0-9]{8}$' THEN
        RETURN jsonb_build_object('success', FALSE, 'message', 'Enter a valid Bangladesh mobile number (e.g. 017XXXXXXXX)');
    END IF;
    IF v_clean_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN
        RETURN jsonb_build_object('success', FALSE, 'message', 'Enter a valid email address');
    END IF;
    IF v_clean_nid !~ '^([0-9]{10}|[0-9]{13}|[0-9]{17})$' THEN
        RETURN jsonb_build_object('success', FALSE, 'message', 'Enter a valid NID number (10, 13, or 17 digits)');
    END IF;
    IF LENGTH(TRIM(COALESCE(p_present_address, ''))) < 4 THEN
        RETURN jsonb_build_object('success', FALSE, 'message', 'Present Address is required');
    END IF;
    IF LENGTH(TRIM(COALESCE(p_permanent_address, ''))) < 4 THEN
        RETURN jsonb_build_object('success', FALSE, 'message', 'Permanent Address is required');
    END IF;
    IF LENGTH(TRIM(COALESCE(p_business_name, ''))) < 2 THEN
        RETURN jsonb_build_object('success', FALSE, 'message', 'Company / School name is required');
    END IF;
    IF LENGTH(COALESCE(p_password, '')) < 8 THEN
        RETURN jsonb_build_object('success', FALSE, 'message', 'Password must be at least 8 characters');
    END IF;
    IF EXISTS (SELECT 1 FROM payments.portal_users WHERE LOWER(email) = v_clean_email) THEN
        RETURN jsonb_build_object('success', FALSE, 'message', 'An account already exists with this email');
    END IF;

    v_suffix := UPPER(SUBSTRING(REPLACE(v_merchant_id::TEXT, '-', ''), 1, 8));
    v_code := 'MRC-' || v_suffix;

    INSERT INTO parties.parties (id, party_type, display_name, legal_name, country_code, status)
    VALUES (
        v_party_id,
        CASE WHEN UPPER(p_business_type) = 'SCHOOL' THEN 'institution'::parties.party_type_enum ELSE 'merchant'::parties.party_type_enum END,
        TRIM(p_business_name),
        TRIM(p_business_name),
        'BD',
        'active'
    );

    INSERT INTO parties.merchants (
        id, party_id, merchant_code, merchant_category_code, business_name, business_type,
        kyb_status, onboarding_status,
        owner_full_name, mobile_number, contact_email, nid_number,
        present_address, permanent_address, website_url, company_info
    ) VALUES (
        v_merchant_id, v_party_id, v_code,
        CASE WHEN UPPER(p_business_type) = 'SCHOOL' THEN '8211' ELSE '5999' END,
        TRIM(p_business_name),
        UPPER(COALESCE(NULLIF(TRIM(p_business_type), ''), 'SCHOOL')),
        'PENDING',
        'INCOMPLETE',
        TRIM(p_full_name),
        v_clean_mobile,
        v_clean_email,
        v_clean_nid,
        TRIM(p_present_address),
        TRIM(p_permanent_address),
        NULLIF(TRIM(COALESCE(p_website_url, '')), ''),
        NULLIF(TRIM(COALESCE(p_company_info, '')), '')
    );

    INSERT INTO accounts.financial_accounts (id, party_id, account_number, account_type, currency, status)
    VALUES (v_acc_id, v_party_id, 'SETTLE-' || v_suffix, 'settlement', 'BDT', 'active');

    INSERT INTO ledger.ledger_accounts (
        id, account_code, account_name, account_class, normal_balance, currency, financial_account_id, is_control_account, is_active
    ) VALUES (
        v_ledger_id, '2030-SETTLE-' || v_suffix, 'Merchant Settlement - ' || TRIM(p_business_name),
        'liability', 'credit', 'BDT', v_acc_id, FALSE, TRUE
    );

    INSERT INTO ledger.account_balances (ledger_account_id, posted_debit_minor, posted_credit_minor, net_posted_minor, version)
    VALUES (v_ledger_id, 0, 0, 0, 1);

    INSERT INTO payments.portal_users (email, full_name, role, merchant_id, password_hash)
    VALUES (
        v_clean_email,
        TRIM(p_full_name),
        'MERCHANT',
        v_merchant_id,
        extensions.crypt(p_password, extensions.gen_salt('bf', 10))
    );

    IF p_webhook_url IS NOT NULL AND LENGTH(TRIM(p_webhook_url)) > 0 THEN
        INSERT INTO payments.merchant_api_keys (merchant_id, key_prefix, key_hash, webhook_url, webhook_secret, is_active)
        VALUES (
            v_merchant_id,
            'edupay_pend',
            encode(extensions.digest(gen_random_uuid()::TEXT, 'sha256'), 'hex'),
            TRIM(p_webhook_url),
            'whsec_' || encode(extensions.gen_random_bytes(16), 'hex'),
            FALSE
        );
    END IF;

    RETURN jsonb_build_object(
        'success', TRUE,
        'merchant_id', v_merchant_id,
        'merchant_code', v_code,
        'kyb_status', 'PENDING',
        'message', 'Application submitted. Waiting for Super Admin KYB approval.'
    );
END;
$$;

-- ----------------------------------------------------------------------------
-- 2. UPDATE get_super_admin_dashboard TO EXPOSE KYB DETAILS FOR VERIFICATION
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.get_super_admin_dashboard CASCADE;
CREATE OR REPLACE FUNCTION public.get_super_admin_dashboard(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public', 'parties', 'accounts', 'ledger', 'payments'
AS $$
DECLARE
    v_trial JSONB;
    v_merchants JSONB;
    v_txns JSONB;
    v_admins JSONB;
BEGIN
    PERFORM payments.verify_portal_token(p_token, 'SUPER_ADMIN');
    v_trial := public.verify_ledger_trial_balance();

    SELECT COALESCE(jsonb_agg(m_row), '[]'::jsonb) INTO v_merchants
    FROM (
        SELECT
            m.id, m.merchant_code, m.business_name, m.business_type,
            m.kyb_status, m.onboarding_status,
            m.owner_full_name, m.mobile_number, m.contact_email, m.nid_number,
            m.present_address, m.permanent_address, m.website_url, m.company_info,
            COALESCE(ab.net_posted_minor, 0) AS settlement_balance_minor, m.created_at
        FROM parties.merchants m
        LEFT JOIN accounts.financial_accounts fa ON fa.party_id = m.party_id
        LEFT JOIN ledger.ledger_accounts la ON la.financial_account_id = fa.id
        LEFT JOIN ledger.account_balances ab ON ab.ledger_account_id = la.id
        ORDER BY m.created_at DESC
    ) m_row;

    SELECT COALESCE(jsonb_agg(t_row), '[]'::jsonb) INTO v_txns
    FROM (
        SELECT id, public_reference AS reference, transaction_type AS type, amount_minor, status, channel, completed_at
        FROM payments.financial_transactions
        ORDER BY COALESCE(completed_at, created_at) DESC
        LIMIT 15
    ) t_row;

    SELECT COALESCE(jsonb_agg(a_row), '[]'::jsonb) INTO v_admins
    FROM (
        SELECT id, email, full_name, is_active, created_at
        FROM payments.portal_users
        WHERE role = 'SUPER_ADMIN'
        ORDER BY created_at DESC
    ) a_row;

    RETURN jsonb_build_object(
        'trial_balance', v_trial,
        'merchants', v_merchants,
        'recent_transactions', v_txns,
        'admins', v_admins
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.apply_as_merchant(VARCHAR, VARCHAR, TEXT, TEXT, TEXT, VARCHAR, VARCHAR, VARCHAR, TEXT, TEXT, TEXT, TEXT) TO authenticated, anon, service_role;
GRANT EXECUTE ON FUNCTION public.get_super_admin_dashboard(TEXT) TO authenticated, anon, service_role;

COMMIT;

NOTIFY pgrst, 'reload schema';
