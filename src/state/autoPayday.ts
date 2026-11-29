import {
  TransactionEntry,
  getExpectedPaycheckAmount,
  getExpectedPaycheckSavingsSlice,
  getPaydayMatchKey,
  resolvePayrollSourceId,
} from '../types/budget';
import { parseDateKeyLocal, roundCurrency } from './budgetMath';
import { PersistedBudgetState } from './defaults';
import { makeUid } from './reducers/helpers';

export interface AutoPaydayResult {
  nextState: PersistedBudgetState;
  credited: boolean;
  amount: number;
  sourceLabel: string;
}

/**
 * Automatically credits expected salary into the designated payroll wallet
 * on payday when `autoCreditPayday` is enabled and payday has not yet been
 * checked in or dismissed for `todayKey`.
 */
export function applyAutoPaydayCreditIfDue(
  state: PersistedBudgetState,
  todayKey: string
): AutoPaydayResult {
  const noOp: AutoPaydayResult = {
    nextState: state,
    credited: false,
    amount: 0,
    sourceLabel: '',
  };

  if (!state.hasCompletedOnboarding || !state.settings.autoCreditPayday) {
    return noOp;
  }

  const amount = getExpectedPaycheckAmount(state.settings);
  if (amount <= 0) {
    return noOp;
  }

  const todayDate = parseDateKeyLocal(todayKey);
  if (getPaydayMatchKey(state.settings, todayDate) !== todayKey) {
    return noOp;
  }

  if (state.lastPaydayCheckInKey === todayKey) {
    return noOp;
  }

  const targetSourceId = resolvePayrollSourceId(state.settings, state.banks);
  const matchedBank =
    targetSourceId === 'cash'
      ? undefined
      : state.banks.find((b) => b.id === targetSourceId);

  const effectiveSourceId = matchedBank ? matchedBank.id : 'cash';
  const sourceLabel = matchedBank ? matchedBank.name : 'Cash';
  const savingsAllocation = getExpectedPaycheckSavingsSlice(state.settings);

  const refilledSnapshots: Array<{
    id: string;
    previousBalance: number;
    previousRefillKey?: string;
  }> = [];

  const nextEnvelopes = (state.envelopes || []).map((env) => {
    if (env.cadence !== 'per_payday') return env;
    refilledSnapshots.push({
      id: env.id,
      previousBalance: env.balance,
      previousRefillKey: env.lastRefillKey,
    });
    const nextBalance =
      env.rolloverMode === 'rollover'
        ? roundCurrency(env.balance + env.amountPerCycle)
        : roundCurrency(env.amountPerCycle);
    return {
      ...env,
      balance: nextBalance,
      lastRefillKey: todayKey,
    };
  });

  const entry: TransactionEntry = {
    id: makeUid('payday-auto'),
    type: 'wallet_deposit',
    amount,
    signedDelta: amount,
    appliedWalletDelta: amount,
    label: 'Auto Payroll Deposit',
    icon: 'dollar-sign',
    timestamp: new Date().toISOString(),
    dateKey: todayKey,
    paymentSourceId: effectiveSourceId,
    paymentSourceLabel: sourceLabel,
    isPaydayCheckIn: true,
    isAutoPayday: true,
    savingsDelta: savingsAllocation,
    previousPaydayCheckInKey: state.lastPaydayCheckInKey,
    refilledEnvelopeSnapshots:
      refilledSnapshots.length > 0 ? refilledSnapshots : undefined,
  };

  return {
    credited: true,
    amount,
    sourceLabel,
    nextState: {
      ...state,
      cashOnHand: matchedBank
        ? state.cashOnHand
        : roundCurrency(state.cashOnHand + amount),
      banks: matchedBank
        ? state.banks.map((b) =>
            b.id === matchedBank.id
              ? { ...b, balance: roundCurrency(b.balance + amount) }
              : b
          )
        : state.banks,
      envelopes: nextEnvelopes,
      monthlySaved: roundCurrency(state.monthlySaved + savingsAllocation),
      lastPaydayCheckInKey: todayKey,
      entries: [entry, ...state.entries],
    },
  };
}
