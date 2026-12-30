-- ============================================================================
-- BRAINCAMPUS PAY: AUTOMATED TEST SUITE FOR P2P TRANSFER ENGINE
-- Run this in Supabase SQL Editor to test all financial invariant checks:
-- ============================================================================

DO $$
DECLARE
    v_res JSONB;
    v_sender_bal_before BIGINT;
    v_receiver_bal_before BIGINT;
    v_sender_bal_after BIGINT;
    v_receiver_bal_after BIGINT;
    v_idemp_key VARCHAR := 'test-idemp-' || extract(epoch from clock_timestamp())::text || '-' || floor(random() * 100000)::text;
    v_test_amount BIGINT := 50000; -- ৳ 500.00
BEGIN
    RAISE NOTICE '=== STARTING P2P TRANSFER AUTOMATED TEST SUITE ===';

    -- Capture starting balances
    SELECT net_posted_minor INTO v_sender_bal_before
    FROM ledger.account_balances WHERE ledger_account_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

    SELECT net_posted_minor INTO v_receiver_bal_before
    FROM ledger.account_balances WHERE ledger_account_id = '22222222-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

    RAISE NOTICE 'Starting Balances -> Atul: % poisha, Anirban: % poisha', v_sender_bal_before, v_receiver_bal_before;

    -- TEST 1: Normal Transfer (৳ 500 to Anirban: 01700000001)
    v_res := public.execute_p2p_transfer(v_test_amount, '01700000001', v_idemp_key, 'Test Allowance Transfer');
    IF (v_res->>'success')::boolean != TRUE OR (v_res->>'duplicate_request')::boolean != FALSE THEN
        RAISE EXCEPTION 'TEST 1 FAILED: Normal transfer did not succeed';
    END IF;

    SELECT net_posted_minor INTO v_sender_bal_after
    FROM ledger.account_balances WHERE ledger_account_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

    SELECT net_posted_minor INTO v_receiver_bal_after
    FROM ledger.account_balances WHERE ledger_account_id = '22222222-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

    IF v_sender_bal_after != (v_sender_bal_before - v_test_amount) OR v_receiver_bal_after != (v_receiver_bal_before + v_test_amount) THEN
        RAISE EXCEPTION 'TEST 1 FAILED: Balance math violation. Sender: %, Receiver: %', v_sender_bal_after, v_receiver_bal_after;
    END IF;
    RAISE NOTICE '✅ TEST 1 PASSED: Normal Transfer Succeeded & Balances Balanced.';

    -- TEST 2: True Idempotency (Same key, same payload)
    v_res := public.execute_p2p_transfer(v_test_amount, '01700000001', v_idemp_key, 'Test Allowance Transfer');
    IF (v_res->>'duplicate_request')::boolean != TRUE THEN
        RAISE EXCEPTION 'TEST 2 FAILED: Duplicate request was not recognized';
    END IF;

    -- Ensure balance did not decrease twice!
    SELECT net_posted_minor INTO v_sender_bal_after
    FROM ledger.account_balances WHERE ledger_account_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
    IF v_sender_bal_after != (v_sender_bal_before - v_test_amount) THEN
        RAISE EXCEPTION 'TEST 2 FAILED: Balance changed on duplicate idempotent call!';
    END IF;
    RAISE NOTICE '✅ TEST 2 PASSED: Idempotency Verified (No Double-Debit).';

    -- TEST 3: Reused Key with Different Payload (Must Fail)
    BEGIN
        v_res := public.execute_p2p_transfer(v_test_amount + 1000, '01700000001', v_idemp_key, 'Different payload');
        RAISE EXCEPTION 'TEST 3 FAILED: Reused key was not rejected';
    EXCEPTION WHEN OTHERS THEN
        IF SQLERRM LIKE '%Idempotency key reused%' THEN
            RAISE NOTICE '✅ TEST 3 PASSED: Key reuse with different payload correctly rejected.';
        ELSE
            RAISE EXCEPTION 'TEST 3 FAILED with unexpected error: %', SQLERRM;
        END IF;
    END;

    -- TEST 4: Self Transfer (Must Fail)
    BEGIN
        v_res := public.execute_p2p_transfer(10000, '+8801700000000', v_idemp_key || '-self', 'Self send');
        RAISE EXCEPTION 'TEST 4 FAILED: Self transfer was not rejected';
    EXCEPTION WHEN OTHERS THEN
        IF SQLERRM LIKE '%Cannot transfer money to yourself%' THEN
            RAISE NOTICE '✅ TEST 4 PASSED: Self transfer correctly rejected.';
        ELSE
            RAISE EXCEPTION 'TEST 4 FAILED with unexpected error: %', SQLERRM;
        END IF;
    END;

    -- TEST 5: Insufficient Balance (Must Fail)
    BEGIN
        v_res := public.execute_p2p_transfer(9999999999, '01700000001', v_idemp_key || '-huge', 'Overdraft');
        RAISE EXCEPTION 'TEST 5 FAILED: Insufficient balance was not rejected';
    EXCEPTION WHEN OTHERS THEN
        IF SQLERRM LIKE '%Insufficient balance%' THEN
            RAISE NOTICE '✅ TEST 5 PASSED: Insufficient balance correctly rejected.';
        ELSE
            RAISE EXCEPTION 'TEST 5 FAILED with unexpected error: %', SQLERRM;
        END IF;
    END;

    -- TEST 6: Non-existent Recipient (Must Fail)
    BEGIN
        v_res := public.execute_p2p_transfer(10000, '01999999999', v_idemp_key || '-invalid', 'Ghost');
        RAISE EXCEPTION 'TEST 6 FAILED: Non-existent recipient was not rejected';
    EXCEPTION WHEN OTHERS THEN
        IF SQLERRM LIKE '%Recipient not found%' THEN
            RAISE NOTICE '✅ TEST 6 PASSED: Invalid recipient correctly rejected.';
        ELSE
            RAISE EXCEPTION 'TEST 6 FAILED with unexpected error: %', SQLERRM;
        END IF;
    END;

    RAISE NOTICE '🎉 ALL P2P FINANCIAL INVARIANT TESTS PASSED SUCCESSFULLY! 🎉';
END;
$$;
