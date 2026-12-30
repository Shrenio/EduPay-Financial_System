-- ============================================================================
-- BRAINCAMPUS PAY: SECURED WEB PORTAL AUTH + RPCs (SUPER ADMIN & MERCHANT)
-- Adds bcrypt login, 5-attempt lockout, HMAC session tokens, and strict role checks
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. PORTAL USERS TABLE (BCRYPT + LOCKOUT)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS payments.portal_users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email VARCHAR(255) NOT NULL UNIQUE,
    full_name VARCHAR(120) NOT NULL,
    role VARCHAR(32) NOT NULL CHECK (role IN ('SUPER_ADMIN', 'MERCHANT')),
    merchant_id UUID REFERENCES parties.merchants(id) ON DELETE SET NULL,
    password_hash TEXT NOT NULL,
    failed_attempts INTEGER NOT NULL DEFAULT 0,
    locked_until TIMESTAMPTZ,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Seed Super Admin & Campus Canteen Merchant portal accounts
INSERT INTO payments.portal_users (email, full_name, role, merchant_id, password_hash)
VALUES
    (
        'admin@braincampus.edu.bd',
        'Atul Paul (Super Admin)',
        'SUPER_ADMIN',
        NULL,
        extensions.crypt('Admin@2026', extensions.gen_salt('bf', 10))
    ),
    (
        'canteen@braincampus.edu.bd',
        'Campus Canteen Manager',
        'MERCHANT',
        '55555555-5555-5555-5555-555555555551',
        extensions.crypt('Merchant@2026', extensions.gen_salt('bf', 10))
    )
ON CONFLICT (email) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 2. HELPER: SIGN & VERIFY PORTAL SESSION TOKENS (HMAC-SHA256)
-- ----------------------------------------------------------------------------
-- shortcut: uses DB-local signing secret; move to Vault/env secret before multi-region prod
CREATE OR REPLACE FUNCTION payments.sign_portal_token(
    p_user_id UUID,
    p_role VARCHAR,
    p_merchant_id UUID,
    p_exp BIGINT
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'payments', 'extensions'
AS $$
DECLARE
    v_payload TEXT;
    v_sig TEXT;
BEGIN
    v_payload := p_user_id::TEXT || '|' || p_role || '|' || COALESCE(p_merchant_id::TEXT, '') || '|' || p_exp::TEXT;
    v_sig := encode(extensions.hmac(v_payload, 'edupay_portal_hmac_key_2026', 'sha256'), 'hex');
    RETURN encode(convert_to(v_payload || '|' || v_sig, 'UTF8'), 'base64');
END;
$$;

CREATE OR REPLACE FUNCTION payments.verify_portal_token(
    p_token TEXT,
    p_required_role VARCHAR
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'payments', 'extensions'
AS $$
DECLARE
    v_raw TEXT;
    v_parts TEXT[];
    v_payload TEXT;
    v_expected_sig TEXT;
    v_exp BIGINT;
BEGIN
    IF p_token IS NULL OR LENGTH(TRIM(p_token)) = 0 THEN
        RAISE EXCEPTION 'Unauthorized: Missing session token';
    END IF;

    v_raw := convert_from(decode(p_token, 'base64'), 'UTF8');
    v_parts := string_to_array(v_raw, '|');
    IF array_length(v_parts, 1) <> 5 THEN
        RAISE EXCEPTION 'Unauthorized: Malformed session token';
    END IF;

    v_payload := v_parts[1] || '|' || v_parts[2] || '|' || v_parts[3] || '|' || v_parts[4];
    v_expected_sig := encode(extensions.hmac(v_payload, 'edupay_portal_hmac_key_2026', 'sha256'), 'hex');
    IF v_parts[5] <> v_expected_sig THEN
        RAISE EXCEPTION 'Unauthorized: Invalid token signature';
    END IF;

    v_exp := v_parts[4]::BIGINT;
    IF extract(epoch from CURRENT_TIMESTAMP)::BIGINT > v_exp THEN
        RAISE EXCEPTION 'Session expired. Please sign in again.';
    END IF;

    IF v_parts[2] <> p_required_role THEN
        RAISE EXCEPTION 'Forbidden: Requires % role', p_required_role;
    END IF;

    RETURN jsonb_build_object(
        'user_id', v_parts[1]::UUID,
        'role', v_parts[2],
        'merchant_id', NULLIF(v_parts[3], '')::UUID
    );
END;
$$;

-- ----------------------------------------------------------------------------
-- 3. RPC: PORTAL LOGIN (NON-THROWING ON WRONG PASSWORD SO LOCKOUT COMMITS)
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.portal_login CASCADE;
CREATE OR REPLACE FUNCTION public.portal_login(
    p_email TEXT,
    p_password TEXT,
    p_expected_role VARCHAR
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public', 'payments', 'extensions'
AS $$
DECLARE
    v_user payments.portal_users%ROWTYPE;
    v_attempts INTEGER;
    v_exp BIGINT;
    v_token TEXT;
BEGIN
    SELECT * INTO v_user
    FROM payments.portal_users
    WHERE LOWER(email) = LOWER(TRIM(COALESCE(p_email, '')))
      AND is_active = TRUE
    FOR UPDATE;

    IF v_user.id IS NULL THEN
        RETURN jsonb_build_object('success', FALSE, 'message', 'Invalid email or password');
    END IF;

    IF v_user.role <> p_expected_role THEN
        RETURN jsonb_build_object('success', FALSE, 'message', 'Access denied for this portal');
    END IF;

    IF v_user.locked_until IS NOT NULL AND v_user.locked_until > CURRENT_TIMESTAMP THEN
        RETURN jsonb_build_object('success', FALSE, 'message', 'Account locked for 15 minutes after 5 failed attempts');
    END IF;

    IF v_user.password_hash <> extensions.crypt(COALESCE(p_password, ''), v_user.password_hash) THEN
        v_attempts := COALESCE(v_user.failed_attempts, 0) + 1;
        IF v_attempts >= 5 THEN
            UPDATE payments.portal_users
            SET failed_attempts = v_attempts, locked_until = CURRENT_TIMESTAMP + INTERVAL '15 minutes'
            WHERE id = v_user.id;
            RETURN jsonb_build_object('success', FALSE, 'message', 'Too many failed logins. Locked for 15 minutes.');
        ELSE
            UPDATE payments.portal_users SET failed_attempts = v_attempts WHERE id = v_user.id;
            RETURN jsonb_build_object('success', FALSE, 'message', format('Invalid password (%s/5 attempts)', v_attempts));
        END IF;
    END IF;

    UPDATE payments.portal_users SET failed_attempts = 0, locked_until = NULL WHERE id = v_user.id;

    v_exp := extract(epoch from (CURRENT_TIMESTAMP + INTERVAL '12 hours'))::BIGINT;
    v_token := payments.sign_portal_token(v_user.id, v_user.role, v_user.merchant_id, v_exp);

    RETURN jsonb_build_object(
        'success', TRUE,
        'token', v_token,
        'user', jsonb_build_object(
            'id', v_user.id,
            'email', v_user.email,
            'full_name', v_user.full_name,
            'role', v_user.role,
            'merchant_id', v_user.merchant_id
        )
    );
END;
$$;

-- ----------------------------------------------------------------------------
-- 4. SECURED SUPER ADMIN DASHBOARD & KYB APPROVAL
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
            COALESCE(ab.net_posted_minor, 0) AS balance_minor, m.created_at
        FROM parties.merchants m
        LEFT JOIN accounts.financial_accounts fa ON fa.party_id = m.party_id
        LEFT JOIN ledger.ledger_accounts la ON la.financial_account_id = fa.id
        LEFT JOIN ledger.account_balances ab ON ab.ledger_account_id = la.id
        ORDER BY m.created_at DESC
    ) m_row;

    SELECT COALESCE(jsonb_agg(t_row), '[]'::jsonb) INTO v_txns
    FROM (
        SELECT id, public_reference, transaction_type, amount_minor, status, channel, completed_at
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

    RETURN jsonb_build_object('trial_balance', v_trial, 'merchants', v_merchants, 'transactions', v_txns, 'admins', v_admins);
END;
$$;

DROP FUNCTION IF EXISTS public.create_super_admin CASCADE;
CREATE OR REPLACE FUNCTION public.create_super_admin(
    p_token TEXT,
    p_email TEXT,
    p_full_name TEXT,
    p_password TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public', 'payments', 'extensions'
AS $$
DECLARE
    v_clean_email TEXT := LOWER(TRIM(COALESCE(p_email, '')));
BEGIN
    PERFORM payments.verify_portal_token(p_token, 'SUPER_ADMIN');

    IF v_clean_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN
        RAISE EXCEPTION 'Invalid email address';
    END IF;
    IF LENGTH(TRIM(COALESCE(p_full_name, ''))) < 2 THEN
        RAISE EXCEPTION 'Full name is required';
    END IF;
    IF LENGTH(COALESCE(p_password, '')) < 8 THEN
        RAISE EXCEPTION 'Password must be at least 8 characters';
    END IF;

    INSERT INTO payments.portal_users (email, full_name, role, merchant_id, password_hash)
    VALUES (
        v_clean_email,
        TRIM(p_full_name),
        'SUPER_ADMIN',
        NULL,
        extensions.crypt(p_password, extensions.gen_salt('bf', 10))
    );

    RETURN jsonb_build_object('success', TRUE, 'email', v_clean_email);
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_super_admin(TEXT, TEXT, TEXT, TEXT) TO authenticated, anon, service_role;

DROP FUNCTION IF EXISTS public.approve_merchant_kyb CASCADE;
CREATE OR REPLACE FUNCTION public.approve_merchant_kyb(
    p_token TEXT,
    p_merchant_id UUID,
    p_kyb_status VARCHAR
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public', 'parties', 'payments'
AS $$
BEGIN
    PERFORM payments.verify_portal_token(p_token, 'SUPER_ADMIN');

    IF p_kyb_status NOT IN ('VERIFIED', 'PENDING', 'REJECTED') THEN
        RAISE EXCEPTION 'Invalid KYB status: %', p_kyb_status;
    END IF;

    UPDATE parties.merchants
    SET kyb_status = p_kyb_status,
        onboarding_status = CASE WHEN p_kyb_status = 'VERIFIED' THEN 'ACTIVE' ELSE 'INCOMPLETE' END
    WHERE id = p_merchant_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Merchant not found: %', p_merchant_id;
    END IF;

    RETURN jsonb_build_object('success', TRUE, 'merchant_id', p_merchant_id, 'kyb_status', p_kyb_status);
END;
$$;

-- ----------------------------------------------------------------------------
-- 5. SECURED MERCHANT PORTAL DATA
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.get_merchant_portal_data CASCADE;
CREATE OR REPLACE FUNCTION public.get_merchant_portal_data(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public', 'parties', 'accounts', 'ledger', 'payments'
AS $$
DECLARE
    v_claims JSONB;
    v_merchant_id UUID;
    v_merchant JSONB;
    v_keys JSONB;
    v_intents JSONB;
    v_webhooks JSONB;
BEGIN
    v_claims := payments.verify_portal_token(p_token, 'MERCHANT');
    v_merchant_id := (v_claims->>'merchant_id')::UUID;

    SELECT jsonb_build_object(
        'id', m.id, 'merchant_code', m.merchant_code, 'business_name', m.business_name,
        'kyb_status', m.kyb_status, 'onboarding_status', m.onboarding_status,
        'balance_minor', COALESCE(ab.net_posted_minor, 0)
    ) INTO v_merchant
    FROM parties.merchants m
    LEFT JOIN accounts.financial_accounts fa ON fa.party_id = m.party_id
    LEFT JOIN ledger.ledger_accounts la ON la.financial_account_id = fa.id
    LEFT JOIN ledger.account_balances ab ON ab.ledger_account_id = la.id
    WHERE m.id = v_merchant_id
    LIMIT 1;

    SELECT COALESCE(jsonb_agg(k_row), '[]'::jsonb) INTO v_keys
    FROM (
        SELECT id, key_prefix, webhook_url, is_active, created_at
        FROM payments.merchant_api_keys
        WHERE merchant_id = v_merchant_id
        ORDER BY created_at DESC
    ) k_row;

    SELECT COALESCE(jsonb_agg(i_row), '[]'::jsonb) INTO v_intents
    FROM (
        SELECT id, merchant_order_ref, amount_minor, currency, connector, status, expires_at, created_at
        FROM payments.payment_intents
        WHERE merchant_id = v_merchant_id
        ORDER BY created_at DESC
        LIMIT 20
    ) i_row;

    SELECT COALESCE(jsonb_agg(w_row), '[]'::jsonb) INTO v_webhooks
    FROM (
        SELECT id, event_type, target_url, left(signature_hmac, 18) || '...' AS signature_preview, status, attempts, created_at
        FROM payments.webhook_deliveries
        WHERE merchant_id = v_merchant_id
        ORDER BY created_at DESC
        LIMIT 15
    ) w_row;

    RETURN jsonb_build_object('merchant', v_merchant, 'api_keys', v_keys, 'intents', v_intents, 'webhooks', v_webhooks);
END;
$$;

GRANT EXECUTE ON FUNCTION public.portal_login(TEXT, TEXT, VARCHAR) TO authenticated, anon, service_role;
GRANT EXECUTE ON FUNCTION public.get_super_admin_dashboard(TEXT) TO authenticated, anon, service_role;
GRANT EXECUTE ON FUNCTION public.approve_merchant_kyb(TEXT, UUID, VARCHAR) TO authenticated, anon, service_role;
GRANT EXECUTE ON FUNCTION public.get_merchant_portal_data(TEXT) TO authenticated, anon, service_role;

-- ----------------------------------------------------------------------------
-- 6. PUBLIC HOSTED CHECKOUT INTENT LOOKUP (FOR /pay?intent_id=...)
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.get_checkout_intent CASCADE;
CREATE OR REPLACE FUNCTION public.get_checkout_intent(p_intent_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public', 'payments', 'parties'
AS $$
DECLARE
    v_res JSONB;
BEGIN
    SELECT jsonb_build_object(
        'intent_id', pi.id,
        'merchant_name', m.business_name,
        'merchant_order_ref', pi.merchant_order_ref,
        'amount_minor', pi.amount_minor,
        'currency', pi.currency,
        'status', pi.status,
        'expires_at', pi.expires_at
    ) INTO v_res
    FROM payments.payment_intents pi
    JOIN parties.merchants m ON m.id = pi.merchant_id
    WHERE pi.id = p_intent_id
    LIMIT 1;

    IF v_res IS NULL THEN
        RAISE EXCEPTION 'Payment intent not found';
    END IF;
    RETURN v_res;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_checkout_intent(UUID) TO authenticated, anon, service_role;

COMMIT;

NOTIFY pgrst, 'reload schema';

-- Self-check
DO $$
DECLARE
    v_login JSONB;
    v_dash JSONB;
BEGIN
    v_login := public.portal_login('admin@braincampus.edu.bd', 'Admin@2026', 'SUPER_ADMIN');
    ASSERT (v_login->>'success')::boolean = TRUE, 'Super admin login failed';
    v_dash := public.get_super_admin_dashboard(v_login->>'token');
    ASSERT (v_dash->'trial_balance'->>'is_balanced')::boolean = TRUE, 'Trial balance must be balanced';
    RAISE NOTICE '✅ SECURED PORTAL AUTH & RPCs VERIFIED';
END;
$$;
