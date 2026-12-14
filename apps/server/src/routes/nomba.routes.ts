import { Router, type Request, type Response } from 'express';
import { query, recordAuditEvent } from '@icx/database';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { rateLimiter } from '../middleware/rateLimiter.js';
import {
  ensurePhotographerWallet,
  getMaskedNombaConfig,
  getRawNombaConfig,
  initiatePhotographerPayout,
  listNombaBanks,
  lookupNombaBankAccount,
  processNombaWebhookEvent,
  provisionPhotographerVirtualAccount,
  setPhotographerWithdrawalLock,
  setPhotographerWithdrawalPin,
  simulateTestDvaInflow,
  testNombaConnection,
  updateNombaGatewayConfig,
  verifyNombaWebhookSignature,
  type NombaMode,
} from '../engines/nomba.engine.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const nombaRouter = Router();

// ============================================================================
// 1. PUBLIC WEBHOOK: POST /api/v1/nomba/webhook
// Verifies HMAC signature on raw request body before crediting any wallet.
// ============================================================================
nombaRouter.post(
  '/webhook',
  async (req: Request & { rawBody?: Buffer }, res: Response): Promise<void> => {
    try {
      const { verified, matchedMode } = await verifyNombaWebhookSignature(
        req.rawBody,
        req.headers
      );

      if (!verified || !matchedMode) {
        res.status(401).json({
          error: 'INVALID_NOMBA_WEBHOOK_SIGNATURE',
          message: 'Webhook HMAC signature verification failed.',
        });
        return;
      }

      const result = await processNombaWebhookEvent({
        payload: (req.body || {}) as Record<string, any>,
        mode: matchedMode,
        verifiedSignature: true,
      });

      res.status(200).json({ received: true, mode: matchedMode, ...result });
    } catch (error) {
      console.error('[ICX-NOMBA] Webhook processing error:', error);
      res.status(400).json({
        error: 'NOMBA_WEBHOOK_ERROR',
        message: error instanceof Error ? error.message : 'Unable to process Nomba webhook.',
      });
    }
  }
);

// ============================================================================
// 2. SHARED AUTHENTICATED BANK DIRECTORY & ACCOUNT LOOKUP
// ============================================================================
nombaRouter.get(
  '/banks',
  requireAuth,
  async (_req: Request, res: Response): Promise<void> => {
    try {
      const banks = await listNombaBanks();
      res.status(200).json({ banks });
    } catch (error) {
      res.status(400).json({
        error: 'NOMBA_BANKS_FETCH_FAILED',
        message: error instanceof Error ? error.message : 'Unable to load bank list from Nomba.',
      });
    }
  }
);

nombaRouter.post(
  '/banks/lookup',
  requireAuth,
  rateLimiter({ scope: 'nomba_bank_lookup', windowSeconds: 60, maxRequests: 25 }),
  async (req: Request, res: Response): Promise<void> => {
    const accountNumber = String(req.body?.account_number || '').trim();
    const bankCode = String(req.body?.bank_code || '').trim();

    if (!/^\d{10}$/.test(accountNumber) || !bankCode) {
      res.status(400).json({
        error: 'INVALID_BANK_ACCOUNT',
        message: 'Provide a valid 10-digit Nigerian bank account number and bank code.',
      });
      return;
    }

    try {
      const result = await lookupNombaBankAccount({ accountNumber, bankCode });
      res.status(200).json(result);
    } catch (error) {
      res.status(400).json({
        error: 'BANK_LOOKUP_FAILED',
        message: error instanceof Error ? error.message : 'Unable to verify account name.',
      });
    }
  }
);

// ============================================================================
// 2B. CUSTOMER BOOKING NOMBA DVA PAYMENT DETAILS (Zero WebView / Native In-App)
// ============================================================================
nombaRouter.get(
  '/bookings/:bookingId/payment-account',
  requireAuth,
  async (req: Request, res: Response): Promise<void> => {
    const bookingId = String(req.params.bookingId || '');
    if (!UUID_REGEX.test(bookingId)) {
      res.status(400).json({ error: 'INVALID_BOOKING_ID', message: 'Invalid booking ID.' });
      return;
    }

    try {
      const userId = req.user!.sub;
      const isAdmin = req.user!.role === 'admin';
      const cfg = await getRawNombaConfig();
      const mode = cfg.activeMode;

      const bookingRes = await query<{
        id: string;
        customer_id: string;
        photographer_id: string;
        service_title: string;
        price: string;
        status: string;
        photographer_name: string;
      }>(
        `SELECT b.id, b.customer_id, b.photographer_id, b.service_title, b.price, b.status,
                pu.full_name AS photographer_name
         FROM bookings b
         JOIN photographer_profiles pp ON pp.id = b.photographer_id
         JOIN users pu ON pu.id = pp.user_id
         WHERE b.id = $1::uuid
         LIMIT 1`,
        [bookingId]
      );

      const booking = bookingRes.rows[0];
      if (!booking || (!isAdmin && booking.customer_id !== userId)) {
        res.status(404).json({ error: 'BOOKING_NOT_FOUND', message: 'Booking not found.' });
        return;
      }

      if (!['accepted', 'awaiting_payment'].includes(booking.status)) {
        res.status(400).json({
          error: 'BOOKING_NOT_AWAITING_PAYMENT',
          message: `This booking is currently "${booking.status.replace(/_/g, ' ')}" and does not require payment.`,
        });
        return;
      }

      let dvaRes = await query<{
        id: string;
        account_number: string;
        account_name: string;
        bank_name: string;
        account_ref: string;
      }>(
        `SELECT id, account_number, account_name, bank_name, account_ref
         FROM photographer_virtual_accounts
         WHERE photographer_id = $1::uuid AND mode = $2 AND status = 'active'
         LIMIT 1`,
        [booking.photographer_id, mode]
      );

      let dva = dvaRes.rows[0];
      if (!dva) {
        const provisioned = await provisionPhotographerVirtualAccount({
          photographerId: booking.photographer_id,
          actorId: userId,
          modeOverride: mode,
        });
        dva = {
          id: provisioned.virtualAccount.id,
          account_number: provisioned.virtualAccount.account_number,
          account_name: provisioned.virtualAccount.account_name,
          bank_name: provisioned.virtualAccount.bank_name,
          account_ref: provisioned.virtualAccount.account_ref,
        };
      }

      const cleanAccountName = String(dva.account_name || '').replace(
        /^ICX\s*\/\s*ICX\s*\/\s*/i,
        'ICX/'
      );

      res.status(200).json({
        mode,
        bookingId: booking.id,
        bookingStatus: booking.status,
        amountKobo: booking.price,
        serviceTitle: booking.service_title,
        photographerName: booking.photographer_name,
        accountNumber: dva.account_number,
        bankName: dva.bank_name,
        accountName: cleanAccountName,
        reference: `ICX-BKG-${booking.id.slice(0, 8).toUpperCase()}`,
      });
    } catch (error) {
      res.status(400).json({
        error: 'NOMBA_BOOKING_PAYMENT_UNAVAILABLE',
        message:
          error instanceof Error
            ? error.message
            : 'Unable to load Nomba transfer account for this booking.',
      });
    }
  }
);

// ============================================================================
// 3. PHOTOGRAPHER DVA & WALLET ENDPOINTS
// ============================================================================
nombaRouter.get(
  '/photographer/account',
  requireAuth,
  requireRole('photographer'),
  async (req: Request, res: Response): Promise<void> => {
    try {
      const userId = req.user!.sub;
      const cfg = await getRawNombaConfig();
      const mode = cfg.activeMode;

      const profileRes = await query<{
        id: string;
        approval_status: string;
      }>(
        'SELECT id, approval_status FROM photographer_profiles WHERE user_id = $1::uuid LIMIT 1',
        [userId]
      );
      const profile = profileRes.rows[0];
      if (!profile) {
        res.status(404).json({ error: 'PHOTOGRAPHER_PROFILE_NOT_FOUND' });
        return;
      }

      const wallet = await ensurePhotographerWallet(profile.id, userId, mode);
      const [dvaRes, txRes] = await Promise.all([
        query(
          `SELECT id, mode, provider, account_ref, account_number, account_name,
                  bank_name, bank_code, currency, status, bvn_last4, nin_last4, created_at
           FROM photographer_virtual_accounts
           WHERE photographer_id = $1::uuid AND mode = $2
           LIMIT 1`,
          [profile.id, mode]
        ),
        query(
          `SELECT id, mode, direction, category, status, currency,
                  amount_kobo, fee_kobo, net_amount_kobo, reference,
                  provider_reference, narration, sender_name, sender_bank_name,
                  recipient_name, recipient_account_number, recipient_bank_name,
                  settled_at, created_at
           FROM nomba_transactions
           WHERE photographer_id = $1::uuid AND mode = $2
           ORDER BY created_at DESC
           LIMIT 50`,
          [profile.id, mode]
        ),
      ]);

      const activeCreds = mode === 'live' ? cfg.live : cfg.test;
      const { withdrawal_pin_hash, ...safeWallet } = wallet as Record<string, any>;
      res.status(200).json({
        mode,
        gatewayConfigured: Boolean(
          activeCreds.clientId && activeCreds.clientSecret && activeCreds.accountId
        ),
        approvalStatus: profile.approval_status,
        virtualAccount: dvaRes.rows[0] || null,
        wallet: {
          ...safeWallet,
          has_withdrawal_pin: Boolean(withdrawal_pin_hash),
        },
        transactions: txRes.rows,
      });
    } catch (error) {
      console.error('[ICX-NOMBA] Photographer account fetch error:', error);
      res.status(500).json({
        error: 'PHOTOGRAPHER_ACCOUNT_FETCH_FAILED',
        message: error instanceof Error ? error.message : 'Unable to load photographer account.',
      });
    }
  }
);

nombaRouter.post(
  '/photographer/account/provision',
  requireAuth,
  requireRole('photographer'),
  rateLimiter({ scope: 'nomba_dva_provision', windowSeconds: 60, maxRequests: 6 }),
  async (req: Request, res: Response): Promise<void> => {
    try {
      const userId = req.user!.sub;
      const bvn = typeof req.body?.bvn === 'string' ? req.body.bvn.trim() : undefined;
      const nin = typeof req.body?.nin === 'string' ? req.body.nin.trim() : undefined;

      if (bvn && !/^\d{11}$/.test(bvn)) {
        res.status(400).json({ error: 'INVALID_BVN', message: 'BVN must be exactly 11 digits.' });
        return;
      }
      if (nin && !/^\d{11}$/.test(nin)) {
        res.status(400).json({ error: 'INVALID_NIN', message: 'NIN must be exactly 11 digits.' });
        return;
      }

      const profileRes = await query<{ id: string; approval_status: string }>(
        'SELECT id, approval_status FROM photographer_profiles WHERE user_id = $1::uuid LIMIT 1',
        [userId]
      );
      const profile = profileRes.rows[0];
      if (!profile) {
        res.status(404).json({ error: 'PHOTOGRAPHER_PROFILE_NOT_FOUND' });
        return;
      }
      if (profile.approval_status !== 'approved') {
        res.status(403).json({
          error: 'PHOTOGRAPHER_NOT_APPROVED',
          message: 'Your photographer account must be approved by ICX Studios before creating a Nomba DVA.',
        });
        return;
      }

      const result = await provisionPhotographerVirtualAccount({
        photographerId: profile.id,
        actorId: userId,
        bvn,
        nin,
      });

      res.status(result.alreadyExisted ? 200 : 201).json(result);
    } catch (error) {
      res.status(400).json({
        error: 'DVA_PROVISION_FAILED',
        message: error instanceof Error ? error.message : 'Unable to provision Nomba virtual account.',
      });
    }
  }
);

nombaRouter.put(
  '/photographer/payout-bank',
  requireAuth,
  requireRole('photographer'),
  async (req: Request, res: Response): Promise<void> => {
    try {
      const userId = req.user!.sub;
      const bankCode = String(req.body?.bank_code || '').trim();
      const bankName = String(req.body?.bank_name || '').trim();
      const accountNumber = String(req.body?.account_number || '').trim();
      const accountNameInput = String(req.body?.account_name || '').trim();

      if (!bankCode || !/^\d{10}$/.test(accountNumber)) {
        res.status(400).json({
          error: 'INVALID_PAYOUT_BANK',
          message: 'Provide a valid bank and 10-digit account number.',
        });
        return;
      }

      const cfg = await getRawNombaConfig();
      const mode = cfg.activeMode;

      const profileRes = await query<{ id: string }>(
        'SELECT id FROM photographer_profiles WHERE user_id = $1::uuid LIMIT 1',
        [userId]
      );
      const profile = profileRes.rows[0];
      if (!profile) {
        res.status(404).json({ error: 'PHOTOGRAPHER_PROFILE_NOT_FOUND' });
        return;
      }

      // Resolve account name via Nomba if not supplied
      let resolvedName = accountNameInput;
      if (!resolvedName) {
        const looked = await lookupNombaBankAccount({ accountNumber, bankCode });
        resolvedName = looked.accountName;
      }

      await ensurePhotographerWallet(profile.id, userId, mode);
      const updRes = await query(
        `UPDATE photographer_wallets
         SET payout_bank_code = $1,
             payout_bank_name = $2,
             payout_account_number = $3,
             payout_account_name = $4,
             updated_at = NOW()
         WHERE photographer_id = $5::uuid AND mode = $6
         RETURNING *`,
        [bankCode, bankName || bankCode, accountNumber, resolvedName, profile.id, mode]
      );

      await recordAuditEvent({
        actorId: userId,
        action: 'PHOTOGRAPHER_PAYOUT_BANK_UPDATED',
        targetEntity: 'photographer_wallets',
        targetId: updRes.rows[0]?.id,
        details: { mode, bankCode, bankName, accountNumberLast4: accountNumber.slice(-4) },
      });

      res.status(200).json({ wallet: updRes.rows[0] });
    } catch (error) {
      res.status(400).json({
        error: 'PAYOUT_BANK_UPDATE_FAILED',
        message: error instanceof Error ? error.message : 'Unable to save payout bank account.',
      });
    }
  }
);

nombaRouter.put(
  '/photographer/withdrawal-pin',
  requireAuth,
  requireRole('photographer'),
  rateLimiter({ scope: 'nomba_pin_update', windowSeconds: 60, maxRequests: 10 }),
  async (req: Request, res: Response): Promise<void> => {
    try {
      const userId = req.user!.sub;
      const pin = String(req.body?.pin || '').trim();
      const currentPin =
        typeof req.body?.current_pin === 'string' ? req.body.current_pin.trim() : undefined;

      const profileRes = await query<{ id: string }>(
        'SELECT id FROM photographer_profiles WHERE user_id = $1::uuid LIMIT 1',
        [userId]
      );
      const profile = profileRes.rows[0];
      if (!profile) {
        res.status(404).json({ error: 'PHOTOGRAPHER_PROFILE_NOT_FOUND' });
        return;
      }

      const result = await setPhotographerWithdrawalPin({
        photographerId: profile.id,
        userId,
        pin,
        currentPin,
      });
      res.status(200).json(result);
    } catch (error) {
      res.status(400).json({
        error: 'WITHDRAWAL_PIN_UPDATE_FAILED',
        message: error instanceof Error ? error.message : 'Unable to update withdrawal PIN.',
      });
    }
  }
);

nombaRouter.post(
  '/photographer/withdraw',
  requireAuth,
  requireRole('photographer'),
  rateLimiter({ scope: 'nomba_withdraw', windowSeconds: 60, maxRequests: 5 }),
  async (req: Request, res: Response): Promise<void> => {
    try {
      const userId = req.user!.sub;
      const amountNaira = Number(req.body?.amount_naira);
      const narration =
        typeof req.body?.narration === 'string' ? req.body.narration.trim().slice(0, 120) : undefined;
      const withdrawalPin =
        typeof req.body?.withdrawal_pin === 'string' ? req.body.withdrawal_pin.trim() : undefined;

      if (!Number.isFinite(amountNaira) || amountNaira < 100) {
        res.status(400).json({
          error: 'INVALID_WITHDRAWAL_AMOUNT',
          message: 'Minimum withdrawal is ₦100.',
        });
        return;
      }

      const profileRes = await query<{ id: string; approval_status: string }>(
        'SELECT id, approval_status FROM photographer_profiles WHERE user_id = $1::uuid LIMIT 1',
        [userId]
      );
      const profile = profileRes.rows[0];
      if (!profile || profile.approval_status !== 'approved') {
        res.status(403).json({
          error: 'PHOTOGRAPHER_NOT_APPROVED',
          message: 'Only approved photographers can withdraw funds.',
        });
        return;
      }

      const tx = await initiatePhotographerPayout({
        photographerId: profile.id,
        userId,
        amountKobo: BigInt(Math.round(amountNaira * 100)),
        narration,
        withdrawalPin,
      });

      res.status(200).json({ transaction: tx });
    } catch (error) {
      res.status(400).json({
        error: 'WITHDRAWAL_FAILED',
        message: error instanceof Error ? error.message : 'Withdrawal failed.',
      });
    }
  }
);

// ============================================================================
// 4. EXECUTIVE ADMIN ENDPOINTS (Keys, Mode Switch, All DVA Accounts & Transactions)
// ============================================================================
nombaRouter.get(
  '/admin/config',
  requireAuth,
  requireRole('admin'),
  async (_req: Request, res: Response): Promise<void> => {
    try {
      const config = await getMaskedNombaConfig();
      res.status(200).json({ config });
    } catch (error) {
      res.status(500).json({
        error: 'NOMBA_CONFIG_LOAD_FAILED',
        message: error instanceof Error ? error.message : 'Unable to load Nomba configuration.',
      });
    }
  }
);

nombaRouter.put(
  '/admin/config',
  requireAuth,
  requireRole('admin'),
  async (req: Request, res: Response): Promise<void> => {
    try {
      const body = (req.body || {}) as {
        activeMode?: NombaMode;
        test?: {
          clientId?: string;
          clientSecret?: string;
          accountId?: string;
          webhookSecret?: string;
        };
        live?: {
          clientId?: string;
          clientSecret?: string;
          accountId?: string;
          webhookSecret?: string;
        };
      };

      const config = await updateNombaGatewayConfig({
        actorId: req.user!.sub,
        activeMode: body.activeMode,
        test: body.test,
        live: body.live,
      });

      res.status(200).json({ config });
    } catch (error) {
      res.status(400).json({
        error: 'NOMBA_CONFIG_UPDATE_FAILED',
        message: error instanceof Error ? error.message : 'Unable to save Nomba configuration.',
      });
    }
  }
);

nombaRouter.post(
  '/admin/config/test',
  requireAuth,
  requireRole('admin'),
  async (req: Request, res: Response): Promise<void> => {
    const requestedMode: NombaMode = req.body?.mode === 'live' ? 'live' : 'test';
    const result = await testNombaConnection(requestedMode, req.user!.sub);
    res.status(result.ok ? 200 : 400).json(result);
  }
);

nombaRouter.get(
  '/admin/overview',
  requireAuth,
  requireRole('admin'),
  async (_req: Request, res: Response): Promise<void> => {
    try {
      const config = await getMaskedNombaConfig();
      const [dvaStats, walletStats, txStats] = await Promise.all([
        query(`
          SELECT
            COUNT(*) FILTER (WHERE mode = 'test')::int AS test_dva_count,
            COUNT(*) FILTER (WHERE mode = 'live')::int AS live_dva_count,
            COUNT(*)::int AS total_dva_count
          FROM photographer_virtual_accounts
        `),
        query(`
          SELECT
            COALESCE(SUM(available_balance_kobo) FILTER (WHERE mode = $1), 0)::text AS available_liabilities_kobo,
            COALESCE(SUM(pending_balance_kobo) FILTER (WHERE mode = $1), 0)::text AS pending_liabilities_kobo,
            COALESCE(SUM(total_credited_kobo) FILTER (WHERE mode = $1), 0)::text AS total_credited_kobo,
            COALESCE(SUM(total_withdrawn_kobo) FILTER (WHERE mode = $1), 0)::text AS total_withdrawn_kobo
          FROM photographer_wallets
        `, [config.activeMode]),
        query(`
          SELECT
            COUNT(*)::int AS total_transactions,
            COUNT(*) FILTER (WHERE status = 'success')::int AS success_count,
            COUNT(*) FILTER (WHERE status = 'pending')::int AS pending_count,
            COUNT(*) FILTER (WHERE status = 'failed')::int AS failed_count,
            COALESCE(SUM(amount_kobo) FILTER (WHERE direction = 'credit' AND status = 'success' AND mode = $1), 0)::text AS active_mode_inflows_kobo,
            COALESCE(SUM(amount_kobo) FILTER (WHERE direction = 'debit' AND status = 'success' AND mode = $1), 0)::text AS active_mode_payouts_kobo
          FROM nomba_transactions
        `, [config.activeMode]),
      ]);

      res.status(200).json({
        config,
        metrics: {
          dva: dvaStats.rows[0],
          wallets: walletStats.rows[0],
          transactions: txStats.rows[0],
        },
      });
    } catch (error) {
      res.status(500).json({
        error: 'NOMBA_OVERVIEW_FAILED',
        message: error instanceof Error ? error.message : 'Unable to load Nomba overview.',
      });
    }
  }
);

nombaRouter.get(
  '/admin/accounts',
  requireAuth,
  requireRole('admin'),
  async (req: Request, res: Response): Promise<void> => {
    try {
      const cfg = await getRawNombaConfig();
      const mode: NombaMode =
        req.query.mode === 'live'
          ? 'live'
          : req.query.mode === 'test'
            ? 'test'
            : cfg.activeMode;

      const rowsRes = await query(
        `SELECT
           pp.id AS photographer_id,
           pp.approval_status,
           pp.location,
           u.id AS user_id,
           u.full_name,
           u.email,
           u.phone,
           dva.id AS virtual_account_id,
           dva.account_number,
           dva.account_name,
           dva.bank_name,
           dva.account_ref,
           dva.status AS dva_status,
           dva.created_at AS dva_created_at,
           COALESCE(w.available_balance_kobo, 0)::text AS available_balance_kobo,
           COALESCE(w.pending_balance_kobo, 0)::text AS pending_balance_kobo,
           COALESCE(w.total_credited_kobo, 0)::text AS total_credited_kobo,
           COALESCE(w.total_withdrawn_kobo, 0)::text AS total_withdrawn_kobo,
           w.payout_bank_name,
           w.payout_account_number,
           w.payout_account_name,
           COALESCE(w.withdrawals_locked, false) AS withdrawals_locked,
           w.withdrawal_lock_reason,
           (w.withdrawal_pin_hash IS NOT NULL) AS has_withdrawal_pin
         FROM photographer_profiles pp
         JOIN users u ON u.id = pp.user_id
         LEFT JOIN photographer_virtual_accounts dva
           ON dva.photographer_id = pp.id AND dva.mode = $1
         LEFT JOIN photographer_wallets w
           ON w.photographer_id = pp.id AND w.mode = $1
         ORDER BY
           CASE WHEN dva.id IS NOT NULL THEN 0 ELSE 1 END,
           pp.created_at DESC`,
        [mode]
      );

      res.status(200).json({ mode, accounts: rowsRes.rows });
    } catch (error) {
      res.status(500).json({
        error: 'NOMBA_ACCOUNTS_FETCH_FAILED',
        message: error instanceof Error ? error.message : 'Unable to load photographer DVA accounts.',
      });
    }
  }
);

nombaRouter.patch(
  '/admin/accounts/:photographerId/lock',
  requireAuth,
  requireRole('admin'),
  async (req: Request, res: Response): Promise<void> => {
    const photographerId = String(req.params.photographerId || '');
    if (!UUID_REGEX.test(photographerId)) {
      res.status(400).json({ error: 'INVALID_PHOTOGRAPHER_ID', message: 'Invalid photographer UUID.' });
      return;
    }

    try {
      const locked = Boolean(req.body?.locked);
      const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;
      const wallet = await setPhotographerWithdrawalLock({
        photographerId,
        actorId: req.user!.sub,
        locked,
        reason,
      });
      res.status(200).json({ wallet });
    } catch (error) {
      res.status(400).json({
        error: 'WITHDRAWAL_LOCK_UPDATE_FAILED',
        message: error instanceof Error ? error.message : 'Unable to update withdrawal lock.',
      });
    }
  }
);

nombaRouter.post(
  '/admin/accounts/:photographerId/provision',
  requireAuth,
  requireRole('admin'),
  async (req: Request, res: Response): Promise<void> => {
    const photographerId = String(req.params.photographerId || '');
    if (!UUID_REGEX.test(photographerId)) {
      res.status(400).json({ error: 'INVALID_PHOTOGRAPHER_ID', message: 'Invalid photographer UUID.' });
      return;
    }

    try {
      const bvn = typeof req.body?.bvn === 'string' ? req.body.bvn.trim() : undefined;
      const nin = typeof req.body?.nin === 'string' ? req.body.nin.trim() : undefined;
      const modeOverride: NombaMode | undefined =
        req.body?.mode === 'live' ? 'live' : req.body?.mode === 'test' ? 'test' : undefined;

      const result = await provisionPhotographerVirtualAccount({
        photographerId,
        actorId: req.user!.sub,
        bvn,
        nin,
        modeOverride,
      });

      res.status(result.alreadyExisted ? 200 : 201).json(result);
    } catch (error) {
      res.status(400).json({
        error: 'ADMIN_DVA_PROVISION_FAILED',
        message: error instanceof Error ? error.message : 'Unable to provision DVA for photographer.',
      });
    }
  }
);

nombaRouter.get(
  '/admin/transactions',
  requireAuth,
  requireRole('admin'),
  async (req: Request, res: Response): Promise<void> => {
    try {
      const mode = String(req.query.mode || 'all');
      const status = String(req.query.status || 'all');
      const category = String(req.query.category || 'all');
      const search = String(req.query.search || '').trim();
      const format = String(req.query.format || 'json');

      const conditions: string[] = [];
      const values: unknown[] = [];

      if (mode === 'test' || mode === 'live') {
        values.push(mode);
        conditions.push(`t.mode = $${values.length}`);
      }
      if (['pending', 'success', 'failed', 'reversed'].includes(status)) {
        values.push(status);
        conditions.push(`t.status = $${values.length}`);
      }
      if (['dva_inflow', 'booking_settlement', 'withdrawal', 'commission', 'reversal'].includes(category)) {
        values.push(category);
        conditions.push(`t.category = $${values.length}`);
      }
      if (search.length > 0) {
        values.push(`%${search}%`);
        const p = `$${values.length}`;
        conditions.push(
          `(t.reference ILIKE ${p} OR COALESCE(t.provider_reference, '') ILIKE ${p} OR COALESCE(u.full_name, '') ILIKE ${p} OR COALESCE(u.email, '') ILIKE ${p} OR COALESCE(dva.account_number, '') ILIKE ${p} OR COALESCE(t.sender_name, '') ILIKE ${p})`
        );
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const txRes = await query(
        `SELECT
           t.*,
           u.full_name AS photographer_name,
           u.email AS photographer_email,
           dva.account_number AS dva_account_number,
           dva.bank_name AS dva_bank_name
         FROM nomba_transactions t
         LEFT JOIN users u ON u.id = t.user_id
         LEFT JOIN photographer_virtual_accounts dva ON dva.id = t.virtual_account_id
         ${whereClause}
         ORDER BY t.created_at DESC
         LIMIT 500`,
        values
      );

      if (format === 'csv') {
        const header =
          'id,mode,direction,category,status,amount_ngn,fee_ngn,net_ngn,reference,provider_reference,photographer_name,dva_account_number,sender_name,recipient_name,created_at\n';
        const csvEscape = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
        const lines = txRes.rows
          .map((r) =>
            [
              r.id,
              r.mode,
              r.direction,
              r.category,
              r.status,
              (Number(r.amount_kobo) / 100).toFixed(2),
              (Number(r.fee_kobo) / 100).toFixed(2),
              (Number(r.net_amount_kobo) / 100).toFixed(2),
              r.reference,
              r.provider_reference || '',
              r.photographer_name || '',
              r.dva_account_number || '',
              r.sender_name || '',
              r.recipient_name || '',
              r.created_at,
            ]
              .map(csvEscape)
              .join(',')
          )
          .join('\n');

        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', 'attachment; filename="icx-nomba-transactions.csv"');
        res.status(200).send(header + lines);
        return;
      }

      res.status(200).json({ transactions: txRes.rows });
    } catch (error) {
      res.status(500).json({
        error: 'NOMBA_TRANSACTIONS_FETCH_FAILED',
        message: error instanceof Error ? error.message : 'Unable to load Nomba transactions.',
      });
    }
  }
);

nombaRouter.post(
  '/admin/transactions/simulate-inflow',
  requireAuth,
  requireRole('admin'),
  async (req: Request, res: Response): Promise<void> => {
    try {
      const virtualAccountId = String(req.body?.virtual_account_id || '');
      const amountNaira = Number(req.body?.amount_naira);
      const senderName =
        typeof req.body?.sender_name === 'string' ? req.body.sender_name.trim() : undefined;

      if (!UUID_REGEX.test(virtualAccountId) || !Number.isFinite(amountNaira) || amountNaira <= 0) {
        res.status(400).json({
          error: 'INVALID_SIMULATION_INPUT',
          message: 'Provide a valid test virtual account ID and positive Naira amount.',
        });
        return;
      }

      const result = await simulateTestDvaInflow({
        actorId: req.user!.sub,
        virtualAccountId,
        amountKobo: BigInt(Math.round(amountNaira * 100)),
        senderName,
      });

      res.status(200).json(result);
    } catch (error) {
      res.status(400).json({
        error: 'SIMULATE_INFLOW_FAILED',
        message: error instanceof Error ? error.message : 'Unable to simulate test inflow.',
      });
    }
  }
);
