import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { formatNaira, ICX_COLORS } from '@icx/ui-core';
import {
  ErrorBanner,
  StudioBadge,
  StudioButton,
  StudioCard,
  StudioInput,
  SuccessBanner,
} from '../common/StudioPrimitives';
import { mobileApiFetch } from '../../lib/apiClient';

interface PhotographerNombaAccountPayload {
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
  };
  transactions: Array<{
    id: string;
    direction: 'credit' | 'debit';
    category: string;
    status: string;
    amount_kobo: string;
    reference: string;
    narration: string | null;
    created_at: string;
  }>;
}

export function MobilePhotographerBankingPanel() {
  const [data, setData] = useState<PhotographerNombaAccountPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [bvn, setBvn] = useState('');
  const [withdrawNaira, setWithdrawNaira] = useState('');

  const loadAccount = useCallback(async () => {
    setLoading(true);
    try {
      const res = await mobileApiFetch<PhotographerNombaAccountPayload>(
        '/nomba/photographer/account'
      );
      setData(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load Nomba wallet.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAccount();
  }, [loadAccount]);

  async function handleProvisionDva() {
    setBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await mobileApiFetch<{
        virtualAccount: { account_number: string; bank_name: string };
      }>('/nomba/photographer/account/provision', {
        method: 'POST',
        body: JSON.stringify({ bvn: bvn.trim() || undefined }),
      });
      setSuccessMsg(
        `Nomba DVA created: ${res.virtualAccount.account_number} (${res.virtualAccount.bank_name}).`
      );
      await loadAccount();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to create virtual account.');
    } finally {
      setBusy(false);
    }
  }

  async function handleWithdraw() {
    const amount = Number(withdrawNaira);
    if (!Number.isFinite(amount) || amount < 100) {
      setErrorMsg('Enter a valid withdrawal amount (minimum ₦100).');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await mobileApiFetch('/nomba/photographer/withdraw', {
        method: 'POST',
        body: JSON.stringify({
          amount_naira: amount,
          narration: 'ICX Studios Photographer Mobile Payout',
        }),
      });
      setWithdrawNaira('');
      setSuccessMsg('Withdrawal initiated via Nomba Bank.');
      await loadAccount();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Withdrawal failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.wrap}>
      <ErrorBanner message={errorMsg} onDismiss={() => setErrorMsg(null)} />
      <SuccessBanner message={successMsg} onDismiss={() => setSuccessMsg(null)} />

      {/* Dark DVA Card */}
      <View style={styles.darkCard}>
        <View style={styles.rowBetween}>
          <Text style={styles.eyebrow}>NOMBA BANK DVA</Text>
          <StudioBadge
            label={(data?.mode || 'test').toUpperCase()}
            tone={data?.mode === 'live' ? 'success' : 'warning'}
          />
        </View>

        {data?.virtualAccount ? (
          <View style={{ marginTop: 12 }}>
            <Text style={styles.acctNumber}>{data.virtualAccount.account_number}</Text>
            <Text style={styles.acctMeta}>
              {data.virtualAccount.bank_name} • {data.virtualAccount.account_name}
            </Text>
            <Text style={styles.acctRef}>Ref: {data.virtualAccount.account_ref}</Text>
          </View>
        ) : (
          <View style={{ marginTop: 12, gap: 10 }}>
            <Text style={styles.acctMeta}>
              {data?.gatewayConfigured
                ? 'Generate your Dedicated Virtual Account number to receive payouts automatically.'
                : 'Awaiting Admin Nomba API key setup in the Admin Dashboard.'}
            </Text>
            <StudioInput
              label="Optional 11-Digit BVN"
              value={bvn}
              onChangeText={(v) => setBvn(v.replace(/\D/g, '').slice(0, 11))}
              keyboardType="numeric"
              placeholder="Leave blank if not required in Test mode"
            />
            <StudioButton
              label={busy ? 'Creating DVA...' : 'Generate My Nomba DVA'}
              loading={busy}
              disabled={!data?.gatewayConfigured || loading}
              onPress={() => void handleProvisionDva()}
            />
          </View>
        )}
      </View>

      {/* Wallet Balance Card */}
      <StudioCard>
        <View style={styles.rowBetween}>
          <Text style={styles.cardLabel}>AVAILABLE WALLET BALANCE</Text>
          <StudioButton
            label={loading ? '...' : 'Refresh'}
            small
            variant="outline"
            onPress={() => void loadAccount()}
          />
        </View>
        <Text style={styles.balanceText}>
          {formatNaira(Number(data?.wallet?.available_balance_kobo || 0))}
        </Text>
        <View style={styles.statsRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.statSub}>TOTAL CREDITED</Text>
            <Text style={styles.statVal}>
              {formatNaira(Number(data?.wallet?.total_credited_kobo || 0))}
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.statSub}>TOTAL WITHDRAWN</Text>
            <Text style={styles.statVal}>
              {formatNaira(Number(data?.wallet?.total_withdrawn_kobo || 0))}
            </Text>
          </View>
        </View>

        <View style={styles.divider} />

        <Text style={styles.cardLabel}>LINKED PAYOUT BANK</Text>
        <Text style={styles.bankInfo}>
          {data?.wallet?.payout_account_number
            ? `${data.wallet.payout_bank_name} • ${data.wallet.payout_account_number} (${data.wallet.payout_account_name})`
            : 'No payout bank linked yet. Link your bank in the Photographer Web Portal to withdraw.'}
        </Text>

        {data?.wallet?.payout_account_number ? (
          <View style={{ marginTop: 12, gap: 8 }}>
            <StudioInput
              label="Withdraw Amount (NGN)"
              value={withdrawNaira}
              onChangeText={(v) => setWithdrawNaira(v.replace(/[^\d.]/g, ''))}
              keyboardType="numeric"
              placeholder="e.g. 25000"
            />
            <StudioButton
              label={busy ? 'Processing...' : 'Withdraw to Linked Bank'}
              loading={busy}
              onPress={() => void handleWithdraw()}
            />
          </View>
        ) : null}
      </StudioCard>

      {/* Recent Transactions */}
      <StudioCard>
        <Text style={styles.cardLabel}>RECENT DVA &amp; PAYOUT TRANSACTIONS</Text>
        {(data?.transactions || []).length === 0 ? (
          <Text style={styles.emptyTx}>No Nomba transactions yet.</Text>
        ) : (
          data!.transactions.slice(0, 12).map((tx) => (
            <View key={tx.id} style={styles.txRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.txTitle} numberOfLines={1}>
                  {tx.narration || tx.category}
                </Text>
                <Text style={styles.txMeta}>
                  {tx.reference} • {tx.status.toUpperCase()}
                </Text>
              </View>
              <Text
                style={[
                  styles.txAmount,
                  { color: tx.direction === 'credit' ? '#047857' : '#09090B' },
                ]}
              >
                {tx.direction === 'credit' ? '+' : '-'}
                {formatNaira(Number(tx.amount_kobo))}
              </Text>
            </View>
          ))
        )}
      </StudioCard>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 14,
  },
  darkCard: {
    backgroundColor: '#09090B',
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: '#27272A',
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  eyebrow: {
    color: '#E6D8C3',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.5,
  },
  acctNumber: {
    color: '#FFFFFF',
    fontSize: 26,
    fontWeight: '900',
    letterSpacing: 1.5,
  },
  acctMeta: {
    color: '#D4D4D8',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 4,
    lineHeight: 18,
  },
  acctRef: {
    color: '#71717A',
    fontSize: 10,
    marginTop: 6,
  },
  cardLabel: {
    color: ICX_COLORS.sandMuted,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.2,
  },
  balanceText: {
    color: '#09090B',
    fontSize: 28,
    fontWeight: '900',
    marginTop: 4,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 12,
  },
  statSub: {
    color: '#71717A',
    fontSize: 9.5,
    fontWeight: '800',
  },
  statVal: {
    color: '#09090B',
    fontSize: 14,
    fontWeight: '800',
    marginTop: 2,
  },
  divider: {
    height: 1,
    backgroundColor: '#E4E4E7',
    marginVertical: 14,
  },
  bankInfo: {
    color: '#3F3F46',
    fontSize: 12,
    marginTop: 4,
    lineHeight: 18,
  },
  emptyTx: {
    color: '#71717A',
    fontSize: 12,
    marginTop: 8,
  },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: '#F4F4F5',
    marginTop: 6,
  },
  txTitle: {
    color: '#09090B',
    fontSize: 12.5,
    fontWeight: '800',
  },
  txMeta: {
    color: '#71717A',
    fontSize: 10,
    marginTop: 2,
  },
  txAmount: {
    fontSize: 13,
    fontWeight: '900',
  },
});
