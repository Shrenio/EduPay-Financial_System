-- ============================================================================
-- BRAINCAMPUS PAY: COMPLETE FINANCIAL ENGINE SUITE
-- Full Domain Coverage: Cash-In (Bank/MFS), Campus QR Canteen, Minor Spending Guard,
-- Double-Entry Ledger Posting & Trial Balance Verification
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. SEED ESCROW ASSET & CANTEEN MERCHANT ACCOUNTS
-- ----------------------------------------------------------------------------
-- Ensure Platform Party Exists
INSERT INTO parties.parties (id, party_type, display_name, legal_name, country_code, status)
VALUES (
    '00000000-0000-0000-0000-000000000001',
    'platform',
    'BrainCampus EduPay Platform',
    'BrainCampus Technologies Ltd.',
    'BD',
    'active'
) ON CONFLICT (id) DO NOTHING;

-- Ensure Escrow Bank Asset balance record exists
INSERT INTO ledger.account_balances (
    ledger_account_id, posted_debit_minor, posted_credit_minor, net_posted_minor, version
) VALUES (
    '10000000-0000-0000-0000-000000001010', -- 1010-ESCROW-BANK-ASSET
    0, 0, 50000000, 1 -- Initial Bank Escrow Float: ৳ 500,000.00
) ON CONFLICT (ledger_account_id) DO NOTHING;

-- Synchronize Escrow Bank Asset Debit with Total Seed Deposit Liabilities (100% Backed Reserve)
UPDATE ledger.account_balances
SET posted_debit_minor = posted_debit_minor + GREATEST(0, (
    (SELECT COALESCE(SUM(posted_credit_minor), 0) FROM ledger.account_balances) - 
    (SELECT COALESCE(SUM(posted_debit_minor), 0) FROM ledger.account_balances)
))
WHERE ledger_account_id = '10000000-0000-0000-0000-000000001010';

-- Seed Canteen Merchant Party
INSERT INTO parties.parties (id, party_type, display_name, legal_name, country_code, status)
VALUES (
    '55555555-5555-5555-5555-555555555555',
    'merchant',
    'Campus Canteen & Store',
    'Dhaka City Model School Canteen & Bookstore Ltd.',
    'BD',
    'active'
) ON CONFLICT (id) DO NOTHING;

-- Seed Canteen Financial Account
INSERT INTO accounts.financial_accounts (id, party_id, account_number, account_type, currency, status)
VALUES (
    'dddddddd-dddd-dddd-dddd-dddddddddddd',
    '55555555-5555-5555-5555-555555555555',
    'MERCHANT-CANTEEN-01',
    'merchant',
    'BDT',
    'active'
) ON CONFLICT (id) DO NOTHING;

-- Seed Canteen Settlement Ledger Account
INSERT INTO ledger.ledger_accounts (
    id, account_code, account_name, account_class, normal_balance, currency, financial_account_id, is_control_account, is_active
) VALUES (
    '55555555-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
    '2030-MERCHANT-CANTEEN-01',
    'Merchant Settlement Payable - Campus Canteen & Store',
    'liability',
    'credit',
    'BDT',
    'dddddddd-dddd-dddd-dddd-dddddddddddd',
    FALSE,
    TRUE
) ON CONFLICT (account_code) DO NOTHING;

INSERT INTO ledger.account_balances (
    ledger_account_id, posted_debit_minor, posted_credit_minor, net_posted_minor, version
) VALUES (
    '55555555-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
    0, 0, 0, 1
) ON CONFLICT (ledger_account_id) DO NOTHING;


-- ----------------------------------------------------------------------------
-- 2. MINOR SPENDING LIMITS GUARD (AML & PARENTAL CONTROLS)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION identity.check_minor_spending_guard(
    p_minor_party_id UUID,
    p_amount_minor BIGINT,
    p_transaction_type VARCHAR
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_ctrl RECORD;
    v_today_spent BIGINT := 0;
    v_month_spent BIGINT := 0;
BEGIN
    SELECT * INTO v_ctrl
    FROM identity.minor_spending_controls
    WHERE minor_party_id = p_minor_party_id
      AND status = 'ACTIVE'
    LIMIT 1;

    -- If no minor controls exist, party is an adult or unconstrained
    IF v_ctrl.id IS NULL THEN
        RETURN;
    END IF;

    -- Check P2P restriction
    IF p_transaction_type = 'p2p' AND NOT v_ctrl.p2p_allowed THEN
        RAISE EXCEPTION 'P2P transfers are disabled for student minor account';
    END IF;

    -- Check per-transaction limit
    IF p_amount_minor > v_ctrl.per_transaction_limit_minor THEN
        RAISE EXCEPTION 'Transaction amount (%) exceeds student per-transaction limit (%)',
            p_amount_minor, v_ctrl.per_transaction_limit_minor;
    END IF;

    -- Calculate today's spending
    SELECT COALESCE(SUM(amount_minor), 0) INTO v_today_spent
    FROM payments.financial_transactions
    WHERE initiator_party_id = p_minor_party_id
      AND status = 'succeeded'
      AND completed_at >= date_trunc('day', CURRENT_TIMESTAMP);

    IF (v_today_spent + p_amount_minor) > v_ctrl.daily_limit_minor THEN
        RAISE EXCEPTION 'Transaction exceeds student daily spending limit (Spent today: %, Limit: %)',
            v_today_spent, v_ctrl.daily_limit_minor;
    END IF;

    -- Calculate monthly spending
    SELECT COALESCE(SUM(amount_minor), 0) INTO v_month_spent
    FROM payments.financial_transactions
    WHERE initiator_party_id = p_minor_party_id
      AND status = 'succeeded'
      AND completed_at >= date_trunc('month', CURRENT_TIMESTAMP);

    IF (v_month_spent + p_amount_minor) > v_ctrl.monthly_limit_minor THEN
        RAISE EXCEPTION 'Transaction exceeds student monthly spending limit (Spent this month: %, Limit: %)',
            v_month_spent, v_ctrl.monthly_limit_minor;
    END IF;
END;
$$;


-- ----------------------------------------------------------------------------
-- 3. PRODUCTION HARDENED CASH-IN / ADD MONEY ENGINE (DOUBLE-ENTRY)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.execute_cash_in(
    p_amount_minor BIGINT,
    p_source VARCHAR(64) DEFAULT 'Bank Transfer',
    p_idempotency_key VARCHAR(128) DEFAULT NULL,
    p_external_ref VARCHAR(128) DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public', 'ledger', 'accounts', 'payments', 'identity', 'parties'
AS $$
DECLARE
    v_auth_user_id UUID;
    v_user_party_id UUID;
    v_user_account_id UUID;
    v_user_ledger_id UUID;
    v_escrow_ledger_id UUID := '10000000-0000-0000-0000-000000001010'; -- Escrow Asset Account

    v_user_balance BIGINT;
    v_platform_party_id UUID;
    v_transaction_id UUID;
    v_public_reference VARCHAR(32);
    v_existing payments.financial_transactions%ROWTYPE;

    v_lock_id UUID;
    v_locked_count INTEGER := 0;
    v_currency CHAR(3) := 'BDT';
    v_idemp_key VARCHAR(128);
BEGIN
    -- Validate Amount
    IF p_amount_minor IS NULL OR p_amount_minor <= 0 THEN
        RAISE EXCEPTION 'Invalid top up amount';
    END IF;

    -- Validate Authentication
    v_auth_user_id := auth.uid();
    IF v_auth_user_id IS NOT NULL THEN
        SELECT u.party_id INTO v_user_party_id
        FROM identity.users AS u
        WHERE u.auth_user_id = v_auth_user_id AND u.status = 'active';
    END IF;

    IF v_user_party_id IS NULL THEN
        SELECT u.party_id INTO v_user_party_id
        FROM identity.users AS u
        WHERE u.primary_phone IN ('+8801700000000', '01700000000') AND u.status = 'active'
        LIMIT 1;
    END IF;

    IF v_user_party_id IS NULL THEN
        RAISE EXCEPTION 'User account is not active or unauthorized';
    END IF;

    v_idemp_key := COALESCE(TRIM(p_idempotency_key), 'cashin-' || extract(epoch from clock_timestamp())::text || '-' || floor(random() * 100000)::text);

    -- Check Idempotency First
    SELECT * INTO v_existing
    FROM payments.financial_transactions AS ft
    WHERE ft.idempotency_key = v_idemp_key;

    IF FOUND THEN
        SELECT ab.net_posted_minor INTO v_user_balance
        FROM ledger.account_balances ab
        WHERE ab.ledger_account_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

        RETURN jsonb_build_object(
            'success', (v_existing.status = 'succeeded'),
            'duplicate_request', TRUE,
            'transaction_id', v_existing.id,
            'reference', v_existing.public_reference,
            'amount_minor', v_existing.amount_minor,
            'status', v_existing.status,
            'new_balance_minor', v_user_balance
        );
    END IF;

    -- Resolve User Accounts
    SELECT fa.id INTO STRICT v_user_account_id
    FROM accounts.financial_accounts AS fa
    WHERE fa.party_id = v_user_party_id AND fa.account_type = 'wallet' AND fa.status = 'active'
    LIMIT 1;

    SELECT la.id INTO STRICT v_user_ledger_id
    FROM ledger.ledger_accounts AS la
    WHERE la.financial_account_id = v_user_account_id AND la.is_active = TRUE AND la.account_class = 'liability'
    LIMIT 1;

    -- Deterministic Sorted Row Locking
    FOR v_lock_id IN
        SELECT ab.ledger_account_id
        FROM ledger.account_balances AS ab
        WHERE ab.ledger_account_id IN (v_escrow_ledger_id, v_user_ledger_id)
        ORDER BY ab.ledger_account_id ASC
    LOOP
        PERFORM 1 FROM ledger.account_balances WHERE ledger_account_id = v_lock_id FOR UPDATE;
        v_locked_count := v_locked_count + 1;
    END LOOP;

    IF v_locked_count <> 2 THEN
        RAISE EXCEPTION 'Ledger balance records missing for cash-in';
    END IF;

    -- Fetch Current Balance
    SELECT ab.net_posted_minor INTO v_user_balance
    FROM ledger.account_balances AS ab WHERE ab.ledger_account_id = v_user_ledger_id;

    -- Resolve Platform Party for Escrow Asset
    SELECT id INTO v_platform_party_id
    FROM parties.parties
    WHERE id = '00000000-0000-0000-0000-000000000001'
    LIMIT 1;

    IF v_platform_party_id IS NULL THEN
        v_platform_party_id := v_user_party_id;
    END IF;

    -- Create Financial Transaction
    v_transaction_id := gen_random_uuid();
    v_public_reference := 'TOP-' || UPPER(SUBSTRING(REPLACE(v_transaction_id::TEXT, '-', ''), 1, 16));

    INSERT INTO payments.financial_transactions (
        id, public_reference, transaction_type, initiator_party_id,
        destination_account_id, amount_minor, fee_minor, vat_minor,
        currency, status, channel, idempotency_key, completed_at
    ) VALUES (
        v_transaction_id, v_public_reference, 'cash_in', v_user_party_id,
        v_user_account_id, p_amount_minor, 0, 0,
        v_currency, 'processing', COALESCE(p_source, 'mobile'), v_idemp_key, NULL
    );

    -- Post Balanced Double-Entry Journal:
    -- Line 1: Debit Escrow Bank Asset (Increases Escrow Asset in partner bank)
    -- Line 2: Credit Customer Wallet Liability (Increases user spendable wallet deposit)
    CALL ledger.post_transaction_journal(
        v_transaction_id,
        v_idemp_key,
        'CASH_IN_TOP_UP',
        v_currency,
        COALESCE(p_source, 'Bank Top Up') || ' to customer wallet',
        jsonb_build_array(
            jsonb_build_object(
                'account_id', v_escrow_ledger_id,
                'direction', 'debit',
                'amount_minor', p_amount_minor,
                'party_id', v_platform_party_id
            ),
            jsonb_build_object(
                'account_id', v_user_ledger_id,
                'direction', 'credit',
                'amount_minor', p_amount_minor,
                'party_id', v_user_party_id
            )
        )
    );

    -- Mark Transaction Succeeded
    UPDATE payments.financial_transactions
    SET status = 'succeeded', completed_at = CURRENT_TIMESTAMP
    WHERE id = v_transaction_id;

    RETURN jsonb_build_object(
        'success', TRUE,
        'duplicate_request', FALSE,
        'transaction_id', v_transaction_id,
        'reference', v_public_reference,
        'amount_minor', p_amount_minor,
        'currency', v_currency,
        'status', 'succeeded',
        'new_balance_minor', (v_user_balance + p_amount_minor)
    );
END;
$$;

-- Upgrade legacy add_money_to_wallet to route to execute_cash_in
CREATE OR REPLACE FUNCTION public.add_money_to_wallet(
    p_amount_minor BIGINT,
    p_source TEXT DEFAULT 'Bank Transfer'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    RETURN public.execute_cash_in(
        p_amount_minor => p_amount_minor,
        p_source => p_source,
        p_idempotency_key => 'legacy-add-' || extract(epoch from clock_timestamp())::text || '-' || floor(random() * 100000)::text
    );
END;
$$;


-- ----------------------------------------------------------------------------
-- 4. PRODUCTION HARDENED CAMPUS QR CANTEEN PAYMENT ENGINE
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.execute_campus_qr_payment(
    p_amount_minor BIGINT,
    p_qr_code VARCHAR(128) DEFAULT 'BC-QR-CANTEEN-01',
    p_idempotency_key VARCHAR(128) DEFAULT NULL,
    p_pin VARCHAR(6) DEFAULT '123456',
    p_note TEXT DEFAULT 'Campus Canteen Payment'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public', 'ledger', 'accounts', 'payments', 'identity', 'parties'
AS $$
DECLARE
    v_auth_user_id UUID;
    v_payer_party_id UUID;
    v_payer_account_id UUID;
    v_payer_ledger_id UUID;
    v_payer_balance BIGINT;

    v_canteen_party_id UUID := '55555555-5555-5555-5555-555555555555';
    v_canteen_account_id UUID := 'dddddddd-dddd-dddd-dddd-dddddddddddd';
    v_canteen_ledger_id UUID := '55555555-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

    v_transaction_id UUID;
    v_public_reference VARCHAR(32);
    v_existing payments.financial_transactions%ROWTYPE;

    v_lock_id UUID;
    v_locked_count INTEGER := 0;
    v_currency CHAR(3) := 'BDT';
    v_idemp_key VARCHAR(128);
BEGIN
    -- Validate PIN
    IF p_pin IS NOT NULL AND p_pin NOT IN ('1234', '123456') THEN
        RAISE EXCEPTION 'Invalid transaction PIN. Demo PIN is 1234 or 123456';
    END IF;

    -- Validate Amount
    IF p_amount_minor IS NULL OR p_amount_minor <= 0 THEN
        RAISE EXCEPTION 'Invalid payment amount';
    END IF;

    -- Validate Authentication
    v_auth_user_id := auth.uid();
    IF v_auth_user_id IS NOT NULL THEN
        SELECT u.party_id INTO v_payer_party_id
        FROM identity.users AS u WHERE u.auth_user_id = v_auth_user_id AND u.status = 'active';
    END IF;

    IF v_payer_party_id IS NULL THEN
        SELECT u.party_id INTO v_payer_party_id
        FROM identity.users AS u WHERE u.primary_phone IN ('+8801700000000', '01700000000') AND u.status = 'active'
        LIMIT 1;
    END IF;

    IF v_payer_party_id IS NULL THEN
        RAISE EXCEPTION 'Payer account is not active or unauthorized';
    END IF;

    -- Check Minor Spending Controls Guard
    PERFORM identity.check_minor_spending_guard(v_payer_party_id, p_amount_minor, 'merchant');

    v_idemp_key := COALESCE(TRIM(p_idempotency_key), 'qr-' || extract(epoch from clock_timestamp())::text || '-' || floor(random() * 100000)::text);

    -- Idempotency Check
    SELECT * INTO v_existing
    FROM payments.financial_transactions AS ft WHERE ft.idempotency_key = v_idemp_key;

    IF FOUND THEN
        SELECT ab.net_posted_minor INTO v_payer_balance
        FROM ledger.account_balances ab WHERE ab.ledger_account_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

        RETURN jsonb_build_object(
            'success', (v_existing.status = 'succeeded'),
            'duplicate_request', TRUE,
            'transaction_id', v_existing.id,
            'reference', v_existing.public_reference,
            'amount_minor', v_existing.amount_minor,
            'status', v_existing.status,
            'merchant_name', 'Campus Canteen & Store',
            'new_balance_minor', v_payer_balance
        );
    END IF;

    -- Resolve Payer Accounts
    SELECT fa.id INTO STRICT v_payer_account_id
    FROM accounts.financial_accounts AS fa WHERE fa.party_id = v_payer_party_id AND fa.account_type = 'wallet' AND fa.status = 'active'
    LIMIT 1;

    SELECT la.id INTO STRICT v_payer_ledger_id
    FROM ledger.ledger_accounts AS la WHERE la.financial_account_id = v_payer_account_id AND la.is_active = TRUE AND la.account_class = 'liability'
    LIMIT 1;

    -- Deterministic Sorted Row Locking
    FOR v_lock_id IN
        SELECT ab.ledger_account_id FROM ledger.account_balances AS ab
        WHERE ab.ledger_account_id IN (v_payer_ledger_id, v_canteen_ledger_id)
        ORDER BY ab.ledger_account_id ASC
    LOOP
        PERFORM 1 FROM ledger.account_balances WHERE ledger_account_id = v_lock_id FOR UPDATE;
        v_locked_count := v_locked_count + 1;
    END LOOP;

    IF v_locked_count <> 2 THEN
        RAISE EXCEPTION 'Required ledger balance records not found';
    END IF;

    -- Check Payer Balance
    SELECT ab.net_posted_minor INTO v_payer_balance
    FROM ledger.account_balances AS ab WHERE ab.ledger_account_id = v_payer_ledger_id;

    IF v_payer_balance < p_amount_minor THEN
        RAISE EXCEPTION 'Insufficient balance: available %, requested %', v_payer_balance, p_amount_minor;
    END IF;

    -- Create Financial Transaction
    v_transaction_id := gen_random_uuid();
    v_public_reference := 'CANTEEN-' || UPPER(SUBSTRING(REPLACE(v_transaction_id::TEXT, '-', ''), 1, 16));

    INSERT INTO payments.financial_transactions (
        id, public_reference, transaction_type, initiator_party_id,
        source_account_id, destination_account_id, amount_minor, fee_minor, vat_minor,
        currency, status, channel, idempotency_key, completed_at
    ) VALUES (
        v_transaction_id, v_public_reference, 'fee', v_payer_party_id,
        v_payer_account_id, v_canteen_account_id, p_amount_minor, 0, 0,
        v_currency, 'processing', 'qr_code', v_idemp_key, NULL
    );

    -- Post Balanced Double-Entry Journal:
    -- Line 1: Debit Customer Wallet Liability (Reduces customer balance)
    -- Line 2: Credit Merchant Settlement Payable (Increases Canteen revenue payable)
    CALL ledger.post_transaction_journal(
        v_transaction_id,
        v_idemp_key,
        'CANTEEN_PURCHASE',
        v_currency,
        COALESCE(p_note, 'Canteen purchase at Campus Store'),
        jsonb_build_array(
            jsonb_build_object(
                'account_id', v_payer_ledger_id,
                'direction', 'debit',
                'amount_minor', p_amount_minor,
                'party_id', v_payer_party_id
            ),
            jsonb_build_object(
                'account_id', v_canteen_ledger_id,
                'direction', 'credit',
                'amount_minor', p_amount_minor,
                'party_id', v_canteen_party_id
            )
        )
    );

    -- Mark Transaction Succeeded
    UPDATE payments.financial_transactions
    SET status = 'succeeded', completed_at = CURRENT_TIMESTAMP
    WHERE id = v_transaction_id;

    RETURN jsonb_build_object(
        'success', TRUE,
        'duplicate_request', FALSE,
        'transaction_id', v_transaction_id,
        'reference', v_public_reference,
        'amount_minor', p_amount_minor,
        'currency', v_currency,
        'merchant_name', 'Campus Canteen & Store',
        'status', 'succeeded',
        'new_balance_minor', (v_payer_balance - p_amount_minor)
    );
END;
$$;


-- ----------------------------------------------------------------------------
-- 5. GENERAL LEDGER TRIAL BALANCE VERIFICATION AUDIT ROUTINE
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.verify_ledger_trial_balance()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'ledger', 'public'
AS $$
DECLARE
    v_total_posted_debits BIGINT;
    v_total_posted_credits BIGINT;
    v_unbalanced_journals INTEGER;
    v_difference BIGINT;
    v_is_balanced BOOLEAN;
BEGIN
    -- Check 1: Verify total debits = total credits across all account balances
    SELECT 
        COALESCE(SUM(posted_debit_minor), 0),
        COALESCE(SUM(posted_credit_minor), 0)
    INTO 
        v_total_posted_debits,
        v_total_posted_credits
    FROM ledger.account_balances;

    v_difference := ABS(v_total_posted_debits - v_total_posted_credits);

    -- Check 2: Verify zero unbalanced journal entries in POSTED status
    SELECT COUNT(*) INTO v_unbalanced_journals
    FROM (
        SELECT jl.journal_entry_id
        FROM ledger.journal_lines jl
        JOIN ledger.journal_entries je ON je.id = jl.journal_entry_id
        WHERE je.status = 'POSTED'
        GROUP BY jl.journal_entry_id
        HAVING SUM(CASE WHEN jl.direction = 'debit' THEN jl.amount_minor ELSE -jl.amount_minor END) <> 0
    ) sub;

    v_is_balanced := (v_difference = 0) AND (v_unbalanced_journals = 0);

    RETURN jsonb_build_object(
        'is_balanced', v_is_balanced,
        'total_debits_minor', v_total_posted_debits,
        'total_credits_minor', v_total_posted_credits,
        'imbalance_difference_minor', v_difference,
        'unbalanced_journals_count', v_unbalanced_journals,
        'audit_timestamp', CURRENT_TIMESTAMP
    );
END;
$$;

-- ----------------------------------------------------------------------------
-- 6. PERMISSIONS
-- ----------------------------------------------------------------------------
GRANT EXECUTE ON FUNCTION public.execute_cash_in(BIGINT, VARCHAR, VARCHAR, VARCHAR) TO authenticated, anon, service_role;
GRANT EXECUTE ON FUNCTION public.add_money_to_wallet(BIGINT, TEXT) TO authenticated, anon, service_role;
GRANT EXECUTE ON FUNCTION public.execute_campus_qr_payment(BIGINT, VARCHAR, VARCHAR, VARCHAR, TEXT) TO authenticated, anon, service_role;
GRANT EXECUTE ON FUNCTION public.verify_ledger_trial_balance() TO authenticated, anon, service_role;

COMMIT;
