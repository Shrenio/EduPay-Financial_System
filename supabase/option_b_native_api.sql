-- ============================================================================
-- EDUPAY OPTION B: NATIVE MULTI-MERCHANT AGGREGATOR API
-- Adds fail_url/cancel_url redirects and server-to-server verify_aggregator_payment
-- ============================================================================

BEGIN;

ALTER TABLE payments.payment_intents
    ADD COLUMN IF NOT EXISTS fail_url TEXT,
    ADD COLUMN IF NOT EXISTS cancel_url TEXT;

-- ----------------------------------------------------------------------------
-- 1. UPDATE create_aggregator_payment_intent TO ACCEPT fail_url & cancel_url
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.create_aggregator_payment_intent CASCADE;
CREATE OR REPLACE FUNCTION public.create_aggregator_payment_intent(
    p_api_key TEXT,
    p_amount_minor BIGINT,
    p_merchant_order_ref VARCHAR,
    p_return_url TEXT DEFAULT NULL,
    p_idempotency_key VARCHAR DEFAULT NULL,
    p_fail_url TEXT DEFAULT NULL,
    p_cancel_url TEXT DEFAULT NULL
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

    v_idemp_key := COALESCE(
        NULLIF(TRIM(p_idempotency_key), ''),
        'pi-' || v_cred.merchant_id || '-' || p_merchant_order_ref
    );

    SELECT * INTO v_existing FROM payments.payment_intents WHERE idempotency_key = v_idemp_key;
    IF v_existing.id IS NOT NULL THEN
        RETURN jsonb_build_object(
            'intent_id', v_existing.id,
            'status', v_existing.status,
            'amount_minor', v_existing.amount_minor,
            'currency', v_existing.currency,
            'merchant_name', v_cred.business_name,
            'checkout_path', '/pay?intent_id=' || v_existing.id,
            'expires_at', v_existing.expires_at,
            'duplicate_request', TRUE
        );
    END IF;

    INSERT INTO payments.payment_intents (
        merchant_id, merchant_order_ref, amount_minor, return_url, fail_url, cancel_url, idempotency_key
    ) VALUES (
        v_cred.merchant_id, p_merchant_order_ref, p_amount_minor, p_return_url, p_fail_url, p_cancel_url, v_idemp_key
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
-- 2. UPDATE get_checkout_intent TO RETURN REDIRECT URLS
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
        'return_url', pi.return_url,
        'fail_url', pi.fail_url,
        'cancel_url', pi.cancel_url,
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

-- ----------------------------------------------------------------------------
-- 3. SERVER-TO-SERVER PAYMENT VERIFICATION (ANTI-SPOOFING)
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.verify_aggregator_payment CASCADE;
CREATE OR REPLACE FUNCTION public.verify_aggregator_payment(
    p_api_key TEXT,
    p_intent_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public', 'payments', 'parties', 'ledger', 'extensions'
AS $$
DECLARE
    v_cred RECORD;
    v_intent payments.payment_intents%ROWTYPE;
    v_txn_ref VARCHAR;
BEGIN
    SELECT mak.*, m.business_name
    INTO v_cred
    FROM payments.merchant_api_keys mak
    JOIN parties.merchants m ON m.id = mak.merchant_id
    WHERE mak.key_hash = encode(digest(COALESCE(p_api_key, ''), 'sha256'), 'hex')
      AND mak.is_active = TRUE
      AND m.kyb_status = 'VERIFIED'
    LIMIT 1;

    IF v_cred.id IS NULL THEN
        RETURN jsonb_build_object('success', FALSE, 'message', 'Invalid or inactive merchant API key');
    END IF;

    SELECT * INTO v_intent
    FROM payments.payment_intents
    WHERE id = p_intent_id
      AND merchant_id = v_cred.merchant_id
    LIMIT 1;

    IF v_intent.id IS NULL THEN
        RETURN jsonb_build_object('success', FALSE, 'message', 'Payment intent not found for this merchant');
    END IF;

    IF v_intent.transaction_id IS NOT NULL THEN
        SELECT public_reference INTO v_txn_ref FROM payments.financial_transactions WHERE id = v_intent.transaction_id;
    END IF;

    RETURN jsonb_build_object(
        'success', TRUE,
        'intent_id', v_intent.id,
        'merchant_name', v_cred.business_name,
        'merchant_order_ref', v_intent.merchant_order_ref,
        'status', v_intent.status,
        'amount_minor', v_intent.amount_minor,
        'currency', v_intent.currency,
        'connector', v_intent.connector,
        'transaction_id', v_intent.transaction_id,
        'reference', v_txn_ref,
        'updated_at', v_intent.updated_at
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_aggregator_payment_intent(TEXT, BIGINT, VARCHAR, TEXT, VARCHAR, TEXT, TEXT) TO authenticated, anon, service_role;
GRANT EXECUTE ON FUNCTION public.get_checkout_intent(UUID) TO authenticated, anon, service_role;
GRANT EXECUTE ON FUNCTION public.verify_aggregator_payment(TEXT, UUID) TO authenticated, anon, service_role;

COMMIT;

NOTIFY pgrst, 'reload schema';

-- Self-check
DO $$
DECLARE
    v_intent JSONB;
    v_verify JSONB;
BEGIN
    v_intent := public.create_aggregator_payment_intent(
        'edupay_test_canteen_key_2026',
        15000,
        'ORD-OPTB-CHECK-' || floor(random() * 10000)::text,
        'https://student.shrenio.com/api/payments/edupay/callback?status=success',
        NULL,
        'https://student.shrenio.com/api/payments/edupay/callback?status=fail',
        'https://student.shrenio.com/api/payments/edupay/callback?status=cancel'
    );
    ASSERT (v_intent->>'intent_id') IS NOT NULL, 'Intent creation failed';
    v_verify := public.verify_aggregator_payment('edupay_test_canteen_key_2026', (v_intent->>'intent_id')::uuid);
    ASSERT (v_verify->>'success')::boolean = TRUE, 'Verify failed';
    ASSERT v_verify->>'status' = 'PENDING', 'Expected PENDING status';
    RAISE NOTICE '✅ OPTION B NATIVE API VERIFIED: %', v_verify;
END;
$$;
