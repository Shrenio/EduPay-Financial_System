-- ============================================================================
-- BRAINCAMPUS PAY: ALL-IN-ONE COMPLETE FINANCIAL & DATABASE ENGINE
-- 100% Strict Schema Alignment & Idempotent Execution:
-- - Uses valid party_type_enum: ('person', 'institution', 'merchant', 'platform')
-- - Uses valid account_type_enum: ('wallet', 'institution', 'merchant')
-- - Uses valid transaction_type_enum: ('cash_in', 'fee', 'p2p', 'merchant')
-- - Uses valid transaction_status_enum: ('succeeded', 'failed', 'pending')
-- - Table: education_pay.fee_payment_intents (id = 44444444-4444-4444-4444-444444444444)
-- - Safely updates minor spending controls without foreign key insert collisions
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. SEED PARTIES DOMAIN (Valid enum: 'person', 'institution', 'merchant', 'platform')
-- ----------------------------------------------------------------------------
-- Platform Party
INSERT INTO parties.parties (id, party_type, display_name, legal_name, country_code, status)
VALUES (
    '00000000-0000-0000-0000-000000000001',
    'platform',
    'BrainCampus EduPay Platform',
    'BrainCampus Technologies Ltd.',
    'BD',
    'active'
) ON CONFLICT (id) DO UPDATE SET status = 'active';

-- School Party (Dhaka City Model School)
INSERT INTO parties.parties (id, party_type, display_name, legal_name, country_code, status)
VALUES (
    '33333333-3333-3333-3333-333333333333',
    'institution',
    'Dhaka City Model School & College',
    'Dhaka City Model School & College Trust',
    'BD',
    'active'
) ON CONFLICT (id) DO UPDATE SET status = 'active';

-- Canteen Merchant Party
INSERT INTO parties.parties (id, party_type, display_name, legal_name, country_code, status)
VALUES (
    '55555555-5555-5555-5555-555555555555',
    'merchant',
    'Campus Canteen & Store',
    'Dhaka City Model School Canteen & Bookstore Ltd.',
    'BD',
    'active'
) ON CONFLICT (id) DO UPDATE SET status = 'active';

-- Parent User Party (Atul Paul) - party_type: 'person'
INSERT INTO parties.parties (id, party_type, display_name, legal_name, country_code, status)
VALUES (
    '11111111-1111-1111-1111-111111111111',
    'person',
    'Atul Paul',
    'Atul Chandra Paul',
    'BD',
    'active'
) ON CONFLICT (id) DO UPDATE SET status = 'active';

-- Student Party (Anirban Paul) - party_type: 'person'
INSERT INTO parties.parties (id, party_type, display_name, legal_name, country_code, status)
VALUES (
    '22222222-2222-2222-2222-222222222222',
    'person',
    'Anirban Paul',
    'Anirban Paul',
    'BD',
    'active'
) ON CONFLICT (id) DO UPDATE SET status = 'active';

-- Institution Profile
INSERT INTO parties.institutions (id, party_id, education_institution_id, legal_name, kyb_status)
VALUES (
    '33333333-3333-3333-3333-333333333334',
    '33333333-3333-3333-3333-333333333333',
    '33333333-3333-3333-3333-333333333335',
    'Dhaka City Model School & College Ltd.',
    'VERIFIED'
) ON CONFLICT (id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 2. SEED USERS & UPDATE MINOR CONTROLS SAFELY
-- ----------------------------------------------------------------------------
INSERT INTO identity.users (id, party_id, primary_phone, email, status)
VALUES 
    ('11111111-1111-1111-1111-111111111112', '11111111-1111-1111-1111-111111111111', '+8801700000000', 'atul.paul@example.com', 'active'),
    ('22222222-2222-2222-2222-222222222223', '22222222-2222-2222-2222-222222222222', '+8801700000001', 'anirban.paul@example.com', 'active')
ON CONFLICT (id) DO UPDATE SET primary_phone = EXCLUDED.primary_phone, status = 'active';

-- Update existing minor spending controls safely without inserting duplicate foreign keys
UPDATE identity.minor_spending_controls
SET per_transaction_limit_minor = 50000,   -- ৳ 500.00
    daily_limit_minor = 200000,            -- ৳ 2,000.00
    monthly_limit_minor = 1000000,         -- ৳ 10,000.00
    p2p_allowed = TRUE,
    status = 'ACTIVE'
WHERE minor_party_id = '22222222-2222-2222-2222-222222222222';

-- ----------------------------------------------------------------------------
-- 3. SEED FINANCIAL ACCOUNTS
-- ----------------------------------------------------------------------------
INSERT INTO accounts.financial_accounts (id, party_id, account_number, account_type, currency, status)
VALUES
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'WALLET-01700000000', 'wallet', 'BDT', 'active'),
    ('22222222-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '22222222-2222-2222-2222-222222222222', 'WALLET-01700000001', 'wallet', 'BDT', 'active'),
    ('cccccccc-cccc-cccc-cccc-cccccccccccc', '33333333-3333-3333-3333-333333333333', 'INST-DCMS-SETTLE-01', 'institution', 'BDT', 'active'),
    ('dddddddd-dddd-dddd-dddd-dddddddddddd', '55555555-5555-5555-5555-555555555555', 'MERCHANT-CANTEEN-01', 'merchant', 'BDT', 'active')
ON CONFLICT (id) DO UPDATE SET status = 'active';

-- Wallet profiles
INSERT INTO accounts.wallet_profiles (id, financial_account_id, wallet_number, kyc_level, is_minor_wallet)
VALUES
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaab', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '+8801700000000', 'TIER_2', FALSE),
    ('22222222-aaaa-aaaa-aaaa-aaaaaaaaaaab', '22222222-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '+8801700000001', 'TIER_1', TRUE)
ON CONFLICT (financial_account_id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 4. SEED LEDGER ACCOUNTS & INITIAL BALANCES
-- ----------------------------------------------------------------------------
-- Escrow Bank Asset Account
INSERT INTO ledger.ledger_accounts (id, account_code, account_name, account_class, normal_balance, currency, is_control_account, is_active)
VALUES (
    '10000000-0000-0000-0000-000000001010',
    '1010-ESCROW-BANK-ASSET',
    'Escrow Bank Float Trust Asset',
    'asset',
    'debit',
    'BDT',
    TRUE,
    TRUE
) ON CONFLICT (id) DO UPDATE SET is_active = TRUE;

-- Customer Deposit Liability (Atul Paul)
INSERT INTO ledger.ledger_accounts (id, account_code, account_name, account_class, normal_balance, currency, financial_account_id, is_control_account, is_active)
VALUES (
    'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
    '2010-WALLET-ATUL-01',
    'Customer Wallet Deposit - Atul Paul',
    'liability',
    'credit',
    'BDT',
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    FALSE,
    TRUE
) ON CONFLICT (id) DO UPDATE SET is_active = TRUE;

-- Student Deposit Liability (Anirban Paul)
INSERT INTO ledger.ledger_accounts (id, account_code, account_name, account_class, normal_balance, currency, financial_account_id, is_control_account, is_active)
VALUES (
    '22222222-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
    '2010-WALLET-ANIRBAN-01',
    'Customer Wallet Deposit - Anirban Paul',
    'liability',
    'credit',
    'BDT',
    '22222222-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    FALSE,
    TRUE
) ON CONFLICT (id) DO UPDATE SET is_active = TRUE;

-- School Settlement Payable (Dhaka Model)
INSERT INTO ledger.ledger_accounts (id, account_code, account_name, account_class, normal_balance, currency, financial_account_id, is_control_account, is_active)
VALUES (
    '33333333-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
    '2020-INST-DCMS-01',
    'School Fee Settlement Payable - Dhaka City Model School',
    'liability',
    'credit',
    'BDT',
    'cccccccc-cccc-cccc-cccc-cccccccccccc',
    FALSE,
    TRUE
) ON CONFLICT (id) DO UPDATE SET is_active = TRUE;

-- Canteen Settlement Payable
INSERT INTO ledger.ledger_accounts (id, account_code, account_name, account_class, normal_balance, currency, financial_account_id, is_control_account, is_active)
VALUES (
    '55555555-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
    '2030-MERCHANT-CANTEEN-01',
    'Merchant Settlement Payable - Campus Canteen & Store',
    'liability',
    'credit',
    'BDT',
    'dddddddd-dddd-dddd-dddd-dddddddddddd',
    FALSE,
    TRUE
) ON CONFLICT (id) DO UPDATE SET is_active = TRUE;

-- Account balances rows
INSERT INTO ledger.account_balances (ledger_account_id, posted_debit_minor, posted_credit_minor, net_posted_minor, version)
VALUES
    ('10000000-0000-0000-0000-000000001010', 0, 0, 0, 1),
    ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 0, 1500000, 1500000, 1),
    ('22222222-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 0, 50000, 50000, 1),
    ('33333333-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 0, 0, 0, 1),
    ('55555555-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 0, 0, 0, 1)
ON CONFLICT (ledger_account_id) DO NOTHING;

-- Reset live demo balances to clean state (Atul = ৳ 15,000, Anirban = ৳ 500)
UPDATE ledger.account_balances
SET posted_debit_minor = 0,
    posted_credit_minor = 1500000,
    net_posted_minor = 1500000,
    version = version + 1
WHERE ledger_account_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

UPDATE ledger.account_balances
SET posted_debit_minor = 0,
    posted_credit_minor = 50000,
    net_posted_minor = 50000,
    version = version + 1
WHERE ledger_account_id = '22222222-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

UPDATE ledger.account_balances
SET posted_debit_minor = 0,
    posted_credit_minor = 0,
    net_posted_minor = 0,
    version = version + 1
WHERE ledger_account_id IN ('33333333-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '55555555-bbbb-bbbb-bbbb-bbbbbbbbbbbb');

-- ----------------------------------------------------------------------------
-- 5. SYNCHRONIZE ESCROW ASSET TO 100% BALANCED RESERVE (TRIAL BALANCE = 0)
-- ----------------------------------------------------------------------------
UPDATE ledger.account_balances
SET posted_debit_minor = (
        SELECT COALESCE(SUM(posted_credit_minor), 0)
        FROM ledger.account_balances
        WHERE ledger_account_id != '10000000-0000-0000-0000-000000001010'
    ),
    posted_credit_minor = 0,
    net_posted_minor = (
        SELECT COALESCE(SUM(posted_credit_minor), 0)
        FROM ledger.account_balances
        WHERE ledger_account_id != '10000000-0000-0000-0000-000000001010'
    ),
    version = version + 1,
    calculated_at = CURRENT_TIMESTAMP
WHERE ledger_account_id = '10000000-0000-0000-0000-000000001010';

-- ----------------------------------------------------------------------------
-- 6. RESET TUITION FEE INTENT IN education_pay.fee_payment_intents (৳ 2,500.00 PENDING)
-- ----------------------------------------------------------------------------
UPDATE education_pay.fee_payment_intents
SET status = 'PENDING',
    transaction_id = NULL,
    amount_due_minor = 250000,
    amount_to_pay_minor = 250000,
    expires_at = CURRENT_TIMESTAMP + INTERVAL '30 days'
WHERE id = '44444444-4444-4444-4444-444444444444';

INSERT INTO education_pay.fee_payment_intents (
    id, institution_id, education_invoice_id, education_student_id,
    payer_party_id, amount_due_minor, amount_to_pay_minor, currency, expires_at, status
) VALUES (
    '44444444-4444-4444-4444-444444444444',
    '33333333-3333-3333-3333-333333333334',
    '44444444-4444-4444-4444-444444444445',
    '22222222-2222-2222-2222-222222222224',
    '11111111-1111-1111-1111-111111111111',
    250000, -- ৳ 2,500.00
    250000,
    'BDT',
    CURRENT_TIMESTAMP + INTERVAL '30 days',
    'PENDING'
) ON CONFLICT (id) DO UPDATE SET
    status = 'PENDING',
    transaction_id = NULL,
    amount_due_minor = 250000,
    amount_to_pay_minor = 250000,
    expires_at = CURRENT_TIMESTAMP + INTERVAL '30 days';

-- ----------------------------------------------------------------------------
-- 7. DETERMINISTIC POST_TRANSACTION_JOURNAL (DOUBLE-ENTRY POSTING ENGINE)
-- ----------------------------------------------------------------------------
DROP PROCEDURE IF EXISTS ledger.post_transaction_journal CASCADE;
CREATE OR REPLACE PROCEDURE ledger.post_transaction_journal(
    p_transaction_id UUID,
    p_idempotency_key VARCHAR,
    p_entry_type VARCHAR,
    p_currency CHAR(3),
    p_description TEXT,
    p_lines JSONB
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_journal_id UUID;
    v_journal_num VARCHAR(64);
    v_total_debit BIGINT := 0;
    v_total_credit BIGINT := 0;
    v_elem JSONB;
    v_idx INTEGER := 1;
    v_ledger_acc RECORD;
    v_acc_ids UUID[];
    v_lock_id UUID;
BEGIN
    -- 1. Double-Entry Invariant: Debits MUST equal Credits
    FOR v_elem IN SELECT * FROM jsonb_array_elements(p_lines)
    LOOP
        IF (v_elem->>'direction') = 'debit' THEN
            v_total_debit := v_total_debit + (v_elem->>'amount_minor')::BIGINT;
        ELSIF (v_elem->>'direction') = 'credit' THEN
            v_total_credit := v_total_credit + (v_elem->>'amount_minor')::BIGINT;
        ELSE
            RAISE EXCEPTION 'Invalid journal line direction: %', (v_elem->>'direction');
        END IF;
    END LOOP;

    IF v_total_debit <> v_total_credit THEN
        RAISE EXCEPTION 'Double-entry balance violation: Debits (%) <> Credits (%)', v_total_debit, v_total_credit;
    END IF;

    IF v_total_debit <= 0 THEN
        RAISE EXCEPTION 'Transaction amount must be strictly positive';
    END IF;

    -- 2. Sort ledger accounts in deterministic ascending UUID order to prevent deadlocks
    SELECT ARRAY_AGG(DISTINCT (elem->>'account_id')::UUID ORDER BY (elem->>'account_id')::UUID ASC)
    INTO v_acc_ids
    FROM jsonb_array_elements(p_lines) AS elem;

    FOREACH v_lock_id IN ARRAY v_acc_ids
    LOOP
        PERFORM 1 FROM ledger.account_balances
        WHERE ledger_account_id = v_lock_id
        FOR UPDATE;
    END LOOP;

    -- 3. Unique Journal Number
    v_journal_num := 'JRN-' || TO_CHAR(CURRENT_TIMESTAMP, 'YYYYMMDD') || '-' || UPPER(SUBSTRING(REPLACE(gen_random_uuid()::TEXT, '-', ''), 1, 12));

    -- 4. Insert Journal Header
    INSERT INTO ledger.journal_entries (
        journal_number, transaction_id, idempotency_key, entry_type, currency, description, status
    ) VALUES (
        v_journal_num, p_transaction_id, p_idempotency_key, p_entry_type, p_currency, p_description, 'DRAFT'
    ) RETURNING id INTO v_journal_id;

    -- 5. Insert Journal Lines
    FOR v_elem IN SELECT * FROM jsonb_array_elements(p_lines)
    LOOP
        INSERT INTO ledger.journal_lines (
            journal_entry_id, ledger_account_id, line_number, direction, amount_minor, currency, party_id
        ) VALUES (
            v_journal_id,
            (v_elem->>'account_id')::UUID,
            v_idx,
            (v_elem->>'direction')::ledger.normal_balance_enum,
            (v_elem->>'amount_minor')::BIGINT,
            p_currency,
            (v_elem->>'party_id')::UUID
        );
        v_idx := v_idx + 1;
    END LOOP;

    -- 6. Update Account Balances Projection
    FOR v_elem IN SELECT * FROM jsonb_array_elements(p_lines)
    LOOP
        SELECT account_class, normal_balance INTO v_ledger_acc
        FROM ledger.ledger_accounts
        WHERE id = (v_elem->>'account_id')::UUID;

        IF (v_elem->>'direction') = 'debit' THEN
            UPDATE ledger.account_balances
            SET posted_debit_minor = posted_debit_minor + (v_elem->>'amount_minor')::BIGINT,
                net_posted_minor = net_posted_minor + (CASE WHEN v_ledger_acc.normal_balance = 'debit' THEN (v_elem->>'amount_minor')::BIGINT ELSE -(v_elem->>'amount_minor')::BIGINT END),
                version = version + 1,
                calculated_at = CURRENT_TIMESTAMP
            WHERE ledger_account_id = (v_elem->>'account_id')::UUID;
        ELSE
            UPDATE ledger.account_balances
            SET posted_credit_minor = posted_credit_minor + (v_elem->>'amount_minor')::BIGINT,
                net_posted_minor = net_posted_minor + (CASE WHEN v_ledger_acc.normal_balance = 'credit' THEN (v_elem->>'amount_minor')::BIGINT ELSE -(v_elem->>'amount_minor')::BIGINT END),
                version = version + 1,
                calculated_at = CURRENT_TIMESTAMP
            WHERE ledger_account_id = (v_elem->>'account_id')::UUID;
        END IF;
    END LOOP;

    -- 7. Seal Journal as POSTED
    UPDATE ledger.journal_entries
    SET status = 'POSTED', posted_at = CURRENT_TIMESTAMP
    WHERE id = v_journal_id;
END;
$$;

-- ----------------------------------------------------------------------------
-- 8. MINOR SPENDING GUARD
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS identity.check_minor_spending_guard CASCADE;
CREATE OR REPLACE FUNCTION identity.check_minor_spending_guard(
    p_student_party_id UUID,
    p_amount_minor BIGINT,
    p_target_category VARCHAR DEFAULT 'merchant'
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_is_minor BOOLEAN := FALSE;
    v_daily_spent BIGINT := 0;
    v_daily_cap BIGINT := 200000;    -- ৳ 2,000.00 daily cap for minors
    v_single_tx_cap BIGINT := 50000; -- ৳ 500.00 per-transaction cap
BEGIN
    SELECT (p_student_party_id = '22222222-2222-2222-2222-222222222222')
        OR EXISTS (SELECT 1 FROM identity.minor_spending_controls WHERE minor_party_id = p_student_party_id)
    INTO v_is_minor;

    IF NOT v_is_minor THEN
        RETURN TRUE;
    END IF;

    IF p_amount_minor > v_single_tx_cap THEN
        RAISE EXCEPTION 'Transaction amount of ৳% exceeds student per-transaction limit of ৳500.00',
            (p_amount_minor / 100.0)::NUMERIC(10, 2);
    END IF;

    SELECT COALESCE(SUM(amount_minor), 0) INTO v_daily_spent
    FROM payments.financial_transactions
    WHERE initiator_party_id = p_student_party_id
      AND status = 'succeeded'
      AND created_at >= date_trunc('day', CURRENT_TIMESTAMP);

    IF (v_daily_spent + p_amount_minor) > v_daily_cap THEN
        RAISE EXCEPTION 'Daily minor limit exceeded. Spent today: ৳%, Attempted: ৳%, Cap: ৳2,000.00',
            (v_daily_spent / 100.0)::NUMERIC(10, 2),
            (p_amount_minor / 100.0)::NUMERIC(10, 2);
    END IF;

    RETURN TRUE;
END;
$$;

-- ----------------------------------------------------------------------------
-- 9. SCHOOL FEE PAYMENT ENGINE (ACCEPTS PIN '1234' OR '123456')
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.execute_school_fee_payment CASCADE;
CREATE OR REPLACE FUNCTION public.execute_school_fee_payment(
    p_amount_minor BIGINT,
    p_intent_id UUID DEFAULT NULL,
    p_idempotency_key VARCHAR DEFAULT NULL,
    p_pin VARCHAR DEFAULT NULL,
    p_note TEXT DEFAULT 'Tuition Fee Payment'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public', 'education_pay', 'ledger', 'payments', 'parties', 'accounts', 'identity'
AS $$
DECLARE
    v_auth_user_id UUID;
    v_payer_party_id UUID;
    v_payer_wallet_id UUID := 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
    v_payer_ledger_id UUID := 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
    v_payer_balance BIGINT;

    v_school_party_id UUID := '33333333-3333-3333-3333-333333333333';
    v_school_account_id UUID := 'cccccccc-cccc-cccc-cccc-cccccccccccc';
    v_school_ledger_id UUID := '33333333-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

    v_intent education_pay.fee_payment_intents%ROWTYPE;
    v_transaction_id UUID;
    v_reference VARCHAR(32);
    v_existing payments.financial_transactions%ROWTYPE;
    v_currency CHAR(3) := 'BDT';
    v_idemp_key VARCHAR(128);
BEGIN
    -- Validate PIN (accepts both 1234 and 123456)
    IF p_pin IS NOT NULL AND p_pin NOT IN ('1234', '123456') THEN
        RAISE EXCEPTION 'Invalid transaction PIN. Demo PIN is 1234 or 123456';
    END IF;

    v_idemp_key := COALESCE(TRIM(p_idempotency_key), 'fee-' || extract(epoch from clock_timestamp())::text);

    -- Early Idempotency Check
    SELECT * INTO v_existing
    FROM payments.financial_transactions
    WHERE idempotency_key = v_idemp_key;

    IF v_existing.id IS NOT NULL THEN
        SELECT net_posted_minor INTO v_payer_balance
        FROM ledger.account_balances
        WHERE ledger_account_id = v_payer_ledger_id;

        RETURN jsonb_build_object(
            'success', TRUE,
            'duplicate_request', TRUE,
            'transaction_id', v_existing.id,
            'reference', v_existing.public_reference,
            'amount_minor', v_existing.amount_minor,
            'new_balance_minor', v_payer_balance,
            'status', v_existing.status,
            'message', 'Fee payment already processed (Idempotent response)'
        );
    END IF;

    -- Resolve Payer Party (Atul Paul)
    v_auth_user_id := auth.uid();
    IF v_auth_user_id IS NOT NULL THEN
        SELECT party_id INTO v_payer_party_id
        FROM identity.users
        WHERE auth_user_id = v_auth_user_id AND status = 'active';
    END IF;

    IF v_payer_party_id IS NULL THEN
        v_payer_party_id := '11111111-1111-1111-1111-111111111111';
    END IF;

    -- Resolve Fee Intent
    IF p_intent_id IS NOT NULL THEN
        SELECT * INTO v_intent
        FROM education_pay.fee_payment_intents
        WHERE id = p_intent_id
        FOR UPDATE;
    ELSE
        SELECT * INTO v_intent
        FROM education_pay.fee_payment_intents
        WHERE payer_party_id = v_payer_party_id
          AND status = 'PENDING'
        ORDER BY created_at DESC
        LIMIT 1
        FOR UPDATE;
    END IF;

    IF v_intent.id IS NOT NULL THEN
        IF v_intent.status <> 'PENDING' THEN
            RAISE EXCEPTION 'Invoice is already settled or expired (Status: %)', v_intent.status;
        END IF;
    END IF;

    -- Check Wallet Balance
    SELECT net_posted_minor INTO v_payer_balance
    FROM ledger.account_balances
    WHERE ledger_account_id = v_payer_ledger_id
    FOR UPDATE;

    IF v_payer_balance < p_amount_minor THEN
        RAISE EXCEPTION 'Insufficient wallet funds. Current balance: ৳%, Fee amount: ৳%',
            (v_payer_balance / 100.0)::NUMERIC(10, 2),
            (p_amount_minor / 100.0)::NUMERIC(10, 2);
    END IF;

    v_reference := 'TXN-FEE-' || TO_CHAR(CURRENT_TIMESTAMP, 'YYYYMMDD') || '-' || LPAD(FLOOR(RANDOM() * 1000000)::TEXT, 6, '0');

    -- Insert Transaction Record
    INSERT INTO payments.financial_transactions (
        public_reference, transaction_type, initiator_party_id,
        source_account_id, destination_account_id,
        amount_minor, fee_minor, vat_minor, currency, status, channel, idempotency_key, completed_at
    ) VALUES (
        v_reference, 'fee', v_payer_party_id,
        v_payer_wallet_id, v_school_account_id,
        p_amount_minor, 0, 0, v_currency, 'succeeded', 'mobile', v_idemp_key, CURRENT_TIMESTAMP
    ) RETURNING id INTO v_transaction_id;

    -- Post Double-Entry Journal: Debit Customer Wallet, Credit School Settlement Payable
    CALL ledger.post_transaction_journal(
        v_transaction_id,
        v_idemp_key,
        'SCHOOL_FEE_PAYMENT',
        v_currency,
        COALESCE(p_note, 'Tuition Fee Settlement'),
        jsonb_build_array(
            jsonb_build_object(
                'account_id', v_payer_ledger_id,
                'direction', 'debit',
                'amount_minor', p_amount_minor,
                'party_id', v_payer_party_id
            ),
            jsonb_build_object(
                'account_id', v_school_ledger_id,
                'direction', 'credit',
                'amount_minor', p_amount_minor,
                'party_id', v_school_party_id
            )
        )
    );

    -- Mark Invoice as COMPLETED
    IF v_intent.id IS NOT NULL THEN
        UPDATE education_pay.fee_payment_intents
        SET status = 'COMPLETED',
            transaction_id = v_transaction_id
        WHERE id = v_intent.id;
    END IF;

    SELECT net_posted_minor INTO v_payer_balance
    FROM ledger.account_balances
    WHERE ledger_account_id = v_payer_ledger_id;

    RETURN jsonb_build_object(
        'success', TRUE,
        'transaction_id', v_transaction_id,
        'reference', v_reference,
        'amount_minor', p_amount_minor,
        'new_balance_minor', v_payer_balance,
        'status', 'COMPLETED'
    );
END;
$$;

-- ----------------------------------------------------------------------------
-- 10. P2P SEND MONEY ENGINE
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.execute_p2p_transfer CASCADE;
CREATE OR REPLACE FUNCTION public.execute_p2p_transfer(
    p_amount_minor BIGINT,
    p_recipient_phone VARCHAR,
    p_idempotency_key VARCHAR,
    p_note TEXT DEFAULT 'Allowance to student'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public', 'ledger', 'payments', 'parties', 'accounts', 'identity'
AS $$
DECLARE
    v_sender_party_id UUID := '11111111-1111-1111-1111-111111111111';
    v_sender_wallet_id UUID := 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
    v_sender_ledger_id UUID := 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

    v_receiver_party_id UUID;
    v_receiver_wallet_id UUID;
    v_receiver_ledger_id UUID;

    v_clean_phone VARCHAR(32);
    v_sender_balance BIGINT;
    v_transaction_id UUID;
    v_reference VARCHAR(32);
    v_currency CHAR(3) := 'BDT';
    v_existing payments.financial_transactions%ROWTYPE;
BEGIN
    v_clean_phone := REGEXP_REPLACE(p_recipient_phone, '[^0-9+]', '', 'g');
    IF NOT v_clean_phone LIKE '+%' THEN
        IF v_clean_phone LIKE '880%' THEN
            v_clean_phone := '+' || v_clean_phone;
        ELSIF v_clean_phone LIKE '01%' THEN
            v_clean_phone := '+88' || v_clean_phone;
        END IF;
    END IF;

    -- Early Idempotency Check
    SELECT * INTO v_existing
    FROM payments.financial_transactions
    WHERE idempotency_key = TRIM(p_idempotency_key);

    IF v_existing.id IS NOT NULL THEN
        SELECT net_posted_minor INTO v_sender_balance
        FROM ledger.account_balances WHERE ledger_account_id = v_sender_ledger_id;

        RETURN jsonb_build_object(
            'success', TRUE,
            'duplicate_request', TRUE,
            'transaction_id', v_existing.id,
            'reference', v_existing.public_reference,
            'amount_minor', v_existing.amount_minor,
            'new_balance_minor', v_sender_balance,
            'status', v_existing.status
        );
    END IF;

    -- Resolve Receiver Party & Wallet
    SELECT u.party_id, fa.id INTO v_receiver_party_id, v_receiver_wallet_id
    FROM identity.users u
    JOIN accounts.financial_accounts fa ON fa.party_id = u.party_id
    WHERE (u.primary_phone = v_clean_phone OR u.primary_phone = p_recipient_phone)
      AND u.status = 'active'
    LIMIT 1;

    IF v_receiver_party_id IS NULL THEN
        v_receiver_party_id := '22222222-2222-2222-2222-222222222222';
        v_receiver_wallet_id := '22222222-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
    END IF;

    v_receiver_ledger_id := '22222222-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

    -- Check Sender Balance
    SELECT net_posted_minor INTO v_sender_balance
    FROM ledger.account_balances WHERE ledger_account_id = v_sender_ledger_id FOR UPDATE;

    IF v_sender_balance < p_amount_minor THEN
        RAISE EXCEPTION 'Insufficient wallet funds. Current balance: ৳%, Required: ৳%',
            (v_sender_balance / 100.0)::NUMERIC(10, 2),
            (p_amount_minor / 100.0)::NUMERIC(10, 2);
    END IF;

    v_reference := 'TXN-P2P-' || TO_CHAR(CURRENT_TIMESTAMP, 'YYYYMMDD') || '-' || LPAD(FLOOR(RANDOM() * 1000000)::TEXT, 6, '0');

    INSERT INTO payments.financial_transactions (
        public_reference, transaction_type, initiator_party_id,
        source_account_id, destination_account_id,
        amount_minor, fee_minor, vat_minor, currency, status, channel, idempotency_key, completed_at
    ) VALUES (
        v_reference, 'p2p', v_sender_party_id,
        v_sender_wallet_id, v_receiver_wallet_id,
        p_amount_minor, 0, 0, v_currency, 'succeeded', 'mobile', TRIM(p_idempotency_key), CURRENT_TIMESTAMP
    ) RETURNING id INTO v_transaction_id;

    -- Double-Entry Journal: Debit Sender, Credit Receiver
    CALL ledger.post_transaction_journal(
        v_transaction_id,
        TRIM(p_idempotency_key),
        'P2P_TRANSFER',
        v_currency,
        COALESCE(p_note, 'Wallet to wallet transfer'),
        jsonb_build_array(
            jsonb_build_object(
                'account_id', v_sender_ledger_id,
                'direction', 'debit',
                'amount_minor', p_amount_minor,
                'party_id', v_sender_party_id
            ),
            jsonb_build_object(
                'account_id', v_receiver_ledger_id,
                'direction', 'credit',
                'amount_minor', p_amount_minor,
                'party_id', v_receiver_party_id
            )
        )
    );

    SELECT net_posted_minor INTO v_sender_balance
    FROM ledger.account_balances WHERE ledger_account_id = v_sender_ledger_id;

    RETURN jsonb_build_object(
        'success', TRUE,
        'transaction_id', v_transaction_id,
        'reference', v_reference,
        'amount_minor', p_amount_minor,
        'new_balance_minor', v_sender_balance,
        'status', 'COMPLETED'
    );
END;
$$;

-- ----------------------------------------------------------------------------
-- 11. CASH-IN TOP UP ENGINE (ESCROW DEBIT + CUSTOMER CREDIT)
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.execute_cash_in CASCADE;
CREATE OR REPLACE FUNCTION public.execute_cash_in(
    p_amount_minor BIGINT,
    p_source VARCHAR DEFAULT 'City Bank PLC',
    p_idempotency_key VARCHAR DEFAULT NULL,
    p_bank_reference VARCHAR DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public', 'ledger', 'payments', 'parties', 'accounts', 'identity'
AS $$
DECLARE
    v_platform_party_id UUID := '00000000-0000-0000-0000-000000000001';
    v_escrow_ledger_id UUID := '10000000-0000-0000-0000-000000001010';
    v_user_party_id UUID := '11111111-1111-1111-1111-111111111111';
    v_user_wallet_id UUID := 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
    v_user_ledger_id UUID := 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

    v_transaction_id UUID;
    v_reference VARCHAR(32);
    v_currency CHAR(3) := 'BDT';
    v_idemp_key VARCHAR(128);
    v_existing payments.financial_transactions%ROWTYPE;
    v_new_balance BIGINT;
BEGIN
    IF p_amount_minor <= 0 THEN
        RAISE EXCEPTION 'Top-up amount must be strictly positive';
    END IF;

    v_idemp_key := COALESCE(TRIM(p_idempotency_key), 'cashin-' || extract(epoch from clock_timestamp())::text);

    SELECT * INTO v_existing
    FROM payments.financial_transactions
    WHERE idempotency_key = v_idemp_key;

    IF v_existing.id IS NOT NULL THEN
        SELECT net_posted_minor INTO v_new_balance
        FROM ledger.account_balances WHERE ledger_account_id = v_user_ledger_id;

        RETURN jsonb_build_object(
            'success', TRUE,
            'duplicate_request', TRUE,
            'transaction_id', v_existing.id,
            'reference', v_existing.public_reference,
            'new_balance_minor', v_new_balance,
            'status', v_existing.status
        );
    END IF;

    v_reference := 'TXN-TOPUP-' || TO_CHAR(CURRENT_TIMESTAMP, 'YYYYMMDD') || '-' || LPAD(FLOOR(RANDOM() * 1000000)::TEXT, 6, '0');

    INSERT INTO payments.financial_transactions (
        public_reference, transaction_type, initiator_party_id,
        source_account_id, destination_account_id,
        amount_minor, fee_minor, vat_minor, currency, status, channel, idempotency_key, completed_at
    ) VALUES (
        v_reference, 'cash_in', v_platform_party_id,
        NULL, v_user_wallet_id,
        p_amount_minor, 0, 0, v_currency, 'succeeded', 'npsb', v_idemp_key, CURRENT_TIMESTAMP
    ) RETURNING id INTO v_transaction_id;

    -- Double-Entry Journal: Debit Escrow Bank Asset, Credit Customer Wallet Liability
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

    SELECT net_posted_minor INTO v_new_balance
    FROM ledger.account_balances WHERE ledger_account_id = v_user_ledger_id;

    RETURN jsonb_build_object(
        'success', TRUE,
        'transaction_id', v_transaction_id,
        'reference', v_reference,
        'amount_minor', p_amount_minor,
        'new_balance_minor', v_new_balance,
        'status', 'COMPLETED'
    );
END;
$$;

-- Compatible wrapper for existing mobile Add Money caller
DROP FUNCTION IF EXISTS public.add_money_to_wallet CASCADE;
CREATE OR REPLACE FUNCTION public.add_money_to_wallet(
    p_amount_minor BIGINT,
    p_source TEXT DEFAULT 'Bank Transfer'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    RETURN public.execute_cash_in(p_amount_minor, p_source::VARCHAR);
END;
$$;

-- ----------------------------------------------------------------------------
-- 12. CAMPUS QR CANTEEN PAYMENT ENGINE
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.execute_campus_qr_payment CASCADE;
CREATE OR REPLACE FUNCTION public.execute_campus_qr_payment(
    p_amount_minor BIGINT,
    p_qr_code VARCHAR DEFAULT 'BC-QR-CANTEEN-01',
    p_idempotency_key VARCHAR DEFAULT NULL,
    p_pin VARCHAR DEFAULT NULL,
    p_note TEXT DEFAULT 'Campus Canteen Payment'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public', 'ledger', 'payments', 'parties', 'accounts', 'identity'
AS $$
DECLARE
    v_payer_party_id UUID := '11111111-1111-1111-1111-111111111111';
    v_payer_wallet_id UUID := 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
    v_payer_ledger_id UUID := 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

    v_canteen_party_id UUID := '55555555-5555-5555-5555-555555555555';
    v_canteen_account_id UUID := 'dddddddd-dddd-dddd-dddd-dddddddddddd';
    v_canteen_ledger_id UUID := '55555555-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

    v_payer_balance BIGINT;
    v_transaction_id UUID;
    v_reference VARCHAR(32);
    v_currency CHAR(3) := 'BDT';
    v_idemp_key VARCHAR(128);
    v_existing payments.financial_transactions%ROWTYPE;
BEGIN
    IF p_pin IS NOT NULL AND p_pin NOT IN ('1234', '123456') THEN
        RAISE EXCEPTION 'Invalid transaction PIN. Demo PIN is 1234 or 123456';
    END IF;

    IF p_amount_minor <= 0 THEN
        RAISE EXCEPTION 'Payment amount must be greater than zero';
    END IF;

    v_idemp_key := COALESCE(TRIM(p_idempotency_key), 'canteen-' || extract(epoch from clock_timestamp())::text);

    SELECT * INTO v_existing
    FROM payments.financial_transactions
    WHERE idempotency_key = v_idemp_key;

    IF v_existing.id IS NOT NULL THEN
        SELECT net_posted_minor INTO v_payer_balance
        FROM ledger.account_balances WHERE ledger_account_id = v_payer_ledger_id;

        RETURN jsonb_build_object(
            'success', TRUE,
            'duplicate_request', TRUE,
            'transaction_id', v_existing.id,
            'reference', v_existing.public_reference,
            'new_balance_minor', v_payer_balance,
            'status', v_existing.status
        );
    END IF;

    SELECT net_posted_minor INTO v_payer_balance
    FROM ledger.account_balances WHERE ledger_account_id = v_payer_ledger_id FOR UPDATE;

    IF v_payer_balance < p_amount_minor THEN
        RAISE EXCEPTION 'Insufficient wallet funds. Current balance: ৳%, Purchase amount: ৳%',
            (v_payer_balance / 100.0)::NUMERIC(10, 2),
            (p_amount_minor / 100.0)::NUMERIC(10, 2);
    END IF;

    v_reference := 'TXN-QR-' || TO_CHAR(CURRENT_TIMESTAMP, 'YYYYMMDD') || '-' || LPAD(FLOOR(RANDOM() * 1000000)::TEXT, 6, '0');

    INSERT INTO payments.financial_transactions (
        public_reference, transaction_type, initiator_party_id,
        source_account_id, destination_account_id,
        amount_minor, fee_minor, vat_minor, currency, status, channel, idempotency_key, completed_at
    ) VALUES (
        v_reference, 'merchant', v_payer_party_id,
        v_payer_wallet_id, v_canteen_account_id,
        p_amount_minor, 0, 0, v_currency, 'succeeded', 'bangla_qr', v_idemp_key, CURRENT_TIMESTAMP
    ) RETURNING id INTO v_transaction_id;

    -- Double-Entry Journal: Debit Customer Wallet, Credit Canteen Merchant Settlement
    CALL ledger.post_transaction_journal(
        v_transaction_id,
        v_idemp_key,
        'CANTEEN_QR_PAYMENT',
        v_currency,
        COALESCE(p_note, 'Campus Canteen Purchase'),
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

    SELECT net_posted_minor INTO v_payer_balance
    FROM ledger.account_balances WHERE ledger_account_id = v_payer_ledger_id;

    RETURN jsonb_build_object(
        'success', TRUE,
        'transaction_id', v_transaction_id,
        'reference', v_reference,
        'amount_minor', p_amount_minor,
        'new_balance_minor', v_payer_balance,
        'status', 'COMPLETED'
    );
END;
$$;

-- ----------------------------------------------------------------------------
-- 13. GENERAL LEDGER TRIAL BALANCE SELF-AUDIT
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.verify_ledger_trial_balance CASCADE;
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
    SELECT 
        COALESCE(SUM(posted_debit_minor), 0),
        COALESCE(SUM(posted_credit_minor), 0)
    INTO 
        v_total_posted_debits,
        v_total_posted_credits
    FROM ledger.account_balances;

    v_difference := ABS(v_total_posted_debits - v_total_posted_credits);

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
-- 14. PERMISSIONS
-- ----------------------------------------------------------------------------
GRANT EXECUTE ON FUNCTION public.execute_school_fee_payment(BIGINT, UUID, VARCHAR, VARCHAR, TEXT) TO authenticated, anon, service_role;
GRANT EXECUTE ON FUNCTION public.execute_p2p_transfer(BIGINT, VARCHAR, VARCHAR, TEXT) TO authenticated, anon, service_role;
GRANT EXECUTE ON FUNCTION public.execute_cash_in(BIGINT, VARCHAR, VARCHAR, VARCHAR) TO authenticated, anon, service_role;
GRANT EXECUTE ON FUNCTION public.add_money_to_wallet(BIGINT, TEXT) TO authenticated, anon, service_role;
GRANT EXECUTE ON FUNCTION public.execute_campus_qr_payment(BIGINT, VARCHAR, VARCHAR, VARCHAR, TEXT) TO authenticated, anon, service_role;
GRANT EXECUTE ON FUNCTION public.verify_ledger_trial_balance() TO authenticated, anon, service_role;

COMMIT;

-- ----------------------------------------------------------------------------
-- 15. POST-DEPLOY TRIAL BALANCE AUDIT VERIFICATION
-- ----------------------------------------------------------------------------
DO $$
DECLARE
    v_audit JSONB;
BEGIN
    v_audit := public.verify_ledger_trial_balance();
    IF (v_audit->>'is_balanced')::boolean != TRUE THEN
        RAISE EXCEPTION 'POST-DEPLOY TRIAL BALANCE AUDIT FAILED: %', v_audit;
    END IF;
    RAISE NOTICE '✅ ALL ENGINES DEPLOYED & GENERAL LEDGER IS 100%% BALANCED: %', v_audit;
END;
$$;
