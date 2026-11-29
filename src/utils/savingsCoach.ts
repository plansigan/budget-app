import {
  BankAccount,
  BillItem,
  BudgetSettings,
  CreditCardAccount,
  TransactionEntry,
  TreatVaultItem,
  getDaysUntilDayOfMonth,
} from '../types/budget';
import { formatPesoDisplay } from './numberFormat';

export type CoachCategory =
  | 'Budget Health'
  | 'Saving Tip'
  | 'Card Alert'
  | 'Daily Pace'
  | 'Emergency Fund'
  | 'Habit';

export interface CoachTip {
  id: string;
  category: CoachCategory;
  icon: string;
  title: string;
  body: string;
  tone: 'positive' | 'dopamine' | 'warning' | 'neutral';
}

export interface CoachStateInput {
  settings: BudgetSettings;
  monthlySaved: number;
  baseDailyAllowance: number;
  safeToSpendToday: number;
  cashOnHand: number;
  banks: BankAccount[];
  creditCards: CreditCardAccount[];
  treats: TreatVaultItem[];
  entries: TransactionEntry[];
  streakDays: number;
  privacyMode?: boolean;
  billItems?: BillItem[];
  currentMonthKey?: string;
}

export interface BudgetHealthMetrics {
  billsPct: number;
  savingsPct: number;
  dailyPct: number;
  emergencyTarget3Mo: number;
  emergencyTarget6Mo: number;
}

function round2(val: number): number {
  if (!Number.isFinite(val)) return 0;
  const r = Math.round(val * 100) / 100;
  return r === 0 ? 0 : r;
}

/**
 * Calculates 50/30/20 style allocation percentages and Emergency Fund targets
 * using safe guards against zero monthly income.
 */
export function computeBudgetHealth(
  settings: BudgetSettings,
  extraMonthlyCommitments: number = 0
): BudgetHealthMetrics {
  const income = Math.max(0, settings.monthlyIncome);
  const bills =
    Math.max(0, settings.fixedBills) + Math.max(0, extraMonthlyCommitments);
  const savings = Math.max(0, settings.monthlySavingsGoal);
  const emergencyTarget3Mo = round2(bills * 3);
  const emergencyTarget6Mo = round2(bills * 6);

  if (income <= 0) {
    return {
      billsPct: 0,
      savingsPct: 0,
      dailyPct: 0,
      emergencyTarget3Mo,
      emergencyTarget6Mo,
    };
  }

  const safeIncome = Math.max(0.01, income);
  const billsPct = Math.min(100, Math.round((bills / safeIncome) * 100));
  const savingsPct = Math.min(
    Math.max(0, 100 - billsPct),
    Math.round((savings / safeIncome) * 100)
  );
  const dailyPct = Math.max(0, 100 - billsPct - savingsPct);

  return {
    billsPct,
    savingsPct,
    dailyPct,
    emergencyTarget3Mo,
    emergencyTarget6Mo,
  };
}

const CURATED_HABIT_TIPS: CoachTip[] = [
  {
    id: 'habit-24h-rule',
    category: 'Habit',
    icon: 'clock',
    title: 'Use the 24-hour cart rule',
    body: 'Wait one day before buying anything online. Half the time you will realize you do not even want it anymore.',
    tone: 'dopamine',
  },
  {
    id: 'habit-separate-bank',
    category: 'Saving Tip',
    icon: 'briefcase',
    title: 'Keep savings out of sight',
    body: 'Move saved pesos into a separate high-yield bank account so daily expenses never accidentally eat your savings.',
    tone: 'positive',
  },
  {
    id: 'habit-payday-first',
    category: 'Habit',
    icon: 'calendar',
    title: 'Pay yourself first on payday',
    body: 'Transfer your savings slice right when your salary lands instead of waiting to see what is left at month end.',
    tone: 'positive',
  },
  {
    id: 'habit-small-leaks',
    category: 'Saving Tip',
    icon: 'coffee',
    title: 'Watch the ₱150 daily leaks',
    body: 'Skipping two ₱150 food deliveries a week saves ₱1,200 a month or ₱14,400 a year.',
    tone: 'dopamine',
  },
  {
    id: 'habit-subs-audit',
    category: 'Budget Health',
    icon: 'scissors',
    title: 'Audit subscriptions once a month',
    body: 'Cancel one app or streaming plan you barely opened this month and add that exact amount to your Savings Jar.',
    tone: 'neutral',
  },
  {
    id: 'habit-baon-twice',
    category: 'Habit',
    icon: 'package',
    title: 'Pack lunch twice a week',
    body: 'Bringing food from home just 2 days a week easily saves ₱1,000+ every month with zero stress.',
    tone: 'positive',
  },
  {
    id: 'habit-installment-trap',
    category: 'Card Alert',
    icon: 'credit-card',
    title: 'Treat 0% installments like cash',
    body: 'Only split a purchase if you could pay the full price today without touching your bills or emergency savings.',
    tone: 'neutral',
  },
  {
    id: 'habit-roundup',
    category: 'Saving Tip',
    icon: 'moon',
    title: 'End Day & Save nightly',
    body: 'Even saving ₱50 from an under-budget day builds momentum. Tap End Day & Save before you sleep.',
    tone: 'positive',
  },
  {
    id: 'habit-windfall-split',
    category: 'Saving Tip',
    icon: 'gift',
    title: 'Use the 50/50 bonus rule',
    body: 'Whenever you get a bonus or unexpected cash, save half right away and enjoy the other half guilt-free.',
    tone: 'dopamine',
  },
  {
    id: 'habit-weekly-check',
    category: 'Habit',
    icon: 'calendar',
    title: 'Check your Mon to Sun belt nightly',
    body: 'A quick 10-second check at night keeps your streak alive and catches forgotten cash spends early.',
    tone: 'neutral',
  },
];

/**
 * Builds prioritized personalized advice using real Philippine Peso numbers first,
 * followed by practical saving habits.
 */
export function generatePersonalizedTips(
  input: CoachStateInput,
  now: Date = new Date()
): CoachTip[] {
  const tips: CoachTip[] = [];
  const health = computeBudgetHealth(input.settings);
  const peso = (amt: number) =>
    formatPesoDisplay(amt, Boolean(input.privacyMode));
  const liquidTotal = round2(
    Math.max(0, input.cashOnHand) +
      input.banks.reduce((sum, b) => sum + Math.max(0, b.balance), 0)
  );

  // 1. Urgent credit card cut-off alerts (within 5 days)
  for (const card of input.creditCards) {
    if (card.used > 0) {
      const daysLeft = getDaysUntilDayOfMonth(card.cutoffDay, now);
      if (daysLeft <= 5) {
        tips.push({
          id: `card-cutoff-${card.id}`,
          category: 'Card Alert',
          icon: 'credit-card',
          title: `${card.name} cut-off ${daysLeft === 0 ? 'is today' : `in ${daysLeft}d`}`,
          body: `You have ${peso(card.used)} used on ${card.name}. Paying the statement in full avoids around 3% monthly interest.`,
          tone: 'warning',
        });
      }
    }
  }

  // 2. Credit card utilization warning (>= 30%)
  for (const card of input.creditCards) {
    const safeLimit = Math.max(0.01, card.limit);
    const usedRatio = card.used / safeLimit;
    if (card.limit > 0 && usedRatio >= 0.3) {
      const pct = Math.round(usedRatio * 100);
      tips.push({
        id: `card-util-${card.id}`,
        category: 'Card Alert',
        icon: 'bar-chart-2',
        title: `${card.name} is at ${pct}% of its limit`,
        body: 'Keeping card usage under 30% gives you breathing room and protects your monthly cash flow.',
        tone: 'warning',
      });
    }
  }

  // 2b. Upcoming unpaid fixed bills due within 5 days (handles cross-month wraps cleanly)
  const year = now.getFullYear();
  const monthIdx = now.getMonth();
  const todayDay = now.getDate();
  const daysInThisMonth = new Date(year, monthIdx + 1, 0).getDate();
  const nextMonthDate = new Date(year, monthIdx + 1, 1);
  const nextMonthKey = `${nextMonthDate.getFullYear()}-${String(nextMonthDate.getMonth() + 1).padStart(2, '0')}`;
  const activeMonthKey =
    input.currentMonthKey ||
    `${year}-${String(monthIdx + 1).padStart(2, '0')}`;

  for (const bill of input.billItems || []) {
    if (typeof bill.dueDay !== 'number') continue;
    const clampedTarget = Math.max(1, Math.min(31, Math.round(bill.dueDay)));
    const effectiveThisMonth = Math.min(clampedTarget, daysInThisMonth);
    const targetMonthKey =
      effectiveThisMonth >= todayDay ? activeMonthKey : nextMonthKey;

    if (bill.lastPaidMonth !== targetMonthKey) {
      const daysLeft = getDaysUntilDayOfMonth(bill.dueDay, now);
      if (daysLeft <= 5) {
        tips.push({
          id: `bill-due-${bill.id}`,
          category: 'Budget Health',
          icon: bill.icon || 'file-text',
          title: `${bill.name} due ${daysLeft === 0 ? 'today' : `in ${daysLeft}d`}`,
          body: `Estimated ${peso(bill.amount)}. Mark it paid in Budget or Today once settled to keep wallet balances accurate.`,
          tone: 'warning',
        });
      }
    }
  }

  // 3. Daily pacing projection
  if (input.safeToSpendToday > 0) {
    const projectedMonth = round2(input.safeToSpendToday * 30);
    tips.push({
      id: 'daily-pace-positive',
      category: 'Daily Pace',
      icon: 'zap',
      title: `${peso(input.safeToSpendToday)} safe today`,
      body: `Keeping ${peso(input.safeToSpendToday)} unused per day equals ${peso(projectedMonth)} in a month. Tap End Day & Save tonight!`,
      tone: 'positive',
    });
  } else {
    tips.push({
      id: 'daily-pace-reset',
      category: 'Daily Pace',
      icon: 'sun',
      title: 'Over today? Tomorrow resets clean',
      body: 'Trim ₱100 from food delivery or snacks tomorrow to bounce right back.',
      tone: 'neutral',
    });
  }

  // 4. Budget Health (50/30/20 check)
  if (input.settings.monthlyIncome > 0) {
    if (health.savingsPct < 20) {
      const target20 = round2(input.settings.monthlyIncome * 0.2);
      tips.push({
        id: 'health-savings-boost',
        category: 'Budget Health',
        icon: 'target',
        title: `Saving ${health.savingsPct}% of your pay`,
        body: `Great start! A 20% target on your pay is ${peso(target20)}/month. Try raising your goal slowly by ₱500.`,
        tone: 'dopamine',
      });
    } else {
      tips.push({
        id: 'health-savings-strong',
        category: 'Budget Health',
        icon: 'award',
        title: `Strong ${health.savingsPct}% savings rate!`,
        body: `Your split is ${health.billsPct}% bills, ${health.savingsPct}% savings, and ${health.dailyPct}% daily cash. You are ahead of most earners.`,
        tone: 'positive',
      });
    }
  }

  // 5. Emergency fund progress check
  if (health.emergencyTarget3Mo > 0) {
    const pctCovered = Math.min(
      100,
      Math.round((liquidTotal / Math.max(0.01, health.emergencyTarget3Mo)) * 100)
    );
    if (liquidTotal < health.emergencyTarget3Mo) {
      tips.push({
        id: 'emergency-fund-target',
        category: 'Emergency Fund',
        icon: 'shield',
        title: `Starter safety net: ${peso(health.emergencyTarget3Mo)}`,
        body: `That covers 3 months of your ${peso(input.settings.fixedBills)} bills. Your Cash + Banks now cover ${pctCovered}%.`,
        tone: 'neutral',
      });
    } else {
      tips.push({
        id: 'emergency-fund-covered',
        category: 'Emergency Fund',
        icon: 'shield',
        title: '3-month safety net covered!',
        body: `Your ${peso(liquidTotal)} across Cash and Banks already covers 3 months of bills. Keep building toward 6 months (${peso(health.emergencyTarget6Mo)}).`,
        tone: 'positive',
      });
    }
  }

  return [...tips, ...CURATED_HABIT_TIPS];
}
