-- ============================================================================
-- BRAINCAMPUS PAY: AUTOMATED TEST SUITE FOR SCHOOL FEE TRANSACTION ENGINE
-- Run this in Supabase SQL Editor to test all financial invariant checks:
-- ============================================================================

DO $$
DECLARE
    v_res JSONB;
    v_payer_bal_before BIGINT;
    v_school_bal_before BIGINT;
    v_payer_bal_after BIGINT;
    v_school_bal_after BIGINT;
    v_intent_status VARCHAR;
    v_intent_id UUID := '44444444-4444-4444-4444-444444444444';
    v_fee_amount BIGINT := 450000; -- ৳ 4,500.00
    v_idemp_key VARCHAR := 'test-fee-idemp-' || extract(epoch from clock_timestamp())::text || '-' || floor(random() * 100000)::text;
BEGIN
    RAISE NOTICE '=== STARTING SCHOOL FEE TRANSACTION TEST SUITE ===';

    -- Ensure test intent is in PENDING state for testing
    UPDATE education_pay.fee_payment_intents
    SET status = 'PENDING', transaction_id = NULL
    WHERE id = v_intent_id;

    -- Capture starting balances
    SELECT net_posted_minor INTO v_payer_bal_before
    FROM ledger.account_balances WHERE ledger_account_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

    SELECT net_posted_minor INTO v_school_bal_before
    FROM ledger.account_balances WHERE ledger_account_id = '33333333-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

    RAISE NOTICE 'Starting Balances -> Atul: % poisha, School: % poisha', v_payer_bal_before, v_school_bal_before;

    -- TEST 1: Wrong PIN Reject
    BEGIN
        v_res := public.execute_school_fee_payment(v_fee_amount, v_intent_id, v_idemp_key || '-wrongpin', '9999', 'Wrong PIN test');
        RAISE EXCEPTION 'TEST 1 FAILED: Wrong PIN was not rejected';
    EXCEPTION WHEN OTHERS THEN
        IF SQLERRM LIKE '%Invalid transaction PIN%' THEN
            RAISE NOTICE '✅ TEST 1 PASSED: Invalid PIN correctly rejected.';
        ELSE
            RAISE EXCEPTION 'TEST 1 FAILED with unexpected error: %', SQLERRM;
        END IF;
    END;

    -- TEST 2: Amount Mismatch Reject
    BEGIN
        v_res := public.execute_school_fee_payment(v_fee_amount - 5000, v_intent_id, v_idemp_key || '-mismatch', '1234', 'Mismatch test');
        RAISE EXCEPTION 'TEST 2 FAILED: Mismatched fee amount was not rejected';
    EXCEPTION WHEN OTHERS THEN
        IF SQLERRM LIKE '%Amount does not match payable fee%' THEN
            RAISE NOTICE '✅ TEST 2 PASSED: Mismatched fee amount correctly rejected.';
        ELSE
            RAISE EXCEPTION 'TEST 2 FAILED with unexpected error: %', SQLERRM;
        END IF;
    END;

    -- TEST 3: Normal Fee Payment
    v_res := public.execute_school_fee_payment(v_fee_amount, v_intent_id, v_idemp_key, '1234', 'Tuition Fee Nov 2026');
    IF (v_res->>'success')::boolean != TRUE OR (v_res->>'duplicate_request')::boolean != FALSE THEN
        RAISE EXCEPTION 'TEST 3 FAILED: Normal fee payment did not succeed: %', v_res;
    END IF;

    SELECT net_posted_minor INTO v_payer_bal_after
    FROM ledger.account_balances WHERE ledger_account_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

    SELECT net_posted_minor INTO v_school_bal_after
    FROM ledger.account_balances WHERE ledger_account_id = '33333333-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

    SELECT status INTO v_intent_status
    FROM education_pay.fee_payment_intents WHERE id = v_intent_id;

    IF v_payer_bal_after != (v_payer_bal_before - v_fee_amount) OR v_school_bal_after != (v_school_bal_before + v_fee_amount) THEN
        RAISE EXCEPTION 'TEST 3 FAILED: Ledger balance math violation. Payer: %, School: %', v_payer_bal_after, v_school_bal_after;
    END IF;

    IF v_intent_status != 'COMPLETED' THEN
        RAISE EXCEPTION 'TEST 3 FAILED: Fee intent status is not COMPLETED (Status: %)', v_intent_status;
    END IF;
    RAISE NOTICE '✅ TEST 3 PASSED: Normal School Fee Payment Succeeded, Balances Balanced & Intent Cleared.';

    -- TEST 4: True Idempotency (Same key, same invoice)
    v_res := public.execute_school_fee_payment(v_fee_amount, v_intent_id, v_idemp_key, '1234', 'Tuition Fee Nov 2026');
    IF (v_res->>'duplicate_request')::boolean != TRUE THEN
        RAISE EXCEPTION 'TEST 4 FAILED: Duplicate request was not recognized';
    END IF;

    -- Ensure balance did not decrease twice!
    SELECT net_posted_minor INTO v_payer_bal_after
    FROM ledger.account_balances WHERE ledger_account_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
    IF v_payer_bal_after != (v_payer_bal_before - v_fee_amount) THEN
        RAISE EXCEPTION 'TEST 4 FAILED: Payer balance changed on duplicate idempotent call!';
    END IF;
    RAISE NOTICE '✅ TEST 4 PASSED: Idempotency Verified (No Double-Debit on Repeat Request).';

    -- TEST 5: Reused Key with Different Amount (Must Fail)
    BEGIN
        v_res := public.execute_school_fee_payment(v_fee_amount + 1000, v_intent_id, v_idemp_key, '1234', 'Payload change');
        RAISE EXCEPTION 'TEST 5 FAILED: Reused key was not rejected';
    EXCEPTION WHEN OTHERS THEN
        IF SQLERRM LIKE '%Idempotency key reused%' OR SQLERRM LIKE '%Amount does not match%' THEN
            RAISE NOTICE '✅ TEST 5 PASSED: Key reuse with payload mismatch correctly rejected.';
        ELSE
            RAISE EXCEPTION 'TEST 5 FAILED with unexpected error: %', SQLERRM;
        END IF;
    END;

    -- TEST 6: Already Settled Invoice (New Key, Already COMPLETED Intent)
    BEGIN
        v_res := public.execute_school_fee_payment(v_fee_amount, v_intent_id, v_idemp_key || '-newcall', '1234', 'Double pay attempt');
        RAISE EXCEPTION 'TEST 6 FAILED: Already settled invoice was not rejected';
    EXCEPTION WHEN OTHERS THEN
        IF SQLERRM LIKE '%already settled%' THEN
            RAISE NOTICE '✅ TEST 6 PASSED: Re-payment of already settled invoice correctly rejected.';
        ELSE
            RAISE EXCEPTION 'TEST 6 FAILED with unexpected error: %', SQLERRM;
        END IF;
    END;

    RAISE NOTICE '🎉 ALL 6 SCHOOL FEE INVARIANT TESTS PASSED SUCCESSFULLY! 🎉';
END;
$$;
