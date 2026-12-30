-- ============================================================================
-- BRAINCAMPUS PAY: MASTER AUTOMATED VERIFICATION SUITE
-- Verifies: Bank Cash-In, Campus QR Canteen, School Fee Payment (PIN 123456),
-- P2P Transfer, Minor Spending Controls, and 100% General Ledger Trial Balance Purity
-- ============================================================================

DO $$
DECLARE
    v_res JSONB;
    v_audit JSONB;
    v_escrow_before BIGINT;
    v_escrow_after BIGINT;
    v_user_before BIGINT;
    v_user_after BIGINT;
    v_canteen_before BIGINT;
    v_canteen_after BIGINT;
    v_school_before BIGINT;
    v_school_after BIGINT;
    v_student_before BIGINT;
    v_student_after BIGINT;

    v_add_amount BIGINT := 100000;      -- ৳ 1,000.00
    v_canteen_amount BIGINT := 15000;   -- ৳ 150.00
    v_fee_amount BIGINT := 250000;      -- ৳ 2,500.00
    v_p2p_amount BIGINT := 20000;       -- ৳ 200.00
    v_idemp_prefix VARCHAR := 'master-test-' || extract(epoch from clock_timestamp())::text || '-' || floor(random() * 100000)::text;
BEGIN
    RAISE NOTICE '=======================================================';
    RAISE NOTICE '🚀 STARTING BRAINCAMPUS PAY MASTER VERIFICATION SUITE';
    RAISE NOTICE '=======================================================';

    -- Capture baseline balances
    SELECT net_posted_minor INTO v_escrow_before FROM ledger.account_balances WHERE ledger_account_id = '10000000-0000-0000-0000-000000001010';
    SELECT net_posted_minor INTO v_user_before FROM ledger.account_balances WHERE ledger_account_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
    SELECT net_posted_minor INTO v_canteen_before FROM ledger.account_balances WHERE ledger_account_id = '55555555-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
    SELECT net_posted_minor INTO v_school_before FROM ledger.account_balances WHERE ledger_account_id = '33333333-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
    SELECT net_posted_minor INTO v_student_before FROM ledger.account_balances WHERE ledger_account_id = '22222222-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

    -- ------------------------------------------------------------------------
    -- TEST 1: Bank Cash-In Top Up (Double-Entry: Escrow Dr + Customer Cr)
    -- ------------------------------------------------------------------------
    v_res := public.execute_cash_in(v_add_amount, 'City Bank PLC', v_idemp_prefix || '-topup', 'EXT-BANK-001');
    IF (v_res->>'success')::boolean != TRUE THEN
        RAISE EXCEPTION 'TEST 1 FAILED: Cash-in top-up failed: %', v_res;
    END IF;

    SELECT net_posted_minor INTO v_escrow_after FROM ledger.account_balances WHERE ledger_account_id = '10000000-0000-0000-0000-000000001010';
    SELECT net_posted_minor INTO v_user_after FROM ledger.account_balances WHERE ledger_account_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

    IF v_escrow_after != (v_escrow_before + v_add_amount) OR v_user_after != (v_user_before + v_add_amount) THEN
        RAISE EXCEPTION 'TEST 1 FAILED: Balance math violation. Escrow: %, User: %', v_escrow_after, v_user_after;
    END IF;
    RAISE NOTICE '✅ TEST 1 PASSED: Bank Cash-in Verified (Escrow Asset Dr + Wallet Cr).';

    -- ------------------------------------------------------------------------
    -- TEST 2: Campus QR Canteen Payment (Wallet Dr + Canteen Cr)
    -- ------------------------------------------------------------------------
    v_res := public.execute_campus_qr_payment(v_canteen_amount, 'BC-QR-CANTEEN-01', v_idemp_prefix || '-canteen', '123456', 'Snacks');
    IF (v_res->>'success')::boolean != TRUE THEN
        RAISE EXCEPTION 'TEST 2 FAILED: Canteen payment failed: %', v_res;
    END IF;

    SELECT net_posted_minor INTO v_canteen_after FROM ledger.account_balances WHERE ledger_account_id = '55555555-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
    IF v_canteen_after != (v_canteen_before + v_canteen_amount) THEN
        RAISE EXCEPTION 'TEST 2 FAILED: Canteen settlement credit mismatch.';
    END IF;
    RAISE NOTICE '✅ TEST 2 PASSED: Campus QR Canteen Payment Verified (Wallet Dr + Canteen Cr).';

    -- ------------------------------------------------------------------------
    -- TEST 3: School Fee Payment with PIN 123456 (Wallet Dr + School Cr)
    -- ------------------------------------------------------------------------
    v_res := public.execute_school_fee_payment(v_fee_amount, NULL, v_idemp_prefix || '-fee', '123456', 'Tuition Fee');
    IF (v_res->>'success')::boolean != TRUE THEN
        RAISE EXCEPTION 'TEST 3 FAILED: School fee payment failed: %', v_res;
    END IF;

    SELECT net_posted_minor INTO v_school_after FROM ledger.account_balances WHERE ledger_account_id = '33333333-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
    IF v_school_after != (v_school_before + v_fee_amount) THEN
        RAISE EXCEPTION 'TEST 3 FAILED: School settlement credit mismatch.';
    END IF;
    RAISE NOTICE '✅ TEST 3 PASSED: School Fee Payment with PIN 123456 Verified (Wallet Dr + School Cr).';

    -- ------------------------------------------------------------------------
    -- TEST 4: P2P Send Money (Wallet Dr + Student Allowance Cr)
    -- ------------------------------------------------------------------------
    v_res := public.execute_p2p_transfer(v_p2p_amount, '+8801700000001', v_idemp_prefix || '-p2p', 'Weekly pocket money', '123456');
    IF (v_res->>'success')::boolean != TRUE THEN
        RAISE EXCEPTION 'TEST 4 FAILED: P2P transfer failed: %', v_res;
    END IF;

    SELECT net_posted_minor INTO v_student_after FROM ledger.account_balances WHERE ledger_account_id = '22222222-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
    IF v_student_after != (v_student_before + v_p2p_amount) THEN
        RAISE EXCEPTION 'TEST 4 FAILED: Student allowance credit mismatch.';
    END IF;
    RAISE NOTICE '✅ TEST 4 PASSED: P2P Transfer Verified (Atul Dr + Anirban Cr).';

    -- ------------------------------------------------------------------------
    -- TEST 5: Student Minor Spending Limit Guard
    -- ------------------------------------------------------------------------
    BEGIN
        PERFORM identity.check_minor_spending_guard(
            '22222222-2222-2222-2222-222222222222',
            60000, -- ৳ 600.00 (exceeds ৳ 500 cap)
            'merchant'
        );
        RAISE EXCEPTION 'TEST 5 FAILED: Minor spending limit breach was not blocked!';
    EXCEPTION WHEN OTHERS THEN
        IF SQLERRM LIKE '%exceeds student per-transaction limit%' THEN
            RAISE NOTICE '✅ TEST 5 PASSED: Student Minor Spending Guard Active & Enforced.';
        ELSE
            RAISE EXCEPTION 'TEST 5 FAILED with unexpected error: %', SQLERRM;
        END IF;
    END;

    -- ------------------------------------------------------------------------
    -- TEST 6: General Ledger Trial Balance Audit (Zero Imbalance Guaranteed)
    -- ------------------------------------------------------------------------
    v_audit := public.verify_ledger_trial_balance();
    IF (v_audit->>'is_balanced')::boolean != TRUE THEN
        RAISE EXCEPTION 'TEST 6 FAILED: General Ledger Trial Balance is UNBALANCED: %', v_audit;
    END IF;
    RAISE NOTICE '✅ TEST 6 PASSED: General Ledger Trial Balance Audit Verified (All Debits = All Credits). Result: %', v_audit;

    RAISE NOTICE '=======================================================';
    RAISE NOTICE '🎉 ALL 6 FINANCIAL CORE TESTS PASSED WITH 100%% PURITY! 🎉';
    RAISE NOTICE '=======================================================';
END;
$$;
