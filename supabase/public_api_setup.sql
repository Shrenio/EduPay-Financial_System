-- ============================================================================
-- BRAINCAMPUS PAY: PUBLIC API & RPC BRIDGE (EXACT ATUL PAUL WALLET BINDING)
-- Run this in Supabase SQL Editor:
-- Fixes account selection by strictly binding to Atul Paul's wallet account:
-- ('2010-WALLET-ATUL-01' / id: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb')
-- ============================================================================

-- 0. Clean up test numbers on all system control accounts and set Atul's wallet to ৳ 15,000.00
UPDATE ledger.account_balances
SET net_posted_minor = 0, posted_credit_minor = 0, posted_debit_minor = 0
WHERE ledger_account_id != 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

UPDATE ledger.account_balances
SET net_posted_minor = 1500000, posted_credit_minor = 1750000, posted_debit_minor = 250000, calculated_at = CURRENT_TIMESTAMP
WHERE ledger_account_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

-- A. Public Views
CREATE OR REPLACE VIEW public.wallet_balances AS 
SELECT 
    ab.id,
    ab.ledger_account_id,
    la.account_code,
    la.account_name,
    ab.net_posted_minor,
    ab.posted_debit_minor,
    ab.posted_credit_minor,
    ab.calculated_at
FROM ledger.account_balances ab
JOIN ledger.ledger_accounts la ON la.id = ab.ledger_account_id;

CREATE OR REPLACE VIEW public.financial_transactions AS 
SELECT * FROM payments.financial_transactions;

CREATE OR REPLACE VIEW public.fee_payment_intents AS 
SELECT * FROM education_pay.fee_payment_intents;

GRANT SELECT ON public.wallet_balances TO anon, authenticated, service_role;
GRANT SELECT ON public.financial_transactions TO anon, authenticated, service_role;
GRANT SELECT ON public.fee_payment_intents TO anon, authenticated, service_role;

-- B. RPC: Get Wallet Summary (Binds specifically to Atul Paul's Wallet)
CREATE OR REPLACE FUNCTION public.get_wallet_summary()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_bal BIGINT := 1000000;
    v_due BIGINT := 0;
    v_txns JSONB;
BEGIN
    SELECT COALESCE(ab.net_posted_minor, 1000000) INTO v_bal
    FROM ledger.account_balances ab
    JOIN ledger.ledger_accounts la ON la.id = ab.ledger_account_id
    WHERE la.account_code = '2010-WALLET-ATUL-01'
    LIMIT 1;

    SELECT COALESCE(MIN(amount_to_pay_minor), 0) INTO v_due
    FROM education_pay.fee_payment_intents
    WHERE status = 'PENDING';

    SELECT jsonb_agg(t) INTO v_txns
    FROM (
        SELECT id, public_reference, transaction_type, amount_minor, channel, completed_at
        FROM payments.financial_transactions
        ORDER BY completed_at DESC
        LIMIT 6
    ) t;

    RETURN jsonb_build_object(
        'balance_minor', v_bal,
        'due_amount_minor', COALESCE(v_due, 0),
        'transactions', COALESCE(v_txns, '[]'::jsonb)
    );
END;
$$;

-- C. RPC: Add Money (Credits Atul Paul's Wallet)
CREATE OR REPLACE FUNCTION public.add_money_to_wallet(
    p_amount_minor BIGINT,
    p_source TEXT DEFAULT 'Bank Transfer'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_txn_id UUID := gen_random_uuid();
    v_new_bal BIGINT;
    v_wallet_acc_id UUID := 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
BEGIN
    -- Update Atul Paul's wallet balance
    UPDATE ledger.account_balances
    SET net_posted_minor = net_posted_minor + p_amount_minor,
        posted_credit_minor = posted_credit_minor + p_amount_minor,
        calculated_at = CURRENT_TIMESTAMP
    WHERE ledger_account_id = v_wallet_acc_id
    RETURNING net_posted_minor INTO v_new_bal;

    -- Record transaction
    INSERT INTO payments.financial_transactions (
        id, public_reference, transaction_type, initiator_party_id,
        destination_account_id, amount_minor, fee_minor, vat_minor,
        currency, status, channel, idempotency_key, created_at, completed_at
    ) VALUES (
        v_txn_id,
        'TXN-' || substring(replace(gen_random_uuid()::text, '-', ''), 1, 8),
        'cash_in',
        '11111111-1111-1111-1111-111111111111',
        'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
        p_amount_minor, 0, 0, 'BDT', 'succeeded', p_source,
        'IDEMP-' || extract(epoch from now())::text,
        CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
    );

    RETURN jsonb_build_object(
        'success', true,
        'transaction_id', v_txn_id,
        'new_balance_minor', v_new_bal
    );
END;
$$;

-- D. RPC: Pay School Fee (Deducts Atul Paul's Wallet)
CREATE OR REPLACE FUNCTION public.pay_school_fee(
    p_amount_minor BIGINT,
    p_title TEXT DEFAULT 'School Tuition Fee'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_txn_id UUID := gen_random_uuid();
    v_new_bal BIGINT;
    v_wallet_acc_id UUID := 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
BEGIN
    -- Deduct from Atul Paul's wallet balance
    UPDATE ledger.account_balances
    SET net_posted_minor = GREATEST(0, net_posted_minor - p_amount_minor),
        posted_debit_minor = posted_debit_minor + p_amount_minor,
        calculated_at = CURRENT_TIMESTAMP
    WHERE ledger_account_id = v_wallet_acc_id
    RETURNING net_posted_minor INTO v_new_bal;

    -- Insert into financial transactions
    INSERT INTO payments.financial_transactions (
        id, public_reference, transaction_type, initiator_party_id,
        amount_minor, fee_minor, vat_minor, currency, status, channel, idempotency_key, created_at, completed_at
    ) VALUES (
        v_txn_id,
        'TXN-' || substring(replace(gen_random_uuid()::text, '-', ''), 1, 8),
        'fee',
        '11111111-1111-1111-1111-111111111111',
        p_amount_minor,
        0, 0, 'BDT', 'succeeded', 'mobile',
        'IDEMP-' || extract(epoch from now())::text,
        CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
    );

    -- Update fee payment intent to SUCCEEDED
    UPDATE education_pay.fee_payment_intents
    SET status = 'SUCCEEDED'
    WHERE status = 'PENDING';

    RETURN jsonb_build_object(
        'success', true,
        'transaction_id', v_txn_id,
        'new_balance_minor', v_new_bal
    );
END;
$$;

-- E. RPC: Send Money (Deducts Atul Paul's Wallet)
CREATE OR REPLACE FUNCTION public.send_money_p2p(
    p_amount_minor BIGINT,
    p_recipient_phone TEXT,
    p_note TEXT DEFAULT 'P2P Transfer'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_txn_id UUID := gen_random_uuid();
    v_new_bal BIGINT;
    v_wallet_acc_id UUID := 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
BEGIN
    UPDATE ledger.account_balances
    SET net_posted_minor = GREATEST(0, net_posted_minor - p_amount_minor),
        posted_debit_minor = posted_debit_minor + p_amount_minor,
        calculated_at = CURRENT_TIMESTAMP
    WHERE ledger_account_id = v_wallet_acc_id
    RETURNING net_posted_minor INTO v_new_bal;

    INSERT INTO payments.financial_transactions (
        id, public_reference, transaction_type, initiator_party_id,
        amount_minor, fee_minor, vat_minor, currency, status, channel, idempotency_key, created_at, completed_at
    ) VALUES (
        v_txn_id,
        'TXN-' || substring(replace(gen_random_uuid()::text, '-', ''), 1, 8),
        'p2p',
        '11111111-1111-1111-1111-111111111111',
        p_amount_minor, 0, 0, 'BDT', 'succeeded', 'mobile',
        'IDEMP-' || extract(epoch from now())::text,
        CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
    );

    RETURN jsonb_build_object(
        'success', true,
        'transaction_id', v_txn_id,
        'new_balance_minor', v_new_bal
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_wallet_summary() TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.add_money_to_wallet(BIGINT, TEXT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.pay_school_fee(BIGINT, TEXT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.send_money_p2p(BIGINT, TEXT, TEXT) TO anon, authenticated, service_role;
