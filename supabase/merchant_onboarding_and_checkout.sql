-- ============================================================================
-- BRAINCAMPUS PAY: MERCHANT SELF-APPLICATION, LIVE API KEY ISSUANCE,
-- AND MULTI-CONNECTOR HOSTED CHECKOUT (EDUPAY WALLET + BKASH + NAGAD + CARD)
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. PUBLIC RPC: MERCHANT / SCHOOL SELF-APPLICATION (KYB = PENDING)
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.apply_as_merchant CASCADE;
CREATE OR REPLACE FUNCTION public.apply_as_merchant(
    p_business_name VARCHAR,
    p_business_type VARCHAR, -- 'SCHOOL' | 'EDTECH' | 'RETAIL' | 'FOOD_BEVERAGE'
    p_email TEXT,
    p_password TEXT,
    p_webhook_url TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public', 'parties', 'accounts', 'ledger', 'payments', 'extensions'
AS $$
DECLARE
    v_clean_email TEXT := LOWER(TRIM(COALESCE(p_email, '')));
    v_party_id UUID := uuid_generate_v4();
    v_merchant_id UUID := uuid_generate_v4();
    v_acc_id UUID := uuid_generate_v4();
    v_ledger_id UUID := uuid_generate_v4();
    v_suffix VARCHAR(12);
    v_code VARCHAR(32);
BEGIN
    IF LENGTH(TRIM(COALESCE(p_business_name, ''))) < 2 THEN
        RETURN jsonb_build_object('success', FALSE, 'message', 'Business or School name is required');
    END IF;
    IF v_clean_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN
        RETURN jsonb_build_object('success', FALSE, 'message', 'Enter a valid email address');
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
        id, party_id, merchant_code, merchant_category_code, business_name, business_type, kyb_status, onboarding_status
    ) VALUES (
        v_merchant_id, v_party_id, v_code,
        CASE WHEN UPPER(p_business_type) = 'SCHOOL' THEN '8211' ELSE '5999' END,
        TRIM(p_business_name),
        UPPER(COALESCE(NULLIF(TRIM(p_business_type), ''), 'SCHOOL')),
        'PENDING',
        'INCOMPLETE'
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
        TRIM(p_business_name),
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
-- 2. MERCHANT RPC: GENERATE / ROTATE LIVE API KEY (ONLY AFTER KYB VERIFIED)
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.merchant_generate_api_key CASCADE;
CREATE OR REPLACE FUNCTION public.merchant_generate_api_key(
    p_token TEXT,
    p_webhook_url TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public', 'parties', 'payments', 'extensions'
AS $$
DECLARE
    v_claims JSONB;
    v_merchant_id UUID;
    v_kyb VARCHAR(50);
    v_raw_key TEXT;
    v_prefix VARCHAR(16);
    v_wh_secret TEXT;
    v_wh_url TEXT;
BEGIN
    v_claims := payments.verify_portal_token(p_token, 'MERCHANT');
    v_merchant_id := (v_claims->>'merchant_id')::UUID;

    SELECT kyb_status INTO v_kyb FROM parties.merchants WHERE id = v_merchant_id;
    IF v_kyb <> 'VERIFIED' THEN
        RETURN jsonb_build_object('success', FALSE, 'message', 'KYB approval required before generating live API keys (Status: ' || COALESCE(v_kyb, 'UNKNOWN') || ')');
    END IF;

    v_raw_key := 'edupay_live_' || encode(extensions.gen_random_bytes(16), 'hex');
    v_prefix := SUBSTRING(v_raw_key FROM 1 FOR 16);
    v_wh_secret := 'whsec_' || encode(extensions.gen_random_bytes(16), 'hex');

    SELECT COALESCE(NULLIF(TRIM(p_webhook_url), ''), webhook_url, 'https://shrenio.com/webhooks/edupay')
    INTO v_wh_url
    FROM payments.merchant_api_keys
    WHERE merchant_id = v_merchant_id
    ORDER BY created_at DESC
    LIMIT 1;

    v_wh_url := COALESCE(NULLIF(TRIM(p_webhook_url), ''), v_wh_url, 'https://shrenio.com/webhooks/edupay');

    UPDATE payments.merchant_api_keys SET is_active = FALSE WHERE merchant_id = v_merchant_id;

    INSERT INTO payments.merchant_api_keys (merchant_id, key_prefix, key_hash, webhook_url, webhook_secret, is_active)
    VALUES (
        v_merchant_id,
        v_prefix,
        encode(extensions.digest(v_raw_key, 'sha256'), 'hex'),
        v_wh_url,
        v_wh_secret,
        TRUE
    );

    RETURN jsonb_build_object(
        'success', TRUE,
        'api_key', v_raw_key,
        'webhook_secret', v_wh_secret,
        'webhook_url', v_wh_url,
        'message', 'Copy this API Key now — it will not be shown again in full.'
    );
END;
$$;

-- ----------------------------------------------------------------------------
-- 3. UPGRADED HOSTED CHECKOUT CONFIRMATION (EDUPAY WALLET + BKASH + NAGAD + CARD)
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.confirm_aggregator_payment CASCADE;
CREATE OR REPLACE FUNCTION public.confirm_aggregator_payment(
    p_intent_id UUID,
    p_connector VARCHAR DEFAULT 'edupay_wallet',
    p_pin VARCHAR DEFAULT NULL,
    p_idempotency_key VARCHAR DEFAULT NULL,
    p_payer_identifier TEXT DEFAULT NULL,
    p_external_ref VARCHAR DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public', 'payments', 'parties', 'accounts', 'ledger', 'identity', 'extensions'
AS $$
DECLARE
    v_intent payments.payment_intents%ROWTYPE;
    v_merchant_party_id UUID;
    v_merchant_acc_id UUID;
    v_merchant_ledger_id UUID;

    v_payer_party_id UUID;
    v_payer_wallet RECORD;
    v_payer_balance BIGINT;
    v_pin_check JSONB;

    v_escrow_ledger_id UUID := '10000000-0000-0000-0000-000000001010';
    v_platform_party_id UUID := '00000000-0000-0000-0000-000000000001';

    v_ident TEXT := TRIM(COALESCE(p_payer_identifier, ''));
    v_phone VARCHAR(20);
    v_txn_id UUID;
    v_ref VARCHAR(32);
    v_idemp_key VARCHAR(128);
    v_cred RECORD;
    v_payload JSONB;
    v_sig TEXT;
BEGIN
    SELECT * INTO v_intent FROM payments.payment_intents WHERE id = p_intent_id FOR UPDATE;
    IF v_intent.id IS NULL THEN
        RETURN jsonb_build_object('success', FALSE, 'message', 'Payment intent not found');
    END IF;
    IF v_intent.status = 'SUCCEEDED' THEN
        RETURN jsonb_build_object('success', TRUE, 'duplicate_request', TRUE, 'transaction_id', v_intent.transaction_id, 'status', 'SUCCEEDED');
    END IF;
    IF v_intent.status <> 'PENDING' OR v_intent.expires_at < CURRENT_TIMESTAMP THEN
        RETURN jsonb_build_object('success', FALSE, 'message', 'Payment intent expired or invalid');
    END IF;

    SELECT m.party_id, fa.id, la.id
    INTO v_merchant_party_id, v_merchant_acc_id, v_merchant_ledger_id
    FROM parties.merchants m
    JOIN accounts.financial_accounts fa ON fa.party_id = m.party_id
    JOIN ledger.ledger_accounts la ON la.financial_account_id = fa.id
    WHERE m.id = v_intent.merchant_id
    LIMIT 1;

    IF v_merchant_ledger_id IS NULL THEN
        RETURN jsonb_build_object('success', FALSE, 'message', 'Merchant settlement ledger not configured');
    END IF;

    v_idemp_key := COALESCE(NULLIF(TRIM(p_idempotency_key), ''), 'agg-' || v_intent.id);
    v_ref := 'TXN-AGG-' || TO_CHAR(CURRENT_TIMESTAMP, 'YYYYMMDD') || '-' || LPAD(FLOOR(RANDOM() * 1000000)::TEXT, 6, '0');

    IF p_connector = 'edupay_wallet' THEN
        v_phone := REGEXP_REPLACE(v_ident, '[^0-9+]', '', 'g');
        IF v_phone LIKE '01%' THEN v_phone := '+88' || v_phone;
        ELSIF v_phone LIKE '880%' THEN v_phone := '+' || v_phone;
        END IF;

        SELECT party_id INTO v_payer_party_id
        FROM identity.users
        WHERE (primary_phone = v_phone OR LOWER(email) = LOWER(v_ident))
          AND status = 'active'
        LIMIT 1;

        IF v_payer_party_id IS NULL THEN
            RETURN jsonb_build_object('success', FALSE, 'message', 'EduPay wallet account not found for that phone/email');
        END IF;

        v_pin_check := identity.verify_transaction_pin(v_payer_party_id, p_pin);
        IF NOT (v_pin_check->>'ok')::boolean THEN
            RETURN jsonb_build_object('success', FALSE, 'message', v_pin_check->>'error');
        END IF;

        SELECT * INTO v_payer_wallet FROM accounts.resolve_user_wallet(v_payer_party_id);
        SELECT net_posted_minor INTO v_payer_balance FROM ledger.account_balances WHERE ledger_account_id = v_payer_wallet.ledger_id FOR UPDATE;
        IF v_payer_balance < v_intent.amount_minor THEN
            RETURN jsonb_build_object('success', FALSE, 'message', 'Insufficient EduPay wallet balance');
        END IF;

        INSERT INTO payments.financial_transactions (
            public_reference, transaction_type, initiator_party_id, source_account_id, destination_account_id,
            amount_minor, fee_minor, vat_minor, currency, status, channel, idempotency_key, completed_at
        ) VALUES (
            v_ref, 'merchant', v_payer_party_id, v_payer_wallet.wallet_id, v_merchant_acc_id,
            v_intent.amount_minor, 0, 0, v_intent.currency, 'succeeded', 'edupay_wallet', v_idemp_key, CURRENT_TIMESTAMP
        ) RETURNING id INTO v_txn_id;

        CALL ledger.post_transaction_journal(
            v_txn_id, v_idemp_key, 'AGGREGATOR_PAYMENT', v_intent.currency,
            'EduPay Checkout Order ' || v_intent.merchant_order_ref,
            jsonb_build_array(
                jsonb_build_object('account_id', v_payer_wallet.ledger_id, 'direction', 'debit', 'amount_minor', v_intent.amount_minor, 'party_id', v_payer_party_id),
                jsonb_build_object('account_id', v_merchant_ledger_id, 'direction', 'credit', 'amount_minor', v_intent.amount_minor, 'party_id', v_merchant_party_id)
            )
        );

        SELECT net_posted_minor INTO v_payer_balance FROM ledger.account_balances WHERE ledger_account_id = v_payer_wallet.ledger_id;
    ELSE
        -- shortcut: bKash / Nagad / Card external MFS gateway settlement (Debit Escrow Asset -> Credit Merchant Payable) until live MFS API keys are wired
        IF LENGTH(TRIM(COALESCE(p_external_ref, ''))) < 4 THEN
            RETURN jsonb_build_object('success', FALSE, 'message', 'Enter valid ' || UPPER(p_connector) || ' TrxID / Reference');
        END IF;

        INSERT INTO payments.financial_transactions (
            public_reference, transaction_type, initiator_party_id, source_account_id, destination_account_id,
            amount_minor, fee_minor, vat_minor, currency, status, channel, idempotency_key, completed_at
        ) VALUES (
            v_ref, 'merchant', v_platform_party_id, NULL, v_merchant_acc_id,
            v_intent.amount_minor, 0, 0, v_intent.currency, 'succeeded', p_connector, v_idemp_key, CURRENT_TIMESTAMP
        ) RETURNING id INTO v_txn_id;

        CALL ledger.post_transaction_journal(
            v_txn_id, v_idemp_key, 'MFS_GATEWAY_SETTLEMENT', v_intent.currency,
            UPPER(p_connector) || ' (' || TRIM(p_external_ref) || ') Order ' || v_intent.merchant_order_ref,
            jsonb_build_array(
                jsonb_build_object('account_id', v_escrow_ledger_id, 'direction', 'debit', 'amount_minor', v_intent.amount_minor, 'party_id', v_platform_party_id),
                jsonb_build_object('account_id', v_merchant_ledger_id, 'direction', 'credit', 'amount_minor', v_intent.amount_minor, 'party_id', v_merchant_party_id)
            )
        );
    END IF;

    UPDATE payments.payment_intents
    SET status = 'SUCCEEDED', connector = p_connector, transaction_id = v_txn_id, updated_at = CURRENT_TIMESTAMP
    WHERE id = v_intent.id;

    SELECT webhook_url, webhook_secret INTO v_cred
    FROM payments.merchant_api_keys
    WHERE merchant_id = v_intent.merchant_id AND is_active = TRUE
    ORDER BY created_at DESC LIMIT 1;

    IF v_cred.webhook_url IS NOT NULL THEN
        v_payload := jsonb_build_object(
            'event', 'payment.succeeded',
            'intent_id', v_intent.id,
            'order_ref', v_intent.merchant_order_ref,
            'reference', v_ref,
            'amount_minor', v_intent.amount_minor,
            'currency', v_intent.currency,
            'connector', p_connector
        );
        v_sig := encode(extensions.hmac(v_payload::TEXT, v_cred.webhook_secret, 'sha256'), 'hex');
        INSERT INTO payments.webhook_deliveries (
            merchant_id, payment_intent_id, event_type, target_url, payload_jsonb, signature_hmac
        ) VALUES (
            v_intent.merchant_id, v_intent.id, 'payment.succeeded', v_cred.webhook_url, v_payload, v_sig
        );
    END IF;

    RETURN jsonb_build_object(
        'success', TRUE,
        'transaction_id', v_txn_id,
        'reference', v_ref,
        'new_balance_minor', v_payer_balance,
        'webhook_signature', v_sig
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.apply_as_merchant(VARCHAR, VARCHAR, TEXT, TEXT, TEXT) TO authenticated, anon, service_role;
GRANT EXECUTE ON FUNCTION public.merchant_generate_api_key(TEXT, TEXT) TO authenticated, anon, service_role;
GRANT EXECUTE ON FUNCTION public.confirm_aggregator_payment(UUID, VARCHAR, VARCHAR, VARCHAR, TEXT, VARCHAR) TO authenticated, anon, service_role;

COMMIT;

NOTIFY pgrst, 'reload schema';
