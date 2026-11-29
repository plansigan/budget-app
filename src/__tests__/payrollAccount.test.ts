import { describe, expect, it } from 'vitest';
import { applyAutoPaydayCreditIfDue } from '../state/autoPayday';
import { budgetReducer } from '../state/budgetReducer';
import { createNewUserState, PersistedBudgetState } from '../state/defaults';
import { normalizePersistedState } from '../state/persistence';
import { resolvePayrollSourceId } from '../types/budget';

function makePayrollState(
  overrides: Partial<PersistedBudgetState> = {}
): PersistedBudgetState {
  const base = createNewUserState('2026-04-15');
  return {
    ...base,
    hasCompletedOnboarding: true,
    cashOnHand: 1000,
    banks: [
      { id: 'bank-bpi', name: 'BPI', balance: 5000 },
      { id: 'bank-gcash', name: 'GCash', balance: 1200 },
    ],
    settings: {
      ...base.settings,
      monthlyIncome: 40000,
      monthlySavingsGoal: 6000,
      salaryFrequency: 2,
      payday1: 15,
      payday2: 30,
      payrollSourceId: 'bank-gcash',
      autoCreditPayday: true,
    },
    ...overrides,
  };
}

describe('Designated Payroll Account & Auto-Credit', () => {
  it('resolves payrollSourceId with fallback to first bank or cash', () => {
    const banks = [
      { id: 'bank-bpi', name: 'BPI', balance: 100 },
      { id: 'bank-gcash', name: 'GCash', balance: 200 },
    ];
    expect(resolvePayrollSourceId({ payrollSourceId: 'cash' }, banks)).toBe(
      'cash'
    );
    expect(
      resolvePayrollSourceId({ payrollSourceId: 'bank-gcash' }, banks)
    ).toBe('bank-gcash');
    expect(
      resolvePayrollSourceId({ payrollSourceId: 'bank-missing' }, banks)
    ).toBe('bank-bpi');
    expect(
      resolvePayrollSourceId({ payrollSourceId: 'bank-missing' }, [])
    ).toBe('cash');
  });

  it('updates and preserves payroll settings via UPDATE_SALARY_SCHEDULE', () => {
    let state = makePayrollState();
    state = budgetReducer(state, {
      type: 'UPDATE_SALARY_SCHEDULE',
      frequency: 1,
      payday1: 25,
      payday2: 30,
    });
    expect(state.settings.salaryFrequency).toBe(1);
    expect(state.settings.payday1).toBe(25);
    expect(state.settings.payrollSourceId).toBe('bank-gcash');
    expect(state.settings.autoCreditPayday).toBe(true);

    state = budgetReducer(state, {
      type: 'UPDATE_SALARY_SCHEDULE',
      frequency: 2,
      payday1: 15,
      payday2: 30,
      payrollSourceId: 'cash',
      autoCreditPayday: false,
    });
    expect(state.settings.payrollSourceId).toBe('cash');
    expect(state.settings.autoCreditPayday).toBe(false);
  });

  it('falls back payrollSourceId when the designated payroll bank is removed', () => {
    let state = makePayrollState();
    // Removing a non-payroll bank preserves payrollSourceId
    state = budgetReducer(state, { type: 'REMOVE_BANK', bankId: 'bank-bpi' });
    expect(state.settings.payrollSourceId).toBe('bank-gcash');

    // Removing the payroll bank falls back to cash when no banks remain
    state = budgetReducer(state, { type: 'REMOVE_BANK', bankId: 'bank-gcash' });
    expect(state.banks).toHaveLength(0);
    expect(state.settings.payrollSourceId).toBe('cash');

    // Removing the payroll bank falls back to the first remaining bank
    let multi = makePayrollState();
    multi = budgetReducer(multi, { type: 'REMOVE_BANK', bankId: 'bank-gcash' });
    expect(multi.settings.payrollSourceId).toBe('bank-bpi');
  });

  it('normalizes legacy and invalid payroll settings in normalizePersistedState', () => {
    const legacy = normalizePersistedState({
      banks: [{ id: 'bank-union', name: 'UnionBank', balance: 500 }],
      settings: {
        monthlyIncome: 30000,
        fixedBills: 10000,
        monthlySavingsGoal: 4000,
        salaryFrequency: 2,
        payday1: 15,
        payday2: 30,
      },
    });
    expect(legacy.settings.payrollSourceId).toBeUndefined();
    expect(legacy.settings.autoCreditPayday).toBe(false);
    expect(resolvePayrollSourceId(legacy.settings, legacy.banks)).toBe(
      'bank-union'
    );

    const invalidPayroll = normalizePersistedState({
      banks: [{ id: 'bank-union', name: 'UnionBank', balance: 500 }],
      settings: {
        monthlyIncome: 30000,
        fixedBills: 10000,
        monthlySavingsGoal: 4000,
        salaryFrequency: 2,
        payday1: 15,
        payday2: 30,
        payrollSourceId: 'deleted-bank',
        autoCreditPayday: true,
      },
    });
    expect(invalidPayroll.settings.payrollSourceId).toBeUndefined();
    expect(invalidPayroll.settings.autoCreditPayday).toBe(true);

    const cashPayroll = normalizePersistedState({
      banks: [{ id: 'bank-union', name: 'UnionBank', balance: 500 }],
      settings: {
        monthlyIncome: 30000,
        fixedBills: 10000,
        monthlySavingsGoal: 4000,
        salaryFrequency: 2,
        payday1: 15,
        payday2: 30,
        payrollSourceId: 'cash',
      },
    });
    expect(cashPayroll.settings.payrollSourceId).toBe('cash');
  });

  it('auto-credits designated payroll bank on payday, prevents duplicates, and supports lossless UNDO_ENTRY', () => {
    const initial = makePayrollState({
      envelopes: [
        {
          id: 'env-food',
          name: 'Food',
          icon: 'coffee',
          amountPerCycle: 3000,
          cadence: 'per_payday',
          rolloverMode: 'rollover',
          balance: 400,
        },
        {
          id: 'env-transpo',
          name: 'Ride',
          icon: 'navigation',
          amountPerCycle: 1000,
          cadence: 'per_payday',
          rolloverMode: 'reset',
          balance: 250,
        },
      ],
    });

    // Non-payday: no-op
    const nonPayday = applyAutoPaydayCreditIfDue(initial, '2026-04-14');
    expect(nonPayday.credited).toBe(false);
    expect(nonPayday.nextState).toBe(initial);

    // Disabled toggle: no-op
    const disabled = applyAutoPaydayCreditIfDue(
      {
        ...initial,
        settings: { ...initial.settings, autoCreditPayday: false },
      },
      '2026-04-15'
    );
    expect(disabled.credited).toBe(false);

    // Not onboarded: no-op
    const notOnboarded = applyAutoPaydayCreditIfDue(
      { ...initial, hasCompletedOnboarding: false },
      '2026-04-15'
    );
    expect(notOnboarded.credited).toBe(false);

    // Due on payday (15th): credits GCash by 20,000, savings by 3,000, refills envelopes
    const res = applyAutoPaydayCreditIfDue(initial, '2026-04-15');
    expect(res.credited).toBe(true);
    expect(res.amount).toBe(20000);
    expect(res.sourceLabel).toBe('GCash');
    expect(
      res.nextState.banks.find((b) => b.id === 'bank-gcash')?.balance
    ).toBe(21200);
    expect(res.nextState.monthlySaved).toBe(3000);
    expect(res.nextState.lastPaydayCheckInKey).toBe('2026-04-15');
    expect(res.nextState.envelopes[0].balance).toBe(3400);
    expect(res.nextState.envelopes[1].balance).toBe(1000);
    expect(res.nextState.entries[0].isPaydayCheckIn).toBe(true);
    expect(res.nextState.entries[0].isAutoPayday).toBe(true);

    // Idempotent on same day
    const secondRun = applyAutoPaydayCreditIfDue(res.nextState, '2026-04-15');
    expect(secondRun.credited).toBe(false);

    // Lossless UNDO_ENTRY reverses bank, savings, score, envelopes, and lastPaydayCheckInKey
    const undone = budgetReducer(res.nextState, {
      type: 'UNDO_ENTRY',
      entryId: res.nextState.entries[0].id,
    });
    expect(undone.banks.find((b) => b.id === 'bank-gcash')?.balance).toBe(1200);
    expect(undone.monthlySaved).toBe(0);
    expect(undone.lastPaydayCheckInKey).toBe('');
    expect(undone.envelopes[0].balance).toBe(400);
    expect(undone.envelopes[1].balance).toBe(250);
    expect(undone.entries).toHaveLength(0);
  });

  it('auto-credits Cash when payrollSourceId is cash', () => {
    const state = makePayrollState({
      settings: {
        ...makePayrollState().settings,
        payrollSourceId: 'cash',
      },
    });
    const next = budgetReducer(state, {
      type: 'APPLY_AUTO_PAYDAY',
      todayKey: '2026-04-30',
    });
    expect(next.cashOnHand).toBe(21000);
    expect(next.entries[0].paymentSourceId).toBe('cash');
    expect(next.entries[0].paymentSourceLabel).toBe('Cash');
  });
});
