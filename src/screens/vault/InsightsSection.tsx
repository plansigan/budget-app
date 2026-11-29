import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { ActivityHistoryModal } from '../../components/ActivityHistoryModal';
import {
  AnimatedProgressBar,
  FadeSlideIn,
  ScalePressable,
} from '../../components/AnimatedPrimitives';
import { AppIcon, IconBadge } from '../../components/AppIcon';
import { SavingsCoachCard } from '../../components/SavingsCoachCard';
import { SpendingBreakdownCard } from '../../components/SpendingBreakdownCard';
import {
  useDailyBudget,
  useGoals,
  useThemePrefs,
  useWallet,
} from '../../context/BudgetContext';
import {
  getBudgetedInstallmentsTotal,
  getTotalMonthlyEnvelopes,
} from '../../state/budgetMath';
import { MonthlyArchiveSnapshot } from '../../types/budget';
import { triggerLightHaptic } from '../../utils/haptics';
import { formatMonthKeyLabel } from '../../utils/insightsEngine';
import { computeBudgetHealth } from '../../utils/savingsCoach';
import { formatEntryDateLocal } from '../../utils/transactionDisplay';

interface InsightsSectionProps {
  onOpenWrap: (archive?: MonthlyArchiveSnapshot | null) => void;
}

/**
 * Decluttered Insights tab: Wrap-Up, Spending Breakdown, Savings Coach,
 * collapsible Milestones & Score, and clean Activity History launcher.
 */
export const InsightsSection: React.FC<InsightsSectionProps> = ({
  onOpenWrap,
}) => {
  const { shade, formatVisiblePeso } = useThemePrefs();
  const { settings, envelopes, entries } = useDailyBudget();
  const { cashOnHand, banks, installments } = useWallet();
  const {
    monthlySaved,
    monthlyArchives,
  } = useGoals();

  const [selectedMonthKey, setSelectedMonthKey] = useState<string | null>(null);
  const [showAllActivity, setShowAllActivity] = useState(false);
  const [showBudgetHealth, setShowBudgetHealth] = useState(false);

  const sortedArchives = useMemo(
    () =>
      [...monthlyArchives].sort((a, b) =>
        b.monthKey.localeCompare(a.monthKey)
      ),
    [monthlyArchives]
  );

  const selectedArchive = useMemo(
    () => sortedArchives.find((a) => a.monthKey === selectedMonthKey) || null,
    [sortedArchives, selectedMonthKey]
  );

  const lastArchive = sortedArchives[0] || null;

  const extraMonthlyCommitments = useMemo(
    () =>
      getTotalMonthlyEnvelopes(envelopes, settings.salaryFrequency) +
      getBudgetedInstallmentsTotal(installments),
    [envelopes, settings.salaryFrequency, installments]
  );

  const filteredEntriesCount = useMemo(
    () =>
      !selectedArchive
        ? entries.length
        : entries.filter((e) =>
            formatEntryDateLocal(e).startsWith(selectedArchive.monthKey)
          ).length,
    [entries, selectedArchive]
  );

  const health = computeBudgetHealth(settings, extraMonthlyCommitments);
  const liquidTotal =
    Math.max(0, cashOnHand) +
    banks.reduce((sum, b) => sum + Math.max(0, b.balance), 0);
  const emergencyPct =
    health.emergencyTarget3Mo > 0
      ? Math.min(
          100,
          Math.round(
            (liquidTotal / Math.max(0.01, health.emergencyTarget3Mo)) * 100
          )
        )
      : 0;

  return (
    <FadeSlideIn triggerKey="insights-tab" distance={10} style={styles.sectionGap}>
      {sortedArchives.length > 0 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.monthStrip}
        >
          <ScalePressable
            onPress={() => {
              triggerLightHaptic();
              setSelectedMonthKey(null);
            }}
            style={[
              styles.monthChip,
              {
                backgroundColor:
                  selectedArchive === null ? shade.accent : shade.card,
                borderColor:
                  selectedArchive === null ? shade.accent : shade.border,
              },
            ]}
          >
            <Text
              style={[
                styles.monthChipText,
                {
                  color:
                    selectedArchive === null ? shade.accentText : shade.text,
                },
              ]}
            >
              This Month
            </Text>
          </ScalePressable>

          {sortedArchives.map((arch) => {
            const active = selectedArchive?.monthKey === arch.monthKey;
            return (
              <ScalePressable
                key={arch.monthKey}
                onPress={() => {
                  triggerLightHaptic();
                  setSelectedMonthKey(arch.monthKey);
                }}
                style={[
                  styles.monthChip,
                  {
                    backgroundColor: active ? shade.accent : shade.card,
                    borderColor: active ? shade.accent : shade.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.monthChipText,
                    { color: active ? shade.accentText : shade.text },
                  ]}
                >
                  {formatMonthKeyLabel(arch.monthKey)}
                </Text>
                <View
                  style={[
                    styles.monthGradeBadge,
                    {
                      backgroundColor: active
                        ? shade.positiveBtnBg
                        : shade.positiveSoft,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.monthGradeText,
                      { color: active ? '#FFFFFF' : shade.positive },
                    ]}
                  >
                    {arch.grade}
                  </Text>
                </View>
              </ScalePressable>
            );
          })}
        </ScrollView>
      )}

      <ScalePressable
        onPress={() => {
          triggerLightHaptic();
          onOpenWrap(selectedArchive);
        }}
        style={[
          styles.wrapTriggerCard,
          {
            backgroundColor: shade.heroBg,
            borderColor: shade.heroBorder,
          },
        ]}
      >
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={[styles.kicker, { color: shade.heroPositive }]}>
            {selectedArchive
              ? selectedArchive.monthTitle
              : 'MONTHLY REPORT CARD'}
          </Text>
          <Text style={[styles.wrapTriggerTitle, { color: shade.heroText }]}>
            {selectedArchive
              ? `Grade ${selectedArchive.grade} • ${selectedArchive.savingsRatePct}% Saved`
              : 'View Your Monthly Wrap-Up'}
          </Text>
          {selectedArchive ? (
            <View style={styles.archivePillsRow}>
              <View
                style={[
                  styles.archiveStatPill,
                  { backgroundColor: shade.heroSurface },
                ]}
              >
                <Text
                  style={[
                    styles.archiveStatText,
                    { color: shade.heroPositive },
                  ]}
                >
                  Saved {formatVisiblePeso(selectedArchive.totalSaved)}
                </Text>
              </View>
              <View
                style={[
                  styles.archiveStatPill,
                  { backgroundColor: shade.heroSurface },
                ]}
              >
                <Text style={[styles.archiveStatText, { color: shade.heroText }]}>
                  Spent {formatVisiblePeso(selectedArchive.totalSpent)}
                </Text>
              </View>
            </View>
          ) : lastArchive ? (
            <Text style={[styles.microSub, { color: shade.heroMuted }]}>
              vs {formatMonthKeyLabel(lastArchive.monthKey)} ({lastArchive.grade}):{' '}
              {formatVisiblePeso(monthlySaved)} vs{' '}
              {formatVisiblePeso(lastArchive.totalSaved)} saved ›
            </Text>
          ) : (
            <Text style={[styles.microSub, { color: shade.heroMuted }]}>
              Completed months archive automatically at month-end ›
            </Text>
          )}
        </View>
        <IconBadge
          name="award"
          size={22}
          color={shade.heroPositive}
          bg={shade.heroSurface}
          boxSize={46}
        />
      </ScalePressable>

      <SpendingBreakdownCard
        monthKey={selectedArchive?.monthKey}
        monthLabel={
          selectedArchive
            ? formatMonthKeyLabel(selectedArchive.monthKey)
            : undefined
        }
      />

      {/* Personalized Coach Card moved cleanly out of TodayScreen */}
      <SavingsCoachCard />

      {/* Collapsible Milestones, Score & Health Card */}
      <View
        style={[
          styles.accordionCard,
          { backgroundColor: shade.card, borderColor: shade.border },
        ]}
      >
        <ScalePressable
          onPress={() => {
            triggerLightHaptic();
            setShowBudgetHealth((v) => !v);
          }}
          style={styles.accordionHeader}
        >
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={[styles.accordionTitle, { color: shade.text }]}>
              Budget Health & Safety Fund
            </Text>
            <Text style={[styles.accordionSub, { color: shade.muted }]}>
              {health.billsPct}% bills • {health.savingsPct}% save • {emergencyPct}% safety fund
            </Text>
          </View>
          <AppIcon
            name={showBudgetHealth ? 'chevron-down' : 'chevron-right'}
            size={18}
            color={shade.muted}
          />
        </ScalePressable>

        {showBudgetHealth && (
          <View
            style={[styles.accordionBody, { borderTopColor: shade.border }]}
          >
            <View style={styles.rowBetween}>
              <Text style={[styles.healthTitle, { color: shade.text }]}>
                Monthly Split
              </Text>
              <Text style={[styles.microSub, { color: shade.muted }]}>
                Goal: 50% bills / 20% save
              </Text>
            </View>

            <View style={[styles.splitBar, { backgroundColor: shade.surface }]}>
              <View
                style={[
                  styles.splitSeg,
                  {
                    width: `${health.billsPct}%`,
                    backgroundColor: shade.muted,
                  },
                ]}
              />
              <View
                style={[
                  styles.splitSeg,
                  {
                    width: `${health.savingsPct}%`,
                    backgroundColor: shade.positive,
                  },
                ]}
              />
              <View
                style={[
                  styles.splitSeg,
                  {
                    width: `${health.dailyPct}%`,
                    backgroundColor: shade.dopamine,
                  },
                ]}
              />
            </View>

            <View style={styles.splitLegendRow}>
              <Text style={[styles.legendItem, { color: shade.muted }]}>
                Bills & Plan {health.billsPct}%
              </Text>
              <Text style={[styles.legendItem, { color: shade.positive }]}>
                Save {health.savingsPct}%
              </Text>
              <Text style={[styles.legendItem, { color: shade.dopamine }]}>
                Daily {health.dailyPct}%
              </Text>
            </View>

            <View style={[styles.efDivider, { backgroundColor: shade.border }]} />

            <View style={styles.rowBetween}>
              <View style={styles.inlineRow}>
                <AppIcon name="shield" size={14} color={shade.positive} />
                <Text style={[styles.healthTitle, { color: shade.text }]}>
                  3-Month Safety Fund
                </Text>
              </View>
              <Text style={[styles.treatRowMeta, { color: shade.positive }]}>
                {emergencyPct}%
              </Text>
            </View>
            <Text style={[styles.microSub, { color: shade.muted }]}>
              {formatVisiblePeso(liquidTotal)} Cash & Banks /{' '}
              {formatVisiblePeso(health.emergencyTarget3Mo)} target
            </Text>
            <AnimatedProgressBar
              percentage={emergencyPct}
              trackColor={shade.surface}
              fillColor={shade.positive}
              height={7}
            />
          </View>
        )}
      </View>

      {/* Single Spacious Activity History Launcher */}
      <ScalePressable
        onPress={() => {
          triggerLightHaptic();
          setShowAllActivity(true);
        }}
        style={[
          styles.historyCard,
          { backgroundColor: shade.card, borderColor: shade.border },
        ]}
      >
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={[styles.accordionTitle, { color: shade.text }]}>
            Activity History
          </Text>
          <Text style={[styles.accordionSub, { color: shade.muted }]}>
            Search & filter{' '}
            {selectedArchive
              ? `${filteredEntriesCount} ${
                  filteredEntriesCount === 1 ? 'logged entry' : 'logged entries'
                } in ${formatMonthKeyLabel(selectedArchive.monthKey)}`
              : `all ${entries.length} ${
                  entries.length === 1 ? 'logged entry' : 'logged entries'
                }`}
          </Text>
        </View>
        <AppIcon name="chevron-right" size={18} color={shade.muted} />
      </ScalePressable>

      <ActivityHistoryModal
        visible={showAllActivity}
        initialMonthKey={selectedArchive?.monthKey ?? null}
        onClose={() => setShowAllActivity(false)}
      />
    </FadeSlideIn>
  );
};

const styles = StyleSheet.create({
  sectionGap: {
    gap: 14,
  },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  kicker: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  wrapTriggerCard: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  wrapTriggerTitle: {
    fontSize: 17,
    fontWeight: '800',
  },
  microSub: {
    fontSize: 12,
  },
  accordionCard: {
    borderRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
  },
  accordionHeader: {
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  accordionTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  accordionSub: {
    fontSize: 12,
    fontWeight: '600',
  },
  accordionBody: {
    borderTopWidth: 1,
    padding: 16,
    gap: 10,
  },
  historyCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  healthTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  splitBar: {
    height: 9,
    borderRadius: 999,
    overflow: 'hidden',
    flexDirection: 'row',
  },
  splitSeg: {
    height: '100%',
  },
  splitLegendRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  legendItem: {
    fontSize: 11,
    fontWeight: '700',
  },
  efDivider: {
    height: 1,
    marginVertical: 2,
  },
  treatRowMeta: {
    fontSize: 12,
    fontWeight: '700',
  },
  milestoneGrid: {
    gap: 8,
  },
  milestoneRow: {
    flexDirection: 'row',
    gap: 8,
  },
  milestoneCard: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    gap: 6,
  },
  milestoneState: {
    fontSize: 10,
    fontWeight: '800',
  },
  milestoneBadge: {
    fontSize: 12,
    fontWeight: '800',
  },
  milestoneHint: {
    fontSize: 11,
    lineHeight: 16,
  },
  monthStrip: {
    flexDirection: 'row',
    gap: 8,
    paddingBottom: 2,
  },
  monthChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  monthChipText: {
    fontSize: 12,
    fontWeight: '800',
  },
  monthGradeBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  monthGradeText: {
    fontSize: 10,
    fontWeight: '900',
  },
  archivePillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 2,
  },
  archiveStatPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  archiveStatText: {
    fontSize: 11,
    fontWeight: '800',
  },
});
