import type { Expense, Participant } from "@/types/database";

export interface ParticipantBalance {
  participantId: string;
  participantName: string;
  totalPaid: number;
  totalShare: number;
  /** Positive = should receive money (creditor); Negative = owes money (debtor). */
  netBalance: number;
}

export interface SettlementTransfer {
  fromId: string;
  fromName: string;
  toId: string;
  toName: string;
  amount: number;
}

export interface SplitBillSummary {
  totalExpenses: number;
  balances: ParticipantBalance[];
  settlements: SettlementTransfer[];
}

interface ActiveBalance {
  id: string;
  name: string;
  amount: number; // integer Rupiah; >0 creditor, <0 debtor
}

const EXACT_DP_LIMIT = 14;

/**
 * Greedy settlement inside a zero-sum subset.
 * Always pairs the largest debtor with the largest creditor directly,
 * guaranteeing strictly debtor -> creditor transfers in at most (n - 1) steps.
 */
function settleSubsetGreedy(entries: ActiveBalance[]): SettlementTransfer[] {
  const debtors = entries
    .filter((e) => e.amount < 0)
    .map((e) => ({ id: e.id, name: e.name, amount: -e.amount }))
    .sort((a, b) => b.amount - a.amount);

  const creditors = entries
    .filter((e) => e.amount > 0)
    .map((e) => ({ id: e.id, name: e.name, amount: e.amount }))
    .sort((a, b) => b.amount - a.amount);

  const transfers: SettlementTransfer[] = [];
  let d = 0;
  let c = 0;

  while (d < debtors.length && c < creditors.length) {
    const debtor = debtors[d];
    const creditor = creditors[c];
    const transferAmount = Math.min(debtor.amount, creditor.amount);

    if (transferAmount > 0) {
      transfers.push({
        fromId: debtor.id,
        fromName: debtor.name,
        toId: creditor.id,
        toName: creditor.name,
        amount: transferAmount,
      });
    }

    debtor.amount -= transferAmount;
    creditor.amount -= transferAmount;

    if (debtor.amount === 0) d++;
    if (creditor.amount === 0) c++;
  }

  return transfers;
}

/**
 * Partitions non-zero integer balances into the maximum number of disjoint
 * zero-sum subsets using O(n * 2^n) bitmask DP.
 * Maximizing k zero-sum subsets yields the provably minimum (n - k) transfers,
 * with every transfer going directly from a net debtor to a net creditor.
 */
function partitionIntoZeroSumSubsets(entries: ActiveBalance[]): ActiveBalance[][] {
  const n = entries.length;
  if (n === 0) return [];
  if (n > EXACT_DP_LIMIT) {
    return [entries];
  }

  const totalMasks = 1 << n;
  const subsetSum = new Int32Array(totalMasks);
  const dp = new Int8Array(totalMasks);
  const prevBit = new Int8Array(totalMasks);
  prevBit.fill(-1);

  for (let mask = 1; mask < totalMasks; mask++) {
    const lsb = mask & -mask;
    const bitIndex = Math.clz32(lsb) ^ 31;
    subsetSum[mask] = subsetSum[mask ^ lsb] + entries[bitIndex].amount;

    let best = -1;
    let bestBit = -1;

    for (let i = 0; i < n; i++) {
      if ((mask & (1 << i)) === 0) continue;
      const prevMask = mask ^ (1 << i);
      if (dp[prevMask] > best) {
        best = dp[prevMask];
        bestBit = i;
      }
    }

    dp[mask] = best + (subsetSum[mask] === 0 ? 1 : 0);
    prevBit[mask] = bestBit;
  }

  // Reconstruct disjoint zero-sum subsets by walking backward from fullMask.
  const subsets: ActiveBalance[][] = [];
  let currentMask = totalMasks - 1;
  let currentGroup: ActiveBalance[] = [];

  while (currentMask > 0) {
    const bit = prevBit[currentMask];
    if (bit < 0) break;
    currentGroup.push(entries[bit]);
    currentMask ^= 1 << bit;

    if (subsetSum[currentMask] === 0) {
      subsets.push(currentGroup);
      currentGroup = [];
    }
  }

  if (currentGroup.length > 0) {
    subsets.push(currentGroup);
  }

  return subsets;
}

/**
 * Calculates per-participant balances and the minimal set of Rupiah transfers
 * needed to settle all group expenses cleanly.
 */
export function calculateSplitBill(
  participants: Participant[],
  expenses: Expense[],
): SplitBillSummary {
  const participantMap = new Map<string, Participant>();
  const rawNetPaid = new Map<string, number>();
  const rawNetShare = new Map<string, number>();
  const rawExpensePaid = new Map<string, number>();
  const rawExpenseShare = new Map<string, number>();

  for (const p of participants) {
    participantMap.set(p.id, p);
    rawNetPaid.set(p.id, 0);
    rawNetShare.set(p.id, 0);
    rawExpensePaid.set(p.id, 0);
    rawExpenseShare.set(p.id, 0);
  }

  let totalExpenses = 0;

  for (const expense of expenses) {
    const amount = Number(expense.amount);
    if (!Number.isFinite(amount) || amount <= 0) continue;
    if (!participantMap.has(expense.paid_by)) continue;

    // Deduplicate and keep only valid participants currently in the trip
    const uniqueSplitters = Array.from(new Set(expense.split_among)).filter((id) =>
      participantMap.has(id),
    );
    if (uniqueSplitters.length === 0) continue;

    const isSettlement = Boolean(expense.is_settlement);

    // Settlements settle existing balances without inflating total trip spending.
    if (!isSettlement) {
      totalExpenses += amount;
      rawExpensePaid.set(
        expense.paid_by,
        (rawExpensePaid.get(expense.paid_by) ?? 0) + amount,
      );
    }

    rawNetPaid.set(
      expense.paid_by,
      (rawNetPaid.get(expense.paid_by) ?? 0) + amount,
    );

    const sharePerPerson = amount / uniqueSplitters.length;
    for (const memberId of uniqueSplitters) {
      rawNetShare.set(memberId, (rawNetShare.get(memberId) ?? 0) + sharePerPerson);
      if (!isSettlement) {
        rawExpenseShare.set(
          memberId,
          (rawExpenseShare.get(memberId) ?? 0) + sharePerPerson,
        );
      }
    }
  }

  // Build rounded integer balances and ensure exact zero-sum to avoid 1-Rupiah drift.
  const roundedEntries = participants.map((p) => {
    const netPaid = rawNetPaid.get(p.id) ?? 0;
    const netShare = rawNetShare.get(p.id) ?? 0;
    const exactNet = netPaid - netShare;
    const roundedNet = Math.round(exactNet);
    return {
      participantId: p.id,
      participantName: p.name,
      totalPaid: Math.round(rawExpensePaid.get(p.id) ?? 0),
      totalShare: Math.round(rawExpenseShare.get(p.id) ?? 0),
      exactNet,
      netBalance: roundedNet,
    };
  });

  const residual = roundedEntries.reduce((acc, item) => acc + item.netBalance, 0);
  if (residual !== 0 && roundedEntries.length > 0) {
    // Adjust the entries with largest rounding error first to keep net balances zero-sum.
    const sortedForAdjustment = [...roundedEntries].sort((a, b) => {
      const errA = a.netBalance - a.exactNet;
      const errB = b.netBalance - b.exactNet;
      return residual > 0 ? errB - errA : errA - errB;
    });

    const step = residual > 0 ? -1 : 1;
    for (let i = 0; i < Math.abs(residual); i++) {
      const target = sortedForAdjustment[i % sortedForAdjustment.length];
      target.netBalance += step;
    }
  }

  const balances: ParticipantBalance[] = roundedEntries.map((item) => ({
    participantId: item.participantId,
    participantName: item.participantName,
    totalPaid: item.totalPaid,
    totalShare: item.totalShare,
    netBalance: item.netBalance,
  }));

  // Extract non-zero balances for transfer simplification
  const nonZero: ActiveBalance[] = balances
    .filter((b) => b.netBalance !== 0)
    .map((b) => ({
      id: b.participantId,
      name: b.participantName,
      amount: b.netBalance,
    }));

  const settlements: SettlementTransfer[] = [];

  // Phase 1: Pair exact opposite balances (always optimal: 1 tx eliminates 2 nodes)
  const used = new Array<boolean>(nonZero.length).fill(false);
  for (let i = 0; i < nonZero.length; i++) {
    if (used[i] || nonZero[i].amount >= 0) continue;
    for (let j = 0; j < nonZero.length; j++) {
      if (used[j] || nonZero[j].amount <= 0) continue;
      if (nonZero[i].amount + nonZero[j].amount === 0) {
        used[i] = true;
        used[j] = true;
        settlements.push({
          fromId: nonZero[i].id,
          fromName: nonZero[i].name,
          toId: nonZero[j].id,
          toName: nonZero[j].name,
          amount: nonZero[j].amount,
        });
        break;
      }
    }
  }

  // Phase 2: Optimal zero-sum subset partitioning + direct debtor->creditor matching
  const remaining = nonZero.filter((_, idx) => !used[idx]);
  if (remaining.length > 0) {
    const subsets = partitionIntoZeroSumSubsets(remaining);
    for (const subset of subsets) {
      settlements.push(...settleSubsetGreedy(subset));
    }
  }

  // Sort transfers from largest to smallest for clean readability
  settlements.sort((a, b) => b.amount - a.amount || a.fromName.localeCompare(b.fromName));

  return {
    totalExpenses: Math.round(totalExpenses),
    balances,
    settlements,
  };
}
