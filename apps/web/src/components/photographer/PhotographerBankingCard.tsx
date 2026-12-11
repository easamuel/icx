'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  Copy,
  CheckCircle2,
  AlertCircle,
  Wallet,
  ArrowDownLeft,
  ArrowUpRight,
  RefreshCw,
  Lock,
  ShieldCheck,
  ChevronDown,
  Search,
  Check,
  Loader2,
} from 'lucide-react';
import { formatNaira } from '@icx/ui-core';
import { apiFetch } from '@/lib/api';

interface PhotographerNombaAccountResponse {
  mode: 'test' | 'live';
  gatewayConfigured: boolean;
  approvalStatus: string;
  virtualAccount: {
    id: string;
    account_number: string;
    account_name: string;
    bank_name: string;
    account_ref: string;
    status: string;
  } | null;
  wallet: {
    available_balance_kobo: string;
    pending_balance_kobo: string;
    total_credited_kobo: string;
    total_withdrawn_kobo: string;
    payout_bank_code: string | null;
    payout_bank_name: string | null;
    payout_account_number: string | null;
    payout_account_name: string | null;
    withdrawals_locked?: boolean;
    withdrawal_lock_reason?: string | null;
    has_withdrawal_pin?: boolean;
  };
  transactions: Array<{
    id: string;
    direction: 'credit' | 'debit';
    category: string;
    status: string;
    amount_kobo: string;
    reference: string;
    narration: string | null;
    sender_name: string | null;
    recipient_name: string | null;
    created_at: string;
  }>;
}

export function PhotographerBankingCard() {
  const [data, setData] = useState<PhotographerNombaAccountResponse | null>(null);
  const [banks, setBanks] = useState<Array<{ code: string; name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [bvn, setBvn] = useState('');
  const [bankCode, setBankCode] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [resolvedName, setResolvedName] = useState('');
  const [verifiedPairKey, setVerifiedPairKey] = useState('');
  const [verifyingAccount, setVerifyingAccount] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [bankMenuOpen, setBankMenuOpen] = useState(false);
  const [bankQuery, setBankQuery] = useState('');
  const bankDropdownRef = useRef<HTMLDivElement | null>(null);
  const lookupSeqRef = useRef(0);
  const [withdrawAmountNgn, setWithdrawAmountNgn] = useState('');
  const [withdrawPin, setWithdrawPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [currentPin, setCurrentPin] = useState('');

  const selectedBank = useMemo(
    () => banks.find((b) => b.code === bankCode) || null,
    [banks, bankCode]
  );

  const filteredBanks = useMemo(() => {
    const q = bankQuery.trim().toLowerCase();
    if (!q) return banks;
    return banks.filter((b) => b.name.toLowerCase().includes(q) || b.code.includes(q));
  }, [banks, bankQuery]);

  // Close custom bank dropdown on outside click
  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (bankDropdownRef.current && !bankDropdownRef.current.contains(event.target as Node)) {
        setBankMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // Automatically verify account holder name as soon as bank + 10-digit account number are entered
  useEffect(() => {
    const cleanAcct = accountNumber.trim();
    const pairKey = `${bankCode}:${cleanAcct}`;

    if (!bankCode || cleanAcct.length !== 10 || !data?.gatewayConfigured) {
      setVerifyingAccount(false);
      setVerifyError(null);
      if (pairKey !== verifiedPairKey && cleanAcct.length < 10) {
        setResolvedName('');
      }
      return;
    }

    if (pairKey === verifiedPairKey && resolvedName) {
      return;
    }

    const seq = ++lookupSeqRef.current;
    setVerifyingAccount(true);
    setVerifyError(null);
    setResolvedName('');

    const timer = setTimeout(() => {
      apiFetch<{ accountName: string }>('/nomba/banks/lookup', {
        method: 'POST',
        body: JSON.stringify({ account_number: cleanAcct, bank_code: bankCode }),
      })
        .then((lookup) => {
          if (lookupSeqRef.current !== seq) return;
          setResolvedName(lookup.accountName);
          setVerifiedPairKey(pairKey);
          setVerifyError(null);
        })
        .catch((err) => {
          if (lookupSeqRef.current !== seq) return;
          setResolvedName('');
          setVerifyError(
            err instanceof Error ? err.message : 'Unable to verify bank account number.'
          );
        })
        .finally(() => {
          if (lookupSeqRef.current === seq) {
            setVerifyingAccount(false);
          }
        });
    }, 300);

    return () => clearTimeout(timer);
  }, [bankCode, accountNumber, data?.gatewayConfigured, verifiedPairKey, resolvedName]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<PhotographerNombaAccountResponse>('/nomba/photographer/account');
      setData(res);
      if (res.wallet?.payout_bank_code) setBankCode(res.wallet.payout_bank_code);
      if (res.wallet?.payout_account_number) setAccountNumber(res.wallet.payout_account_number);
      if (res.wallet?.payout_account_name) {
        setResolvedName(res.wallet.payout_account_name);
        if (res.wallet?.payout_bank_code && res.wallet?.payout_account_number) {
          setVerifiedPairKey(`${res.wallet.payout_bank_code}:${res.wallet.payout_account_number}`);
        }
      }

      if (res.gatewayConfigured) {
        apiFetch<{ banks: Array<{ code: string; name: string }> }>('/nomba/banks')
          .then((b) => setBanks(b.banks || []))
          .catch(() => undefined);
      }
    } catch (err) {
      setMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to load Nomba banking account.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleProvisionDva(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const res = await apiFetch<{ virtualAccount: { account_number: string; bank_name: string } }>(
        '/nomba/photographer/account/provision',
        {
          method: 'POST',
          body: JSON.stringify({ bvn: bvn.trim() || undefined }),
        }
      );
      setMsg({
        type: 'ok',
        text: `Dedicated Virtual Account ready: ${res.virtualAccount.account_number} (${res.virtualAccount.bank_name}).`,
      });
      await load();
    } catch (err) {
      setMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to create virtual account.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyAndSaveBank(e: React.FormEvent) {
    e.preventDefault();
    if (!bankCode || accountNumber.trim().length !== 10) {
      setMsg({ type: 'err', text: 'Select a bank and enter a valid 10-digit account number.' });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const cleanAcct = accountNumber.trim();
      const pairKey = `${bankCode}:${cleanAcct}`;
      let accountNameToSave = resolvedName;

      if (!accountNameToSave || verifiedPairKey !== pairKey) {
        const lookup = await apiFetch<{ accountName: string }>('/nomba/banks/lookup', {
          method: 'POST',
          body: JSON.stringify({ account_number: cleanAcct, bank_code: bankCode }),
        });
        accountNameToSave = lookup.accountName;
        setResolvedName(lookup.accountName);
        setVerifiedPairKey(pairKey);
      }

      await apiFetch('/nomba/photographer/payout-bank', {
        method: 'PUT',
        body: JSON.stringify({
          bank_code: bankCode,
          bank_name: selectedBank?.name || bankCode,
          account_number: cleanAcct,
          account_name: accountNameToSave,
        }),
      });
      setMsg({
        type: 'ok',
        text: `Verified and saved payout bank account: ${accountNameToSave}.`,
      });
      await load();
    } catch (err) {
      setMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to verify payout bank account.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveWithdrawalPin(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      await apiFetch('/nomba/photographer/withdrawal-pin', {
        method: 'PUT',
        body: JSON.stringify({
          pin: newPin.trim(),
          current_pin: currentPin.trim() || undefined,
        }),
      });
      setNewPin('');
      setCurrentPin('');
      setMsg({ type: 'ok', text: 'Withdrawal PIN saved! All payouts now require your security PIN.' });
      await load();
    } catch (err) {
      setMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to save Withdrawal PIN.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleWithdraw(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      await apiFetch('/nomba/photographer/withdraw', {
        method: 'POST',
        body: JSON.stringify({
          amount_naira: Number(withdrawAmountNgn),
          narration: 'ICX Studios Photographer Payout',
          withdrawal_pin: withdrawPin.trim() || undefined,
        }),
      });
      setWithdrawAmountNgn('');
      setWithdrawPin('');
      setMsg({ type: 'ok', text: 'Withdrawal initiated via Nomba Bank.' });
      await load();
    } catch (err) {
      setMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Withdrawal failed.',
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-3xl border border-zinc-200 bg-white p-6 sm:p-8 shadow-sm space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-zinc-950 px-3 py-1 text-[10px] font-black uppercase tracking-widest text-[#E6D8C3]">
            <Building2 className="h-3 w-3" />
            Nomba Bank DVA • {data?.mode?.toUpperCase() || 'TEST'} MODE
          </div>
          <h2 className="mt-2 text-lg font-black text-zinc-950">
            Dedicated Virtual Account &amp; Payout Wallet
          </h2>
          <p className="text-xs text-zinc-500">
            Receive studio settlements into your dedicated Nomba account number and withdraw directly to your Nigerian bank.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 px-3 py-2 text-xs font-bold text-zinc-700 hover:bg-zinc-50 self-start"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {msg && (
        <div
          className={`flex items-center gap-2 rounded-2xl border p-3.5 text-xs font-bold ${
            msg.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          {msg.type === 'ok' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{msg.text}</span>
        </div>
      )}

      {data?.wallet?.withdrawals_locked && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs font-bold text-rose-900">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" />
          <div>
            <p className="font-black">Withdrawals Temporarily Locked by Studio Administration</p>
            <p className="mt-0.5 font-medium text-rose-800">
              {data.wallet.withdrawal_lock_reason ||
                'Your payout wallet is currently locked. Contact support@icxora.com for assistance.'}
            </p>
          </div>
        </div>
      )}

      {/* DVA & Balance Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Virtual Account Card */}
        <div className="rounded-2xl bg-zinc-950 p-5 text-white">
          <p className="text-[10px] font-black uppercase tracking-widest text-[#E6D8C3]">
            Dedicated Virtual Account (NGN)
          </p>
          {data?.virtualAccount ? (
            <div className="mt-3 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="font-mono text-2xl font-black tracking-wider">
                  {data.virtualAccount.account_number}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(data.virtualAccount!.account_number);
                    setMsg({ type: 'ok', text: 'Copied DVA account number.' });
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1.5 text-[11px] font-bold hover:bg-white/20"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copy
                </button>
              </div>
              <p className="text-xs font-bold text-zinc-300">
                {data.virtualAccount.bank_name} • {data.virtualAccount.account_name}
              </p>
              <p className="font-mono text-[10px] text-zinc-500">
                Ref: {data.virtualAccount.account_ref}
              </p>
            </div>
          ) : (
            <form onSubmit={(e) => void handleProvisionDva(e)} className="mt-3 space-y-3">
              <p className="text-xs text-zinc-400">
                {data?.gatewayConfigured
                  ? 'Generate your dedicated Nomba Bank account number to receive studio credits automatically.'
                  : 'Admin has not saved Nomba API keys for this environment yet. Once Admin saves keys, you can activate your DVA here.'}
              </p>
              <input
                type="text"
                maxLength={11}
                value={bvn}
                onChange={(e) => setBvn(e.target.value.replace(/\D/g, '').slice(0, 11))}
                placeholder="Optional 11-digit BVN (if required by Nomba)"
                className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 font-mono text-xs text-white placeholder:text-zinc-500"
              />
              <button
                type="submit"
                disabled={busy || !data?.gatewayConfigured}
                className="rounded-xl bg-[#E6D8C3] px-4 py-2.5 text-xs font-black text-zinc-950 hover:opacity-90 disabled:opacity-40"
              >
                {busy ? 'Creating DVA...' : 'Generate My Nomba DVA'}
              </button>
            </form>
          )}
        </div>

        {/* Wallet Balance Card */}
        <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-5 flex flex-col justify-between">
          <div>
            <p className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-zinc-500">
              <Wallet className="h-3.5 w-3.5" />
              Available Wallet Balance
            </p>
            <p className="mt-2 text-3xl font-black text-zinc-950">
              {formatNaira(Number(data?.wallet?.available_balance_kobo || 0))}
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2 border-t border-zinc-200 pt-3 text-xs">
              <div>
                <p className="text-[10px] font-bold uppercase text-zinc-400">Total Credited</p>
                <p className="font-black text-emerald-700">
                  {formatNaira(Number(data?.wallet?.total_credited_kobo || 0))}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-zinc-400">Total Withdrawn</p>
                <p className="font-black text-zinc-900">
                  {formatNaira(Number(data?.wallet?.total_withdrawn_kobo || 0))}
                </p>
              </div>
            </div>
          </div>

          {/* Quick Withdrawal Form */}
          <form onSubmit={(e) => void handleWithdraw(e)} className="mt-4 flex flex-wrap gap-2">
            <input
              type="number"
              min={100}
              step="100"
              required
              disabled={Boolean(data?.wallet?.withdrawals_locked)}
              value={withdrawAmountNgn}
              onChange={(e) => setWithdrawAmountNgn(e.target.value)}
              placeholder="Amount (NGN)"
              className="flex-1 min-w-[120px] rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs font-bold text-zinc-950 disabled:opacity-50"
            />
            {data?.wallet?.has_withdrawal_pin && (
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                required
                value={withdrawPin}
                onChange={(e) => setWithdrawPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="PIN"
                className="w-24 rounded-xl border border-zinc-300 bg-white px-3 py-2 font-mono text-xs font-bold text-zinc-950"
              />
            )}
            <button
              type="submit"
              disabled={
                busy ||
                Boolean(data?.wallet?.withdrawals_locked) ||
                !data?.wallet?.payout_account_number
              }
              className="rounded-xl bg-zinc-950 px-4 py-2 text-xs font-black text-white hover:bg-zinc-800 disabled:opacity-40"
            >
              {data?.wallet?.withdrawals_locked ? 'Locked' : 'Withdraw'}
            </button>
          </form>
        </div>
      </div>

      {/* Withdrawal Security PIN Lock */}
      <form
        onSubmit={(e) => void handleSaveWithdrawalPin(e)}
        className="rounded-2xl border border-zinc-200 bg-zinc-50/70 p-5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-xs font-black text-zinc-950">
            <ShieldCheck className="h-4 w-4 text-emerald-700" />
            Payout Security PIN Lock
          </p>
          <span
            className={`rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase ${
              data?.wallet?.has_withdrawal_pin
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-amber-100 text-amber-800'
            }`}
          >
            {data?.wallet?.has_withdrawal_pin ? 'PIN Protected' : 'Not Set Yet'}
          </span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {data?.wallet?.has_withdrawal_pin && (
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              required
              value={currentPin}
              onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="Current PIN"
              className="rounded-xl border border-zinc-300 bg-white px-3 py-2.5 font-mono text-xs text-zinc-900"
            />
          )}
          <input
            type="password"
            inputMode="numeric"
            maxLength={6}
            required
            value={newPin}
            onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder={
              data?.wallet?.has_withdrawal_pin ? 'New 4–6 Digit PIN' : 'Create 4–6 Digit Withdrawal PIN'
            }
            className="rounded-xl border border-zinc-300 bg-white px-3 py-2.5 font-mono text-xs text-zinc-900"
          />
          <button
            type="submit"
            disabled={busy}
            className="rounded-xl bg-zinc-950 px-4 py-2.5 text-xs font-black text-white hover:bg-zinc-800 disabled:opacity-40"
          >
            {data?.wallet?.has_withdrawal_pin ? 'Update PIN' : 'Enable PIN Lock'}
          </button>
        </div>
      </form>

      {/* Payout Bank Setup (Custom ICX Monochrome Searchable Picker + Auto-Verify) */}
      <form
        onSubmit={(e) => void handleVerifyAndSaveBank(e)}
        className="rounded-2xl border border-zinc-200 bg-zinc-50/70 p-5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-black text-zinc-950">Linked Payout Bank Account</p>
          {resolvedName && !verifyingAccount && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-black text-emerald-800">
              <CheckCircle2 className="h-3 w-3" />
              Verified: {resolvedName}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {/* Custom Monochrome Searchable Bank Selector (No OS Blue Highlight) */}
          <div ref={bankDropdownRef} className="relative">
            <button
              type="button"
              onClick={() => setBankMenuOpen((prev) => !prev)}
              className="flex w-full items-center justify-between gap-2 rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-left text-xs font-semibold text-zinc-950 transition hover:border-zinc-950 focus:border-zinc-950 focus:outline-none"
            >
              <span className="truncate">
                {selectedBank
                  ? selectedBank.name
                  : data?.wallet?.payout_bank_name || 'Select Nigerian Bank...'}
              </span>
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-zinc-500 transition-transform ${
                  bankMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {bankMenuOpen && (
              <div className="absolute left-0 right-0 z-50 mt-1.5 overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-xl">
                <div className="flex items-center gap-2 border-b border-zinc-100 bg-zinc-50 px-3 py-2">
                  <Search className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                  <input
                    type="text"
                    value={bankQuery}
                    onChange={(e) => setBankQuery(e.target.value)}
                    placeholder="Search bank (e.g. OPay, GTBank, Kuda)..."
                    autoFocus
                    className="w-full bg-transparent text-xs font-medium text-zinc-950 placeholder:text-zinc-400 focus:outline-none"
                  />
                </div>
                <div className="max-h-60 overflow-y-auto p-1.5">
                  {filteredBanks.length === 0 ? (
                    <p className="px-3 py-4 text-center text-xs text-zinc-400">
                      No banks match &ldquo;{bankQuery}&rdquo;
                    </p>
                  ) : (
                    filteredBanks.map((b) => {
                      const isSelected = b.code === bankCode;
                      return (
                        <button
                          key={b.code}
                          type="button"
                          onClick={() => {
                            setBankCode(b.code);
                            setBankMenuOpen(false);
                            setBankQuery('');
                          }}
                          className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold transition ${
                            isSelected
                              ? 'bg-zinc-950 text-[#E6D8C3]'
                              : 'text-zinc-800 hover:bg-zinc-100 hover:text-zinc-950'
                          }`}
                        >
                          <span className="truncate">{b.name}</span>
                          {isSelected && <Check className="h-3.5 w-3.5 shrink-0 text-[#E6D8C3]" />}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          <input
            type="text"
            inputMode="numeric"
            maxLength={10}
            required
            value={accountNumber}
            onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, '').slice(0, 10))}
            placeholder="10-Digit Account Number"
            className="rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 font-mono text-xs text-zinc-950 focus:border-zinc-950 focus:outline-none"
          />

          <button
            type="submit"
            disabled={
              busy ||
              verifyingAccount ||
              !data?.gatewayConfigured ||
              !bankCode ||
              accountNumber.trim().length !== 10
            }
            className="rounded-xl bg-zinc-950 px-4 py-2.5 text-xs font-black text-white hover:bg-zinc-800 disabled:opacity-40"
          >
            {busy
              ? 'Saving...'
              : verifyingAccount
                ? 'Verifying Name...'
                : resolvedName
                  ? 'Save Verified Bank'
                  : 'Verify & Save Bank'}
          </button>
        </div>

        {/* Live Automatic Account Name Verification Status Bar */}
        {verifyingAccount && (
          <div className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-xs font-bold text-zinc-700">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-zinc-950" />
            <span>Verifying account holder name automatically via Nomba...</span>
          </div>
        )}

        {!verifyingAccount && resolvedName && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-900">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
            <span>
              Account Holder Verified:{' '}
              <strong className="font-black uppercase tracking-wide">{resolvedName}</strong>
            </span>
          </div>
        )}

        {!verifyingAccount && verifyError && (
          <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-900">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-700" />
            <span>{verifyError}</span>
          </div>
        )}
      </form>

      {/* Recent Transactions */}
      {(data?.transactions || []).length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-black uppercase tracking-wider text-zinc-500">
            Recent Wallet &amp; DVA Transactions
          </p>
          <div className="divide-y divide-zinc-100 rounded-2xl border border-zinc-200">
            {data!.transactions.slice(0, 10).map((tx) => (
              <div
                key={tx.id}
                className="flex items-center justify-between gap-3 px-4 py-3 text-xs"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {tx.direction === 'credit' ? (
                    <ArrowDownLeft className="h-4 w-4 text-emerald-600 shrink-0" />
                  ) : (
                    <ArrowUpRight className="h-4 w-4 text-rose-600 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <p className="truncate font-bold text-zinc-900">
                      {tx.narration || tx.category}
                    </p>
                    <p className="font-mono text-[10px] text-zinc-500">
                      {tx.reference} • {new Date(tx.created_at).toLocaleString('en-NG')}
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p
                    className={`font-black ${
                      tx.direction === 'credit' ? 'text-emerald-700' : 'text-zinc-950'
                    }`}
                  >
                    {tx.direction === 'credit' ? '+' : '-'}
                    {formatNaira(Number(tx.amount_kobo))}
                  </p>
                  <p className="text-[10px] font-bold uppercase text-zinc-500">{tx.status}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
