# BrainCampus Pay (EduPay): Database Architecture & Table Specification

This document provides a comprehensive reference of all tables, views, stored procedures, and foreign key relationships deployed in the Supabase PostgreSQL database for **BrainCampus Pay (EduPay)**.

---

## 📊 Summary of Database Entities

| Schema | Tables Count | Core Responsibility |
| :--- | :---: | :--- |
| **`parties`** | 3 | Central ownership supertype (Persons, Institutions, Merchants, Agents) |
| **`identity`** | 3 | User credentials, guardian-minor relationships & minor spending controls |
| **`accounts`** | 3 | Financial accounts, digital wallet profiles & linked bank accounts |
| **`ledger`** | 5 | Immutable double-entry engine, chart of accounts & balance projections |
| **`payments`** | 2 | Transaction lifecycle state machine & idempotent event logs |
| **`education_pay`**| 5 | School fee intents, payments, fee allocations & teacher payroll runs |
| **`public` (Bridge)** | 3 Views + 4 RPCs | Security Definer RPC functions & views exposed for Supabase Mobile SDK |
| **Total** | **21 Tables** | **Production Grade Financial Infrastructure** |

---

## 1. `parties` Schema (Central Ownership Domain)

Polymorphic owner IDs (`owner_type + owner_id`) are avoided in favor of a single concrete supertype `parties.parties(id)` to enforce foreign key referential integrity across the entire database.

### 1.1 `parties.parties`
The universal master table representing any legal person or corporate entity that can own accounts or initiate payments.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY`, `gen_random_uuid()` | Unique universal party ID |
| `party_type` | `ENUM` | `NOT NULL` | `'person'`, `'institution'`, `'merchant'`, `'agent'`, `'company'`, `'government'`, `'platform'` |
| `display_name`| `VARCHAR(255)` | `NOT NULL` | Common display name (e.g., "Atul Paul", "Dhaka City College") |
| `legal_name` | `VARCHAR(255)` | `NOT NULL` | Legal / NID / Trade license official name |
| `country_code`| `CHAR(2)` | `DEFAULT 'BD'` | ISO 3166-1 alpha-2 country code |
| `status` | `ENUM` | `DEFAULT 'pending_verification'` | `'pending_verification'`, `'active'`, `'restricted'`, `'frozen'`, `'deactivated'` |
| `created_at` | `TIMESTAMPTZ` | `DEFAULT NOW()` | Record creation timestamp |
| `updated_at` | `TIMESTAMPTZ` | `DEFAULT NOW()` | Last update timestamp |

### 1.2 `parties.institutions`
Extension table for schools, colleges, universities, and madrassas.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY`, `gen_random_uuid()` | Unique institution record ID |
| `party_id` | `UUID` | `NOT NULL, UNIQUE, FK -> parties.parties(id)` | References party record |
| `education_institution_id` | `UUID` | `NOT NULL, UNIQUE` | Foreign key to core Education AMS platform |
| `legal_name` | `VARCHAR(255)` | `NOT NULL` | Registered institutional name |
| `trade_license_encrypted` | `TEXT` | `NULLABLE` | Encrypted trade license |
| `trade_license_hash` | `VARCHAR(64)` | `NULLABLE` | SHA-256 hash for deduplication |
| `tin_encrypted` | `TEXT` | `NULLABLE` | Encrypted Tax Identification Number |
| `bin_encrypted` | `TEXT` | `NULLABLE` | Encrypted Business Identification Number |
| `kyb_status` | `VARCHAR(50)` | `DEFAULT 'PENDING'` | KYB verification status (`'VERIFIED'`, `'PENDING'`) |
| `created_at` | `TIMESTAMPTZ` | `DEFAULT NOW()` | Registration timestamp |

### 1.3 `parties.merchants`
Campus canteens, stationery stores, uniform vendors, and bookshops.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY`, `gen_random_uuid()` | Unique merchant record ID |
| `party_id` | `UUID` | `NOT NULL, UNIQUE, FK -> parties.parties(id)` | References party record |
| `merchant_code` | `VARCHAR(32)` | `NOT NULL, UNIQUE` | Merchant identifier (e.g. `'MCH-CANTEEN-01'`) |
| `merchant_category_code` | `CHAR(4)` | `NOT NULL` | ISO 18245 MCC (e.g., `'5814'` fast food) |
| `business_name` | `VARCHAR(255)` | `NOT NULL` | Trade name of the campus merchant |
| `business_type` | `VARCHAR(64)` | `NOT NULL` | `'CANTEEN'`, `'BOOKSHOP'`, `'UNIFORM'` |
| `kyb_status` | `VARCHAR(50)` | `DEFAULT 'PENDING'` | Merchant verification status |
| `onboarding_status` | `VARCHAR(50)` | `DEFAULT 'INCOMPLETE'` | KYC / AML onboarding progress |
| `created_at` | `TIMESTAMPTZ` | `DEFAULT NOW()` | Registration timestamp |

---

## 2. `identity` Schema (Users & Minor Spending Controls)

Handles app authentication identities, family guardian-student links, and regulatory limits on minor students.

### 2.1 `identity.users`
Individual user login accounts linked to a Party.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY`, `gen_random_uuid()` | Internal user ID |
| `party_id` | `UUID` | `NOT NULL, UNIQUE, FK -> parties.parties(id)` | Linked legal party |
| `auth_user_id` | `UUID` | `UNIQUE` | References Supabase `auth.users(id)` |
| `primary_phone`| `VARCHAR(20)` | `NOT NULL, UNIQUE` | Primary mobile number (+880...) |
| `phone_verified_at` | `TIMESTAMPTZ` | `NULLABLE` | Timestamp when OTP verification passed |
| `email` | `VARCHAR(255)`| `NULLABLE` | User email address |
| `email_verified_at` | `TIMESTAMPTZ` | `NULLABLE` | Email confirmation timestamp |
| `status` | `ENUM` | `DEFAULT 'active'` | `'active'`, `'restricted'`, `'frozen'`, `'closed'` |
| `created_at` | `TIMESTAMPTZ` | `DEFAULT NOW()` | Account creation date |

### 2.2 `identity.guardian_relationships`
Verified legal links between parents/guardians and minor students.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY`, `gen_random_uuid()` | Relationship record ID |
| `guardian_user_id` | `UUID` | `NOT NULL, FK -> identity.users(id)` | Guardian user |
| `minor_user_id` | `UUID` | `NOT NULL, FK -> identity.users(id)` | Minor student user |
| `education_student_id` | `UUID` | `NULLABLE` | Link to Education School AMS student ID |
| `relationship_type`| `VARCHAR(50)` | `NOT NULL` | `'father'`, `'mother'`, `'legal_guardian'` |
| `verification_method` | `VARCHAR(50)` | `NOT NULL` | `'NID_VERIFIED'`, `'BIRTH_CERTIFICATE'` |
| `verified_at` | `TIMESTAMPTZ` | `NULLABLE` | Verification completion timestamp |
| `consent_status` | `VARCHAR(30)` | `DEFAULT 'PENDING'` | Guardian consent status (`'ACTIVE'`) |
| `consent_version` | `VARCHAR(20)`| `NOT NULL` | Terms of service consent version |
| `status` | `VARCHAR(30)` | `DEFAULT 'ACTIVE'` | Status of relationship |

### 2.3 `identity.minor_spending_controls`
Strict daily and per-transaction limits enforced on minor student wallets.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY`, `gen_random_uuid()` | Control record ID |
| `guardian_relationship_id` | `UUID` | `NOT NULL, FK -> identity.guardian_relationships(id)` | Linked relationship |
| `minor_party_id` | `UUID` | `NOT NULL, FK -> parties.parties(id)` | Minor student party |
| `per_transaction_limit_minor` | `BIGINT` | `DEFAULT 50000` | Max single spend (e.g. ৳ 500 = 50,000 poisha) |
| `daily_limit_minor` | `BIGINT` | `DEFAULT 150000` | Max daily canteen spend (৳ 1,500) |
| `monthly_limit_minor` | `BIGINT` | `DEFAULT 1000000` | Max monthly allowance (৳ 10,000) |
| `p2p_allowed` | `BOOLEAN` | `DEFAULT FALSE` | Can minor send money to other students? |
| `requires_guardian_approval_above_minor` | `BIGINT` | `DEFAULT 100000` | Push alert for approval if spend > ৳ 1,000 |
| `blocked_categories` | `JSONB` | `DEFAULT '["GAMING", "ADULT", "CRYPTO"]'` | MCC category blacklists |
| `status` | `VARCHAR(30)` | `DEFAULT 'ACTIVE'` | Status of the spending rule |

---

## 3. `accounts` Schema (Financial Accounts & Profiles)

Manages customer wallets, virtual institution clearing accounts, and linked bank accounts.

### 3.1 `accounts.financial_accounts`
Master registry of all active financial accounts.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY`, `gen_random_uuid()` | Unique financial account ID |
| `party_id` | `UUID` | `NOT NULL, FK -> parties.parties(id)` | Owner of the account |
| `account_number` | `VARCHAR(32)` | `NOT NULL, UNIQUE` | Customer account / wallet identifier |
| `account_type` | `ENUM` | `NOT NULL` | `'wallet'`, `'merchant'`, `'institution'`, `'agent'`, `'settlement'`, `'clearing'`, `'escrow'` |
| `currency` | `CHAR(3)` | `DEFAULT 'BDT'` | Account currency (`'BDT'`, `'USD'`) |
| `status` | `ENUM` | `DEFAULT 'active'` | `'pending'`, `'active'`, `'frozen'`, `'closed'` |
| `opened_at` | `TIMESTAMPTZ` | `DEFAULT NOW()` | Account opening timestamp |

### 3.2 `accounts.wallet_profiles`
MFS tier levels and minor status metadata for digital wallets.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY`, `gen_random_uuid()` | Profile record ID |
| `financial_account_id` | `UUID` | `NOT NULL, UNIQUE, FK -> accounts.financial_accounts(id)` | Linked financial account |
| `wallet_number` | `VARCHAR(20)`| `NOT NULL, UNIQUE` | Wallet phone number |
| `kyc_level` | `VARCHAR(20)`| `DEFAULT 'TIER_1'` | Bangladesh Bank KYC Tier (`'TIER_1'`, `'TIER_2'`) |
| `is_minor_wallet`| `BOOLEAN` | `DEFAULT FALSE` | True if user is under 18 |

### 3.3 `accounts.linked_bank_accounts`
Customer saved bank accounts (City Bank, BRAC Bank, etc.) for 1-click Add Money and Cash-out.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY`, `gen_random_uuid()` | Record ID |
| `party_id` | `UUID` | `NOT NULL, FK -> parties.parties(id)` | Account owner |
| `bank_code` | `VARCHAR(30)` | `NOT NULL` | Bank identifier (e.g. `'CITY_BANK'`, `'BRAC_BANK'`) |
| `account_number_encrypted` | `TEXT` | `NOT NULL` | Encrypted full bank account number |
| `account_number_hash` | `VARCHAR(64)` | `NOT NULL` | Hash for lookup without decrypting |
| `account_last4` | `CHAR(4)` | `NOT NULL` | Last 4 digits for UI display (e.g. `'4092'`) |
| `account_holder_name` | `VARCHAR(255)`| `NOT NULL` | Name on bank account |
| `account_type` | `VARCHAR(30)` | `DEFAULT 'SAVINGS'` | `'SAVINGS'`, `'CURRENT'` |
| `verification_status` | `VARCHAR(30)` | `DEFAULT 'VERIFIED'`| Penny-drop / token verification status |
| `is_default` | `BOOLEAN` | `DEFAULT FALSE` | Primary funding account |

---

## 4. `ledger` Schema (Double-Entry Engine)

The source of truth for all balances. All monetary columns are stored in **integer poisha (BIGINT)** to eliminate floating-point rounding errors. Trigger-enforced immutability prevents any manual update or deletion.

### 4.1 `ledger.ledger_accounts` (Chart of Accounts)

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY`, `gen_random_uuid()` | Ledger account ID |
| `account_code` | `VARCHAR(64)` | `NOT NULL, UNIQUE` | COA code (e.g. `'2010-WALLET-ATUL-01'`, `'1010-ESCROW-BANK-ASSET'`) |
| `account_name` | `VARCHAR(255)`| `NOT NULL` | Human-readable name |
| `account_class` | `ENUM` | `NOT NULL` | `'asset'`, `'liability'`, `'equity'`, `'income'`, `'expense'` |
| `normal_balance`| `ENUM` | `NOT NULL` | `'debit'`, `'credit'` |
| `currency` | `CHAR(3)` | `DEFAULT 'BDT'` | ISO currency code |
| `financial_account_id` | `UUID` | `UNIQUE, FK -> accounts.financial_accounts(id)` | 1-to-1 link for customer sub-accounts |
| `is_control_account` | `BOOLEAN`| `DEFAULT FALSE` | True for platform system accounts |
| `is_active` | `BOOLEAN` | `DEFAULT TRUE` | Active posting status |

### 4.2 `ledger.journal_entries`
Immutable header record for double-entry transactions.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY`, `gen_random_uuid()` | Journal entry ID |
| `journal_number`| `VARCHAR(64)`| `NOT NULL, UNIQUE` | Sequential reference number |
| `transaction_id`| `UUID` | `NOT NULL` | References business transaction |
| `idempotency_key` | `VARCHAR(128)` | `NOT NULL, UNIQUE` | Prevents duplicate journal postings |
| `entry_type` | `VARCHAR(64)` | `NOT NULL` | `'FEE_PAYMENT'`, `'P2P_TRANSFER'`, `'CASH_IN'` |
| `currency` | `CHAR(3)` | `DEFAULT 'BDT'` | Posting currency |
| `description` | `TEXT` | `NOT NULL` | Narrative for accounting audit |
| `effective_at` | `TIMESTAMPTZ`| `DEFAULT NOW()` | Accounting effective date |
| `posted_at` | `TIMESTAMPTZ`| `NULLABLE` | Timestamp when balanced & posted |
| `status` | `ENUM` | `DEFAULT 'DRAFT'` | `'DRAFT'`, `'POSTED'`, `'REVERSED'` |

### 4.3 `ledger.journal_lines`
Individual debit and credit legs of a journal entry. A database trigger enforces $\sum \text{Debit} = \sum \text{Credit}$.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY`, `gen_random_uuid()` | Line record ID |
| `journal_entry_id` | `UUID` | `NOT NULL, FK -> ledger.journal_entries(id)` | Parent journal header |
| `ledger_account_id`| `UUID` | `NOT NULL, FK -> ledger.ledger_accounts(id)`| Account being debited or credited |
| `line_number` | `INTEGER` | `NOT NULL` | Line order index (1, 2, ...) |
| `direction` | `ENUM` | `NOT NULL` | `'debit'`, `'credit'` |
| `amount_minor` | `BIGINT` | `NOT NULL, CHECK (amount_minor > 0)` | Amount in integer poisha |
| `party_id` | `UUID` | `FK -> parties.parties(id)` | Associated party |

### 4.4 `ledger.account_balances`
Materialized projection of real-time account balances for instant $O(1)$ query performance.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY`, `gen_random_uuid()` | Record ID |
| `ledger_account_id` | `UUID` | `NOT NULL, UNIQUE, FK -> ledger.ledger_accounts(id)` | Ledger account |
| `posted_debit_minor` | `BIGINT` | `DEFAULT 0` | Cumulative posted debits (poisha) |
| `posted_credit_minor`| `BIGINT` | `DEFAULT 0` | Cumulative posted credits (poisha) |
| `pending_debit_minor` | `BIGINT` | `DEFAULT 0` | Funds currently on hold |
| `net_posted_minor` | `BIGINT` | `DEFAULT 0` | Current available balance (poisha) |
| `version` | `BIGINT` | `DEFAULT 0` | Optimistic locking counter |
| `calculated_at` | `TIMESTAMPTZ`| `DEFAULT NOW()` | Last update timestamp |

### 4.5 `ledger.account_holds`
Temporary fund reservations for pending authorizations or 2-phase transactions.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY`, `gen_random_uuid()` | Hold ID |
| `financial_account_id` | `UUID` | `NOT NULL, FK -> accounts.financial_accounts(id)` | Account with funds held |
| `transaction_id` | `UUID` | `NOT NULL` | Associated transaction |
| `amount_minor` | `BIGINT` | `NOT NULL` | Amount reserved (poisha) |
| `hold_reason` | `VARCHAR(100)`| `NOT NULL` | Reason (e.g. `'PENDING_FEE_AUTH'`) |
| `expires_at` | `TIMESTAMPTZ` | `NOT NULL` | Auto-release expiration time |
| `status` | `VARCHAR(30)` | `DEFAULT 'HELD'` | `'HELD'`, `'RELEASED'`, `'CAPTURED'` |

---

## 5. `payments` Schema (Transaction Engine)

Handles payment requests, state machines, channel routing, and immutable audit logs.

### 5.1 `payments.financial_transactions`

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY`, `gen_random_uuid()` | Unique transaction ID |
| `public_reference` | `VARCHAR(32)` | `NOT NULL, UNIQUE` | User-facing reference (e.g. `'TXN-6989a342'`) |
| `transaction_type` | `ENUM` | `NOT NULL` | `'p2p'`, `'fee'`, `'salary'`, `'subscription'`, `'cash_in'`, `'cash_out'`, `'bill'`, `'merchant'` |
| `initiator_party_id` | `UUID` | `NOT NULL, FK -> parties.parties(id)` | Sender / payer party |
| `source_account_id` | `UUID` | `FK -> accounts.financial_accounts(id)` | Source financial account |
| `destination_account_id`| `UUID` | `FK -> accounts.financial_accounts(id)`| Destination financial account |
| `amount_minor` | `BIGINT` | `NOT NULL, CHECK (amount_minor > 0)` | Principal amount in poisha |
| `fee_minor` | `BIGINT` | `DEFAULT 0` | Platform processing fee |
| `vat_minor` | `BIGINT` | `DEFAULT 0` | Government VAT / Tax |
| `currency` | `CHAR(3)` | `DEFAULT 'BDT'` | ISO currency code |
| `status` | `ENUM` | `DEFAULT 'created'` | `'created'`, `'quoted'`, `'authorized'`, `'processing'`, `'pending'`, `'succeeded'`, `'failed'`, `'reversed'` |
| `channel` | `VARCHAR(30)` | `DEFAULT 'mobile'` | Origin (`'mobile'`, `'bank_transfer'`, `'qr'`, `'web'`) |
| `idempotency_key` | `VARCHAR(128)` | `NOT NULL, UNIQUE` | Strictly prevents double charges |
| `completed_at` | `TIMESTAMPTZ` | `NULLABLE` | Succeeded timestamp |

### 5.2 `payments.transaction_events`
Audit log recording every state transition of a financial transaction.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY`, `gen_random_uuid()` | Event ID |
| `transaction_id` | `UUID` | `NOT NULL, FK -> payments.financial_transactions(id)` | Target transaction |
| `event_type` | `VARCHAR(64)` | `NOT NULL` | `'FEE_QUOTED'`, `'PIN_VERIFIED'`, `'POSTED'` |
| `previous_status` | `ENUM` | `NULLABLE` | Status before event |
| `new_status` | `ENUM` | `NOT NULL` | Status after event |
| `actor_party_id` | `UUID` | `FK -> parties.parties(id)` | Actor who triggered event |
| `metadata_jsonb` | `JSONB` | `DEFAULT '{}'` | Gateway responses, device headers |
| `occurred_at` | `TIMESTAMPTZ` | `DEFAULT NOW()` | Timestamp of transition |

---

## 6. `education_pay` Schema (School Billing & Payroll)

Manages school tuition fee invoices, split payment allocations, and teacher salary bulk payroll runs.

### 6.1 `education_pay.fee_payment_intents`
Active student fee invoices awaiting guardian payment.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY`, `gen_random_uuid()` | Intent record ID |
| `institution_id` | `UUID` | `NOT NULL, FK -> parties.institutions(id)` | School billing the fee |
| `education_invoice_id` | `UUID` | `NOT NULL` | Foreign key to School AMS invoice |
| `education_student_id` | `UUID` | `NOT NULL` | Foreign key to School AMS student |
| `payer_party_id` | `UUID` | `NOT NULL, FK -> parties.parties(id)` | Guardian responsible for paying |
| `amount_due_minor` | `BIGINT` | `NOT NULL` | Original invoice total in poisha |
| `amount_to_pay_minor` | `BIGINT` | `NOT NULL` | Remaining unpaid balance (poisha) |
| `status` | `VARCHAR(30)` | `DEFAULT 'PENDING'` | `'PENDING'`, `'SUCCEEDED'`, `'CANCELLED'` |

### 6.2 `education_pay.fee_payments`
Completed fee payment transactions.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY`, `gen_random_uuid()` | Payment record ID |
| `institution_id` | `UUID` | `NOT NULL, FK -> parties.institutions(id)` | School receiving fee |
| `payer_party_id` | `UUID` | `NOT NULL, FK -> parties.parties(id)` | Payer party |
| `transaction_id` | `UUID` | `NOT NULL, UNIQUE, FK -> payments.financial_transactions(id)` | Core payment record |
| `amount_minor` | `BIGINT` | `NOT NULL` | Amount paid in poisha |
| `payment_method` | `VARCHAR(50)` | `DEFAULT 'WALLET'` | `'WALLET'`, `'BANK_LINKED'`, `'MFS'` |
| `paid_at` | `TIMESTAMPTZ` | `DEFAULT NOW()` | Payment timestamp |

### 6.3 `education_pay.fee_payment_allocations`
Split accounting for fee line items (e.g., Tuition Fee ৳ 3,000 + Lab Fee ৳ 1,000 + Sports ৳ 500).

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY`, `gen_random_uuid()` | Allocation ID |
| `fee_payment_id` | `UUID` | `NOT NULL, FK -> education_pay.fee_payments(id)` | Parent fee payment |
| `education_invoice_item_id` | `UUID` | `NOT NULL` | Specific fee line item in School AMS |
| `allocated_amount_minor` | `BIGINT` | `NOT NULL` | Amount allocated to this head |

### 6.4 `education_pay.payroll_runs`
Teacher and staff salary disbursement batches with 4-eyes Maker-Checker control.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY`, `gen_random_uuid()` | Payroll run ID |
| `institution_id` | `UUID` | `NOT NULL, FK -> parties.institutions(id)` | Employer school |
| `payroll_code` | `VARCHAR(64)` | `NOT NULL, UNIQUE` | Batch code (e.g. `'PAYROLL-2026-NOV'`) |
| `period_start` | `DATE` | `NOT NULL` | Pay cycle start date |
| `period_end` | `DATE` | `NOT NULL` | Pay cycle end date |
| `total_gross_minor` | `BIGINT` | `NOT NULL` | Sum of all gross salaries |
| `total_deduction_minor` | `BIGINT` | `NOT NULL` | Sum of tax and provident fund deductions |
| `total_net_minor` | `BIGINT` | `NOT NULL` | Total payout amount (poisha) |
| `employee_count` | `INTEGER` | `NOT NULL` | Total staff in this batch |
| `status` | `VARCHAR(30)` | `DEFAULT 'DRAFT'` | `'DRAFT'`, `'SUBMITTED'`, `'APPROVED'`, `'PAID'` |
| `maker_user_id` | `UUID` | `NOT NULL, FK -> identity.users(id)` | Accountant who created payroll |
| `checker_user_id` | `UUID` | `FK -> identity.users(id)` | Headmaster/Principal who approved (`maker != checker`) |
| `completed_at` | `TIMESTAMPTZ` | `NULLABLE` | Payout completion timestamp |

### 6.5 `education_pay.payroll_items`
Individual teacher salary line item.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY`, `gen_random_uuid()` | Item record ID |
| `payroll_run_id` | `UUID` | `NOT NULL, FK -> education_pay.payroll_runs(id)` | Parent payroll batch |
| `staff_party_id` | `UUID` | `NOT NULL, FK -> parties.parties(id)` | Teacher / staff party |
| `gross_minor` | `BIGINT` | `NOT NULL` | Base gross salary |
| `bonus_minor` | `BIGINT` | `DEFAULT 0` | Festival / performance bonus |
| `deduction_minor` | `BIGINT` | `DEFAULT 0` | Tax / PF deduction |
| `net_minor` | `BIGINT` | `NOT NULL` | Net take-home salary |
| `destination_account_id`| `UUID` | `NOT NULL, FK -> accounts.financial_accounts(id)`| Teacher wallet or bank account |
| `status` | `VARCHAR(30)` | `DEFAULT 'PENDING'` | `'PENDING'`, `'DISBURSED'`, `'FAILED'` |

---

## 7. `public` Bridge (Views & Stored RPC Functions)

Because Supabase client SDKs default to querying the `public` schema, these functions and views act as a secure, authenticated bridge to domain tables.

### 7.1 Exposed Views
1. **`public.wallet_balances`**: Joins `ledger.account_balances` and `ledger.ledger_accounts` for real-time balance queries.
2. **`public.financial_transactions`**: Projects `payments.financial_transactions` for mobile transaction feeds.
3. **`public.fee_payment_intents`**: Exposes pending school fees for the active student.

### 7.2 Stored RPC Functions (`SECURITY DEFINER`)
| Function | Parameters | Returns | Description |
| :--- | :--- | :--- | :--- |
| **`public.get_wallet_summary()`** | None | `JSONB` | Fetches real-time available balance, pending school fee dues, and the 6 most recent transactions in a single atomic database trip. |
| **`public.add_money_to_wallet(p_amount_minor, p_source)`** | `p_amount_minor BIGINT`, `p_source TEXT` | `JSONB` | Atomically credits the customer's wallet in `ledger.account_balances` and logs a `'cash_in'` transaction record. |
| **`public.pay_school_fee(p_amount_minor, p_title)`** | `p_amount_minor BIGINT`, `p_title TEXT` | `JSONB` | Atomically deducts fee amount from customer wallet, marks the invoice as `'SUCCEEDED'`, and creates a `'fee'` transaction record. |
| **`public.send_money_p2p(p_amount_minor, p_recipient_phone, p_note)`** | `p_amount_minor BIGINT`, `p_recipient_phone TEXT`, `p_note TEXT` | `JSONB` | Verifies sufficient funds, debits wallet, and creates a `'p2p'` transaction record. |
| **`ledger.post_transaction_journal(...)`** | Transaction ID, Idempotency Key, JSONB lines | `VOID` | Master procedure for creating immutable, balanced journal entries and updating balance projections with row-level locks. |
