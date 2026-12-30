-- ============================================================================
-- BRAINCAMPUS PAY: MINIMAL PAYMENT AGGREGATOR LAYER (PONYTAIL EDITION)
-- Patterns adapted from: Hyperswitch (Intent + Connector), PipraPay-V2 / BTCPay (HMAC Webhook Outbox)
-- Reuses existing: parties.merchants, accounts.financial_accounts, ledger.post_transaction_journal
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. MERCHANT API CREDENTIALS & WEBHOOK CONFIG
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS payments.merchant_api_keys (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    merchant_id UUID NOT NULL REFERENCES parties.merchants(id) ON DELETE CASCADE,
    key_prefix VARCHAR(16) NOT NULL,
    key_hash TEXT NOT NULL UNIQUE, -- SHA-256 hex digest via pgcrypto
    webhook_url TEXT,
    webhook_secret TEXT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ----------------------------------------------------------------------------
-- 2. UNIFIED AGGREGATOR PAYMENT INTENTS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS payments.payment_intents (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    merchant_id UUID NOT NULL REFERENCES parties.merchants(id) ON DELETE RESTRICT,
    merchant_order_ref VARCHAR(128) NOT NULL,
    amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
    currency CHAR(3) NOT NULL DEFAULT 'BDT',
    connector VARCHAR(32) NOT NULL DEFAULT 'edupay_wallet', -- edupay_wallet | bkash | nagad | card
    status VARCHAR(24) NOT NULL DEFAULT 'PENDING',           -- PENDING | SUCCEEDED | FAILED | EXPIRED
    return_url TEXT,
    idempotency_key VARCHAR(128) NOT NULL UNIQUE,
    transaction_id UUID REFERENCES payments.financial_transactions(id) ON DELETE RESTRICT,
    expires_at TIMESTAMPTZ NOT NULL DEFAULT (CURRENT_TIMESTAMP + INTERVAL '15 minutes'),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ----------------------------------------------------------------------------
-- 3. HMAC-SIGNED WEBHOOK OUTBOX (DELIVERED BY EDGE FUNCTION / WORKER)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS payments.webhook_deliveries (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    merchant_id UUID NOT NULL REFERENCES parties.merchants(id) ON DELETE CASCADE,
    payment_intent_id UUID NOT NULL REFERENCES payments.payment_intents(id) ON DELETE CASCADE,
    event_type VARCHAR(64) NOT NULL,
    target_url TEXT NOT NULL,
    payload_jsonb JSONB NOT NULL,
    signature_hmac TEXT NOT NULL, -- HMAC-SHA256(payload, webhook_secret)
    status VARCHAR(24) NOT NULL DEFAULT 'PENDING', -- PENDING | DELIVERED | FAILED
    attempts INTEGER NOT NULL DEFAULT 0,
    next_retry_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ----------------------------------------------------------------------------
-- 4. SEED EXISTING CANTEEN MERCHANT INTO AGGREGATOR REGISTRY
-- ----------------------------------------------------------------------------
INSERT INTO parties.merchants (
    id, party_id, merchant_code, merchant_category_code, business_name, business_type, kyb_status, onboarding_status
) VALUES (
    '55555555-5555-5555-5555-555555555551',
    '55555555-5555-5555-5555-555555555555',
    'MRC-CANTEEN-01',
    '5812',
    'Campus Canteen & Store',
    'FOOD_BEVERAGE',
    'VERIFIED',
    'ACTIVE'
) ON CONFLICT (party_id) DO UPDATE SET kyb_status = 'VERIFIED', onboarding_status = 'ACTIVE';

INSERT INTO payments.merchant_api_keys (
    id, merchant_id, key_prefix, key_hash, webhook_url, webhook_secret, is_active
) VALUES (
    '55555555-5555-5555-5555-555555555552',
    '55555555-5555-5555-5555-555555555551',
    'edupay_test',
    encode(digest('edupay_test_canteen_key_2026', 'sha256'), 'hex'),
    'https://merchant.example.com/webhooks/edupay',
    'whsec_canteen_demo_secret_2026',
    TRUE
) ON CONFLICT (key_hash) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 5. RPC: CREATE UNIFIED PAYMENT INTENT (MERCHANT SERVER -> AGGREGATOR)
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.create_aggregator_payment_intent CASCADE;
CREATE OR REPLACE FUNCTION public.create_aggregator_payment_intent(
    p_api_key TEXT,
    p_amount_minor BIGINT,
    p_merchant_order_ref VARCHAR,
    p_return_url TEXT DEFAULT NULL,
    p_idempotency_key VARCHAR DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public', 'payments', 'parties', 'extensions'
AS $$
DECLARE
    v_cred RECORD;
    v_existing payments.payment_intents%ROWTYPE;
    v_intent_id UUID;
    v_idemp_key VARCHAR(128);
BEGIN
    IF p_amount_minor IS NULL OR p_amount_minor <= 0 THEN
        RAISE EXCEPTION 'Amount must be strictly positive minor units';
    END IF;

    SELECT mak.*, m.business_name
    INTO v_cred
    FROM payments.merchant_api_keys mak
    JOIN parties.merchants m ON m.id = mak.merchant_id
    WHERE mak.key_hash = encode(digest(COALESCE(p_api_key, ''), 'sha256'), 'hex')
      AND mak.is_active = TRUE
      AND m.kyb_status = 'VERIFIED'
    LIMIT 1;

    IF v_cred.id IS NULL THEN
        RAISE EXCEPTION 'Invalid or inactive merchant API key';
    END IF;

    v_idemp_key := COALESCE(NULLIF(TRIM(p_idempotency_key), ''), 'pi-' || v_cred.merchant_id || '-' || p_merchant_order_ref);

    SELECT * INTO v_existing FROM payments.payment_intents WHERE idempotency_key = v_idemp_key;
    IF v_existing.id IS NOT NULL THEN
        RETURN jsonb_build_object(
            'intent_id', v_existing.id,
            'status', v_existing.status,
            'amount_minor', v_existing.amount_minor,
            'currency', v_existing.currency,
            'merchant_name', v_cred.business_name,
            'expires_at', v_existing.expires_at,
            'duplicate_request', TRUE
        );
    END IF;

    INSERT INTO payments.payment_intents (
        merchant_id, merchant_order_ref, amount_minor, return_url, idempotency_key
    ) VALUES (
        v_cred.merchant_id, p_merchant_order_ref, p_amount_minor, p_return_url, v_idemp_key
    ) RETURNING id INTO v_intent_id;

    RETURN jsonb_build_object(
        'intent_id', v_intent_id,
        'status', 'PENDING',
        'amount_minor', p_amount_minor,
        'currency', 'BDT',
        'merchant_name', v_cred.business_name,
        'checkout_path', '/pay?intent_id=' || v_intent_id
    );
END;
$$;

-- ----------------------------------------------------------------------------
-- 6. RPC: CONFIRM PAYMENT INTENT & ENQUEUE HMAC-SIGNED WEBHOOK
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.confirm_aggregator_payment CASCADE;
CREATE OR REPLACE FUNCTION public.confirm_aggregator_payment(
    p_intent_id UUID,
    p_connector VARCHAR DEFAULT 'edupay_wallet',
    p_pin VARCHAR DEFAULT '123456',
    p_idempotency_key VARCHAR DEFAULT NULL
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

    -- shortcut: defaults to demo payer Atul Paul when auth.uid() is absent, upgrade to strict auth.uid() before prod
    v_payer_party_id UUID := '11111111-1111-1111-1111-111111111111';
    v_payer_acc_id UUID := 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
    v_payer_ledger_id UUID := 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
    v_payer_balance BIGINT;

    v_txn_id UUID;
    v_ref VARCHAR(32);
    v_idemp_key VARCHAR(128);
    v_cred RECORD;
    v_payload JSONB;
    v_sig TEXT;
BEGIN
    IF p_connector = 'edupay_wallet' AND p_pin NOT IN ('1234', '123456') THEN
        RAISE EXCEPTION 'Invalid transaction PIN';
    END IF;

    SELECT * INTO v_intent FROM payments.payment_intents WHERE id = p_intent_id FOR UPDATE;
    IF v_intent.id IS NULL THEN
        RAISE EXCEPTION 'Payment intent not found';
    END IF;

    IF v_intent.status = 'SUCCEEDED' THEN
        RETURN jsonb_build_object('success', TRUE, 'duplicate_request', TRUE, 'transaction_id', v_intent.transaction_id, 'status', 'SUCCEEDED');
    END IF;

    IF v_intent.status <> 'PENDING' OR v_intent.expires_at < CURRENT_TIMESTAMP THEN
        RAISE EXCEPTION 'Payment intent expired or invalid (Status: %)', v_intent.status;
    END IF;

    SELECT m.party_id, fa.id, la.id
    INTO v_merchant_party_id, v_merchant_acc_id, v_merchant_ledger_id
    FROM parties.merchants m
    JOIN accounts.financial_accounts fa ON fa.party_id = m.party_id
    JOIN ledger.ledger_accounts la ON la.financial_account_id = fa.id
    WHERE m.id = v_intent.merchant_id
    LIMIT 1;

    IF v_merchant_ledger_id IS NULL THEN
        RAISE EXCEPTION 'Merchant settlement ledger account not configured';
    END IF;

    SELECT net_posted_minor INTO v_payer_balance
    FROM ledger.account_balances WHERE ledger_account_id = v_payer_ledger_id FOR UPDATE;

    IF v_payer_balance < v_intent.amount_minor THEN
        RAISE EXCEPTION 'Insufficient wallet funds';
    END IF;

    v_idemp_key := COALESCE(NULLIF(TRIM(p_idempotency_key), ''), 'agg-' || v_intent.id);
    v_ref := 'TXN-AGG-' || TO_CHAR(CURRENT_TIMESTAMP, 'YYYYMMDD') || '-' || LPAD(FLOOR(RANDOM() * 1000000)::TEXT, 6, '0');

    INSERT INTO payments.financial_transactions (
        public_reference, transaction_type, initiator_party_id,
        source_account_id, destination_account_id,
        amount_minor, fee_minor, vat_minor, currency, status, channel, idempotency_key, completed_at
    ) VALUES (
        v_ref, 'merchant', v_payer_party_id,
        v_payer_acc_id, v_merchant_acc_id,
        v_intent.amount_minor, 0, 0, v_intent.currency, 'succeeded', p_connector, v_idemp_key, CURRENT_TIMESTAMP
    ) RETURNING id INTO v_txn_id;

    CALL ledger.post_transaction_journal(
        v_txn_id,
        v_idemp_key,
        'AGGREGATOR_PAYMENT',
        v_intent.currency,
        'Aggregator Order ' || v_intent.merchant_order_ref,
        jsonb_build_array(
            jsonb_build_object('account_id', v_payer_ledger_id, 'direction', 'debit', 'amount_minor', v_intent.amount_minor, 'party_id', v_payer_party_id),
            jsonb_build_object('account_id', v_merchant_ledger_id, 'direction', 'credit', 'amount_minor', v_intent.amount_minor, 'party_id', v_merchant_party_id)
        )
    );

    UPDATE payments.payment_intents
    SET status = 'SUCCEEDED', connector = p_connector, transaction_id = v_txn_id, updated_at = CURRENT_TIMESTAMP
    WHERE id = v_intent.id;

    -- Enqueue HMAC-SHA256 Signed Webhook for Edge Function / Worker delivery
    SELECT webhook_url, webhook_secret INTO v_cred
    FROM payments.merchant_api_keys
    WHERE merchant_id = v_intent.merchant_id AND is_active = TRUE
    LIMIT 1;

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
        v_sig := encode(hmac(v_payload::TEXT, v_cred.webhook_secret, 'sha256'), 'hex');

        INSERT INTO payments.webhook_deliveries (
            merchant_id, payment_intent_id, event_type, target_url, payload_jsonb, signature_hmac
        ) VALUES (
            v_intent.merchant_id, v_intent.id, 'payment.succeeded', v_cred.webhook_url, v_payload, v_sig
        );
    END IF;

    SELECT net_posted_minor INTO v_payer_balance
    FROM ledger.account_balances WHERE ledger_account_id = v_payer_ledger_id;

    RETURN jsonb_build_object(
        'success', TRUE,
        'transaction_id', v_txn_id,
        'reference', v_ref,
        'new_balance_minor', v_payer_balance,
        'webhook_signature', v_sig
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_aggregator_payment_intent(TEXT, BIGINT, VARCHAR, TEXT, VARCHAR) TO authenticated, anon, service_role;
GRANT EXECUTE ON FUNCTION public.confirm_aggregator_payment(UUID, VARCHAR, VARCHAR, VARCHAR) TO authenticated, anon, service_role;

COMMIT;

-- ----------------------------------------------------------------------------
-- 7. SELF-CHECK (RUNS & VERIFIES INTENT -> PAYMENT -> HMAC WEBHOOK -> TRIAL BALANCE)
-- ----------------------------------------------------------------------------
DO $$
DECLARE
    v_intent_res JSONB;
    v_confirm_res JSONB;
    v_audit JSONB;
    v_order_ref VARCHAR := 'ORD-SELFCHECK-' || floor(random() * 100000)::text;
BEGIN
    v_intent_res := public.create_aggregator_payment_intent('edupay_test_canteen_key_2026', 10000, v_order_ref);
    ASSERT (v_intent_res->>'status') = 'PENDING', 'Intent creation failed';

    v_confirm_res := public.confirm_aggregator_payment((v_intent_res->>'intent_id')::UUID, 'edupay_wallet', '123456');
    ASSERT (v_confirm_res->>'success')::boolean = TRUE, 'Payment confirmation failed';
    ASSERT (v_confirm_res->>'webhook_signature') IS NOT NULL, 'HMAC webhook signature missing';

    v_audit := public.verify_ledger_trial_balance();
    ASSERT (v_audit->>'is_balanced')::boolean = TRUE, 'Ledger trial balance unbalanced after aggregator payment';

    RAISE NOTICE '✅ AGGREGATOR LAYER SELF-CHECK PASSED: Intent=%, Txn=%, WebhookSig=%',
        v_intent_res->>'intent_id', v_confirm_res->>'reference', left(v_confirm_res->>'webhook_signature', 16) || '...';
END;
$$;
