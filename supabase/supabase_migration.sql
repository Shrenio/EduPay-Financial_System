-- ============================================================================
-- BRAINCAMPUS PAY (EDUPAY): FULL SUPABASE MIGRATION SCRIPT
-- Instructions:
-- 1. Open your Supabase Dashboard -> SQL Editor
-- 2. Click "+ New query"
-- 3. Copy ALL contents of this file and paste into the editor
-- 4. Click "RUN" (green button)
-- ============================================================================

-- 00. EXTENSIONS & SCHEMAS
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE SCHEMA IF NOT EXISTS identity;
CREATE SCHEMA IF NOT EXISTS parties;
CREATE SCHEMA IF NOT EXISTS accounts;
CREATE SCHEMA IF NOT EXISTS ledger;
CREATE SCHEMA IF NOT EXISTS payments;
CREATE SCHEMA IF NOT EXISTS education_pay;
CREATE SCHEMA IF NOT EXISTS settlement;
CREATE SCHEMA IF NOT EXISTS risk;
CREATE SCHEMA IF NOT EXISTS audit;

-- Grant permissions so Supabase Studio can display and manage these schemas
GRANT USAGE ON SCHEMA identity, parties, accounts, ledger, payments, education_pay, settlement, risk, audit 
TO postgres, anon, authenticated, service_role;

-- ============================================================================
-- 01. PARTIES DOMAIN (Central Ownership Supertype)
-- ============================================================================
DO $$ BEGIN
    CREATE TYPE parties.party_type_enum AS ENUM (
        'person', 'institution', 'merchant', 'agent', 'company', 'government', 'platform'
    );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE parties.party_status_enum AS ENUM (
        'pending_verification', 'active', 'restricted', 'frozen', 'deactivated'
    );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS parties.parties (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    party_type parties.party_type_enum NOT NULL,
    display_name VARCHAR(255) NOT NULL,
    legal_name VARCHAR(255) NOT NULL,
    country_code CHAR(2) NOT NULL DEFAULT 'BD',
    status parties.party_status_enum NOT NULL DEFAULT 'pending_verification',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS parties.institutions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    party_id UUID NOT NULL UNIQUE REFERENCES parties.parties(id) ON DELETE RESTRICT,
    education_institution_id UUID NOT NULL UNIQUE,
    legal_name VARCHAR(255) NOT NULL,
    trade_license_encrypted TEXT,
    trade_license_hash VARCHAR(64),
    tin_encrypted TEXT,
    bin_encrypted TEXT,
    kyb_status VARCHAR(50) NOT NULL DEFAULT 'PENDING',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS parties.merchants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    party_id UUID NOT NULL UNIQUE REFERENCES parties.parties(id) ON DELETE RESTRICT,
    merchant_code VARCHAR(32) NOT NULL UNIQUE,
    merchant_category_code CHAR(4) NOT NULL,
    business_name VARCHAR(255) NOT NULL,
    business_type VARCHAR(64) NOT NULL,
    kyb_status VARCHAR(50) NOT NULL DEFAULT 'PENDING',
    onboarding_status VARCHAR(50) NOT NULL DEFAULT 'INCOMPLETE',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================================
-- 02. IDENTITY DOMAIN (Users, Credentials & Minor Controls)
-- ============================================================================
DO $$ BEGIN
    CREATE TYPE identity.user_status_enum AS ENUM (
        'active', 'restricted', 'frozen', 'closed'
    );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS identity.users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    party_id UUID NOT NULL UNIQUE REFERENCES parties.parties(id) ON DELETE RESTRICT,
    auth_user_id UUID UNIQUE,
    primary_phone VARCHAR(20) NOT NULL UNIQUE,
    phone_verified_at TIMESTAMPTZ,
    email VARCHAR(255),
    email_verified_at TIMESTAMPTZ,
    status identity.user_status_enum NOT NULL DEFAULT 'active',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS identity.guardian_relationships (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    guardian_user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
    minor_user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
    education_student_id UUID,
    relationship_type VARCHAR(50) NOT NULL,
    verification_method VARCHAR(50) NOT NULL,
    verified_at TIMESTAMPTZ,
    consent_status VARCHAR(30) NOT NULL DEFAULT 'PENDING',
    consent_version VARCHAR(20) NOT NULL,
    valid_from TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    valid_until TIMESTAMPTZ,
    status VARCHAR(30) NOT NULL DEFAULT 'ACTIVE',
    CONSTRAINT uq_guardian_minor UNIQUE (guardian_user_id, minor_user_id),
    CONSTRAINT chk_guardian_minor_not_same CHECK (guardian_user_id != minor_user_id)
);

CREATE TABLE IF NOT EXISTS identity.minor_spending_controls (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    guardian_relationship_id UUID NOT NULL REFERENCES identity.guardian_relationships(id) ON DELETE CASCADE,
    minor_party_id UUID NOT NULL REFERENCES parties.parties(id) ON DELETE RESTRICT,
    per_transaction_limit_minor BIGINT NOT NULL DEFAULT 50000,
    daily_limit_minor BIGINT NOT NULL DEFAULT 150000,
    monthly_limit_minor BIGINT NOT NULL DEFAULT 1000000,
    p2p_allowed BOOLEAN NOT NULL DEFAULT FALSE,
    requires_guardian_approval_above_minor BIGINT DEFAULT 100000,
    blocked_categories JSONB NOT NULL DEFAULT '["GAMING", "ADULT", "CRYPTO"]'::jsonb,
    status VARCHAR(30) NOT NULL DEFAULT 'ACTIVE',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================================
-- 03. ACCOUNTS DOMAIN (Wallets, Bank Links & Restrictions)
-- ============================================================================
DO $$ BEGIN
    CREATE TYPE accounts.account_type_enum AS ENUM (
        'wallet', 'merchant', 'institution', 'agent', 'settlement', 'clearing', 'escrow'
    );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE accounts.account_status_enum AS ENUM (
        'pending', 'active', 'frozen', 'closed'
    );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS accounts.financial_accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    party_id UUID NOT NULL REFERENCES parties.parties(id) ON DELETE RESTRICT,
    account_number VARCHAR(32) NOT NULL UNIQUE,
    account_type accounts.account_type_enum NOT NULL,
    currency CHAR(3) NOT NULL DEFAULT 'BDT',
    status accounts.account_status_enum NOT NULL DEFAULT 'active',
    opened_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    closed_at TIMESTAMPTZ,
    CONSTRAINT chk_account_currency CHECK (currency IN ('BDT', 'USD'))
);

CREATE TABLE IF NOT EXISTS accounts.wallet_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    financial_account_id UUID NOT NULL UNIQUE REFERENCES accounts.financial_accounts(id) ON DELETE RESTRICT,
    wallet_number VARCHAR(20) NOT NULL UNIQUE,
    kyc_level VARCHAR(20) NOT NULL DEFAULT 'TIER_1',
    tier_id UUID,
    is_minor_wallet BOOLEAN NOT NULL DEFAULT FALSE,
    opened_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS accounts.linked_bank_accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    party_id UUID NOT NULL REFERENCES parties.parties(id) ON DELETE RESTRICT,
    bank_code VARCHAR(30) NOT NULL,
    branch_code VARCHAR(30),
    routing_number VARCHAR(20),
    account_number_encrypted TEXT NOT NULL,
    account_number_hash VARCHAR(64) NOT NULL,
    account_last4 CHAR(4) NOT NULL,
    account_holder_name VARCHAR(255) NOT NULL,
    account_type VARCHAR(30) NOT NULL DEFAULT 'SAVINGS',
    provider_token_encrypted TEXT,
    verification_status VARCHAR(30) NOT NULL DEFAULT 'VERIFIED',
    verified_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    is_default BOOLEAN NOT NULL DEFAULT FALSE,
    status VARCHAR(30) NOT NULL DEFAULT 'ACTIVE',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================================
-- 04. LEDGER DOMAIN (Double-Entry Engine, Immutability & Controls)
-- ============================================================================
DO $$ BEGIN
    CREATE TYPE ledger.account_class_enum AS ENUM (
        'asset', 'liability', 'equity', 'income', 'expense'
    );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE ledger.normal_balance_enum AS ENUM (
        'debit', 'credit'
    );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE ledger.journal_status_enum AS ENUM (
        'DRAFT', 'POSTED', 'REVERSED'
    );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS ledger.ledger_accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    account_code VARCHAR(64) NOT NULL UNIQUE,
    account_name VARCHAR(255) NOT NULL,
    account_class ledger.account_class_enum NOT NULL,
    normal_balance ledger.normal_balance_enum NOT NULL,
    currency CHAR(3) NOT NULL DEFAULT 'BDT',
    parent_account_id UUID REFERENCES ledger.ledger_accounts(id) ON DELETE RESTRICT,
    financial_account_id UUID UNIQUE REFERENCES accounts.financial_accounts(id) ON DELETE RESTRICT,
    is_control_account BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS ledger.journal_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    journal_number VARCHAR(64) NOT NULL UNIQUE,
    transaction_id UUID NOT NULL,
    idempotency_key VARCHAR(128) NOT NULL UNIQUE,
    entry_type VARCHAR(64) NOT NULL,
    currency CHAR(3) NOT NULL DEFAULT 'BDT',
    description TEXT NOT NULL,
    effective_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    posted_at TIMESTAMPTZ,
    reversal_of_entry_id UUID REFERENCES ledger.journal_entries(id) ON DELETE RESTRICT,
    status ledger.journal_status_enum NOT NULL DEFAULT 'DRAFT',
    created_by VARCHAR(64) NOT NULL DEFAULT 'SYSTEM_POSTING_PROCEDURE',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS ledger.journal_lines (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    journal_entry_id UUID NOT NULL REFERENCES ledger.journal_entries(id) ON DELETE RESTRICT,
    ledger_account_id UUID NOT NULL REFERENCES ledger.ledger_accounts(id) ON DELETE RESTRICT,
    line_number INTEGER NOT NULL,
    direction ledger.normal_balance_enum NOT NULL,
    amount_minor BIGINT NOT NULL,
    currency CHAR(3) NOT NULL DEFAULT 'BDT',
    party_id UUID REFERENCES parties.parties(id) ON DELETE RESTRICT,
    financial_account_id UUID REFERENCES accounts.financial_accounts(id) ON DELETE RESTRICT,
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_journal_line_amount_positive CHECK (amount_minor > 0),
    CONSTRAINT uq_journal_line_number UNIQUE (journal_entry_id, line_number)
);

CREATE TABLE IF NOT EXISTS ledger.account_holds (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    financial_account_id UUID NOT NULL REFERENCES accounts.financial_accounts(id) ON DELETE RESTRICT,
    transaction_id UUID NOT NULL,
    amount_minor BIGINT NOT NULL,
    currency CHAR(3) NOT NULL DEFAULT 'BDT',
    hold_reason VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMPTZ NOT NULL,
    released_at TIMESTAMPTZ,
    status VARCHAR(30) NOT NULL DEFAULT 'HELD',
    CONSTRAINT chk_hold_amount_positive CHECK (amount_minor > 0)
);

CREATE TABLE IF NOT EXISTS ledger.account_balances (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ledger_account_id UUID NOT NULL UNIQUE REFERENCES ledger.ledger_accounts(id) ON DELETE RESTRICT,
    posted_debit_minor BIGINT NOT NULL DEFAULT 0,
    posted_credit_minor BIGINT NOT NULL DEFAULT 0,
    pending_debit_minor BIGINT NOT NULL DEFAULT 0,
    pending_credit_minor BIGINT NOT NULL DEFAULT 0,
    net_posted_minor BIGINT NOT NULL DEFAULT 0,
    version BIGINT NOT NULL DEFAULT 0,
    calculated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_balance_non_negative_counters CHECK (
        posted_debit_minor >= 0 AND 
        posted_credit_minor >= 0 AND 
        pending_debit_minor >= 0 AND 
        pending_credit_minor >= 0
    )
);

-- ============================================================================
-- 05. PAYMENTS & TRANSACTION ENGINE
-- ============================================================================
DO $$ BEGIN
    CREATE TYPE payments.transaction_type_enum AS ENUM (
        'p2p', 'fee', 'salary', 'subscription', 'cash_in', 'cash_out', 'bill', 'merchant', 'refund', 'institution_transfer'
    );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE payments.transaction_status_enum AS ENUM (
        'created', 'quoted', 'authorized', 'processing', 'pending', 'succeeded', 'failed', 'reversed'
    );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS payments.financial_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    public_reference VARCHAR(32) NOT NULL UNIQUE,
    transaction_type payments.transaction_type_enum NOT NULL,
    initiator_party_id UUID NOT NULL REFERENCES parties.parties(id) ON DELETE RESTRICT,
    source_account_id UUID REFERENCES accounts.financial_accounts(id) ON DELETE RESTRICT,
    destination_account_id UUID REFERENCES accounts.financial_accounts(id) ON DELETE RESTRICT,
    amount_minor BIGINT NOT NULL,
    fee_minor BIGINT NOT NULL DEFAULT 0,
    vat_minor BIGINT NOT NULL DEFAULT 0,
    currency CHAR(3) NOT NULL DEFAULT 'BDT',
    status payments.transaction_status_enum NOT NULL DEFAULT 'created',
    channel VARCHAR(30) NOT NULL DEFAULT 'mobile',
    idempotency_key VARCHAR(128) NOT NULL UNIQUE,
    device_id UUID,
    parent_transaction_id UUID REFERENCES payments.financial_transactions(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMPTZ,
    CONSTRAINT chk_txn_amount_positive CHECK (amount_minor > 0),
    CONSTRAINT chk_txn_fee_non_negative CHECK (fee_minor >= 0 AND vat_minor >= 0)
);

CREATE TABLE IF NOT EXISTS payments.transaction_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    transaction_id UUID NOT NULL REFERENCES payments.financial_transactions(id) ON DELETE CASCADE,
    event_type VARCHAR(64) NOT NULL,
    previous_status payments.transaction_status_enum,
    new_status payments.transaction_status_enum NOT NULL,
    actor_party_id UUID REFERENCES parties.parties(id) ON DELETE RESTRICT,
    actor_type VARCHAR(32) NOT NULL DEFAULT 'SYSTEM',
    reason_code VARCHAR(64),
    metadata_jsonb JSONB NOT NULL DEFAULT '{}'::jsonb,
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================================
-- 06. EDUCATION PAY DOMAIN (Fee Payments, Allocations & Payroll)
-- ============================================================================
CREATE TABLE IF NOT EXISTS education_pay.fee_payment_intents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    institution_id UUID NOT NULL REFERENCES parties.institutions(id) ON DELETE RESTRICT,
    education_invoice_id UUID NOT NULL,
    education_student_id UUID NOT NULL,
    payer_party_id UUID NOT NULL REFERENCES parties.parties(id) ON DELETE RESTRICT,
    amount_due_minor BIGINT NOT NULL,
    amount_to_pay_minor BIGINT NOT NULL,
    currency CHAR(3) NOT NULL DEFAULT 'BDT',
    expires_at TIMESTAMPTZ NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING',
    transaction_id UUID REFERENCES payments.financial_transactions(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_fee_pay_amount_positive CHECK (amount_to_pay_minor > 0)
);

CREATE TABLE IF NOT EXISTS education_pay.fee_payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    institution_id UUID NOT NULL REFERENCES parties.institutions(id) ON DELETE RESTRICT,
    education_invoice_id UUID NOT NULL,
    education_student_id UUID NOT NULL,
    payer_party_id UUID NOT NULL REFERENCES parties.parties(id) ON DELETE RESTRICT,
    transaction_id UUID NOT NULL UNIQUE REFERENCES payments.financial_transactions(id) ON DELETE RESTRICT,
    amount_minor BIGINT NOT NULL,
    currency CHAR(3) NOT NULL DEFAULT 'BDT',
    payment_method VARCHAR(50) NOT NULL DEFAULT 'WALLET',
    paid_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    status VARCHAR(30) NOT NULL DEFAULT 'COMPLETED'
);

CREATE TABLE IF NOT EXISTS education_pay.fee_payment_allocations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    fee_payment_id UUID NOT NULL REFERENCES education_pay.fee_payments(id) ON DELETE CASCADE,
    education_invoice_item_id UUID NOT NULL,
    allocated_amount_minor BIGINT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_allocated_amount_positive CHECK (allocated_amount_minor > 0)
);

CREATE TABLE IF NOT EXISTS education_pay.payroll_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    institution_id UUID NOT NULL REFERENCES parties.institutions(id) ON DELETE RESTRICT,
    payroll_code VARCHAR(64) NOT NULL UNIQUE,
    period_start DATE NOT NULL,
    period_end DATE NOT NULL,
    currency CHAR(3) NOT NULL DEFAULT 'BDT',
    total_gross_minor BIGINT NOT NULL,
    total_deduction_minor BIGINT NOT NULL,
    total_net_minor BIGINT NOT NULL,
    employee_count INTEGER NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'DRAFT',
    maker_user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
    checker_user_id UUID REFERENCES identity.users(id) ON DELETE RESTRICT,
    approved_at TIMESTAMPTZ,
    scheduled_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_maker_checker_not_same CHECK (maker_user_id != checker_user_id)
);

CREATE TABLE IF NOT EXISTS education_pay.payroll_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    payroll_run_id UUID NOT NULL REFERENCES education_pay.payroll_runs(id) ON DELETE CASCADE,
    education_staff_employment_id UUID NOT NULL,
    staff_party_id UUID NOT NULL REFERENCES parties.parties(id) ON DELETE RESTRICT,
    gross_minor BIGINT NOT NULL,
    bonus_minor BIGINT NOT NULL DEFAULT 0,
    deduction_minor BIGINT NOT NULL DEFAULT 0,
    net_minor BIGINT NOT NULL,
    destination_account_id UUID NOT NULL REFERENCES accounts.financial_accounts(id) ON DELETE RESTRICT,
    transaction_id UUID UNIQUE REFERENCES payments.financial_transactions(id) ON DELETE RESTRICT,
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING',
    failure_code VARCHAR(64),
    paid_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_payroll_staff_per_run UNIQUE (payroll_run_id, education_staff_employment_id)
);

-- ============================================================================
-- 07. TRIGGERS: IMMUTABILITY & DOUBLE-ENTRY VERIFICATION
-- ============================================================================
CREATE OR REPLACE FUNCTION ledger.fn_guard_immutable_ledger()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'CRITICAL SECURITY VIOLATION: Deletion of journal entries or lines is strictly prohibited. Use reversal entries.';
    END IF;

    IF TG_OP = 'UPDATE' THEN
        IF OLD.status = 'POSTED' THEN
            RAISE EXCEPTION 'CRITICAL ACCOUNTING VIOLATION: Journal Entry % is already POSTED and immutable.', OLD.journal_number;
        END IF;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_guard_journal_entries ON ledger.journal_entries;
CREATE TRIGGER trg_guard_journal_entries
BEFORE UPDATE OR DELETE ON ledger.journal_entries
FOR EACH ROW EXECUTE FUNCTION ledger.fn_guard_immutable_ledger();

DROP TRIGGER IF EXISTS trg_guard_journal_lines ON ledger.journal_lines;
CREATE TRIGGER trg_guard_journal_lines
BEFORE UPDATE OR DELETE ON ledger.journal_lines
FOR EACH ROW EXECUTE FUNCTION ledger.fn_guard_immutable_ledger();

CREATE OR REPLACE FUNCTION ledger.fn_verify_journal_balance_on_post()
RETURNS TRIGGER AS $$
DECLARE
    v_debit_total BIGINT := 0;
    v_credit_total BIGINT := 0;
    v_line_count INTEGER := 0;
BEGIN
    IF NEW.status = 'POSTED' AND (OLD.status IS NULL OR OLD.status != 'POSTED') THEN
        SELECT 
            COALESCE(SUM(CASE WHEN direction = 'debit' THEN amount_minor ELSE 0 END), 0),
            COALESCE(SUM(CASE WHEN direction = 'credit' THEN amount_minor ELSE 0 END), 0),
            COUNT(*)
        INTO v_debit_total, v_credit_total, v_line_count
        FROM ledger.journal_lines
        WHERE journal_entry_id = NEW.id;

        IF v_line_count < 2 THEN
            RAISE EXCEPTION 'A double-entry journal must possess at least 2 balanced legs. Found % lines.', v_line_count;
        END IF;

        IF v_debit_total != v_credit_total THEN
            RAISE EXCEPTION 'DOUBLE-ENTRY BALANCING FAILED on Journal %: Debit Total (%) != Credit Total (%). Difference: %',
                NEW.journal_number, v_debit_total, v_credit_total, (v_debit_total - v_credit_total);
        END IF;

        NEW.posted_at := CURRENT_TIMESTAMP;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_verify_journal_balance ON ledger.journal_entries;
CREATE TRIGGER trg_verify_journal_balance
BEFORE UPDATE ON ledger.journal_entries
FOR EACH ROW EXECUTE FUNCTION ledger.fn_verify_journal_balance_on_post();

-- ============================================================================
-- 08. STORED PROCEDURE: ATOMIC TRANSACTION JOURNAL POSTING
-- ============================================================================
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
    v_elem JSONB;
    v_idx INTEGER := 1;
    v_ledger_acc RECORD;
BEGIN
    v_journal_num := 'JRN-' || TO_CHAR(CURRENT_TIMESTAMP, 'YYYYMMDD') || '-' || SUBSTRING(p_idempotency_key FROM 1 FOR 8);

    INSERT INTO ledger.journal_entries (
        journal_number,
        transaction_id,
        idempotency_key,
        entry_type,
        currency,
        description,
        status
    ) VALUES (
        v_journal_num,
        p_transaction_id,
        p_idempotency_key,
        p_entry_type,
        p_currency,
        p_description,
        'DRAFT'
    ) RETURNING id INTO v_journal_id;

    FOR v_elem IN SELECT * FROM jsonb_array_elements(p_lines)
    LOOP
        INSERT INTO ledger.journal_lines (
            journal_entry_id,
            ledger_account_id,
            line_number,
            direction,
            amount_minor,
            currency,
            party_id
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

    -- Update to POSTED (Triggers balancing check trigger)
    UPDATE ledger.journal_entries
    SET status = 'POSTED'
    WHERE id = v_journal_id;

    -- Update materialized account balances projection with row locks
    FOR v_elem IN SELECT * FROM jsonb_array_elements(p_lines)
    LOOP
        PERFORM 1 FROM ledger.account_balances
        WHERE ledger_account_id = (v_elem->>'account_id')::UUID
        FOR UPDATE;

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
END;
$$;

-- ============================================================================
-- 09. INITIAL SEED DATA: PLATFORM PARTY & CHART OF ACCOUNTS (COA)
-- ============================================================================
INSERT INTO parties.parties (id, party_type, display_name, legal_name, country_code, status)
VALUES (
    '00000000-0000-0000-0000-000000000001',
    'platform',
    'BrainCampus EduPay Platform',
    'BrainCampus Technologies Ltd.',
    'BD',
    'active'
) ON CONFLICT (id) DO NOTHING;

INSERT INTO ledger.ledger_accounts (id, account_code, account_name, account_class, normal_balance, currency, is_control_account, is_active)
VALUES 
    ('10000000-0000-0000-0000-000000001010', '1010-ESCROW-BANK-ASSET', 'Partner Bank Escrow & Clearing Asset', 'asset', 'debit', 'BDT', TRUE, TRUE),
    ('10000000-0000-0000-0000-000000001020', '1020-NPSB-BINIMOY-CLEARING', 'National Payment Switch Clearing Asset', 'asset', 'debit', 'BDT', TRUE, TRUE),
    ('20000000-0000-0000-0000-000000002010', '2010-CUSTOMER-WALLET-LIABILITY', 'Customer Wallet Deposits Liability', 'liability', 'credit', 'BDT', TRUE, TRUE),
    ('20000000-0000-0000-0000-000000002020', '2020-SCHOOL-FEE-SETTLEMENT-PAYABLE', 'School Fee Collections Settlement Payable', 'liability', 'credit', 'BDT', TRUE, TRUE),
    ('20000000-0000-0000-0000-000000002030', '2030-MERCHANT-SETTLEMENT-PAYABLE', 'Merchant & Canteen Settlement Payable', 'liability', 'credit', 'BDT', TRUE, TRUE),
    ('20000000-0000-0000-0000-000000002040', '2040-AGENT-FLOAT-LIABILITY', 'Agent Digital Float Liability', 'liability', 'credit', 'BDT', TRUE, TRUE),
    ('20000000-0000-0000-0000-000000002090', '2090-UNRESOLVED-SUSPENSE-ACCOUNT', 'Temporary Unreconciled Suspense Liability', 'liability', 'credit', 'BDT', TRUE, TRUE),
    ('40000000-0000-0000-0000-000000004010', '4010-PAYMENT-FEE-INCOME', 'Platform Payment Processing Fee Income', 'income', 'credit', 'BDT', TRUE, TRUE),
    ('40000000-0000-0000-0000-000000004020', '4020-EDUNEX-SUBSCRIPTION-REVENUE', 'EduNex SaaS Platform Subscription Revenue', 'income', 'credit', 'BDT', TRUE, TRUE)
ON CONFLICT (account_code) DO NOTHING;

INSERT INTO ledger.account_balances (ledger_account_id, posted_debit_minor, posted_credit_minor, net_posted_minor, version)
SELECT id, 0, 0, 0, 0
FROM ledger.ledger_accounts
ON CONFLICT (ledger_account_id) DO NOTHING;

-- Grant permissions on newly created tables, sequences, and routines
GRANT ALL ON ALL TABLES IN SCHEMA identity, parties, accounts, ledger, payments, education_pay, settlement, risk, audit TO postgres, anon, authenticated, service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA identity, parties, accounts, ledger, payments, education_pay, settlement, risk, audit TO postgres, anon, authenticated, service_role;
GRANT ALL ON ALL ROUTINES IN SCHEMA identity, parties, accounts, ledger, payments, education_pay, settlement, risk, audit TO postgres, anon, authenticated, service_role;
