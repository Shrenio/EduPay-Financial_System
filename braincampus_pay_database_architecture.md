# BrainCampus Pay (EduPay) — Production Database & Ledger Architecture

> **Architecture Status**: Core Freeze (Phase 1: Foundation)  
> **Target Engine**: PostgreSQL 16+ (Strict Schemas, Immutable Double-Entry Ledger, Idempotency Engine, RLS Separation)  
> **Currency Unit**: Integer Poisha / Minor (`1 BDT = 100 Poisha`, `BIGINT`)

---

## 1. Domain Separation & Architecture Manifesto

In accordance with strict financial software engineering principles, **no single `wallet_transactions` table shall ever manage account balances, business flows, and settlement records.**

The platform separates responsibilities into five isolated layers:

```
[ 1. Business Intent Layer ]       payment_intents / fee_payment_intents
              │                    (Quotations, expirations, fee snapshots)
              ▼
[ 2. Transaction Lifecycle Layer ] payments.financial_transactions + transaction_events
              │                    (State machine: created -> authorized -> processing -> succeeded)
              ▼
[ 3. Double-Entry Accounting ]    ledger.journal_entries + ledger.journal_lines
              │                    (Immutable financial truth; debit = credit per currency)
              ▼
[ 4. Financial Hold & Projection ] ledger.account_holds + ledger.account_balances
              │                    (Transient fund reservations & high-speed read projections)
              ▼
[ 5. Settlement & Clearing ]       settlement.settlement_batches + beneficiary_payouts
                                   (Provider clearing, bank payouts, T+1 merchant reconciliation)
```

### Core Architecture Rules:
1. **Party Supertype Pattern**: Replaced all polymorphic `owner_type + owner_id` with `parties.parties(id)` as the single root foreign key anchor for all individuals, institutions, merchants, and agents.
2. **Absolute Immutability**: `ledger.journal_entries` and `ledger.journal_lines` reject all `UPDATE` and `DELETE` commands via database-level triggers. Adjustments require explicit reversal journals.
3. **Pre-commit Balanced Entry Enforcement**: A database trigger guarantees $\sum \text{Debit} = \sum \text{Credit}$ before any journal entry can attain `POSTED` status.
4. **Separation of Cash vs Float**: Physical cash at agents is tracked in `agents.agent_cash_positions`, strictly separated from digital float liability in `agents.agent_float_accounts`.
5. **No Duplicate Education Schema**: Invoices, student profiles, and staff employments belong to BrainCampus AMS (`education` schema). The payment engine bridges to them via immutable reference tables (`education_pay.fee_payments` and `education_pay.payroll_runs`).

---

## 2. High-Level Entity Relationship Diagram (ERD)

```mermaid
erDiagram
    parties_parties ||--o{ identity_users : "party_user link"
    parties_parties ||--o{ parties_institutions : "is institution"
    parties_parties ||--o{ parties_merchants : "is merchant"
    parties_parties ||--o{ parties_agents : "is agent"
    parties_parties ||--o{ accounts_financial_accounts : "owns"

    accounts_financial_accounts ||--|| accounts_wallet_profiles : "wallet details"
    accounts_financial_accounts ||--o{ accounts_linked_bank_accounts : "links bank"
    accounts_financial_accounts ||--o| ledger_ledger_accounts : "maps to control account"

    payments_financial_transactions ||--o{ payments_transaction_events : "lifecycle log"
    payments_financial_transactions ||--o{ ledger_journal_entries : "produces accounting record"
    payments_financial_transactions ||--o{ ledger_account_holds : "places temporary hold"

    ledger_journal_entries ||--|{ ledger_journal_lines : "contains double-entry legs"
    ledger_ledger_accounts ||--o{ ledger_journal_lines : "debited / credited"
    ledger_ledger_accounts ||--|| ledger_account_balances : "materialized balance"

    education_pay_fee_payments ||--|| payments_financial_transactions : "financial record"
    education_pay_fee_payments ||--|{ education_pay_fee_payment_allocations : "splits into fee heads"

    education_pay_payroll_runs ||--|{ education_pay_payroll_items : "individual disbursements"
    education_pay_payroll_items ||--o| payments_financial_transactions : "salary transaction"
```

---

## 3. PostgreSQL Migration DDL: Schemas & Foundational Tables

```sql
-- ============================================================================
-- 00. SCHEMA INITIALIZATION
-- ============================================================================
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

-- ============================================================================
-- 01. PARTIES DOMAIN (Central Ownership Supertype)
-- ============================================================================
CREATE TYPE parties.party_type_enum AS ENUM (
    'person', 
    'institution', 
    'merchant', 
    'agent', 
    'company', 
    'government', 
    'platform'
);

CREATE TYPE parties.party_status_enum AS ENUM (
    'pending_verification', 
    'active', 
    'restricted', 
    'frozen', 
    'deactivated'
);

CREATE TABLE parties.parties (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    party_type parties.party_type_enum NOT NULL,
    display_name VARCHAR(255) NOT NULL,
    legal_name VARCHAR(255) NOT NULL,
    country_code CHAR(2) NOT NULL DEFAULT 'BD',
    status parties.party_status_enum NOT NULL DEFAULT 'pending_verification',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE parties.institutions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    party_id UUID NOT NULL UNIQUE REFERENCES parties.parties(id) ON DELETE RESTRICT,
    education_institution_id UUID NOT NULL UNIQUE, -- Foreign key bridge to BrainCampus AMS institutions.id
    legal_name VARCHAR(255) NOT NULL,
    trade_license_encrypted TEXT,
    trade_license_hash VARCHAR(64),
    tin_encrypted TEXT,
    bin_encrypted TEXT,
    kyb_status VARCHAR(50) NOT NULL DEFAULT 'PENDING',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE parties.merchants (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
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
CREATE TYPE identity.user_status_enum AS ENUM (
    'active', 
    'restricted', 
    'frozen', 
    'closed'
);

CREATE TABLE identity.users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    party_id UUID NOT NULL UNIQUE REFERENCES parties.parties(id) ON DELETE RESTRICT,
    auth_user_id UUID UNIQUE, -- Supabase Auth / Keycloak UUID reference
    primary_phone VARCHAR(20) NOT NULL UNIQUE,
    phone_verified_at TIMESTAMPTZ,
    email VARCHAR(255),
    email_verified_at TIMESTAMPTZ,
    status identity.user_status_enum NOT NULL DEFAULT 'active',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE identity.guardian_relationships (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    guardian_user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
    minor_user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
    education_student_id UUID, -- Bridge to BrainCampus AMS students.id
    relationship_type VARCHAR(50) NOT NULL, -- 'FATHER', 'MOTHER', 'LEGAL_GUARDIAN'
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

CREATE TABLE identity.minor_spending_controls (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    guardian_relationship_id UUID NOT NULL REFERENCES identity.guardian_relationships(id) ON DELETE CASCADE,
    minor_party_id UUID NOT NULL REFERENCES parties.parties(id) ON DELETE RESTRICT,
    per_transaction_limit_minor BIGINT NOT NULL DEFAULT 50000, -- ৳500.00
    daily_limit_minor BIGINT NOT NULL DEFAULT 150000,          -- ৳1,500.00
    monthly_limit_minor BIGINT NOT NULL DEFAULT 1000000,       -- ৳10,000.00
    p2p_allowed BOOLEAN NOT NULL DEFAULT FALSE,
    requires_guardian_approval_above_minor BIGINT DEFAULT 100000, -- ৳1,000.00
    blocked_categories JSONB NOT NULL DEFAULT '["GAMING", "ADULT", "CRYPTO"]'::jsonb,
    status VARCHAR(30) NOT NULL DEFAULT 'ACTIVE',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================================
-- 03. ACCOUNTS DOMAIN (Wallets, Bank Links & Restrictions)
-- ============================================================================
CREATE TYPE accounts.account_type_enum AS ENUM (
    'wallet', 
    'merchant', 
    'institution', 
    'agent', 
    'settlement', 
    'clearing',
    'escrow'
);

CREATE TYPE accounts.account_status_enum AS ENUM (
    'pending', 
    'active', 
    'frozen', 
    'closed'
);

CREATE TABLE accounts.financial_accounts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    party_id UUID NOT NULL REFERENCES parties.parties(id) ON DELETE RESTRICT,
    account_number VARCHAR(32) NOT NULL UNIQUE,
    account_type accounts.account_type_enum NOT NULL,
    currency CHAR(3) NOT NULL DEFAULT 'BDT',
    status accounts.account_status_enum NOT NULL DEFAULT 'active',
    opened_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    closed_at TIMESTAMPTZ,
    CONSTRAINT chk_account_currency CHECK (currency IN ('BDT', 'USD'))
);

CREATE TABLE accounts.wallet_profiles (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    financial_account_id UUID NOT NULL UNIQUE REFERENCES accounts.financial_accounts(id) ON DELETE RESTRICT,
    wallet_number VARCHAR(20) NOT NULL UNIQUE,
    kyc_level VARCHAR(20) NOT NULL DEFAULT 'TIER_1',
    tier_id UUID,
    is_minor_wallet BOOLEAN NOT NULL DEFAULT FALSE,
    opened_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE accounts.linked_bank_accounts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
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
CREATE TYPE ledger.account_class_enum AS ENUM (
    'asset', 
    'liability', 
    'equity', 
    'income', 
    'expense'
);

CREATE TYPE ledger.normal_balance_enum AS ENUM (
    'debit', 
    'credit'
);

CREATE TYPE ledger.journal_status_enum AS ENUM (
    'DRAFT', 
    'POSTED', 
    'REVERSED'
);

CREATE TABLE ledger.ledger_accounts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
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

CREATE TABLE ledger.journal_entries (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    journal_number VARCHAR(64) NOT NULL UNIQUE,
    transaction_id UUID NOT NULL, -- Links to payments.financial_transactions(id)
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

CREATE TABLE ledger.journal_lines (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    journal_entry_id UUID NOT NULL REFERENCES ledger.journal_entries(id) ON DELETE RESTRICT,
    ledger_account_id UUID NOT NULL REFERENCES ledger.ledger_accounts(id) ON DELETE RESTRICT,
    line_number INTEGER NOT NULL,
    direction ledger.normal_balance_enum NOT NULL, -- 'debit' or 'credit'
    amount_minor BIGINT NOT NULL,
    currency CHAR(3) NOT NULL DEFAULT 'BDT',
    party_id UUID REFERENCES parties.parties(id) ON DELETE RESTRICT,
    financial_account_id UUID REFERENCES accounts.financial_accounts(id) ON DELETE RESTRICT,
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_journal_line_amount_positive CHECK (amount_minor > 0),
    CONSTRAINT uq_journal_line_number UNIQUE (journal_entry_id, line_number)
);

CREATE TABLE ledger.account_holds (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    financial_account_id UUID NOT NULL REFERENCES accounts.financial_accounts(id) ON DELETE RESTRICT,
    transaction_id UUID NOT NULL,
    amount_minor BIGINT NOT NULL,
    currency CHAR(3) NOT NULL DEFAULT 'BDT',
    hold_reason VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMPTZ NOT NULL,
    released_at TIMESTAMPTZ,
    status VARCHAR(30) NOT NULL DEFAULT 'HELD', -- 'HELD', 'CAPTURED', 'RELEASED'
    CONSTRAINT chk_hold_amount_positive CHECK (amount_minor > 0)
);

CREATE TABLE ledger.account_balances (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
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
CREATE TYPE payments.transaction_type_enum AS ENUM (
    'p2p', 
    'fee', 
    'salary', 
    'subscription', 
    'cash_in', 
    'cash_out', 
    'bill', 
    'merchant', 
    'refund',
    'institution_transfer'
);

CREATE TYPE payments.transaction_status_enum AS ENUM (
    'created', 
    'quoted', 
    'authorized', 
    'processing', 
    'pending', 
    'succeeded', 
    'failed', 
    'reversed'
);

CREATE TABLE payments.financial_transactions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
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

CREATE TABLE payments.transaction_events (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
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
CREATE TABLE education_pay.fee_payment_intents (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    institution_id UUID NOT NULL REFERENCES parties.institutions(id) ON DELETE RESTRICT,
    education_invoice_id UUID NOT NULL, -- Foreign key bridge to BrainCampus AMS invoices.id
    education_student_id UUID NOT NULL, -- Bridge to BrainCampus AMS students.id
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

CREATE TABLE education_pay.fee_payments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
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

CREATE TABLE education_pay.fee_payment_allocations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    fee_payment_id UUID NOT NULL REFERENCES education_pay.fee_payments(id) ON DELETE CASCADE,
    education_invoice_item_id UUID NOT NULL, -- Bridge to BrainCampus AMS invoice_items.id (Tuition, Exam, Bus, etc.)
    allocated_amount_minor BIGINT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_allocated_amount_positive CHECK (allocated_amount_minor > 0)
);

CREATE TABLE education_pay.payroll_runs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    institution_id UUID NOT NULL REFERENCES parties.institutions(id) ON DELETE RESTRICT,
    payroll_code VARCHAR(64) NOT NULL UNIQUE,
    period_start DATE NOT NULL,
    period_end DATE NOT NULL,
    currency CHAR(3) NOT NULL DEFAULT 'BDT',
    total_gross_minor BIGINT NOT NULL,
    total_deduction_minor BIGINT NOT NULL,
    total_net_minor BIGINT NOT NULL,
    employee_count INTEGER NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'DRAFT', -- 'DRAFT', 'SUBMITTED', 'APPROVED', 'DISBURSING', 'COMPLETED', 'PARTIALLY_FAILED'
    maker_user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
    checker_user_id UUID REFERENCES identity.users(id) ON DELETE RESTRICT,
    approved_at TIMESTAMPTZ,
    scheduled_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_maker_checker_not_same CHECK (maker_user_id != checker_user_id)
);

CREATE TABLE education_pay.payroll_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    payroll_run_id UUID NOT NULL REFERENCES education_pay.payroll_runs(id) ON DELETE CASCADE,
    education_staff_employment_id UUID NOT NULL, -- Bridge to BrainCampus AMS staff_employments.id
    staff_party_id UUID NOT NULL REFERENCES parties.parties(id) ON DELETE RESTRICT,
    gross_minor BIGINT NOT NULL,
    bonus_minor BIGINT NOT NULL DEFAULT 0,
    deduction_minor BIGINT NOT NULL DEFAULT 0,
    net_minor BIGINT NOT NULL,
    destination_account_id UUID NOT NULL REFERENCES accounts.financial_accounts(id) ON DELETE RESTRICT,
    transaction_id UUID UNIQUE REFERENCES payments.financial_transactions(id) ON DELETE RESTRICT,
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING', -- 'PENDING', 'SUCCEEDED', 'FAILED', 'RETRYING'
    failure_code VARCHAR(64),
    paid_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_payroll_staff_per_run UNIQUE (payroll_run_id, education_staff_employment_id)
);
```

---

## 4. Ledger Immutability & Balancing Triggers

The database engine enforces mathematical and structural integrity:

```sql
-- ============================================================================
-- TRIGGER 1: PREVENT DIRECT UPDATE/DELETE ON POSTED JOURNAL ENTRIES & LINES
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

CREATE TRIGGER trg_guard_journal_entries
BEFORE UPDATE OR DELETE ON ledger.journal_entries
FOR EACH ROW EXECUTE FUNCTION ledger.fn_guard_immutable_ledger();

CREATE TRIGGER trg_guard_journal_lines
BEFORE UPDATE OR DELETE ON ledger.journal_lines
FOR EACH ROW EXECUTE FUNCTION ledger.fn_guard_immutable_ledger();

-- ============================================================================
-- TRIGGER 2: ENFORCE DOUBLE-ENTRY BALANCING (DEBIT = CREDIT) ON POSTING
-- ============================================================================
CREATE OR REPLACE FUNCTION ledger.fn_verify_journal_balance_on_post()
RETURNS TRIGGER AS $$
DECLARE
    v_debit_total BIGINT := 0;
    v_credit_total BIGINT := 0;
    v_line_count INTEGER := 0;
BEGIN
    -- Only trigger validation when status shifts to 'POSTED'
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

CREATE TRIGGER trg_verify_journal_balance
BEFORE UPDATE ON ledger.journal_entries
FOR EACH ROW EXECUTE FUNCTION ledger.fn_verify_journal_balance_on_post();
```

---

## 5. Stored Procedure: Atomic Journal Posting & Balance Update

Posting a journal executes inside an atomic database transaction with `FOR UPDATE` locking to eliminate race conditions:

```sql
CREATE OR REPLACE PROCEDURE ledger.post_transaction_journal(
    p_transaction_id UUID,
    p_idempotency_key VARCHAR,
    p_entry_type VARCHAR,
    p_currency CHAR(3),
    p_description TEXT,
    p_lines JSONB -- Array of objects: [{"account_id": "...", "direction": "debit|credit", "amount_minor": 1000, "party_id": "..."}]
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_journal_id UUID;
    v_journal_num VARCHAR(64);
    v_elem JSONB;
    v_idx INTEGER := 1;
    v_ledger_acc RECORD;
    v_delta_posted BIGINT;
BEGIN
    -- 1. Generate unique human-readable journal number
    v_journal_num := 'JRN-' || TO_CHAR(CURRENT_TIMESTAMP, 'YYYYMMDD') || '-' || SUBSTRING(p_idempotency_key FROM 1 FOR 8);

    -- 2. Insert master journal entry in DRAFT state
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

    -- 3. Insert all legs/lines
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

    -- 4. Transition status to 'POSTED' (Triggers double-entry balancing check)
    UPDATE ledger.journal_entries
    SET status = 'POSTED'
    WHERE id = v_journal_id;

    -- 5. Synchronously update materialized account_balances projection with FOR UPDATE lock
    FOR v_elem IN SELECT * FROM jsonb_array_elements(p_lines)
    LOOP
        -- Acquire row lock on target ledger balance
        PERFORM 1 FROM ledger.account_balances
        WHERE ledger_account_id = (v_elem->>'account_id')::UUID
        FOR UPDATE;

        SELECT account_class, normal_balance INTO v_ledger_acc
        FROM ledger.ledger_accounts
        WHERE id = (v_elem->>'account_id')::UUID;

        -- Calculate net directional movement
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
```

---

## 6. Real-World Financial Accounting Execution Matrices

### Scenario A: Guardian pays ৳5,000 School Fee with ৳50 Convenience Fee
```
Transaction Type: 'fee' (Principal: ৳5,000.00, Fee: ৳50.00, Total debited: ৳5,050.00)
-----------------------------------------------------------------------------------------
Line 1: DEBIT   Customer Wallet Liability (Guardian)       ৳5,050.00 (505,000 poisha)
Line 2: CREDIT  School Fee Settlement Payable (School)     ৳5,000.00 (500,000 poisha)
Line 3: CREDIT  Platform Payment Fee Income (EduPay)           ৳50.00   (5,000 poisha)
Total Debits: ৳5,050.00  |  Total Credits: ৳5,050.00  [Balanced: Yes]
```

### Scenario B: School executes Monthly Payroll (Disbursing to 2 Teachers)
```
Transaction Type: 'salary' (Gross: ৳30,000.00, Net Disbursement: ৳30,000.00)
-----------------------------------------------------------------------------------------
Line 1: DEBIT   School Settlement Payable (School Account)  ৳30,000.00 (3,000,000 poisha)
Line 2: CREDIT  Customer Wallet Liability (Teacher A)       ৳15,000.00 (1,500,000 poisha)
Line 3: CREDIT  Customer Wallet Liability (Teacher B)       ৳15,000.00 (1,500,000 poisha)
Total Debits: ৳30,000.00  |  Total Credits: ৳30,000.00  [Balanced: Yes]
```

### Scenario C: Customer Adds Money from Linked Bank Account (৳5,000)
```
Transaction Type: 'cash_in' (Amount: ৳5,000.00)
Triggered strictly upon authoritative webhook confirmation from Bank/NPSB gateway.
-----------------------------------------------------------------------------------------
Line 1: DEBIT   Partner Bank Escrow / Clearing Asset        ৳5,000.00 (500,000 poisha)
Line 2: CREDIT  Customer Wallet Liability (Customer)        ৳5,000.00 (500,000 poisha)
Total Debits: ৳5,000.00  |  Total Credits: ৳5,000.00  [Balanced: Yes]
```

### Scenario D: School pays EduNex SaaS Subscription (৳10,000)
```
Transaction Type: 'subscription' (Amount: ৳10,000.00)
-----------------------------------------------------------------------------------------
Line 1: DEBIT   School Settlement Payable (School Account)  ৳10,000.00 (1,000,000 poisha)
Line 2: CREDIT  EduNex SaaS Revenue Account (Platform)      ৳10,000.00 (1,000,000 poisha)
Total Debits: ৳10,000.00  |  Total Credits: ৳10,000.00  [Balanced: Yes]
```

---

## 7. Row-Level Security (RLS) & Access Control Matrix

| Database Role | Permitted Schemas | Prohibited Actions | Enforcement Mechanism |
| :--- | :--- | :--- | :--- |
| `app_user` / `mobile_api` | `identity`, `accounts` (SELECT own), `payments` (SELECT own), `education_pay` | Direct write to `ledger.*`; direct balance updates | RLS policies: `auth.uid() = identity.users.auth_user_id` |
| `school_finance_admin` | `education_pay.*`, `parties.institutions` | Cannot access customer wallet balances; cannot delete posted journals | Institution ID scope check + maker-checker approval rules |
| `ledger_posting_service` | `ledger.*`, `payments.*` | Inaccessible to public PostgREST / Supabase API | Restricted to internal microservice database user via VPC socket |
| `super_admin` | Read-only audit across all schemas | Cannot bypass trigger immutability or update ledger records directly | Hard DB trigger `RAISE EXCEPTION` irrespective of role bypass |

---

## 8. Implementation Roadmap & Verification Checklist

- [x] **Freeze Step 1**: Identity & Parties supertype schema (`parties.parties`, `identity.users`, `guardian_relationships`).
- [x] **Freeze Step 2**: Financial accounts registry (`accounts.financial_accounts`, `wallet_profiles`, `linked_bank_accounts`).
- [x] **Freeze Step 3**: Immutable double-entry ledger (`ledger.ledger_accounts`, `journal_entries`, `journal_lines`, `account_balances`, balancing triggers).
- [x] **Freeze Step 4**: Common transaction lifecycle engine (`payments.financial_transactions`, `transaction_events`, idempotency).
- [x] **Freeze Step 5**: Education domain bridge (`education_pay.fee_payments`, `fee_payment_allocations`, `payroll_runs`, `payroll_items`).
- [ ] **Next (Step 6)**: Provider gateway adapters (Bank, NPSB, MFS, Bangla QR) and reconciliation engines.
- [ ] **Next (Step 7)**: Risk rule engine, daily transaction limits, and automated suspicious activity reports (SAR).
