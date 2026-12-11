-- ============================================================================
-- ICX STUDIOS PLATFORM — MIGRATION 005
-- Nomba Photographer Wallet Withdrawal Locks (Admin Freeze), Photographer
-- Withdrawal PIN Hash, and Cleanup of Duplicate ICX/ Prefix on Existing DVAs
-- ============================================================================

BEGIN;

ALTER TABLE photographer_wallets
    ADD COLUMN IF NOT EXISTS withdrawals_locked BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS withdrawal_lock_reason TEXT,
    ADD COLUMN IF NOT EXISTS withdrawal_pin_hash TEXT;

-- Clean up any previously created double "ICX/ICX / " prefix
UPDATE photographer_virtual_accounts
SET account_name = REGEXP_REPLACE(account_name, '^ICX\s*/\s*ICX\s*/\s*', 'ICX/', 'i')
WHERE account_name ~* '^ICX\s*/\s*ICX\s*/';

COMMIT;
