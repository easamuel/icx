import crypto from 'node:crypto';
import { query, withTransaction, recordAuditEvent, type PoolClient } from '@icx/database';
import { env } from '../config/env.js';

export type NombaMode = 'test' | 'live';

export interface NombaCredentialSet {
  clientId: string;
  clientSecret: string;
  accountId: string;
  webhookSecret: string;
}

export interface NombaConfigRow {
  id: number;
  active_mode: NombaMode;
  test_client_id: string | null;
  test_client_secret_enc: string | null;
  test_account_id: string | null;
  test_webhook_secret_enc: string | null;
  test_last_tested_at: Date | null;
  test_last_status: string | null;
  test_last_message: string | null;
  live_client_id: string | null;
  live_client_secret_enc: string | null;
  live_account_id: string | null;
  live_webhook_secret_enc: string | null;
  live_last_tested_at: Date | null;
  live_last_status: string | null;
  live_last_message: string | null;
  updated_at: Date;
}

export interface MaskedNombaConfig {
  activeMode: NombaMode;
  webhookUrl: string;
  test: {
    baseUrl: string;
    clientId: string;
    accountId: string;
    hasClientSecret: boolean;
    clientSecretMasked: string;
    hasWebhookSecret: boolean;
    webhookSecretMasked: string;
    isComplete: boolean;
    lastTestedAt: string | null;
    lastStatus: string | null;
    lastMessage: string | null;
  };
  live: {
    baseUrl: string;
    clientId: string;
    accountId: string;
    hasClientSecret: boolean;
    clientSecretMasked: string;
    hasWebhookSecret: boolean;
    webhookSecretMasked: string;
    isComplete: boolean;
    lastTestedAt: string | null;
    lastStatus: string | null;
    lastMessage: string | null;
  };
  updatedAt: string | null;
}

export interface NombaBankItem {
  code: string;
  name: string;
}

// ============================================================================
// 1. AES-256-GCM SECRET VAULT ENCRYPTION (Never stores plaintext secrets in DB)
// ============================================================================
function getVaultKey(): Buffer {
  return crypto
    .createHash('sha256')
    .update(`icx-nomba-vault:${env.JWT_ACCESS_SECRET}:${env.DOWNLOAD_HMAC_SECRET}`)
    .digest();
}

export function encryptSecret(plaintext: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getVaultKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `v1:${iv.toString('base64')}:${authTag.toString('base64')}:${encrypted.toString('base64')}`;
}

export function decryptSecret(stored: string | null | undefined): string {
  if (!stored) return '';
  const parts = stored.split(':');
  if (parts.length !== 4 || parts[0] !== 'v1') {
    return '';
  }
  const iv = Buffer.from(parts[1]!, 'base64');
  const authTag = Buffer.from(parts[2]!, 'base64');
  const ciphertext = Buffer.from(parts[3]!, 'base64');
  const decipher = crypto.createDecipheriv('aes-256-gcm', getVaultKey(), iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
}

function maskSecret(plaintext: string): string {
  if (!plaintext) return '';
  if (plaintext.length <= 8) return '••••••••';
  return `${plaintext.slice(0, 4)}••••••••${plaintext.slice(-4)}`;
}

export function getNombaBaseUrl(mode: NombaMode): string {
  return mode === 'live' ? 'https://api.nomba.com' : 'https://sandbox.nomba.com';
}

export function getPublicWebhookUrl(): string {
  const base = (process.env.NEXT_PUBLIC_WEB_URL || 'https://icxora.com').replace(/\/+$/, '');
  return `${base}/api/v1/nomba/webhook`;
}

// ============================================================================
// 2. CONFIG MANAGEMENT & IN-MEMORY OAUTH2 TOKEN CACHE
// ============================================================================
interface CachedToken {
  accessToken: string;
  expiresAtMs: number;
  fingerprint: string;
}

const tokenCache = new Map<NombaMode, CachedToken>();
const bankListCache = new Map<NombaMode, { banks: NombaBankItem[]; expiresAtMs: number }>();

export function invalidateNombaTokenCache(mode?: NombaMode): void {
  if (mode) {
    tokenCache.delete(mode);
    bankListCache.delete(mode);
  } else {
    tokenCache.clear();
    bankListCache.clear();
  }
}

async function ensureConfigRow(): Promise<NombaConfigRow> {
  await query(`
    INSERT INTO nomba_gateway_configs (id, active_mode)
    VALUES (1, 'test')
    ON CONFLICT (id) DO NOTHING
  `);
  const res = await query<NombaConfigRow>(
    'SELECT * FROM nomba_gateway_configs WHERE id = 1 LIMIT 1'
  );
  return res.rows[0]!;
}

export async function getRawNombaConfig(): Promise<{
  activeMode: NombaMode;
  test: NombaCredentialSet;
  live: NombaCredentialSet;
  row: NombaConfigRow;
}> {
  const row = await ensureConfigRow();
  return {
    activeMode: row.active_mode === 'live' ? 'live' : 'test',
    test: {
      clientId: (row.test_client_id || '').trim(),
      clientSecret: decryptSecret(row.test_client_secret_enc).trim(),
      accountId: (row.test_account_id || '').trim(),
      webhookSecret: decryptSecret(row.test_webhook_secret_enc).trim(),
    },
    live: {
      clientId: (row.live_client_id || '').trim(),
      clientSecret: decryptSecret(row.live_client_secret_enc).trim(),
      accountId: (row.live_account_id || '').trim(),
      webhookSecret: decryptSecret(row.live_webhook_secret_enc).trim(),
    },
    row,
  };
}

export async function getMaskedNombaConfig(): Promise<MaskedNombaConfig> {
  const { activeMode, test, live, row } = await getRawNombaConfig();
  return {
    activeMode,
    webhookUrl: getPublicWebhookUrl(),
    test: {
      baseUrl: getNombaBaseUrl('test'),
      clientId: test.clientId,
      accountId: test.accountId,
      hasClientSecret: test.clientSecret.length > 0,
      clientSecretMasked: maskSecret(test.clientSecret),
      hasWebhookSecret: test.webhookSecret.length > 0,
      webhookSecretMasked: maskSecret(test.webhookSecret),
      isComplete: Boolean(test.clientId && test.clientSecret && test.accountId),
      lastTestedAt: row.test_last_tested_at ? new Date(row.test_last_tested_at).toISOString() : null,
      lastStatus: row.test_last_status,
      lastMessage: row.test_last_message,
    },
    live: {
      baseUrl: getNombaBaseUrl('live'),
      clientId: live.clientId,
      accountId: live.accountId,
      hasClientSecret: live.clientSecret.length > 0,
      clientSecretMasked: maskSecret(live.clientSecret),
      hasWebhookSecret: live.webhookSecret.length > 0,
      webhookSecretMasked: maskSecret(live.webhookSecret),
      isComplete: Boolean(live.clientId && live.clientSecret && live.accountId),
      lastTestedAt: row.live_last_tested_at ? new Date(row.live_last_tested_at).toISOString() : null,
      lastStatus: row.live_last_status,
      lastMessage: row.live_last_message,
    },
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : null,
  };
}

export async function updateNombaGatewayConfig(params: {
  actorId: string;
  activeMode?: NombaMode;
  test?: Partial<NombaCredentialSet>;
  live?: Partial<NombaCredentialSet>;
}): Promise<MaskedNombaConfig> {
  const current = await ensureConfigRow();

  const nextActiveMode: NombaMode =
    params.activeMode === 'live' || params.activeMode === 'test'
      ? params.activeMode
      : current.active_mode;

  const nextTestClientId =
    params.test?.clientId !== undefined ? params.test.clientId.trim() || null : current.test_client_id;
  const nextTestAccountId =
    params.test?.accountId !== undefined ? params.test.accountId.trim() || null : current.test_account_id;
  const nextTestClientSecretEnc =
    params.test?.clientSecret && params.test.clientSecret.trim().length > 0
      ? encryptSecret(params.test.clientSecret.trim())
      : current.test_client_secret_enc;
  const nextTestWebhookSecretEnc =
    params.test?.webhookSecret && params.test.webhookSecret.trim().length > 0
      ? encryptSecret(params.test.webhookSecret.trim())
      : current.test_webhook_secret_enc;

  const nextLiveClientId =
    params.live?.clientId !== undefined ? params.live.clientId.trim() || null : current.live_client_id;
  const nextLiveAccountId =
    params.live?.accountId !== undefined ? params.live.accountId.trim() || null : current.live_account_id;
  const nextLiveClientSecretEnc =
    params.live?.clientSecret && params.live.clientSecret.trim().length > 0
      ? encryptSecret(params.live.clientSecret.trim())
      : current.live_client_secret_enc;
  const nextLiveWebhookSecretEnc =
    params.live?.webhookSecret && params.live.webhookSecret.trim().length > 0
      ? encryptSecret(params.live.webhookSecret.trim())
      : current.live_webhook_secret_enc;

  await query(
    `UPDATE nomba_gateway_configs
     SET active_mode = $1,
         test_client_id = $2,
         test_client_secret_enc = $3,
         test_account_id = $4,
         test_webhook_secret_enc = $5,
         live_client_id = $6,
         live_client_secret_enc = $7,
         live_account_id = $8,
         live_webhook_secret_enc = $9,
         updated_by = $10::uuid,
         updated_at = NOW()
     WHERE id = 1`,
    [
      nextActiveMode,
      nextTestClientId,
      nextTestClientSecretEnc,
      nextTestAccountId,
      nextTestWebhookSecretEnc,
      nextLiveClientId,
      nextLiveClientSecretEnc,
      nextLiveAccountId,
      nextLiveWebhookSecretEnc,
      params.actorId,
    ]
  );

  invalidateNombaTokenCache();

  await recordAuditEvent({
    actorId: params.actorId,
    action: 'ADMIN_NOMBA_CONFIG_UPDATED',
    targetEntity: 'nomba_gateway_configs',
    targetId: null,
    details: {
      activeMode: nextActiveMode,
      updatedTest: Boolean(params.test),
      updatedLive: Boolean(params.live),
    },
  });

  return getMaskedNombaConfig();
}

// ============================================================================
// 3. NOMBA OAUTH2 CLIENT CREDENTIALS AUTHENTICATION
// ============================================================================
async function getNombaAccessToken(mode: NombaMode, forceRefresh = false): Promise<{
  accessToken: string;
  accountId: string;
  baseUrl: string;
}> {
  const cfg = await getRawNombaConfig();
  const creds = mode === 'live' ? cfg.live : cfg.test;
  const baseUrl = getNombaBaseUrl(mode);

  if (!creds.clientId || !creds.clientSecret || !creds.accountId) {
    throw new Error(
      `Nomba ${mode.toUpperCase()} API keys are incomplete. Please configure Client ID, Client Secret (Private Key), and Account ID in Admin → Nomba DVA.`
    );
  }

  const fingerprint = crypto
    .createHash('sha256')
    .update(`${creds.clientId}:${creds.accountId}:${creds.clientSecret}`)
    .digest('hex');

  const cached = tokenCache.get(mode);
  if (
    !forceRefresh &&
    cached &&
    cached.fingerprint === fingerprint &&
    cached.expiresAtMs > Date.now() + 60_000
  ) {
    return { accessToken: cached.accessToken, accountId: creds.accountId, baseUrl };
  }

  const response = await fetch(`${baseUrl}/v1/auth/token/issue`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      accountId: creds.accountId,
    },
    body: JSON.stringify({
      grant_type: 'client_credentials',
      client_id: creds.clientId,
      client_secret: creds.clientSecret,
    }),
  });

  const payload = (await response.json().catch(() => ({}))) as Record<string, any>;
  const token =
    payload?.data?.access_token ||
    payload?.access_token ||
    payload?.data?.token ||
    '';

  if (!response.ok || !token) {
    const errMsg =
      payload?.description ||
      payload?.message ||
      payload?.error_description ||
      `Nomba auth failed with HTTP ${response.status}`;
    throw new Error(errMsg);
  }

  const expiresInSec = Number(payload?.data?.expires_in || payload?.expires_in || 3600);
  const ttlMs = Math.max(300, Math.min(expiresInSec, 86400)) * 1000;

  tokenCache.set(mode, {
    accessToken: token,
    expiresAtMs: Date.now() + ttlMs,
    fingerprint,
  });

  return { accessToken: token, accountId: creds.accountId, baseUrl };
}

export async function testNombaConnection(mode: NombaMode, actorId: string): Promise<{
  ok: boolean;
  mode: NombaMode;
  baseUrl: string;
  message: string;
  testedAt: string;
}> {
  const baseUrl = getNombaBaseUrl(mode);
  const testedAt = new Date().toISOString();
  try {
    await getNombaAccessToken(mode, true);
    const message = `Connected to Nomba ${mode.toUpperCase()} (${baseUrl}) and issued OAuth2 access token successfully.`;
    if (mode === 'live') {
      await query(
        `UPDATE nomba_gateway_configs
         SET live_last_tested_at = NOW(), live_last_status = 'connected', live_last_message = $1
         WHERE id = 1`,
        [message]
      );
    } else {
      await query(
        `UPDATE nomba_gateway_configs
         SET test_last_tested_at = NOW(), test_last_status = 'connected', test_last_message = $1
         WHERE id = 1`,
        [message]
      );
    }
    await recordAuditEvent({
      actorId,
      action: 'ADMIN_NOMBA_CONNECTION_TESTED',
      targetEntity: 'nomba_gateway_configs',
      details: { mode, ok: true },
    });
    return { ok: true, mode, baseUrl, message, testedAt };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to reach Nomba API.';
    if (mode === 'live') {
      await query(
        `UPDATE nomba_gateway_configs
         SET live_last_tested_at = NOW(), live_last_status = 'failed', live_last_message = $1
         WHERE id = 1`,
        [message]
      );
    } else {
      await query(
        `UPDATE nomba_gateway_configs
         SET test_last_tested_at = NOW(), test_last_status = 'failed', test_last_message = $1
         WHERE id = 1`,
        [message]
      );
    }
    return { ok: false, mode, baseUrl, message, testedAt };
  }
}

// ============================================================================
// 4. PHOTOGRAPHER WALLET & DEDICATED VIRTUAL ACCOUNT (DVA) PROVISIONING
// ============================================================================
export async function ensurePhotographerWallet(
  photographerId: string,
  userId: string,
  mode: NombaMode,
  client?: PoolClient
): Promise<Record<string, any>> {
  const exec = client ? client.query.bind(client) : query;
  await exec(
    `INSERT INTO photographer_wallets (photographer_id, user_id, mode)
     VALUES ($1::uuid, $2::uuid, $3)
     ON CONFLICT (photographer_id, mode) DO NOTHING`,
    [photographerId, userId, mode]
  );
  const res = await exec(
    `SELECT * FROM photographer_wallets WHERE photographer_id = $1::uuid AND mode = $2 LIMIT 1`,
    [photographerId, mode]
  );
  return res.rows[0]!;
}

export async function provisionPhotographerVirtualAccount(params: {
  photographerId: string;
  actorId: string;
  bvn?: string;
  nin?: string;
  modeOverride?: NombaMode;
}): Promise<{
  virtualAccount: Record<string, any>;
  wallet: Record<string, any>;
  alreadyExisted: boolean;
}> {
  const cfg = await getRawNombaConfig();
  const mode: NombaMode = params.modeOverride || cfg.activeMode;

  const profRes = await query<{
    id: string;
    user_id: string;
    approval_status: string;
    full_name: string;
    email: string;
    phone: string | null;
  }>(
    `SELECT pp.id, pp.user_id, pp.approval_status, u.full_name, u.email, u.phone
     FROM photographer_profiles pp
     JOIN users u ON u.id = pp.user_id
     WHERE pp.id = $1::uuid
     LIMIT 1`,
    [params.photographerId]
  );

  const profile = profRes.rows[0];
  if (!profile) {
    throw new Error('Photographer profile not found.');
  }

  // Return existing DVA if already provisioned for this mode
  const existingRes = await query(
    `SELECT * FROM photographer_virtual_accounts
     WHERE photographer_id = $1::uuid AND mode = $2
     LIMIT 1`,
    [profile.id, mode]
  );
  if (existingRes.rows[0]) {
    const wallet = await ensurePhotographerWallet(profile.id, profile.user_id, mode);
    return {
      virtualAccount: existingRes.rows[0],
      wallet,
      alreadyExisted: true,
    };
  }

  const { accessToken, accountId, baseUrl } = await getNombaAccessToken(mode);
  const accountRef = `ICX-PH-${mode.toUpperCase()}-${profile.id.slice(0, 8)}-${Date.now().toString(36).toUpperCase()}`;
  // Nomba automatically prepends the merchant prefix ("ICX/") to virtual account names.
  // Send only the photographer's clean legal/studio name so it never duplicates as "ICX/ICX / ...".
  const cleanName = profile.full_name
    .replace(/^icx\s*\/\s*/i, '')
    .trim()
    .slice(0, 80);

  const requestBody: Record<string, unknown> = {
    accountRef,
    accountName: cleanName,
    currency: 'NGN',
    callbackUrl: getPublicWebhookUrl(),
  };

  if (params.bvn && /^\d{11}$/.test(params.bvn.trim())) {
    requestBody.bvn = params.bvn.trim();
  }
  if (params.nin && /^\d{11}$/.test(params.nin.trim())) {
    requestBody.nin = params.nin.trim();
  }

  const response = await fetch(`${baseUrl}/v1/accounts/virtual`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      accountId,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(requestBody),
  });

  const payload = (await response.json().catch(() => ({}))) as Record<string, any>;
  if (!response.ok) {
    const msg =
      payload?.description ||
      payload?.message ||
      `Nomba DVA creation failed with HTTP ${response.status}`;
    throw new Error(msg);
  }

  const data = payload?.data || payload;
  const accountNumber = String(
    data?.bankAccountNumber || data?.accountNumber || data?.account_number || ''
  ).trim();
  const accountName = String(
    data?.bankAccountName || data?.accountName || data?.account_name || cleanName
  ).trim();
  const bankName = String(data?.bankName || data?.bank_name || 'Nomba MFB').trim();
  const bankCode = data?.bankCode ? String(data.bankCode) : null;
  const providerRef = String(data?.accountRef || accountRef);

  if (!accountNumber) {
    throw new Error('Nomba API responded without a virtual account number.');
  }

  const created = await withTransaction(async (client) => {
    const insertRes = await client.query(
      `INSERT INTO photographer_virtual_accounts (
         photographer_id, user_id, mode, provider, account_ref,
         account_number, account_name, bank_name, bank_code, currency,
         status, bvn_last4, nin_last4, provider_payload
       )
       VALUES ($1::uuid, $2::uuid, $3, 'nomba', $4, $5, $6, $7, $8, 'NGN', 'active', $9, $10, $11::jsonb)
       RETURNING *`,
      [
        profile.id,
        profile.user_id,
        mode,
        providerRef,
        accountNumber,
        accountName,
        bankName,
        bankCode,
        params.bvn ? params.bvn.trim().slice(-4) : null,
        params.nin ? params.nin.trim().slice(-4) : null,
        JSON.stringify(payload),
      ]
    );

    const wallet = await ensurePhotographerWallet(profile.id, profile.user_id, mode, client);

    await recordAuditEvent(
      {
        actorId: params.actorId,
        action: 'NOMBA_DVA_PROVISIONED',
        targetEntity: 'photographer_virtual_accounts',
        targetId: insertRes.rows[0].id,
        details: {
          mode,
          photographerId: profile.id,
          accountNumber,
          bankName,
          accountRef: providerRef,
        },
      },
      client
    );

    return { virtualAccount: insertRes.rows[0], wallet };
  });

  return { ...created, alreadyExisted: false };
}

// ============================================================================
// 5. BANK DIRECTORY, ACCOUNT LOOKUP & ACID PHOTOGRAPHER PAYOUTS
// ============================================================================
export async function listNombaBanks(modeOverride?: NombaMode): Promise<NombaBankItem[]> {
  const cfg = await getRawNombaConfig();
  const mode = modeOverride || cfg.activeMode;

  const cached = bankListCache.get(mode);
  if (cached && cached.expiresAtMs > Date.now()) {
    return cached.banks;
  }

  const { accessToken, accountId, baseUrl } = await getNombaAccessToken(mode);
  const response = await fetch(`${baseUrl}/v1/transfers/banks`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      accountId,
    },
  });

  const payload = (await response.json().catch(() => ({}))) as Record<string, any>;
  if (!response.ok) {
    throw new Error(payload?.description || payload?.message || 'Unable to fetch bank list from Nomba.');
  }

  const rawList: any[] = Array.isArray(payload?.data)
    ? payload.data
    : Array.isArray(payload)
      ? payload
      : [];

  const banks: NombaBankItem[] = rawList
    .map((b) => ({
      code: String(b?.code || b?.bankCode || ''),
      name: String(b?.name || b?.bankName || ''),
    }))
    .filter((b) => b.code && b.name)
    .sort((a, b) => a.name.localeCompare(b.name));

  bankListCache.set(mode, {
    banks,
    expiresAtMs: Date.now() + 6 * 60 * 60 * 1000,
  });

  return banks;
}

export async function lookupNombaBankAccount(params: {
  accountNumber: string;
  bankCode: string;
  modeOverride?: NombaMode;
}): Promise<{ accountName: string; accountNumber: string; bankCode: string }> {
  const cfg = await getRawNombaConfig();
  const mode = params.modeOverride || cfg.activeMode;
  const { accessToken, accountId, baseUrl } = await getNombaAccessToken(mode);

  const response = await fetch(`${baseUrl}/v1/transfers/bank/lookup`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      accountId,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      accountNumber: params.accountNumber.trim(),
      bankCode: params.bankCode.trim(),
    }),
  });

  const payload = (await response.json().catch(() => ({}))) as Record<string, any>;
  if (!response.ok || (payload?.code && String(payload.code) !== '00')) {
    const providerMsg =
      payload?.description || payload?.message || 'Unable to verify bank account number.';
    const sandboxHint =
      mode === 'test'
        ? ' (Note: Nomba Sandbox only verifies Nomba sandbox test accounts; real NIBSS bank accounts verify in Live Mode.)'
        : '';
    throw new Error(`${providerMsg}${sandboxHint}`);
  }

  const accountName = String(
    payload?.data?.accountName || payload?.accountName || payload?.data?.account_name || ''
  ).trim();
  if (!accountName) {
    throw new Error('Account name could not be resolved. Please double-check the bank and account number.');
  }

  return {
    accountName,
    accountNumber: params.accountNumber.trim(),
    bankCode: params.bankCode.trim(),
  };
}

export function hashWithdrawalPin(pin: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pin, salt, 32).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyWithdrawalPin(pin: string, storedHash: string | null | undefined): boolean {
  if (!storedHash) return false;
  const parts = storedHash.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const salt = parts[1]!;
  const expectedHex = parts[2]!;
  const actualBuf = crypto.scryptSync(pin, salt, 32);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

export async function setPhotographerWithdrawalLock(params: {
  photographerId: string;
  actorId: string;
  locked: boolean;
  reason?: string;
  modeOverride?: NombaMode;
}): Promise<Record<string, any>> {
  const cfg = await getRawNombaConfig();
  const mode = params.modeOverride || cfg.activeMode;

  const profRes = await query<{ id: string; user_id: string }>(
    'SELECT id, user_id FROM photographer_profiles WHERE id = $1::uuid LIMIT 1',
    [params.photographerId]
  );
  const profile = profRes.rows[0];
  if (!profile) {
    throw new Error('Photographer profile not found.');
  }

  await ensurePhotographerWallet(profile.id, profile.user_id, mode);
  const cleanReason =
    params.locked && params.reason && params.reason.trim().length > 0
      ? params.reason.trim().slice(0, 240)
      : params.locked
        ? 'Withdrawals temporarily locked by ICX Studios Administration.'
        : null;

  const updRes = await query(
    `UPDATE photographer_wallets
     SET withdrawals_locked = $1,
         withdrawal_lock_reason = $2,
         updated_at = NOW()
     WHERE photographer_id = $3::uuid AND mode = $4
     RETURNING id, photographer_id, mode, withdrawals_locked, withdrawal_lock_reason, updated_at`,
    [params.locked, cleanReason, profile.id, mode]
  );

  await recordAuditEvent({
    actorId: params.actorId,
    action: params.locked ? 'ADMIN_LOCKED_PHOTOGRAPHER_PAYOUTS' : 'ADMIN_UNLOCKED_PHOTOGRAPHER_PAYOUTS',
    targetEntity: 'photographer_wallets',
    targetId: updRes.rows[0]?.id,
    details: { mode, photographerId: profile.id, locked: params.locked, reason: cleanReason },
  });

  return updRes.rows[0]!;
}

export async function setPhotographerWithdrawalPin(params: {
  photographerId: string;
  userId: string;
  pin: string;
  currentPin?: string;
}): Promise<{ hasWithdrawalPin: boolean }> {
  if (!/^\d{4,6}$/.test(params.pin)) {
    throw new Error('Withdrawal PIN must be 4 to 6 digits.');
  }

  const cfg = await getRawNombaConfig();
  const mode = cfg.activeMode;
  await ensurePhotographerWallet(params.photographerId, params.userId, mode);

  const curRes = await query<{ id: string; withdrawal_pin_hash: string | null }>(
    `SELECT id, withdrawal_pin_hash FROM photographer_wallets
     WHERE photographer_id = $1::uuid AND mode = $2 LIMIT 1`,
    [params.photographerId, mode]
  );
  const existing = curRes.rows[0]!;
  if (existing.withdrawal_pin_hash) {
    if (!params.currentPin || !verifyWithdrawalPin(params.currentPin, existing.withdrawal_pin_hash)) {
      throw new Error('Current Withdrawal PIN is incorrect.');
    }
  }

  const nextHash = hashWithdrawalPin(params.pin);
  await query(
    `UPDATE photographer_wallets
     SET withdrawal_pin_hash = $1, updated_at = NOW()
     WHERE photographer_id = $2::uuid`,
    [nextHash, params.photographerId]
  );

  await recordAuditEvent({
    actorId: params.userId,
    action: 'PHOTOGRAPHER_WITHDRAWAL_PIN_UPDATED',
    targetEntity: 'photographer_wallets',
    targetId: existing.id,
    details: { photographerId: params.photographerId },
  });

  return { hasWithdrawalPin: true };
}

export async function initiatePhotographerPayout(params: {
  photographerId: string;
  userId: string;
  amountKobo: bigint;
  narration?: string;
  withdrawalPin?: string;
}): Promise<Record<string, any>> {
  if (params.amountKobo < 100_00n) {
    throw new Error('Minimum withdrawal amount is ₦100.00.');
  }

  const cfg = await getRawNombaConfig();
  const mode = cfg.activeMode;
  const reference = `ICX-WDR-${mode.toUpperCase()}-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

  // Step 1: Atomically lock wallet, verify lock/PIN/balance, debit balance, and insert pending tx
  const prepared = await withTransaction(async (client) => {
    await ensurePhotographerWallet(params.photographerId, params.userId, mode, client);

    const walletRes = await client.query<{
      id: string;
      available_balance_kobo: string;
      payout_bank_code: string | null;
      payout_bank_name: string | null;
      payout_account_number: string | null;
      payout_account_name: string | null;
      withdrawals_locked: boolean;
      withdrawal_lock_reason: string | null;
      withdrawal_pin_hash: string | null;
    }>(
      `SELECT id, available_balance_kobo, payout_bank_code, payout_bank_name,
              payout_account_number, payout_account_name,
              withdrawals_locked, withdrawal_lock_reason, withdrawal_pin_hash
       FROM photographer_wallets
       WHERE photographer_id = $1::uuid AND mode = $2
       FOR UPDATE`,
      [params.photographerId, mode]
    );

    const wallet = walletRes.rows[0]!;
    if (wallet.withdrawals_locked) {
      throw new Error(
        wallet.withdrawal_lock_reason ||
          'Withdrawals are currently locked by ICX Studios Administration. Please contact support@icxora.com.'
      );
    }

    if (wallet.withdrawal_pin_hash) {
      if (!params.withdrawalPin || !verifyWithdrawalPin(params.withdrawalPin, wallet.withdrawal_pin_hash)) {
        throw new Error('Invalid or missing Withdrawal PIN. Please enter your 4–6 digit security PIN.');
      }
    }

    if (!wallet.payout_bank_code || !wallet.payout_account_number || !wallet.payout_account_name) {
      throw new Error('Please save and verify your payout bank account before withdrawing.');
    }

    const available = BigInt(wallet.available_balance_kobo);
    if (available < params.amountKobo) {
      throw new Error('Insufficient available wallet balance for this withdrawal.');
    }

    await client.query(
      `UPDATE photographer_wallets
       SET available_balance_kobo = available_balance_kobo - $1::bigint,
           pending_balance_kobo = pending_balance_kobo + $1::bigint,
           updated_at = NOW()
       WHERE id = $2::uuid`,
      [params.amountKobo.toString(), wallet.id]
    );

    const txRes = await client.query(
      `INSERT INTO nomba_transactions (
         mode, photographer_id, user_id, direction, category, status,
         currency, amount_kobo, fee_kobo, net_amount_kobo, reference,
         narration, recipient_name, recipient_account_number,
         recipient_bank_code, recipient_bank_name
       )
       VALUES (
         $1, $2::uuid, $3::uuid, 'debit', 'withdrawal', 'pending',
         'NGN', $4::bigint, 0, $4::bigint, $5,
         $6, $7, $8, $9, $10
       )
       RETURNING *`,
      [
        mode,
        params.photographerId,
        params.userId,
        params.amountKobo.toString(),
        reference,
        params.narration || 'ICX Studios Photographer Payout',
        wallet.payout_account_name,
        wallet.payout_account_number,
        wallet.payout_bank_code,
        wallet.payout_bank_name || '',
      ]
    );

    return { wallet, tx: txRes.rows[0] };
  });

  // Step 2: Call Nomba Bank Transfer API outside the DB lock
  try {
    const { accessToken, accountId, baseUrl } = await getNombaAccessToken(mode);
    const amountNaira = Number(params.amountKobo) / 100;

    const response = await fetch(`${baseUrl}/v2/transfers/bank`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        accountId,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountNaira,
        accountNumber: prepared.wallet.payout_account_number,
        accountName: prepared.wallet.payout_account_name,
        bankCode: prepared.wallet.payout_bank_code,
        merchantTxRef: reference,
        narration: params.narration || 'ICX Studios Photographer Payout',
      }),
    });

    const payload = (await response.json().catch(() => ({}))) as Record<string, any>;
    if (!response.ok) {
      throw new Error(payload?.description || payload?.message || `Nomba transfer failed (HTTP ${response.status})`);
    }

    const providerRef = String(payload?.data?.id || payload?.data?.reference || reference);
    const providerStatus = String(payload?.data?.status || 'pending').toLowerCase();
    const isImmediateSuccess = ['success', 'successful', 'completed'].includes(providerStatus);

    const updatedTx = await withTransaction(async (client) => {
      if (isImmediateSuccess) {
        await client.query(
          `UPDATE photographer_wallets
           SET pending_balance_kobo = GREATEST(0, pending_balance_kobo - $1::bigint),
               total_withdrawn_kobo = total_withdrawn_kobo + $1::bigint,
               updated_at = NOW()
           WHERE id = $2::uuid`,
          [params.amountKobo.toString(), prepared.wallet.id]
        );
      }

      const txUpd = await client.query(
        `UPDATE nomba_transactions
         SET status = $1,
             provider_reference = $2,
             raw_payload = $3::jsonb,
             settled_at = CASE WHEN $1 = 'success' THEN NOW() ELSE settled_at END
         WHERE id = $4::uuid
         RETURNING *`,
        [isImmediateSuccess ? 'success' : 'pending', providerRef, JSON.stringify(payload), prepared.tx.id]
      );

      await recordAuditEvent(
        {
          actorId: params.userId,
          action: 'PHOTOGRAPHER_PAYOUT_INITIATED',
          targetEntity: 'nomba_transactions',
          targetId: prepared.tx.id,
          details: { mode, reference, providerRef, amountKobo: params.amountKobo.toString() },
        },
        client
      );

      return txUpd.rows[0];
    });

    return updatedTx;
  } catch (err) {
    // Immediate API error: atomically refund the photographer's wallet so funds are never lost
    const errMessage = err instanceof Error ? err.message : 'Nomba payout failed.';
    await withTransaction(async (client) => {
      await client.query(
        `UPDATE photographer_wallets
         SET available_balance_kobo = available_balance_kobo + $1::bigint,
             pending_balance_kobo = GREATEST(0, pending_balance_kobo - $1::bigint),
             updated_at = NOW()
         WHERE id = $2::uuid`,
        [params.amountKobo.toString(), prepared.wallet.id]
      );

      await client.query(
        `UPDATE nomba_transactions
         SET status = 'failed',
             raw_payload = $1::jsonb
         WHERE id = $2::uuid`,
        [JSON.stringify({ error: errMessage }), prepared.tx.id]
      );
    });
    throw new Error(errMessage);
  }
}

// ============================================================================
// 6. NOMBA WEBHOOK SIGNATURE VERIFICATION & IDEMPOTENT LEDGER PROCESSING
// ============================================================================
function safeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a.trim().toLowerCase(), 'utf8');
  const bufB = Buffer.from(b.trim().toLowerCase(), 'utf8');
  if (bufA.length !== bufB.length || bufA.length === 0) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function verifyNombaWebhookSignature(
  rawBody: Buffer | undefined,
  headers: Record<string, string | string[] | undefined>
): Promise<{ verified: boolean; matchedMode: NombaMode | null }> {
  const cfg = await getRawNombaConfig();
  const signatureHeader = String(
    headers['nomba-sig-value'] ||
      headers['x-nomba-signature'] ||
      headers['nomba-signature'] ||
      headers['x-webhook-signature'] ||
      ''
  ).trim();

  if (!rawBody || !signatureHeader) {
    return { verified: false, matchedMode: null };
  }

  const otherMode: NombaMode = cfg.activeMode === 'live' ? 'test' : 'live';
  const candidates: Array<{ mode: NombaMode; secret: string }> = [
    {
      mode: cfg.activeMode,
      secret: cfg.activeMode === 'live' ? cfg.live.webhookSecret : cfg.test.webhookSecret,
    },
    {
      mode: otherMode,
      secret: otherMode === 'live' ? cfg.live.webhookSecret : cfg.test.webhookSecret,
    },
  ].filter((c) => c.secret.length > 0);

  for (const candidate of candidates) {
    const sha256Hex = crypto.createHmac('sha256', candidate.secret).update(rawBody).digest('hex');
    const sha512Hex = crypto.createHmac('sha512', candidate.secret).update(rawBody).digest('hex');
    const sha256B64 = crypto.createHmac('sha256', candidate.secret).update(rawBody).digest('base64');

    if (
      safeEqualHex(sha256Hex, signatureHeader) ||
      safeEqualHex(sha512Hex, signatureHeader) ||
      safeEqualHex(sha256B64, signatureHeader)
    ) {
      return { verified: true, matchedMode: candidate.mode };
    }
  }

  return { verified: false, matchedMode: null };
}

export async function processNombaWebhookEvent(params: {
  payload: Record<string, any>;
  mode: NombaMode;
  verifiedSignature: boolean;
}): Promise<{ processed: boolean; status: string; reference?: string }> {
  const { payload, mode, verifiedSignature } = params;
  const eventType = String(payload?.event_type || payload?.event || payload?.type || 'unknown').toLowerCase();
  const data = payload?.data || payload;
  const txObj = data?.transaction || data;

  const providerRef = String(
    txObj?.transactionId ||
      txObj?.reference ||
      txObj?.merchantTxRef ||
      data?.requestId ||
      payload?.requestId ||
      ''
  ).trim();

  if (!providerRef) {
    return { processed: false, status: 'ignored_missing_reference' };
  }

  // Case A: Transfer / Payout status update
  if (eventType.includes('transfer') || eventType.includes('payout')) {
    const merchantRef = String(txObj?.merchantTxRef || txObj?.reference || providerRef);
    const isSuccess = eventType.includes('success') || String(txObj?.status || '').toLowerCase() === 'success';
    const isFailed = eventType.includes('fail') || eventType.includes('revers') || String(txObj?.status || '').toLowerCase() === 'failed';

    return withTransaction(async (client) => {
      const existingRes = await client.query<{
        id: string;
        status: string;
        photographer_id: string | null;
        amount_kobo: string;
        mode: NombaMode;
      }>(
        `SELECT id, status, photographer_id, amount_kobo, mode
         FROM nomba_transactions
         WHERE reference = $1 OR provider_reference = $2
         FOR UPDATE`,
        [merchantRef, providerRef]
      );

      const existing = existingRes.rows[0];
      if (!existing) {
        return { processed: false, status: 'transfer_not_found', reference: merchantRef };
      }
      if (existing.status === 'success' || existing.status === 'failed') {
        return { processed: true, status: 'idempotent_already_settled', reference: merchantRef };
      }

      if (isSuccess) {
        if (existing.photographer_id) {
          await client.query(
            `UPDATE photographer_wallets
             SET pending_balance_kobo = GREATEST(0, pending_balance_kobo - $1::bigint),
                 total_withdrawn_kobo = total_withdrawn_kobo + $1::bigint,
                 updated_at = NOW()
             WHERE photographer_id = $2::uuid AND mode = $3`,
            [existing.amount_kobo, existing.photographer_id, existing.mode]
          );
        }
        await client.query(
          `UPDATE nomba_transactions
           SET status = 'success',
               provider_reference = COALESCE(provider_reference, $1),
               provider_event_type = $2,
               verified_signature = $3,
               raw_payload = $4::jsonb,
               settled_at = NOW()
           WHERE id = $5::uuid`,
          [providerRef, eventType, verifiedSignature, JSON.stringify(payload), existing.id]
        );
        return { processed: true, status: 'payout_settled', reference: merchantRef };
      }

      if (isFailed) {
        if (existing.photographer_id) {
          await client.query(
            `UPDATE photographer_wallets
             SET available_balance_kobo = available_balance_kobo + $1::bigint,
                 pending_balance_kobo = GREATEST(0, pending_balance_kobo - $1::bigint),
                 updated_at = NOW()
             WHERE photographer_id = $2::uuid AND mode = $3`,
            [existing.amount_kobo, existing.photographer_id, existing.mode]
          );
        }
        await client.query(
          `UPDATE nomba_transactions
           SET status = 'failed',
               provider_reference = COALESCE(provider_reference, $1),
               provider_event_type = $2,
               verified_signature = $3,
               raw_payload = $4::jsonb
           WHERE id = $5::uuid`,
          [providerRef, eventType, verifiedSignature, JSON.stringify(payload), existing.id]
        );
        return { processed: true, status: 'payout_failed_refunded', reference: merchantRef };
      }

      return { processed: false, status: 'ignored_transfer_state', reference: merchantRef };
    });
  }

  // Case B: DVA Inflow / Payment Success Credit
  const destAccountNumber = String(
    txObj?.aliasAccountNumber ||
      txObj?.accountNumber ||
      data?.account?.accountNumber ||
      data?.virtualAccount?.accountNumber ||
      ''
  ).trim();
  const destAccountRef = String(
    txObj?.aliasAccountReference ||
      txObj?.accountRef ||
      data?.account?.accountRef ||
      ''
  ).trim();

  const rawAmount = Number(txObj?.transactionAmount ?? txObj?.amount ?? data?.amount ?? 0);
  const rawFee = Number(txObj?.fee ?? data?.fee ?? 0);
  if (!Number.isFinite(rawAmount) || rawAmount <= 0) {
    return { processed: false, status: 'ignored_zero_amount', reference: providerRef };
  }

  const amountKobo = BigInt(Math.round(rawAmount * 100));
  const feeKobo = BigInt(Math.max(0, Math.round(rawFee * 100)));
  const netAmountKobo = amountKobo > feeKobo ? amountKobo - feeKobo : amountKobo;

  return withTransaction(async (client) => {
    // Idempotency check
    const dupRes = await client.query(
      'SELECT id FROM nomba_transactions WHERE provider_reference = $1 OR reference = $1 LIMIT 1',
      [providerRef]
    );
    if (dupRes.rowCount && dupRes.rowCount > 0) {
      return { processed: true, status: 'idempotent_duplicate', reference: providerRef };
    }

    // Match the photographer DVA by account number or account_ref
    const dvaRes = await client.query<{
      id: string;
      photographer_id: string;
      user_id: string;
      mode: NombaMode;
    }>(
      `SELECT id, photographer_id, user_id, mode
       FROM photographer_virtual_accounts
       WHERE (account_number = $1 OR account_ref = $2)
       ORDER BY CASE WHEN mode = $3 THEN 0 ELSE 1 END
       LIMIT 1`,
      [destAccountNumber || '__none__', destAccountRef || '__none__', mode]
    );

    const dva = dvaRes.rows[0] || null;
    const effectiveMode: NombaMode = dva ? dva.mode : mode;

    if (dva) {
      await ensurePhotographerWallet(dva.photographer_id, dva.user_id, effectiveMode, client);
      await client.query(
        `UPDATE photographer_wallets
         SET available_balance_kobo = available_balance_kobo + $1::bigint,
             total_credited_kobo = total_credited_kobo + $1::bigint,
             updated_at = NOW()
         WHERE photographer_id = $2::uuid AND mode = $3`,
        [netAmountKobo.toString(), dva.photographer_id, effectiveMode]
      );

      // Automatically confirm matching awaiting_payment booking when DVA transfer covers the fee
      const matchingBookingRes = await client.query<{ id: string }>(
        `SELECT id FROM bookings
         WHERE photographer_id = $1::uuid
           AND status IN ('accepted', 'awaiting_payment')
           AND price <= $2::bigint
         ORDER BY created_at DESC
         LIMIT 1
         FOR UPDATE`,
        [dva.photographer_id, amountKobo.toString()]
      );
      if (matchingBookingRes.rows[0]) {
        await client.query(
          `UPDATE bookings
           SET status = 'confirmed'
           WHERE id = $1::uuid`,
          [matchingBookingRes.rows[0].id]
        );
      }
    }

    const txInsert = await client.query(
      `INSERT INTO nomba_transactions (
         mode, photographer_id, user_id, virtual_account_id,
         direction, category, status, currency,
         amount_kobo, fee_kobo, net_amount_kobo,
         reference, provider_reference, provider_event_type,
         narration, sender_name, sender_account_number, sender_bank_name,
         recipient_account_number, verified_signature, raw_payload, settled_at
       )
       VALUES (
         $1, $2::uuid, $3::uuid, $4::uuid,
         'credit', 'dva_inflow', 'success', 'NGN',
         $5::bigint, $6::bigint, $7::bigint,
         $8, $9, $10,
         $11, $12, $13, $14,
         $15, $16, $17::jsonb, NOW()
       )
       RETURNING id`,
      [
        effectiveMode,
        dva?.photographer_id ?? null,
        dva?.user_id ?? null,
        dva?.id ?? null,
        amountKobo.toString(),
        feeKobo.toString(),
        netAmountKobo.toString(),
        `ICX-DVA-${providerRef}`,
        providerRef,
        eventType,
        String(txObj?.narration || txObj?.description || 'Nomba DVA Bank Transfer Inflow'),
        txObj?.senderName || txObj?.originatorName || null,
        txObj?.senderAccountNumber || txObj?.originatorAccountNumber || null,
        txObj?.senderBankName || txObj?.originatorBankName || null,
        destAccountNumber || null,
        verifiedSignature,
        JSON.stringify(payload),
      ]
    );

    await recordAuditEvent(
      {
        actorId: null,
        action: 'NOMBA_DVA_INFLOW_CREDITED',
        targetEntity: 'nomba_transactions',
        targetId: txInsert.rows[0].id,
        details: {
          mode: effectiveMode,
          providerRef,
          amountKobo: amountKobo.toString(),
          netAmountKobo: netAmountKobo.toString(),
          photographerId: dva?.photographer_id ?? null,
        },
      },
      client
    );

    return { processed: true, status: dva ? 'credited_photographer_wallet' : 'recorded_unmatched_inflow', reference: providerRef };
  });
}

// ============================================================================
// 7. SANDBOX TEST INFLOW SIMULATOR (Strictly blocked in LIVE mode)
// ============================================================================
export async function simulateTestDvaInflow(params: {
  actorId: string;
  virtualAccountId: string;
  amountKobo: bigint;
  senderName?: string;
}): Promise<{ processed: boolean; status: string; reference?: string }> {
  const cfg = await getRawNombaConfig();
  if (cfg.activeMode !== 'test') {
    throw new Error('Test inflow simulation is strictly disabled while Live Mode is active.');
  }

  const dvaRes = await query<{
    id: string;
    account_number: string;
    account_ref: string;
    mode: NombaMode;
  }>(
    `SELECT id, account_number, account_ref, mode
     FROM photographer_virtual_accounts
     WHERE id = $1::uuid AND mode = 'test'
     LIMIT 1`,
    [params.virtualAccountId]
  );

  const dva = dvaRes.rows[0];
  if (!dva) {
    throw new Error('Test-mode virtual account not found.');
  }

  const simRef = `SIM-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  return processNombaWebhookEvent({
    mode: 'test',
    verifiedSignature: true,
    payload: {
      event_type: 'payment_success',
      simulated_by_admin: params.actorId,
      data: {
        transaction: {
          transactionId: simRef,
          aliasAccountNumber: dva.account_number,
          aliasAccountReference: dva.account_ref,
          transactionAmount: Number(params.amountKobo) / 100,
          fee: 0,
          senderName: params.senderName || 'Nomba Sandbox Test Sender',
          senderBankName: 'Nomba Sandbox Bank',
          senderAccountNumber: '0000000000',
          narration: 'Simulated Nomba Sandbox DVA Inflow',
        },
      },
    },
  });
}
