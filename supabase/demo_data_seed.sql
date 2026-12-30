-- ============================================================================
-- BRAINCAMPUS PAY: LIVE DEMO DATA SEED SCRIPT (MATCHES PRODUCTION SCHEMA)
-- Run this in Supabase SQL Editor:
-- Populates:
-- 1. Atul Paul (Parent/Guardian) & Anirban Paul (Student)
-- 2. Dhaka City Model School (Verified Institution)
-- 3. Active Digital Wallet + ৳ 12,500.00 Ledger Balance
-- 4. Active School Fee Intent: ৳ 4,500.00
-- 5. 3 Real Financial Transactions
-- ============================================================================

BEGIN;

-- 1. Parties Domain
INSERT INTO parties.parties (id, party_type, display_name, legal_name, country_code, status)
VALUES 
(
    '11111111-1111-1111-1111-111111111111',
    'person',
    'Atul Paul',
    'Atul Chandra Paul',
    'BD',
    'active'
),
(
    '22222222-2222-2222-2222-222222222222',
    'person',
    'Anirban Paul',
    'Anirban Paul',
    'BD',
    'active'
),
(
    '33333333-3333-3333-3333-333333333333',
    'institution',
    'Dhaka City Model School',
    'Dhaka City Model School & College Ltd.',
    'BD',
    'active'
)
ON CONFLICT (id) DO NOTHING;

-- Institution Profile
INSERT INTO parties.institutions (id, party_id, education_institution_id, legal_name, kyb_status)
VALUES (
    '33333333-3333-3333-3333-333333333334',
    '33333333-3333-3333-3333-333333333333',
    '33333333-3333-3333-3333-333333333335',
    'Dhaka City Model School & College Ltd.',
    'VERIFIED'
) ON CONFLICT (id) DO NOTHING;

-- 2. Identity Domain
INSERT INTO identity.users (id, party_id, primary_phone, email, status)
VALUES 
(
    '11111111-1111-1111-1111-111111111112',
    '11111111-1111-1111-1111-111111111111',
    '+8801700000000',
    'atul.paul@example.com',
    'active'
),
(
    '22222222-2222-2222-2222-222222222223',
    '22222222-2222-2222-2222-222222222222',
    '+8801700000001',
    'anirban.paul@example.com',
    'active'
)
ON CONFLICT (id) DO NOTHING;

-- Guardian Relationship (Atul is father of Anirban)
INSERT INTO identity.guardian_relationships (
    id, guardian_user_id, minor_user_id, education_student_id, relationship_type, verification_method, consent_version, status
) VALUES (
    '11111111-2222-3333-4444-555555555555',
    '11111111-1111-1111-1111-111111111112',
    '22222222-2222-2222-2222-222222222223',
    '22222222-2222-2222-2222-222222222224',
    'father',
    'NID_VERIFIED',
    'v1.0',
    'ACTIVE'
) ON CONFLICT (id) DO NOTHING;

-- Minor Spending Controls (Daily ৳1,500 limit, Monthly ৳10,000 limit)
INSERT INTO identity.minor_spending_controls (
    id, guardian_relationship_id, minor_party_id, per_transaction_limit_minor, daily_limit_minor, monthly_limit_minor, p2p_allowed, status
) VALUES (
    '66666666-6666-6666-6666-666666666666',
    '11111111-2222-3333-4444-555555555555',
    '22222222-2222-2222-2222-222222222222',
    50000,
    150000,
    1000000,
    FALSE,
    'ACTIVE'
) ON CONFLICT (id) DO NOTHING;

-- 3. Accounts Domain
-- Atul Paul's Digital Wallet
INSERT INTO accounts.financial_accounts (id, party_id, account_number, account_type, currency, status)
VALUES (
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    '11111111-1111-1111-1111-111111111111',
    'WALLET-01700000000',
    'wallet',
    'BDT',
    'active'
) ON CONFLICT (id) DO NOTHING;

INSERT INTO accounts.wallet_profiles (id, financial_account_id, wallet_number, kyc_level, is_minor_wallet)
VALUES (
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaab',
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    '01700000000',
    'TIER_2',
    FALSE
) ON CONFLICT (id) DO NOTHING;

-- School Institution Settle Account
INSERT INTO accounts.financial_accounts (id, party_id, account_number, account_type, currency, status)
VALUES (
    'cccccccc-cccc-cccc-cccc-cccccccccccc',
    '33333333-3333-3333-3333-333333333333',
    'INST-DCMS-SETTLE-01',
    'institution',
    'BDT',
    'active'
) ON CONFLICT (id) DO NOTHING;

-- 4. Ledger Domain
-- Create Ledger sub-account for Atul Paul
INSERT INTO ledger.ledger_accounts (
    id, account_code, account_name, account_class, normal_balance, currency, financial_account_id, is_control_account, is_active
) VALUES (
    'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
    '2010-WALLET-ATUL-01',
    'Customer Wallet Deposit - Atul Paul',
    'liability',
    'credit',
    'BDT',
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    FALSE,
    TRUE
) ON CONFLICT (account_code) DO NOTHING;

-- Set starting balance: ৳ 12,500.00 (1,250,000 poisha)
INSERT INTO ledger.account_balances (ledger_account_id, posted_debit_minor, posted_credit_minor, net_posted_minor, version)
VALUES (
    'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
    0,
    1250000,
    1250000,
    1
) ON CONFLICT (ledger_account_id) DO UPDATE 
SET posted_credit_minor = 1250000, net_posted_minor = 1250000;

-- 5. Education Pay Domain (Fee Intent: ৳ 4,500.00)
INSERT INTO education_pay.fee_payment_intents (
    id, institution_id, education_invoice_id, education_student_id, payer_party_id, amount_due_minor, amount_to_pay_minor, currency, expires_at, status
) VALUES (
    '44444444-4444-4444-4444-444444444444',
    '33333333-3333-3333-3333-333333333334',
    '44444444-4444-4444-4444-444444444445',
    '22222222-2222-2222-2222-222222222224',
    '11111111-1111-1111-1111-111111111111',
    450000,
    450000,
    'BDT',
    CURRENT_TIMESTAMP + INTERVAL '10 days',
    'PENDING'
) ON CONFLICT (id) DO NOTHING;

-- 6. Payments Domain (Recent Transactions)
INSERT INTO payments.financial_transactions (
    id, public_reference, transaction_type, initiator_party_id, destination_account_id,
    amount_minor, fee_minor, vat_minor, currency, status, channel, idempotency_key, created_at, completed_at
) VALUES 
(
    '55555555-5555-5555-5555-555555555551',
    'TXN-20261115-001',
    'cash_in',
    '11111111-1111-1111-1111-111111111111',
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    1500000,
    0,
    0,
    'BDT',
    'succeeded',
    'bank_transfer',
    'IDEMP-20261115-001',
    CURRENT_TIMESTAMP - INTERVAL '2 days',
    CURRENT_TIMESTAMP - INTERVAL '2 days'
),
(
    '55555555-5555-5555-5555-555555555552',
    'TXN-20261115-002',
    'fee',
    '11111111-1111-1111-1111-111111111111',
    'cccccccc-cccc-cccc-cccc-cccccccccccc',
    450000,
    0,
    0,
    'BDT',
    'succeeded',
    'mobile',
    'IDEMP-20261115-002',
    CURRENT_TIMESTAMP - INTERVAL '1 day',
    CURRENT_TIMESTAMP - INTERVAL '1 day'
),
(
    '55555555-5555-5555-5555-555555555553',
    'TXN-20261115-003',
    'p2p',
    '11111111-1111-1111-1111-111111111111',
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    50000,
    0,
    0,
    'BDT',
    'succeeded',
    'mobile',
    'IDEMP-20261115-003',
    CURRENT_TIMESTAMP - INTERVAL '4 hours',
    CURRENT_TIMESTAMP - INTERVAL '4 hours'
) ON CONFLICT (id) DO NOTHING;

COMMIT;
