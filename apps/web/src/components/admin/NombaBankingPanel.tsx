'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  AlertCircle,
  Copy,
  RefreshCw,
  ShieldCheck,
  KeyRound,
  ArrowDownLeft,
  ArrowUpRight,
  FileSpreadsheet,
  Search,
  Wallet,
  Zap,
  Lock,
  Unlock,
} from 'lucide-react';
import { formatNaira } from '@icx/ui-core';
import { apiFetch, getStoredAccessToken } from '@/lib/api';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || '/api/v1';

interface ModeConfigView {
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
}

interface NombaConfigView {
  activeMode: 'test' | 'live';
  webhookUrl: string;
  test: ModeConfigView;
  live: ModeConfigView;
  updatedAt: string | null;
}

export function NombaBankingPanel() {
  const [config, setConfig] = useState<NombaConfigView | null>(null);
  const [metrics, setMetrics] = useState<Record<string, any> | null>(null);
  const [accounts, setAccounts] = useState<Array<Record<string, any>>>([]);
  const [transactions, setTransactions] = useState<Array<Record<string, any>>>([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Test Key Form State
  const [testClientId, setTestClientId] = useState('');
  const [testClientSecret, setTestClientSecret] = useState('');
  const [testAccountId, setTestAccountId] = useState('');
  const [testWebhookSecret, setTestWebhookSecret] = useState('');

  // Live Key Form State
  const [liveClientId, setLiveClientId] = useState('');
  const [liveClientSecret, setLiveClientSecret] = useState('');
  const [liveAccountId, setLiveAccountId] = useState('');
  const [liveWebhookSecret, setLiveWebhookSecret] = useState('');

  const [savingMode, setSavingMode] = useState<'test' | 'live' | 'switch' | null>(null);
  const [testingMode, setTestingMode] = useState<'test' | 'live' | null>(null);
  const [provisioningId, setProvisioningId] = useState<string | null>(null);
  const [simulatingId, setSimulatingId] = useState<string | null>(null);
  const [lockingId, setLockingId] = useState<string | null>(null);
  const [bvnMap, setBvnMap] = useState<Record<string, string>>({});

  // Transaction Filters
  const [txModeFilter, setTxModeFilter] = useState<'all' | 'test' | 'live'>('all');
  const [txStatusFilter, setTxStatusFilter] = useState<string>('all');
  const [txCategoryFilter, setTxCategoryFilter] = useState<string>('all');
  const [txSearch, setTxSearch] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (txModeFilter !== 'all') params.set('mode', txModeFilter);
      if (txStatusFilter !== 'all') params.set('status', txStatusFilter);
      if (txCategoryFilter !== 'all') params.set('category', txCategoryFilter);
      if (txSearch.trim()) params.set('search', txSearch.trim());

      const [ovRes, accRes, txRes] = await Promise.all([
        apiFetch<{ config: NombaConfigView; metrics: Record<string, any> }>('/nomba/admin/overview'),
        apiFetch<{ mode: string; accounts: Array<Record<string, any>> }>('/nomba/admin/accounts'),
        apiFetch<{ transactions: Array<Record<string, any>> }>(
          `/nomba/admin/transactions${params.toString() ? `?${params.toString()}` : ''}`
        ),
      ]);

      setConfig(ovRes.config);
      setMetrics(ovRes.metrics);
      setAccounts(accRes.accounts || []);
      setTransactions(txRes.transactions || []);

      setTestClientId(ovRes.config.test.clientId || '');
      setTestAccountId(ovRes.config.test.accountId || '');
      setLiveClientId(ovRes.config.live.clientId || '');
      setLiveAccountId(ovRes.config.live.accountId || '');
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to load Nomba Banking console.',
      });
    } finally {
      setLoading(false);
    }
  }, [txModeFilter, txStatusFilter, txCategoryFilter, txSearch]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleSwitchActiveMode(nextMode: 'test' | 'live') {
    if (!config || config.activeMode === nextMode) return;
    if (nextMode === 'live' && !config.live.isComplete) {
      setBanner({
        type: 'err',
        text: 'Please save all Live Nomba keys (Client ID, Client Secret, Account ID) before switching to Live Mode.',
      });
      return;
    }
    setSavingMode('switch');
    setBanner(null);
    try {
      const res = await apiFetch<{ config: NombaConfigView }>('/nomba/admin/config', {
        method: 'PUT',
        body: JSON.stringify({ activeMode: nextMode }),
      });
      setConfig(res.config);
      setBanner({
        type: 'ok',
        text: `Switched active Nomba environment to ${nextMode.toUpperCase()} (${nextMode === 'live' ? 'api.nomba.com' : 'sandbox.nomba.com'}).`,
      });
      await loadAll();
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to switch Nomba mode.',
      });
    } finally {
      setSavingMode(null);
    }
  }

  async function handleSaveKeys(target: 'test' | 'live', e: React.FormEvent) {
    e.preventDefault();
    setSavingMode(target);
    setBanner(null);
    try {
      const payload =
        target === 'test'
          ? {
              test: {
                clientId: testClientId.trim(),
                clientSecret: testClientSecret.trim() || undefined,
                accountId: testAccountId.trim(),
                webhookSecret: testWebhookSecret.trim() || undefined,
              },
            }
          : {
              live: {
                clientId: liveClientId.trim(),
                clientSecret: liveClientSecret.trim() || undefined,
                accountId: liveAccountId.trim(),
                webhookSecret: liveWebhookSecret.trim() || undefined,
              },
            };

      const res = await apiFetch<{ config: NombaConfigView }>('/nomba/admin/config', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      setConfig(res.config);
      if (target === 'test') {
        setTestClientSecret('');
        setTestWebhookSecret('');
      } else {
        setLiveClientSecret('');
        setLiveWebhookSecret('');
      }
      setBanner({
        type: 'ok',
        text: `Saved & encrypted Nomba ${target.toUpperCase()} credentials securely.`,
      });
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save Nomba keys.',
      });
    } finally {
      setSavingMode(null);
    }
  }

  async function handleTestConnection(target: 'test' | 'live') {
    setTestingMode(target);
    setBanner(null);
    try {
      const res = await apiFetch<{ ok: boolean; message: string }>('/nomba/admin/config/test', {
        method: 'POST',
        body: JSON.stringify({ mode: target }),
      });
      setBanner({ type: res.ok ? 'ok' : 'err', text: res.message });
      await loadAll();
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Nomba connection test failed.',
      });
      await loadAll();
    } finally {
      setTestingMode(null);
    }
  }

  async function handleProvisionDva(photographerId: string) {
    setProvisioningId(photographerId);
    setBanner(null);
    try {
      const bvn = (bvnMap[photographerId] || '').trim() || undefined;
      const res = await apiFetch<{ virtualAccount: { account_number: string; bank_name: string } }>(
        `/nomba/admin/accounts/${photographerId}/provision`,
        {
          method: 'POST',
          body: JSON.stringify({ bvn }),
        }
      );
      setBanner({
        type: 'ok',
        text: `Provisioned Nomba DVA ${res.virtualAccount.account_number} (${res.virtualAccount.bank_name}).`,
      });
      await loadAll();
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'DVA provisioning failed.',
      });
    } finally {
      setProvisioningId(null);
    }
  }

  async function handleSimulateTestInflow(virtualAccountId: string) {
    setSimulatingId(virtualAccountId);
    setBanner(null);
    try {
      await apiFetch('/nomba/admin/transactions/simulate-inflow', {
        method: 'POST',
        body: JSON.stringify({
          virtual_account_id: virtualAccountId,
          amount_naira: 25000,
          sender_name: 'ICX Sandbox Test Client',
        }),
      });
      setBanner({
        type: 'ok',
        text: 'Simulated ₦25,000 Test DVA inflow and credited photographer wallet.',
      });
      await loadAll();
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Test inflow simulation failed.',
      });
    } finally {
      setSimulatingId(null);
    }
  }

  async function handleToggleWithdrawalLock(photographerId: string, currentlyLocked: boolean) {
    setLockingId(photographerId);
    setBanner(null);
    try {
      await apiFetch(`/nomba/admin/accounts/${photographerId}/lock`, {
        method: 'PATCH',
        body: JSON.stringify({
          locked: !currentlyLocked,
          reason: !currentlyLocked
            ? 'Withdrawals locked by ICX Studios Administration.'
            : undefined,
        }),
      });
      setBanner({
        type: 'ok',
        text: !currentlyLocked
          ? 'Locked photographer withdrawals immediately.'
          : 'Unlocked photographer withdrawals.',
      });
      await loadAll();
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to update withdrawal lock.',
      });
    } finally {
      setLockingId(null);
    }
  }

  function handleExportCsv() {
    const token = getStoredAccessToken();
    const params = new URLSearchParams({ format: 'csv' });
    if (txModeFilter !== 'all') params.set('mode', txModeFilter);
    if (txStatusFilter !== 'all') params.set('status', txStatusFilter);
    if (txCategoryFilter !== 'all') params.set('category', txCategoryFilter);
    if (txSearch.trim()) params.set('search', txSearch.trim());

    fetch(`${API_BASE_URL}/nomba/admin/transactions?${params.toString()}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: 'include',
    })
      .then((r) => r.blob())
      .then((blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'icx-nomba-transactions.csv';
        a.click();
        URL.revokeObjectURL(url);
      })
      .catch(() => {
        setBanner({ type: 'err', text: 'Failed to export CSV.' });
      });
  }

  return (
    <div className="space-y-8">
      {banner && (
        <div
          className={`flex items-start justify-between gap-3 rounded-2xl border p-4 text-xs font-bold ${
            banner.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === 'ok' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            <span>{banner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-xs opacity-70 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* 1. ACTIVE ENVIRONMENT SWITCHER & WEBHOOK URL */}
      <div className="rounded-3xl border border-zinc-200 bg-zinc-950 p-6 text-white shadow-sm">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-[10px] font-black uppercase tracking-widest text-[#E6D8C3]">
              <Building2 className="h-3.5 w-3.5" />
              Nomba Bank DVA Infrastructure
            </div>
            <h2 className="mt-2 text-xl font-black tracking-tight">
              Photographer Virtual Accounts &amp; Settlement Engine
            </h2>
            <p className="mt-1 text-xs text-zinc-400">
              Configure Sandbox (Test) and Production (Live) Nomba API keys below. Secrets are encrypted at rest with AES-256-GCM.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={savingMode === 'switch'}
              onClick={() => handleSwitchActiveMode('test')}
              className={`rounded-xl px-4 py-2.5 text-xs font-black transition ${
                config?.activeMode === 'test'
                  ? 'bg-amber-400 text-zinc-950'
                  : 'border border-zinc-700 bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
              }`}
            >
              TEST / SANDBOX MODE
            </button>
            <button
              type="button"
              disabled={savingMode === 'switch'}
              onClick={() => handleSwitchActiveMode('live')}
              className={`rounded-xl px-4 py-2.5 text-xs font-black transition ${
                config?.activeMode === 'live'
                  ? 'bg-emerald-400 text-zinc-950'
                  : 'border border-zinc-700 bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
              }`}
            >
              LIVE / PRODUCTION MODE
            </button>
            <button
              type="button"
              onClick={() => void loadAll()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2.5 text-xs font-bold text-zinc-200 hover:bg-zinc-800"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        {/* Webhook Copy Strip */}
        <div className="mt-5 flex flex-col gap-2 rounded-2xl border border-zinc-800 bg-zinc-900/80 p-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-[10px] font-black uppercase tracking-widest text-zinc-400">
              Nomba Webhook Endpoint (Paste in Nomba Dashboard)
            </p>
            <p className="truncate font-mono text-xs font-bold text-[#E6D8C3]">
              {config?.webhookUrl || 'https://icxora.com/api/v1/nomba/webhook'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              const url = config?.webhookUrl || 'https://icxora.com/api/v1/nomba/webhook';
              void navigator.clipboard?.writeText(url);
              setBanner({ type: 'ok', text: `Copied webhook URL: ${url}` });
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-black text-zinc-950 hover:bg-zinc-200 shrink-0"
          >
            <Copy className="h-3.5 w-3.5" />
            Copy URL
          </button>
        </div>
      </div>

      {/* 2. KPI METRICS ROW */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
          <p className="text-[10px] font-black uppercase tracking-widest text-zinc-400">
            Active Photographer DVAs
          </p>
          <p className="mt-2 text-2xl font-black text-zinc-950">
            {config?.activeMode === 'live'
              ? metrics?.dva?.live_dva_count ?? 0
              : metrics?.dva?.test_dva_count ?? 0}
          </p>
          <p className="mt-1 text-[11px] font-semibold text-zinc-500">
            Test: {metrics?.dva?.test_dva_count ?? 0} • Live: {metrics?.dva?.live_dva_count ?? 0}
          </p>
        </div>
        <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
          <p className="text-[10px] font-black uppercase tracking-widest text-zinc-400">
            {config?.activeMode?.toUpperCase() || 'TEST'} DVA Inflows
          </p>
          <p className="mt-2 text-2xl font-black text-emerald-700">
            {formatNaira(Number(metrics?.transactions?.active_mode_inflows_kobo || 0))}
          </p>
          <p className="mt-1 text-[11px] font-semibold text-zinc-500">
            Verified credits received
          </p>
        </div>
        <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
          <p className="text-[10px] font-black uppercase tracking-widest text-zinc-400">
            {config?.activeMode?.toUpperCase() || 'TEST'} Photographer Payouts
          </p>
          <p className="mt-2 text-2xl font-black text-zinc-950">
            {formatNaira(Number(metrics?.transactions?.active_mode_payouts_kobo || 0))}
          </p>
          <p className="mt-1 text-[11px] font-semibold text-zinc-500">
            Completed bank withdrawals
          </p>
        </div>
        <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
          <p className="text-[10px] font-black uppercase tracking-widest text-zinc-400">
            Wallet Liabilities ({config?.activeMode?.toUpperCase() || 'TEST'})
          </p>
          <p className="mt-2 text-2xl font-black text-zinc-950">
            {formatNaira(Number(metrics?.wallets?.available_liabilities_kobo || 0))}
          </p>
          <p className="mt-1 text-[11px] font-semibold text-zinc-500">
            Pending: {formatNaira(Number(metrics?.wallets?.pending_liabilities_kobo || 0))}
          </p>
        </div>
      </div>

      {/* 3. TEST KEYS & LIVE KEYS VAULT CARDS */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* TEST / SANDBOX KEYS */}
        <form
          onSubmit={(e) => void handleSaveKeys('test', e)}
          className="rounded-3xl border border-amber-200 bg-white p-6 shadow-sm space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-amber-600" />
              <h3 className="text-sm font-black text-zinc-950">
                Nomba Sandbox / Test Keys
              </h3>
            </div>
            <span
              className={`rounded-full px-2.5 py-1 text-[10px] font-black uppercase ${
                config?.test.isComplete
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              {config?.test.isComplete ? 'Configured' : 'Awaiting Keys'}
            </span>
          </div>
          <p className="text-[11px] text-zinc-500">
            Endpoint: <span className="font-mono font-bold text-zinc-700">https://sandbox.nomba.com</span>
          </p>

          <div>
            <label className="block text-[11px] font-extrabold text-zinc-800">
              Test Client ID
            </label>
            <input
              type="text"
              value={testClientId}
              onChange={(e) => setTestClientId(e.target.value)}
              placeholder="Paste Nomba Sandbox Client ID"
              className="mt-1 w-full rounded-xl border border-zinc-200 px-3.5 py-2.5 font-mono text-xs text-zinc-900 focus:border-zinc-900 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-[11px] font-extrabold text-zinc-800">
              Test Client Secret / Private Key{' '}
              {config?.test.hasClientSecret && (
                <span className="font-mono text-emerald-700">
                  (Saved: {config.test.clientSecretMasked})
                </span>
              )}
            </label>
            <input
              type="password"
              value={testClientSecret}
              onChange={(e) => setTestClientSecret(e.target.value)}
              placeholder={
                config?.test.hasClientSecret
                  ? 'Leave blank to keep existing encrypted secret'
                  : 'Paste Nomba Sandbox Client Secret / Private Key'
              }
              className="mt-1 w-full rounded-xl border border-zinc-200 px-3.5 py-2.5 font-mono text-xs text-zinc-900 focus:border-zinc-900 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-[11px] font-extrabold text-zinc-800">
              Test Account ID
            </label>
            <input
              type="text"
              value={testAccountId}
              onChange={(e) => setTestAccountId(e.target.value)}
              placeholder="Paste Nomba Sandbox Parent Account ID"
              className="mt-1 w-full rounded-xl border border-zinc-200 px-3.5 py-2.5 font-mono text-xs text-zinc-900 focus:border-zinc-900 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-[11px] font-extrabold text-zinc-800">
              Test Webhook Signature Key{' '}
              {config?.test.hasWebhookSecret && (
                <span className="font-mono text-emerald-700">
                  (Saved: {config.test.webhookSecretMasked})
                </span>
              )}
            </label>
            <input
              type="password"
              value={testWebhookSecret}
              onChange={(e) => setTestWebhookSecret(e.target.value)}
              placeholder={
                config?.test.hasWebhookSecret
                  ? 'Leave blank to keep existing encrypted signature key'
                  : 'Paste Nomba Sandbox Webhook Signature Key'
              }
              className="mt-1 w-full rounded-xl border border-zinc-200 px-3.5 py-2.5 font-mono text-xs text-zinc-900 focus:border-zinc-900 focus:outline-none"
            />
          </div>

          {config?.test.lastMessage && (
            <p
              className={`rounded-xl p-2.5 text-[11px] font-semibold ${
                config.test.lastStatus === 'connected'
                  ? 'bg-emerald-50 text-emerald-800'
                  : 'bg-rose-50 text-rose-800'
              }`}
            >
              {config.test.lastMessage}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="submit"
              disabled={savingMode === 'test'}
              className="rounded-xl bg-zinc-950 px-4 py-2.5 text-xs font-black text-white hover:bg-zinc-800 disabled:opacity-50"
            >
              {savingMode === 'test' ? 'Saving...' : 'Save Test Keys'}
            </button>
            <button
              type="button"
              disabled={testingMode === 'test'}
              onClick={() => void handleTestConnection('test')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-4 py-2.5 text-xs font-black text-zinc-900 hover:bg-zinc-50 disabled:opacity-50"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              {testingMode === 'test' ? 'Testing...' : 'Verify Test Keys'}
            </button>
          </div>
        </form>

        {/* LIVE / PRODUCTION KEYS */}
        <form
          onSubmit={(e) => void handleSaveKeys('live', e)}
          className="rounded-3xl border border-emerald-200 bg-white p-6 shadow-sm space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-emerald-700" />
              <h3 className="text-sm font-black text-zinc-950">
                Nomba Production / Live Keys
              </h3>
            </div>
            <span
              className={`rounded-full px-2.5 py-1 text-[10px] font-black uppercase ${
                config?.live.isComplete
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-zinc-100 text-zinc-600'
              }`}
            >
              {config?.live.isComplete ? 'Configured' : 'Ready for Live Keys'}
            </span>
          </div>
          <p className="text-[11px] text-zinc-500">
            Endpoint: <span className="font-mono font-bold text-zinc-700">https://api.nomba.com</span>
          </p>

          <div>
            <label className="block text-[11px] font-extrabold text-zinc-800">
              Live Client ID
            </label>
            <input
              type="text"
              value={liveClientId}
              onChange={(e) => setLiveClientId(e.target.value)}
              placeholder="Paste Nomba Production Client ID"
              className="mt-1 w-full rounded-xl border border-zinc-200 px-3.5 py-2.5 font-mono text-xs text-zinc-900 focus:border-zinc-900 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-[11px] font-extrabold text-zinc-800">
              Live Client Secret / Private Key{' '}
              {config?.live.hasClientSecret && (
                <span className="font-mono text-emerald-700">
                  (Saved: {config.live.clientSecretMasked})
                </span>
              )}
            </label>
            <input
              type="password"
              value={liveClientSecret}
              onChange={(e) => setLiveClientSecret(e.target.value)}
              placeholder={
                config?.live.hasClientSecret
                  ? 'Leave blank to keep existing encrypted secret'
                  : 'Paste Nomba Production Client Secret / Private Key'
              }
              className="mt-1 w-full rounded-xl border border-zinc-200 px-3.5 py-2.5 font-mono text-xs text-zinc-900 focus:border-zinc-900 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-[11px] font-extrabold text-zinc-800">
              Live Account ID
            </label>
            <input
              type="text"
              value={liveAccountId}
              onChange={(e) => setLiveAccountId(e.target.value)}
              placeholder="Paste Nomba Production Parent Account ID"
              className="mt-1 w-full rounded-xl border border-zinc-200 px-3.5 py-2.5 font-mono text-xs text-zinc-900 focus:border-zinc-900 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-[11px] font-extrabold text-zinc-800">
              Live Webhook Signature Key{' '}
              {config?.live.hasWebhookSecret && (
                <span className="font-mono text-emerald-700">
                  (Saved: {config.live.webhookSecretMasked})
                </span>
              )}
            </label>
            <input
              type="password"
              value={liveWebhookSecret}
              onChange={(e) => setLiveWebhookSecret(e.target.value)}
              placeholder={
                config?.live.hasWebhookSecret
                  ? 'Leave blank to keep existing encrypted signature key'
                  : 'Paste Nomba Production Webhook Signature Key'
              }
              className="mt-1 w-full rounded-xl border border-zinc-200 px-3.5 py-2.5 font-mono text-xs text-zinc-900 focus:border-zinc-900 focus:outline-none"
            />
          </div>

          {config?.live.lastMessage && (
            <p
              className={`rounded-xl p-2.5 text-[11px] font-semibold ${
                config.live.lastStatus === 'connected'
                  ? 'bg-emerald-50 text-emerald-800'
                  : 'bg-rose-50 text-rose-800'
              }`}
            >
              {config.live.lastMessage}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="submit"
              disabled={savingMode === 'live'}
              className="rounded-xl bg-emerald-700 px-4 py-2.5 text-xs font-black text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              {savingMode === 'live' ? 'Saving...' : 'Save Live Keys'}
            </button>
            <button
              type="button"
              disabled={testingMode === 'live'}
              onClick={() => void handleTestConnection('live')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-4 py-2.5 text-xs font-black text-zinc-900 hover:bg-zinc-50 disabled:opacity-50"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              {testingMode === 'live' ? 'Testing...' : 'Verify Live Keys'}
            </button>
          </div>
        </form>
      </div>

      {/* 4. PHOTOGRAPHER VIRTUAL ACCOUNTS (DVA) & WALLET BALANCES */}
      <div className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="flex items-center gap-2 text-base font-black text-zinc-950">
              <Wallet className="h-4 w-4" />
              Photographer Dedicated Virtual Accounts ({config?.activeMode?.toUpperCase() || 'TEST'})
            </h3>
            <p className="text-xs text-zinc-500">
              Provision Nomba DVA numbers for photographers, inspect available balances, and verify payout banks.
            </p>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-xs">
            <thead>
              <tr className="border-b border-zinc-200 text-[10px] font-black uppercase tracking-wider text-zinc-400">
                <th className="py-3 pr-4">Photographer</th>
                <th className="py-3 pr-4">Dedicated Virtual Account</th>
                <th className="py-3 pr-4">Wallet Balance</th>
                <th className="py-3 pr-4">Payout Bank</th>
                <th className="py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {accounts.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-zinc-400">
                    No photographer profiles found yet.
                  </td>
                </tr>
              ) : (
                accounts.map((acc) => (
                  <tr key={acc.photographer_id} className="hover:bg-zinc-50/60">
                    <td className="py-3.5 pr-4">
                      <p className="font-bold text-zinc-950">{acc.full_name}</p>
                      <p className="text-[11px] text-zinc-500">{acc.email}</p>
                      <span className="mt-1 inline-block rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-bold uppercase text-zinc-700">
                        {acc.approval_status}
                      </span>
                    </td>
                    <td className="py-3.5 pr-4">
                      {acc.account_number ? (
                        <div>
                          <p className="font-mono text-sm font-black text-zinc-950">
                            {acc.account_number}
                          </p>
                          <p className="text-[11px] font-semibold text-zinc-600">
                            {acc.bank_name} • {acc.account_name}
                          </p>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            maxLength={11}
                            placeholder="Optional 11-digit BVN"
                            value={bvnMap[acc.photographer_id] || ''}
                            onChange={(e) =>
                              setBvnMap((prev) => ({
                                ...prev,
                                [acc.photographer_id]: e.target.value.replace(/\D/g, '').slice(0, 11),
                              }))
                            }
                            className="w-40 rounded-lg border border-zinc-200 px-2.5 py-1.5 font-mono text-[11px]"
                          />
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 pr-4">
                      <p className="font-black text-emerald-700">
                        {formatNaira(Number(acc.available_balance_kobo || 0))}
                      </p>
                      <p className="text-[10px] text-zinc-500">
                        In: {formatNaira(Number(acc.total_credited_kobo || 0))} • Out:{' '}
                        {formatNaira(Number(acc.total_withdrawn_kobo || 0))}
                      </p>
                    </td>
                    <td className="py-3.5 pr-4">
                      {acc.payout_account_number ? (
                        <div>
                          <p className="font-bold text-zinc-900">{acc.payout_bank_name}</p>
                          <p className="font-mono text-[11px] text-zinc-600">
                            {acc.payout_account_number} • {acc.payout_account_name}
                          </p>
                        </div>
                      ) : (
                        <span className="text-[11px] text-zinc-400">Not linked yet</span>
                      )}
                    </td>
                    <td className="py-3.5 text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                        {!acc.account_number ? (
                          <button
                            type="button"
                            disabled={provisioningId === acc.photographer_id}
                            onClick={() => void handleProvisionDva(acc.photographer_id)}
                            className="rounded-xl bg-zinc-950 px-3 py-2 text-[11px] font-black text-white hover:bg-zinc-800 disabled:opacity-50"
                          >
                            {provisioningId === acc.photographer_id ? 'Creating...' : 'Provision DVA'}
                          </button>
                        ) : config?.activeMode === 'test' ? (
                          <button
                            type="button"
                            disabled={simulatingId === acc.virtual_account_id}
                            onClick={() => void handleSimulateTestInflow(acc.virtual_account_id)}
                            className="inline-flex items-center gap-1 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] font-black text-amber-900 hover:bg-amber-100 disabled:opacity-50"
                          >
                            <Zap className="h-3 w-3" />
                            {simulatingId === acc.virtual_account_id
                              ? 'Crediting...'
                              : 'Test +₦25k'}
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[10px] font-black text-emerald-800">
                            Active Live DVA
                          </span>
                        )}

                        <button
                          type="button"
                          disabled={lockingId === acc.photographer_id}
                          onClick={() =>
                            void handleToggleWithdrawalLock(
                              acc.photographer_id,
                              Boolean(acc.withdrawals_locked)
                            )
                          }
                          className={`inline-flex items-center gap-1 rounded-xl border px-3 py-2 text-[11px] font-black disabled:opacity-50 ${
                            acc.withdrawals_locked
                              ? 'border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100'
                              : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100'
                          }`}
                        >
                          {acc.withdrawals_locked ? (
                            <>
                              <Unlock className="h-3 w-3" />
                              Unlock Payouts
                            </>
                          ) : (
                            <>
                              <Lock className="h-3 w-3" />
                              Lock Payouts
                            </>
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 5. ALL NOMBA TRANSACTIONS LEDGER */}
      <div className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h3 className="text-base font-black text-zinc-950">
              All Nomba Bank Transactions Ledger
            </h3>
            <p className="text-xs text-zinc-500">
              Real-time audit log of every DVA inflow, photographer withdrawal, and webhook settlement.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-zinc-400" />
              <input
                type="text"
                value={txSearch}
                onChange={(e) => setTxSearch(e.target.value)}
                placeholder="Search ref, photographer, DVA..."
                className="rounded-xl border border-zinc-200 py-2 pl-8 pr-3 text-xs focus:border-zinc-900 focus:outline-none"
              />
            </div>
            <select
              value={txModeFilter}
              onChange={(e) => setTxModeFilter(e.target.value as 'all' | 'test' | 'live')}
              className="rounded-xl border border-zinc-200 px-3 py-2 text-xs font-bold text-zinc-800"
            >
              <option value="all">All Modes</option>
              <option value="test">Test Only</option>
              <option value="live">Live Only</option>
            </select>
            <select
              value={txCategoryFilter}
              onChange={(e) => setTxCategoryFilter(e.target.value)}
              className="rounded-xl border border-zinc-200 px-3 py-2 text-xs font-bold text-zinc-800"
            >
              <option value="all">All Categories</option>
              <option value="dva_inflow">DVA Inflow</option>
              <option value="withdrawal">Withdrawal</option>
              <option value="booking_settlement">Booking Settlement</option>
            </select>
            <select
              value={txStatusFilter}
              onChange={(e) => setTxStatusFilter(e.target.value)}
              className="rounded-xl border border-zinc-200 px-3 py-2 text-xs font-bold text-zinc-800"
            >
              <option value="all">All Statuses</option>
              <option value="success">Success</option>
              <option value="pending">Pending</option>
              <option value="failed">Failed</option>
            </select>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-950 px-3.5 py-2 text-xs font-black text-white hover:bg-zinc-800"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Export CSV
            </button>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-xs">
            <thead>
              <tr className="border-b border-zinc-200 text-[10px] font-black uppercase tracking-wider text-zinc-400">
                <th className="py-3 pr-4">Date &amp; Mode</th>
                <th className="py-3 pr-4">Type</th>
                <th className="py-3 pr-4">Photographer / Account</th>
                <th className="py-3 pr-4">Counterparty</th>
                <th className="py-3 pr-4">Amount</th>
                <th className="py-3 pr-4">Status</th>
                <th className="py-3">Reference</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {transactions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-zinc-400">
                    No Nomba transactions recorded yet. Provision a DVA or enter your Nomba keys above to start tracking inflows &amp; payouts.
                  </td>
                </tr>
              ) : (
                transactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-zinc-50/60">
                    <td className="py-3 pr-4 whitespace-nowrap">
                      <p className="font-semibold text-zinc-900">
                        {new Date(tx.created_at).toLocaleString('en-NG')}
                      </p>
                      <span
                        className={`mt-0.5 inline-block rounded-full px-2 py-0.5 text-[9px] font-black uppercase ${
                          tx.mode === 'live'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {tx.mode}
                      </span>
                    </td>
                    <td className="py-3 pr-4">
                      <span className="inline-flex items-center gap-1 font-bold text-zinc-900">
                        {tx.direction === 'credit' ? (
                          <ArrowDownLeft className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <ArrowUpRight className="h-3.5 w-3.5 text-rose-600" />
                        )}
                        {String(tx.category || '').replace('_', ' ').toUpperCase()}
                      </span>
                    </td>
                    <td className="py-3 pr-4">
                      <p className="font-bold text-zinc-900">
                        {tx.photographer_name || 'Unmatched Account'}
                      </p>
                      <p className="font-mono text-[11px] text-zinc-500">
                        {tx.dva_account_number || tx.recipient_account_number || '—'}
                      </p>
                    </td>
                    <td className="py-3 pr-4">
                      <p className="font-semibold text-zinc-800">
                        {tx.direction === 'credit'
                          ? tx.sender_name || 'Bank Transfer'
                          : tx.recipient_name || 'Bank Payout'}
                      </p>
                      <p className="text-[11px] text-zinc-500">
                        {tx.direction === 'credit'
                          ? tx.sender_bank_name || ''
                          : tx.recipient_bank_name || ''}
                      </p>
                    </td>
                    <td className="py-3 pr-4 whitespace-nowrap">
                      <p
                        className={`font-black ${
                          tx.direction === 'credit' ? 'text-emerald-700' : 'text-zinc-950'
                        }`}
                      >
                        {tx.direction === 'credit' ? '+' : '-'}
                        {formatNaira(Number(tx.amount_kobo || 0))}
                      </p>
                      {Number(tx.fee_kobo || 0) > 0 && (
                        <p className="text-[10px] text-zinc-500">
                          Fee: {formatNaira(Number(tx.fee_kobo))}
                        </p>
                      )}
                    </td>
                    <td className="py-3 pr-4">
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase ${
                          tx.status === 'success'
                            ? 'bg-emerald-100 text-emerald-800'
                            : tx.status === 'failed'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {tx.status}
                      </span>
                    </td>
                    <td className="py-3 font-mono text-[10.5px] text-zinc-600">
                      <p>{tx.reference}</p>
                      {tx.provider_reference && tx.provider_reference !== tx.reference && (
                        <p className="text-zinc-400">{tx.provider_reference}</p>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
