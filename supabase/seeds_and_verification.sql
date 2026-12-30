-- ============================================================================
-- BRAINCAMPUS PAY: SYSTEM INITIALIZATION & SEED SCRIPT
-- Run this script to populate the Chart of Accounts (COA) and Base System Entities.
-- ============================================================================

BEGIN;

-- 1. Create the System Platform Party
INSERT INTO parties.parties (id, party_type, display_name, legal_name, country_code, status)
VALUES (
    '00000000-0000-0000-0000-000000000001',
    'platform',
    'BrainCampus EduPay Platform',
    'BrainCampus Technologies Ltd.',
    'BD',
    'active'
) ON CONFLICT (id) DO NOTHING;

-- 2. Populate Standard Chart of Accounts (COA) Control Accounts
-- ASSETS (1000 - 1999)
INSERT INTO ledger.ledger_accounts (id, account_code, account_name, account_class, normal_balance, currency, is_control_account, is_active)
VALUES 
(
    '10000000-0000-0000-0000-000000001010',
    '1010-ESCROW-BANK-ASSET',
    'Partner Bank Escrow & Clearing Asset',
    'asset',
    'debit',
    'BDT',
    TRUE,
    TRUE
),
(
    '10000000-0000-0000-0000-000000001020',
    '1020-NPSB-BINIMOY-CLEARING',
    'National Payment Switch Clearing Asset',
    'asset',
    'debit',
    'BDT',
    TRUE,
    TRUE
) ON CONFLICT (account_code) DO NOTHING;

-- LIABILITIES (2000 - 2999)
INSERT INTO ledger.ledger_accounts (id, account_code, account_name, account_class, normal_balance, currency, is_control_account, is_active)
VALUES 
(
    '20000000-0000-0000-0000-000000002010',
    '2010-CUSTOMER-WALLET-LIABILITY',
    'Customer Wallet Deposits Liability',
    'liability',
    'credit',
    'BDT',
    TRUE,
    TRUE
),
(
    '20000000-0000-0000-0000-000000002020',
    '2020-SCHOOL-FEE-SETTLEMENT-PAYABLE',
    'School Fee Collections Settlement Payable',
    'liability',
    'credit',
    'BDT',
    TRUE,
    TRUE
),
(
    '20000000-0000-0000-0000-000000002030',
    '2030-MERCHANT-SETTLEMENT-PAYABLE',
    'Merchant & Canteen Settlement Payable',
    'liability',
    'credit',
    'BDT',
    TRUE,
    TRUE
),
(
    '20000000-0000-0000-0000-000000002040',
    '2040-AGENT-FLOAT-LIABILITY',
    'Agent Digital Float Liability',
    'liability',
    'credit',
    'BDT',
    TRUE,
    TRUE
),
(
    '20000000-0000-0000-0000-000000002090',
    '2090-UNRESOLVED-SUSPENSE-ACCOUNT',
    'Temporary Unreconciled Suspense Liability',
    'liability',
    'credit',
    'BDT',
    TRUE,
    TRUE
) ON CONFLICT (account_code) DO NOTHING;

-- INCOME / REVENUE (4000 - 4999)
INSERT INTO ledger.ledger_accounts (id, account_code, account_name, account_class, normal_balance, currency, is_control_account, is_active)
VALUES 
(
    '40000000-0000-0000-0000-000000004010',
    '4010-PAYMENT-FEE-INCOME',
    'Platform Payment Processing Fee Income',
    'income',
    'credit',
    'BDT',
    TRUE,
    TRUE
),
(
    '40000000-0000-0000-0000-000000004020',
    '4020-EDUNEX-SUBSCRIPTION-REVENUE',
    'EduNex SaaS Platform Subscription Revenue',
    'income',
    'credit',
    'BDT',
    TRUE,
    TRUE
) ON CONFLICT (account_code) DO NOTHING;

-- 3. Initialize account_balances projection records for all control accounts
INSERT INTO ledger.account_balances (ledger_account_id, posted_debit_minor, posted_credit_minor, net_posted_minor, version)
SELECT id, 0, 0, 0, 0
FROM ledger.ledger_accounts
ON CONFLICT (ledger_account_id) DO NOTHING;

COMMIT;

-- ============================================================================
-- VERIFICATION QUERY: Check all schemas and table counts
-- ============================================================================
SELECT 
    table_schema, 
    COUNT(*) AS table_count
FROM information_schema.tables
WHERE table_schema IN (
    'identity', 'parties', 'accounts', 'ledger', 'payments', 'education_pay', 'settlement', 'risk', 'audit'
)
GROUP BY table_schema
ORDER BY table_schema;
