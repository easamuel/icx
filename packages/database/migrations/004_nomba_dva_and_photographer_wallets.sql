-- ============================================================================
-- ICX STUDIOS PLATFORM — MIGRATION 004
-- Nomba Bank DVA (Dedicated Virtual Accounts), Encrypted Test/Live Key Vault,
-- Photographer Wallets, and Unified Immutable Nomba Transaction Ledger
-- ============================================================================

BEGIN;

-- ============================================================================
-- 1. NOMBA GATEWAY CONFIGURATIONS (Single-Row Vault with Separate Test & Live)
-- Secrets (client_secret_enc, webhook_secret_enc) are AES-256-GCM encrypted
-- at the application layer before storage.
-- ============================================================================
CREATE TABLE IF NOT EXISTS nomba_gateway_configs (
    id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    active_mode VARCHAR(16) NOT NULL DEFAULT 'test' CHECK (active_mode IN ('test', 'live')),

    -- Sandbox / Test Credentials
    test_client_id TEXT,
    test_client_secret_enc TEXT,
    test_account_id TEXT,
    test_webhook_secret_enc TEXT,
    test_last_tested_at TIMESTAMPTZ,
    test_last_status VARCHAR(32),
    test_last_message TEXT,

    -- Production / Live Credentials
    live_client_id TEXT,
    live_client_secret_enc TEXT,
    live_account_id TEXT,
    live_webhook_secret_enc TEXT,
    live_last_tested_at TIMESTAMPTZ,
    live_last_status VARCHAR(32),
    live_last_message TEXT,

    updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO nomba_gateway_configs (id, active_mode)
VALUES (1, 'test')
ON CONFLICT (id) DO NOTHING;

DROP TRIGGER IF EXISTS set_nomba_gateway_configs_updated_at ON nomba_gateway_configs;
CREATE TRIGGER set_nomba_gateway_configs_updated_at
BEFORE UPDATE ON nomba_gateway_configs
FOR EACH ROW
EXECUTE FUNCTION trigger_set_updated_at();

-- ============================================================================
-- 2. PHOTOGRAPHER DEDICATED VIRTUAL ACCOUNTS (One Active DVA per Mode)
-- ============================================================================
CREATE TABLE IF NOT EXISTS photographer_virtual_accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    photographer_id UUID NOT NULL REFERENCES photographer_profiles(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    mode VARCHAR(16) NOT NULL CHECK (mode IN ('test', 'live')),
    provider VARCHAR(32) NOT NULL DEFAULT 'nomba',
    account_ref VARCHAR(120) NOT NULL UNIQUE,
    account_number VARCHAR(32) NOT NULL,
    account_name VARCHAR(200) NOT NULL,
    bank_name VARCHAR(150) NOT NULL DEFAULT 'Nomba MFB',
    bank_code VARCHAR(32),
    currency VARCHAR(8) NOT NULL DEFAULT 'NGN',
    status VARCHAR(32) NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'frozen', 'closed', 'pending')),
    bvn_last4 VARCHAR(4),
    nin_last4 VARCHAR(4),
    provider_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_photographer_dva_per_mode UNIQUE (photographer_id, mode)
);

CREATE INDEX IF NOT EXISTS idx_photographer_dva_account_number
    ON photographer_virtual_accounts (account_number, mode);
CREATE INDEX IF NOT EXISTS idx_photographer_dva_user
    ON photographer_virtual_accounts (user_id, mode);

DROP TRIGGER IF EXISTS set_photographer_dva_updated_at ON photographer_virtual_accounts;
CREATE TRIGGER set_photographer_dva_updated_at
BEFORE UPDATE ON photographer_virtual_accounts
FOR EACH ROW
EXECUTE FUNCTION trigger_set_updated_at();

-- ============================================================================
-- 3. PHOTOGRAPHER WALLETS (ACID Balance Ledger per Mode)
-- All monetary values are stored in integer KOBO (NGN * 100).
-- ============================================================================
CREATE TABLE IF NOT EXISTS photographer_wallets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    photographer_id UUID NOT NULL REFERENCES photographer_profiles(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    mode VARCHAR(16) NOT NULL CHECK (mode IN ('test', 'live')),
    currency VARCHAR(8) NOT NULL DEFAULT 'NGN',
    available_balance_kobo BIGINT NOT NULL DEFAULT 0 CHECK (available_balance_kobo >= 0),
    pending_balance_kobo BIGINT NOT NULL DEFAULT 0 CHECK (pending_balance_kobo >= 0),
    total_credited_kobo BIGINT NOT NULL DEFAULT 0 CHECK (total_credited_kobo >= 0),
    total_withdrawn_kobo BIGINT NOT NULL DEFAULT 0 CHECK (total_withdrawn_kobo >= 0),
    payout_bank_code VARCHAR(32),
    payout_bank_name VARCHAR(150),
    payout_account_number VARCHAR(32),
    payout_account_name VARCHAR(200),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_photographer_wallet_per_mode UNIQUE (photographer_id, mode)
);

CREATE INDEX IF NOT EXISTS idx_photographer_wallets_user
    ON photographer_wallets (user_id, mode);

DROP TRIGGER IF EXISTS set_photographer_wallets_updated_at ON photographer_wallets;
CREATE TRIGGER set_photographer_wallets_updated_at
BEFORE UPDATE ON photographer_wallets
FOR EACH ROW
EXECUTE FUNCTION trigger_set_updated_at();

-- ============================================================================
-- 4. UNIFIED NOMBA TRANSACTIONS LEDGER (Admin Visibility & Idempotency)
-- ============================================================================
CREATE TABLE IF NOT EXISTS nomba_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    mode VARCHAR(16) NOT NULL CHECK (mode IN ('test', 'live')),
    photographer_id UUID REFERENCES photographer_profiles(id) ON DELETE SET NULL,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    virtual_account_id UUID REFERENCES photographer_virtual_accounts(id) ON DELETE SET NULL,
    direction VARCHAR(16) NOT NULL CHECK (direction IN ('credit', 'debit')),
    category VARCHAR(32) NOT NULL CHECK (
        category IN ('dva_inflow', 'booking_settlement', 'withdrawal', 'commission', 'reversal')
    ),
    status VARCHAR(32) NOT NULL DEFAULT 'pending' CHECK (
        status IN ('pending', 'success', 'failed', 'reversed')
    ),
    currency VARCHAR(8) NOT NULL DEFAULT 'NGN',
    amount_kobo BIGINT NOT NULL CHECK (amount_kobo > 0),
    fee_kobo BIGINT NOT NULL DEFAULT 0 CHECK (fee_kobo >= 0),
    net_amount_kobo BIGINT NOT NULL CHECK (net_amount_kobo >= 0),
    reference VARCHAR(160) NOT NULL UNIQUE,
    provider_reference VARCHAR(160) UNIQUE,
    provider_event_type VARCHAR(80),
    narration TEXT,
    sender_name VARCHAR(200),
    sender_account_number VARCHAR(64),
    sender_bank_name VARCHAR(150),
    recipient_name VARCHAR(200),
    recipient_account_number VARCHAR(64),
    recipient_bank_code VARCHAR(32),
    recipient_bank_name VARCHAR(150),
    verified_signature BOOLEAN NOT NULL DEFAULT false,
    raw_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    settled_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_nomba_tx_created ON nomba_transactions (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_nomba_tx_mode_status ON nomba_transactions (mode, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_nomba_tx_photographer ON nomba_transactions (photographer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_nomba_tx_category ON nomba_transactions (category, created_at DESC);

DROP TRIGGER IF EXISTS set_nomba_transactions_updated_at ON nomba_transactions;
CREATE TRIGGER set_nomba_transactions_updated_at
BEFORE UPDATE ON nomba_transactions
FOR EACH ROW
EXECUTE FUNCTION trigger_set_updated_at();

COMMIT;
