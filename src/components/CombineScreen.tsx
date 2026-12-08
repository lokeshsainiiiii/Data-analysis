import React, { useMemo, useState } from 'react';
import { t } from '../i18n/translations';
import {
  detectTableDateColumns,
  getNumericMetricColumnsForDateAggregate,
} from '../services/duckdbEngine';
import {
  ActiveJoinConfig,
  CombineTableSource,
  DateCombineMetrics,
  DateJoinType,
  JoinCandidateMetrics,
  JoinMode,
  JoinType,
  Language,
} from '../types/insight';

interface CombineScreenProps {
  language: Language;
  tables: CombineTableSource[];
  suggestions: JoinCandidateMetrics[];
  isComputingSuggestions: boolean;
  activeJoin: ActiveJoinConfig | null;
  joinMode: JoinMode;
  onChangeJoinMode: (mode: JoinMode) => void;
  hasSharedIdForSelectedPair: boolean;
  selectedLeftId: string;
  selectedRightId: string;
  selectedLeftKey: string;
  selectedRightKey: string;
  selectedJoinType: JoinType;
  currentMetrics: JoinCandidateMetrics | null;
  isEvaluatingJoin: boolean;
  previewResult: {
    viewName: string;
    viewSql: string;
    headers: string[];
    previewRows: Record<string, string>[];
    joinedRowCount: number;
  } | null;
  selectedLeftDateCol: string;
  selectedRightDateCol: string;
  selectedDateJoinType: DateJoinType;
  dateCombineMetrics: DateCombineMetrics | null;
  isEvaluatingDateJoin: boolean;
  datePreviewResult: {
    viewName: string;
    viewSql: string;
    headers: string[];
    previewRows: Record<string, string>[];
    joinedRowCount: number;
  } | null;
  joinError: string | null;
  onSelectSuggestion: (suggestion: JoinCandidateMetrics) => void;
  onChangeLeftTable: (id: string) => void;
  onChangeRightTable: (id: string) => void;
  onChangeLeftKey: (col: string) => void;
  onChangeRightKey: (col: string) => void;
  onChangeJoinType: (jt: JoinType) => void;
  onChangeLeftDateCol: (col: string) => void;
  onChangeRightDateCol: (col: string) => void;
  onChangeDateJoinType: (jt: DateJoinType) => void;
  onSwapTables: () => void;
  onAcceptJoin: () => Promise<void>;
  onSkipCombine: () => void;
  onBackToConnect: () => void;
}

export const CombineScreen: React.FC<CombineScreenProps> = ({
  language,
  tables,
  suggestions,
  isComputingSuggestions,
  activeJoin,
  joinMode,
  onChangeJoinMode,
  hasSharedIdForSelectedPair,
  selectedLeftId,
  selectedRightId,
  selectedLeftKey,
  selectedRightKey,
  selectedJoinType,
  currentMetrics,
  isEvaluatingJoin,
  previewResult,
  selectedLeftDateCol,
  selectedRightDateCol,
  selectedDateJoinType,
  dateCombineMetrics,
  isEvaluatingDateJoin,
  datePreviewResult,
  joinError,
  onSelectSuggestion,
  onChangeLeftTable,
  onChangeRightTable,
  onChangeLeftKey,
  onChangeRightKey,
  onChangeJoinType,
  onChangeLeftDateCol,
  onChangeRightDateCol,
  onChangeDateJoinType,
  onSwapTables,
  onAcceptJoin,
  onSkipCombine,
  onBackToConnect,
}) => {
  const [copiedSql, setCopiedSql] = useState(false);
  const [accepting, setAccepting] = useState(false);

  const leftTable = tables.find((tbl) => tbl.id === selectedLeftId) ?? tables[0] ?? null;
  const rightTable = tables.find((tbl) => tbl.id === selectedRightId) ?? tables[1] ?? null;

  const leftDateCols = useMemo(
    () => (leftTable ? detectTableDateColumns(leftTable) : []),
    [leftTable]
  );
  const rightDateCols = useMemo(
    () => (rightTable ? detectTableDateColumns(rightTable) : []),
    [rightTable]
  );
  const bothHaveDateCols = leftDateCols.length > 0 && rightDateCols.length > 0;

  const leftAggMetrics = useMemo(
    () =>
      leftTable && selectedLeftDateCol
        ? getNumericMetricColumnsForDateAggregate(leftTable, selectedLeftDateCol)
        : [],
    [leftTable, selectedLeftDateCol]
  );
  const rightAggMetrics = useMemo(
    () =>
      rightTable && selectedRightDateCol
        ? getNumericMetricColumnsForDateAggregate(rightTable, selectedRightDateCol)
        : [],
    [rightTable, selectedRightDateCol]
  );

  const activePreview = joinMode === 'date_aggregate' ? datePreviewResult : previewResult;

  const handleCopyViewSql = () => {
    if (!activePreview?.viewSql) return;
    navigator.clipboard?.writeText(activePreview.viewSql).catch(() => {});
    setCopiedSql(true);
    setTimeout(() => setCopiedSql(false), 1500);
  };

  const handleAccept = async () => {
    setAccepting(true);
    try {
      await onAcceptJoin();
    } finally {
      setAccepting(false);
    }
  };

  if (tables.length < 2) {
    return (
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-8 py-10 space-y-6">
        <div className="bg-surface-container-lowest dark:bg-inverse-surface border border-outline-variant dark:border-outline/50 rounded-xl p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-surface-container-low dark:bg-surface-container-high/15 text-primary dark:text-inverse-primary flex items-center justify-center mx-auto">
            <span className="material-symbols-outlined text-[26px]">join_inner</span>
          </div>
          <h1 className="text-[22px] font-bold text-on-surface dark:text-inverse-on-surface">
            {t(language, 'combineTitle')}
          </h1>
          <p className="text-[14px] text-on-surface-variant dark:text-surface-variant max-w-md mx-auto">
            {t(language, 'combineNeedTwo')}
          </p>
          <div className="flex items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={onBackToConnect}
              className="px-4 py-2 rounded-lg border border-outline-variant dark:border-outline/50 text-[13px] font-medium"
            >
              {t(language, 'backToConnect')}
            </button>
            <button
              type="button"
              onClick={onSkipCombine}
              className="px-4 py-2 rounded-lg bg-primary-container text-on-primary text-[13px] font-medium hover:bg-primary"
            >
              {t(language, 'continueToClean')}
            </button>
          </div>
        </div>
      </main>
    );
  }

  const matchPct =
    joinMode === 'date_aggregate'
      ? dateCombineMetrics?.dateMatchPercentage ?? 0
      : currentMetrics?.matchPercentage ?? 0;
  const unmatchedLeft = currentMetrics?.unmatchedLeftRows ?? 0;
  const unmatchedRight = currentMetrics?.unmatchedRightRows ?? 0;
  const matchedLeft = currentMetrics?.matchedLeftRows ?? 0;
  const sameTableSelected = Boolean(leftTable && rightTable && leftTable.id === rightTable.id);
  const isDateMode = joinMode === 'date_aggregate';

  return (
    <main className="flex-1 w-full max-w-7xl mx-auto px-4 md:px-8 py-6 pb-28 space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-[24px] md:text-[32px] font-bold tracking-tight text-on-surface dark:text-inverse-on-surface">
            {t(language, 'combineTitle')}
          </h1>
          <p className="text-[14px] text-on-surface-variant dark:text-surface-variant">
            {t(language, 'combineSubtitle')}
          </p>
        </div>
        <div className="text-[12px] text-on-surface-variant dark:text-surface-variant flex items-center gap-2 whitespace-nowrap">
          <span className="font-mono tabular-nums font-semibold text-on-surface dark:text-inverse-on-surface">
            {tables.length} {t(language, 'tablesLoaded')}
          </span>
          <span aria-hidden="true">·</span>
          <span>{t(language, 'overlapComputedInDuckdb')}</span>
        </div>
      </div>

      {/* Active Join Status Notice if already saved */}
      {activeJoin && activeJoin.status === 'accepted' && (
        <div className="rounded-xl bg-secondary-container/40 dark:bg-secondary/15 border border-secondary/30 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-[13px] text-on-surface dark:text-inverse-on-surface">
            <span className="material-symbols-outlined text-[18px] text-secondary dark:text-secondary-fixed">
              check_circle
            </span>
            <span>
              {language === 'hi' ? (
                <>
                  सक्रिय SQL व्यू <code className="font-mono font-semibold">{activeJoin.viewName}</code>{' '}
                  <strong>{activeJoin.leftTableDisplayName}</strong> और{' '}
                  <strong>{activeJoin.rightTableDisplayName}</strong> को{' '}
                  <code className="font-mono font-semibold">
                    {activeJoin.leftKey} = {activeJoin.rightKey}
                  </code>{' '}
                  पर जोड़ता है ({activeJoin.matchPercentage}% मिलान · {activeJoin.joinedRowCount} पंक्तियाँ)।
                </>
              ) : (
                <>
                  Active SQL view <code className="font-mono font-semibold">{activeJoin.viewName}</code> combines{' '}
                  <strong>{activeJoin.leftTableDisplayName}</strong> and{' '}
                  <strong>{activeJoin.rightTableDisplayName}</strong> on{' '}
                  <code className="font-mono font-semibold">
                    {activeJoin.leftKey} = {activeJoin.rightKey}
                  </code>{' '}
                  ({activeJoin.matchPercentage}% match · {activeJoin.joinedRowCount} rows).
                </>
              )}
            </span>
          </div>
          <span className="text-[12px] font-mono text-on-surface-variant dark:text-surface-variant">
            {t(language, 'savedInDuckdb')}
          </span>
        </div>
      )}

      {joinError && (
        <div className="rounded-xl bg-error-container text-on-error-container border border-error/30 p-4 text-[13px] flex items-center gap-2">
          <span className="material-symbols-outlined text-[18px]">error</span>
          <span>{joinError}</span>
        </div>
      )}

      {/* Offer "Combine by date" prominently when no shared ID exists and both tables have a date column */}
      {!isComputingSuggestions && !hasSharedIdForSelectedPair && bothHaveDateCols && !sameTableSelected && (
        <section
          aria-label="Combine by date recommendation"
          className={`rounded-xl border p-4 md:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 ${
            isDateMode
              ? 'bg-primary-fixed/30 dark:bg-primary-container/20 border-primary/50 dark:border-inverse-primary/50'
              : 'bg-tertiary-fixed/40 dark:bg-tertiary/15 border-tertiary/40'
          }`}
        >
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-primary-container/15 dark:bg-primary-container/30 text-primary dark:text-inverse-primary flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[22px]">calendar_month</span>
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-[15px] font-bold text-on-surface dark:text-inverse-on-surface">
                  {t(language, 'combineByDateOfferTitle')}
                </h2>
                {dateCombineMetrics && (
                  <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded bg-surface-container-lowest dark:bg-inverse-surface border border-outline-variant/60 tabular-nums">
                    {dateCombineMetrics.matchedDates} {t(language, 'datesWord')} matched ·{' '}
                    {dateCombineMetrics.singleTableDatesCount} {t(language, 'singleTableDatesLabel').toLowerCase()}
                  </span>
                )}
              </div>
              <p className="text-[13px] text-on-surface-variant dark:text-surface-variant">
                {t(language, 'combineByDateOfferDesc')}
              </p>
            </div>
          </div>

          <div className="shrink-0 flex items-center gap-2">
            {isDateMode ? (
              <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-primary-container text-on-primary text-[12px] font-semibold whitespace-nowrap">
                <span className="material-symbols-outlined text-[16px]">check</span>
                <span>{t(language, 'combineByDateActiveBadge')}</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => onChangeJoinMode('date_aggregate')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary-container text-on-primary hover:bg-primary text-[13px] font-semibold transition-colors whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[17px]">calendar_today</span>
                <span>{t(language, 'useCombineByDateBtn')}</span>
              </button>
            )}
          </div>
        </section>
      )}

      {/* Ranked DuckDB Join Suggestions */}
      <section aria-label="Suggested Joins" className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[15px] font-semibold text-on-surface dark:text-inverse-on-surface">
            {t(language, 'suggestedJoinsTitle')}
          </h2>
          <span className="text-[12px] text-on-surface-variant dark:text-surface-variant">
            {t(language, 'suggestedJoinsSub')}
          </span>
        </div>

        {isComputingSuggestions ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-24 rounded-xl bg-surface-container-low dark:bg-inverse-surface border border-outline-variant/60 animate-pulse"
              />
            ))}
          </div>
        ) : suggestions.length === 0 && !bothHaveDateCols ? (
          <div className="rounded-xl bg-surface-container-low dark:bg-surface-container-high/10 border border-outline-variant dark:border-outline/40 p-4 text-[13px] text-on-surface-variant dark:text-surface-variant">
            {t(language, 'noAutoOverlap')}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {bothHaveDateCols && leftTable && rightTable && (
              <button
                type="button"
                onClick={() => onChangeJoinMode('date_aggregate')}
                className={`text-left rounded-xl p-4 border transition-colors duration-150 flex flex-col justify-between gap-2.5 ${
                  isDateMode
                    ? 'bg-primary-fixed/35 dark:bg-primary-container/25 border-primary dark:border-inverse-primary'
                    : 'bg-surface-container-lowest dark:bg-inverse-surface border-outline-variant dark:border-outline/50 hover:bg-surface-container-low/70 dark:hover:bg-surface-container-high/15'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11px] font-medium text-primary dark:text-inverse-primary flex items-center gap-1">
                      <span className="material-symbols-outlined text-[14px]">calendar_month</span>
                      <span>
                        {t(language, 'combineByDateMode')} ·{' '}
                        <span className="font-mono">
                          {selectedLeftDateCol} = {selectedRightDateCol}
                        </span>
                      </span>
                    </div>
                    <div className="text-[14px] font-semibold text-on-surface dark:text-inverse-on-surface truncate mt-0.5">
                      {leftTable.displayName} ↔ {rightTable.displayName}
                    </div>
                  </div>
                  <span className="font-mono text-[13px] font-bold tabular-nums shrink-0 text-primary dark:text-inverse-primary">
                    {dateCombineMetrics ? `${dateCombineMetrics.dateMatchPercentage}%` : 'Daily'}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[12px] text-on-surface-variant dark:text-surface-variant tabular-nums">
                  <span>
                    {dateCombineMetrics
                      ? `${dateCombineMetrics.matchedDates} ${t(language, 'matchedWord')}`
                      : 'Daily totals'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {dateCombineMetrics
                      ? `${dateCombineMetrics.singleTableDatesCount} ${t(language, 'singleTableDatesLabel').toLowerCase()}`
                      : 'Cleaned dates'}
                  </span>
                </div>
              </button>
            )}

            {suggestions
              .filter((sug) => !(sug.isDateColumnPair && bothHaveDateCols && !hasSharedIdForSelectedPair))
              .slice(0, 6)
              .map((sug, idx) => {
                const isSelected =
                  !isDateMode &&
                  sug.leftTableId === selectedLeftId &&
                  sug.rightTableId === selectedRightId &&
                  sug.leftKey === selectedLeftKey &&
                  sug.rightKey === selectedRightKey;

                return (
                  <button
                    key={sug.id}
                    type="button"
                    onClick={() => onSelectSuggestion(sug)}
                    className={`text-left rounded-xl p-4 border transition-colors duration-150 flex flex-col justify-between gap-2.5 ${
                      isSelected
                        ? 'bg-primary-fixed/35 dark:bg-primary-container/25 border-primary dark:border-inverse-primary'
                        : 'bg-surface-container-lowest dark:bg-inverse-surface border-outline-variant dark:border-outline/50 hover:bg-surface-container-low/70 dark:hover:bg-surface-container-high/15'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[11px] font-medium text-on-surface-variant dark:text-surface-variant">
                          {idx === 0 ? t(language, 'bestMatch') : `${t(language, 'optionLabel')} ${idx + 1}`} ·{' '}
                          <span className="font-mono">
                            {sug.leftKey === sug.rightKey ? sug.leftKey : `${sug.leftKey} = ${sug.rightKey}`}
                          </span>
                        </div>
                        <div className="text-[14px] font-semibold text-on-surface dark:text-inverse-on-surface truncate mt-0.5">
                          {sug.leftTableDisplayName} ↔ {sug.rightTableDisplayName}
                        </div>
                      </div>
                      <span
                        className={`font-mono text-[13px] font-bold tabular-nums shrink-0 ${
                          sug.matchPercentage >= 70
                            ? 'text-secondary dark:text-secondary-fixed'
                            : sug.matchPercentage > 0
                            ? 'text-tertiary dark:text-tertiary-fixed-dim'
                            : 'text-error dark:text-error-container'
                        }`}
                      >
                        {sug.matchPercentage}%
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-[12px] text-on-surface-variant dark:text-surface-variant tabular-nums">
                      <span>{sug.matchedLeftRows} {t(language, 'matchedWord')}</span>
                      <span aria-hidden="true">·</span>
                      <span>{sug.unmatchedLeftRows} {t(language, 'unmatchedLeftWord')}</span>
                      <span aria-hidden="true">·</span>
                      <span>{sug.unmatchedRightRows} {t(language, 'unmatchedRightWord')}</span>
                    </div>
                  </button>
                );
              })}
          </div>
        )}
      </section>

      {/* Visual Diagram of Tables + Key / Date Mode Editor */}
      {leftTable && rightTable && (
        <section
          aria-label="Visual Join Diagram"
          className="bg-surface-container-lowest dark:bg-inverse-surface border border-outline-variant dark:border-outline/50 rounded-xl p-5 md:p-6 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-outline-variant/70 dark:border-outline/40">
            <div>
              <h2 className="text-[17px] font-semibold text-on-surface dark:text-inverse-on-surface">
                {t(language, 'visualDiagramTitle')}
              </h2>
              <p className="text-[13px] text-on-surface-variant dark:text-surface-variant">
                {t(language, 'visualDiagramSub')}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Join Mode Switcher: Row-level Key Join vs Combine by date */}
              <div className="flex items-center p-1 rounded-lg bg-surface-container-low dark:bg-[#1b2234] border border-outline-variant/70 dark:border-outline/40">
                <button
                  type="button"
                  onClick={() => onChangeJoinMode('key')}
                  className={`px-3 py-1 rounded-md text-[12px] font-medium transition-colors whitespace-nowrap ${
                    !isDateMode
                      ? 'bg-surface-container-lowest dark:bg-inverse-surface text-primary dark:text-inverse-primary font-semibold shadow-xs'
                      : 'text-on-surface-variant dark:text-surface-variant'
                  }`}
                >
                  {t(language, 'rowKeyJoinMode')}
                </button>
                <button
                  type="button"
                  disabled={!bothHaveDateCols}
                  title={!bothHaveDateCols ? t(language, 'missingDateColNote') : undefined}
                  onClick={() => onChangeJoinMode('date_aggregate')}
                  className={`px-3 py-1 rounded-md text-[12px] font-medium transition-colors whitespace-nowrap flex items-center gap-1 disabled:opacity-45 disabled:cursor-not-allowed ${
                    isDateMode
                      ? 'bg-surface-container-lowest dark:bg-inverse-surface text-primary dark:text-inverse-primary font-semibold shadow-xs'
                      : 'text-on-surface-variant dark:text-surface-variant'
                  }`}
                >
                  <span className="material-symbols-outlined text-[14px]">calendar_month</span>
                  <span>{t(language, 'combineByDateMode')}</span>
                </button>
              </div>

              {/* Join Type Selector */}
              {isDateMode ? (
                <div className="flex items-center p-1 rounded-lg bg-surface-container-low dark:bg-[#1b2234] border border-outline-variant/70 dark:border-outline/40">
                  {(['FULL OUTER', 'LEFT', 'INNER'] as DateJoinType[]).map((jt) => (
                    <button
                      key={jt}
                      type="button"
                      onClick={() => onChangeDateJoinType(jt)}
                      className={`px-2.5 py-1 rounded-md text-[12px] font-medium transition-colors whitespace-nowrap ${
                        selectedDateJoinType === jt
                          ? 'bg-surface-container-lowest dark:bg-inverse-surface text-primary dark:text-inverse-primary font-semibold shadow-xs'
                          : 'text-on-surface-variant dark:text-surface-variant'
                      }`}
                    >
                      {jt === 'FULL OUTER' ? 'ALL DATES' : `${jt} JOIN`}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="flex items-center p-1 rounded-lg bg-surface-container-low dark:bg-[#1b2234] border border-outline-variant/70 dark:border-outline/40">
                  {(['LEFT', 'INNER'] as JoinType[]).map((jt) => (
                    <button
                      key={jt}
                      type="button"
                      onClick={() => onChangeJoinType(jt)}
                      className={`px-3 py-1 rounded-md text-[12px] font-medium transition-colors whitespace-nowrap ${
                        selectedJoinType === jt
                          ? 'bg-surface-container-lowest dark:bg-inverse-surface text-primary dark:text-inverse-primary font-semibold shadow-xs'
                          : 'text-on-surface-variant dark:text-surface-variant'
                      }`}
                    >
                      {jt === 'LEFT' ? 'LEFT JOIN' : 'INNER JOIN'}
                    </button>
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={onSwapTables}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-outline-variant dark:border-outline/50 bg-surface-container-lowest dark:bg-[#1b2234] text-[12px] font-medium text-on-surface dark:text-inverse-on-surface hover:bg-surface-container-low transition-colors whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[16px]">swap_horiz</span>
                <span>{t(language, 'swapLeftRight')}</span>
              </button>
            </div>
          </div>

          {/* Required Warning Banner for Combine by date */}
          {isDateMode && (
            <div
              role="alert"
              className="rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-700/60 px-4 py-3 flex items-start gap-3 text-amber-950 dark:text-amber-100"
            >
              <span className="material-symbols-outlined text-[20px] text-amber-600 dark:text-amber-400 shrink-0 mt-0.5">
                warning
              </span>
              <div className="space-y-0.5">
                <div className="text-[14px] font-bold">
                  {t(language, 'dateOnlyWarning')}
                </div>
                <p className="text-[12px] text-amber-900/85 dark:text-amber-200/85">
                  {t(language, 'dateOnlyWarningSub')}
                </p>
              </div>
            </div>
          )}

          {sameTableSelected && (
            <div className="rounded-lg bg-error-container text-on-error-container px-4 py-2.5 text-[13px]">
              {t(language, 'chooseDiffTables')}
            </div>
          )}

          {/* 3-Zone Visual Table Diagram */}
          <div className="grid grid-cols-1 lg:grid-cols-11 gap-4 items-stretch">
            {/* LEFT TABLE CARD */}
            <div className="lg:col-span-4 rounded-xl bg-surface dark:bg-[#1b2234] border border-outline-variant dark:border-outline/50 p-4 flex flex-col gap-3">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px] font-medium text-on-surface-variant dark:text-surface-variant">
                  <span>{t(language, 'primaryLeftTable')}</span>
                  <span className="font-mono tabular-nums">
                    {leftTable.rows.length.toLocaleString()} {t(language, 'rowsWord')} · {leftTable.headers.length} {t(language, 'colsWord')}
                  </span>
                </div>
                <select
                  aria-label="Primary Left Table"
                  value={leftTable.id}
                  onChange={(e) => onChangeLeftTable(e.target.value)}
                  className="w-full rounded-lg border border-outline-variant dark:border-outline/50 bg-surface-container-lowest dark:bg-inverse-surface px-3 py-2 text-[13px] font-semibold text-on-surface dark:text-inverse-on-surface outline-none"
                >
                  {tables.map((tbl) => (
                    <option key={tbl.id} value={tbl.id}>
                      {tbl.displayName} ({tbl.rows.length} {t(language, 'rowsWord')})
                    </option>
                  ))}
                </select>
              </div>

              <div className="divide-y divide-outline-variant/50 dark:divide-outline/30 border border-outline-variant/70 dark:border-outline/40 rounded-lg overflow-hidden max-h-64 overflow-y-auto bg-surface-container-lowest dark:bg-inverse-surface">
                {leftTable.headers.map((col) => {
                  const isKey = isDateMode ? col === selectedLeftDateCol : col === selectedLeftKey;
                  const aggMeta = isDateMode
                    ? leftAggMetrics.find((m) => m.col === col)
                    : undefined;
                  return (
                    <button
                      key={col}
                      type="button"
                      onClick={() => (isDateMode ? onChangeLeftDateCol(col) : onChangeLeftKey(col))}
                      className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-left transition-colors ${
                        isKey
                          ? 'bg-primary-fixed/55 dark:bg-primary-container/30 text-primary dark:text-inverse-primary font-semibold'
                          : 'hover:bg-surface-container-low/60 dark:hover:bg-surface-container-high/10 text-on-surface dark:text-inverse-on-surface'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="material-symbols-outlined text-[15px] shrink-0">
                          {isKey ? (isDateMode ? 'calendar_month' : 'key') : 'view_column'}
                        </span>
                        <span className="font-mono text-[12px] truncate">{col}</span>
                      </div>
                      <span className="text-[11px] text-on-surface-variant dark:text-surface-variant shrink-0 font-mono">
                        {isKey
                          ? isDateMode
                            ? 'DATE KEY'
                            : t(language, 'joinKeyTag')
                          : aggMeta
                          ? `${aggMeta.agg}(daily)`
                          : leftTable.roles[col] || 'dim'}
                      </span>
                    </button>
                  );
                })}
              </div>

              {isDateMode && (
                <div className="text-[11px] text-on-surface-variant dark:text-surface-variant bg-surface-container-low/70 dark:bg-surface-container-high/10 rounded-lg px-3 py-2">
                  <span className="font-semibold text-on-surface dark:text-inverse-on-surface">
                    {t(language, 'dailyTotalsMetricsLabel')}
                  </span>{' '}
                  <span className="font-mono">
                    {leftAggMetrics.length > 0
                      ? leftAggMetrics.map((m) => `${m.agg}(${m.col})`).join(', ')
                      : `COUNT(*) AS ${leftTable.sqlName}_rows`}
                  </span>
                </div>
              )}
            </div>

            {/* CENTER CONNECTOR BRIDGE + MATCH / UNMATCHED STATS */}
            <div className="lg:col-span-3 flex flex-col justify-between gap-4 rounded-xl bg-surface-container-low/70 dark:bg-surface-container-high/10 border border-outline-variant/80 dark:border-outline/40 p-4">
              {/* SVG Diagram Connector */}
              <div className="space-y-2">
                <div className="hidden lg:block w-full">
                  <svg
                    viewBox="0 0 220 68"
                    className="w-full h-16 overflow-visible"
                    aria-hidden="true"
                  >
                    <path
                      d="M 10 34 C 70 34, 60 34, 110 34 C 160 34, 150 34, 210 34"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      strokeDasharray={matchPct > 0 ? undefined : '5 5'}
                      className={
                        matchPct >= 70
                          ? 'text-secondary dark:text-secondary-fixed'
                          : matchPct > 0
                          ? 'text-primary dark:text-inverse-primary'
                          : 'text-error'
                      }
                    />
                    <circle
                      cx="10"
                      cy="34"
                      r="5"
                      className="fill-primary dark:fill-inverse-primary"
                    />
                    <circle
                      cx="210"
                      cy="34"
                      r="5"
                      className="fill-primary dark:fill-inverse-primary"
                    />
                    <rect
                      x="54"
                      y="18"
                      width="112"
                      height="32"
                      rx="8"
                      className="fill-surface-container-lowest dark:fill-inverse-surface stroke-outline-variant dark:stroke-outline"
                      strokeWidth="1"
                    />
                    <text
                      x="110"
                      y="38"
                      textAnchor="middle"
                      className="fill-on-surface dark:fill-inverse-on-surface text-[10px] font-semibold font-mono"
                    >
                      {isDateMode ? 'DAILY DATE JOIN' : `${selectedJoinType} JOIN`}
                    </text>
                  </svg>
                </div>

                {/* Change Key / Date Dropdowns */}
                {isDateMode ? (
                  <div className="space-y-2">
                    <label className="block space-y-1">
                      <span className="text-[11px] font-medium text-on-surface-variant dark:text-surface-variant">
                        {t(language, 'leftDateColLabel')} ({leftTable.displayName})
                      </span>
                      <select
                        value={selectedLeftDateCol}
                        onChange={(e) => onChangeLeftDateCol(e.target.value)}
                        className="w-full rounded-lg border border-outline-variant dark:border-outline/50 bg-surface-container-lowest dark:bg-[#1b2234] px-2.5 py-1.5 font-mono text-[12px] text-on-surface dark:text-inverse-on-surface outline-none"
                      >
                        {leftTable.headers.map((col) => (
                          <option key={col} value={col}>
                            {col}
                          </option>
                        ))}
                      </select>
                    </label>

                    <div className="text-center font-mono text-[11px] font-bold text-primary dark:text-inverse-primary">
                      clean_date = clean_date
                    </div>

                    <label className="block space-y-1">
                      <span className="text-[11px] font-medium text-on-surface-variant dark:text-surface-variant">
                        {t(language, 'rightDateColLabel')} ({rightTable.displayName})
                      </span>
                      <select
                        value={selectedRightDateCol}
                        onChange={(e) => onChangeRightDateCol(e.target.value)}
                        className="w-full rounded-lg border border-outline-variant dark:border-outline/50 bg-surface-container-lowest dark:bg-[#1b2234] px-2.5 py-1.5 font-mono text-[12px] text-on-surface dark:text-inverse-on-surface outline-none"
                      >
                        {rightTable.headers.map((col) => (
                          <option key={col} value={col}>
                            {col}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <label className="block space-y-1">
                      <span className="text-[11px] font-medium text-on-surface-variant dark:text-surface-variant">
                        {t(language, 'leftKeyLabel')} ({leftTable.displayName})
                      </span>
                      <select
                        value={selectedLeftKey}
                        onChange={(e) => onChangeLeftKey(e.target.value)}
                        className="w-full rounded-lg border border-outline-variant dark:border-outline/50 bg-surface-container-lowest dark:bg-[#1b2234] px-2.5 py-1.5 font-mono text-[12px] text-on-surface dark:text-inverse-on-surface outline-none"
                      >
                        {leftTable.headers.map((col) => (
                          <option key={col} value={col}>
                            {col}
                          </option>
                        ))}
                      </select>
                    </label>

                    <div className="text-center font-mono text-[12px] font-bold text-primary dark:text-inverse-primary">
                      =
                    </div>

                    <label className="block space-y-1">
                      <span className="text-[11px] font-medium text-on-surface-variant dark:text-surface-variant">
                        {t(language, 'rightKeyLabel')} ({rightTable.displayName})
                      </span>
                      <select
                        value={selectedRightKey}
                        onChange={(e) => onChangeRightKey(e.target.value)}
                        className="w-full rounded-lg border border-outline-variant dark:border-outline/50 bg-surface-container-lowest dark:bg-[#1b2234] px-2.5 py-1.5 font-mono text-[12px] text-on-surface dark:text-inverse-on-surface outline-none"
                      >
                        {rightTable.headers.map((col) => (
                          <option key={col} value={col}>
                            {col}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                )}
              </div>

              {/* DuckDB Computed Match & Unmatched Counts */}
              {isDateMode ? (
                <div className="space-y-3 pt-3 border-t border-outline-variant/70 dark:border-outline/40">
                  <div className="flex items-baseline justify-between">
                    <span className="text-[12px] font-medium text-on-surface-variant dark:text-surface-variant">
                      {t(language, 'dateOverlapRate')}
                    </span>
                    <span
                      className={`text-[24px] font-bold font-mono tabular-nums ${
                        isEvaluatingDateJoin
                          ? 'opacity-50'
                          : matchPct >= 70
                          ? 'text-secondary dark:text-secondary-fixed'
                          : matchPct > 0
                          ? 'text-tertiary dark:text-tertiary-fixed-dim'
                          : 'text-error dark:text-error-container'
                      }`}
                    >
                      {isEvaluatingDateJoin ? '...' : `${matchPct}%`}
                    </span>
                  </div>

                  <div className="w-full h-2 rounded-full bg-surface-container dark:bg-[#1b2234] overflow-hidden">
                    <div
                      className={`h-full transition-all duration-200 ${
                        matchPct >= 70
                          ? 'bg-secondary'
                          : matchPct > 0
                          ? 'bg-primary'
                          : 'bg-error'
                      }`}
                      style={{ width: `${Math.min(100, Math.max(0, matchPct))}%` }}
                    />
                  </div>

                  <div className="space-y-1.5 text-[12px] tabular-nums">
                    <div className="flex items-center justify-between">
                      <span className="text-on-surface-variant dark:text-surface-variant">
                        {t(language, 'matchedDatesLabel')}
                      </span>
                      <span className="font-mono font-semibold text-secondary dark:text-secondary-fixed">
                        {(dateCombineMetrics?.matchedDates ?? 0).toLocaleString()} {t(language, 'datesWord')}
                      </span>
                    </div>
                    <div className="flex items-center justify-between rounded-md bg-amber-500/10 border border-amber-500/30 px-2 py-1">
                      <span className="font-medium text-amber-900 dark:text-amber-200">
                        {t(language, 'singleTableDatesLabel')}
                      </span>
                      <span className="font-mono font-bold text-amber-900 dark:text-amber-200">
                        {(dateCombineMetrics?.singleTableDatesCount ?? 0).toLocaleString()} {t(language, 'datesWord')}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] pl-1 text-on-surface-variant dark:text-surface-variant">
                      <span>{t(language, 'leftOnlyDatesLabel')}</span>
                      <span className="font-mono">
                        {(dateCombineMetrics?.leftOnlyDates ?? 0).toLocaleString()} {t(language, 'datesWord')}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] pl-1 text-on-surface-variant dark:text-surface-variant">
                      <span>{t(language, 'rightOnlyDatesLabel')}</span>
                      <span className="font-mono">
                        {(dateCombineMetrics?.rightOnlyDates ?? 0).toLocaleString()} {t(language, 'datesWord')}
                      </span>
                    </div>
                  </div>

                  {dateCombineMetrics &&
                    dateCombineMetrics.leftUnparsedDates + dateCombineMetrics.rightUnparsedDates > 0 && (
                      <div className="rounded-lg bg-surface-container dark:bg-[#1b2234] px-2.5 py-1.5 text-[11px] text-on-surface-variant dark:text-surface-variant tabular-nums">
                        {(dateCombineMetrics.leftUnparsedDates + dateCombineMetrics.rightUnparsedDates).toLocaleString()}{' '}
                        {t(language, 'unparsedDatesSkipped')}
                      </div>
                    )}
                </div>
              ) : (
                <div className="space-y-3 pt-3 border-t border-outline-variant/70 dark:border-outline/40">
                  <div className="flex items-baseline justify-between">
                    <span className="text-[12px] font-medium text-on-surface-variant dark:text-surface-variant">
                      {t(language, 'rowMatchRate')}
                    </span>
                    <span
                      className={`text-[24px] font-bold font-mono tabular-nums ${
                        isEvaluatingJoin
                          ? 'opacity-50'
                          : matchPct >= 70
                          ? 'text-secondary dark:text-secondary-fixed'
                          : matchPct > 0
                          ? 'text-tertiary dark:text-tertiary-fixed-dim'
                          : 'text-error dark:text-error-container'
                      }`}
                    >
                      {isEvaluatingJoin ? '...' : `${matchPct}%`}
                    </span>
                  </div>

                  {/* Visual Match Bar */}
                  <div className="w-full h-2 rounded-full bg-surface-container dark:bg-[#1b2234] overflow-hidden">
                    <div
                      className={`h-full transition-all duration-200 ${
                        matchPct >= 70
                          ? 'bg-secondary'
                          : matchPct > 0
                          ? 'bg-primary'
                          : 'bg-error'
                      }`}
                      style={{ width: `${Math.min(100, Math.max(0, matchPct))}%` }}
                    />
                  </div>

                  <div className="space-y-1.5 text-[12px] tabular-nums">
                    <div className="flex items-center justify-between">
                      <span className="text-on-surface-variant dark:text-surface-variant">
                        {t(language, 'matchedRows')}
                      </span>
                      <span className="font-mono font-semibold text-secondary dark:text-secondary-fixed">
                        {matchedLeft.toLocaleString()} / {(currentMetrics?.leftTotalRows ?? leftTable.rows.length).toLocaleString()}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-on-surface-variant dark:text-surface-variant">
                        {t(language, 'unmatchedLeft')}
                      </span>
                      <span className="font-mono font-semibold text-on-surface dark:text-inverse-on-surface">
                        {unmatchedLeft.toLocaleString()} {t(language, 'rowsWord')}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-on-surface-variant dark:text-surface-variant">
                        {t(language, 'unmatchedRight')}
                      </span>
                      <span className="font-mono font-semibold text-on-surface dark:text-inverse-on-surface">
                        {unmatchedRight.toLocaleString()} {t(language, 'rowsWord')}
                      </span>
                    </div>
                  </div>

                  {currentMetrics?.rightHasDuplicates && (
                    <div className="rounded-lg bg-tertiary-fixed/50 dark:bg-tertiary/20 border border-tertiary/40 p-2.5 text-[11px] text-on-tertiary-fixed-variant dark:text-tertiary-fixed-dim">
                      {language === 'hi' ? (
                        <>
                          नोट: <strong>{selectedRightKey}</strong> {rightTable.displayName} में दोहराया गया है, इसलिए मिलान पंक्तियाँ बढ़ सकती हैं।
                        </>
                      ) : (
                        <>
                          Note: <strong>{selectedRightKey}</strong> repeats in {rightTable.displayName}, so matching rows may duplicate.
                        </>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* RIGHT TABLE CARD */}
            <div className="lg:col-span-4 rounded-xl bg-surface dark:bg-[#1b2234] border border-outline-variant dark:border-outline/50 p-4 flex flex-col gap-3">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px] font-medium text-on-surface-variant dark:text-surface-variant">
                  <span>{t(language, 'lookupRightTable')}</span>
                  <span className="font-mono tabular-nums">
                    {rightTable.rows.length.toLocaleString()} {t(language, 'rowsWord')} · {rightTable.headers.length} {t(language, 'colsWord')}
                  </span>
                </div>
                <select
                  aria-label="Lookup Right Table"
                  value={rightTable.id}
                  onChange={(e) => onChangeRightTable(e.target.value)}
                  className="w-full rounded-lg border border-outline-variant dark:border-outline/50 bg-surface-container-lowest dark:bg-inverse-surface px-3 py-2 text-[13px] font-semibold text-on-surface dark:text-inverse-on-surface outline-none"
                >
                  {tables.map((tbl) => (
                    <option key={tbl.id} value={tbl.id}>
                      {tbl.displayName} ({tbl.rows.length} {t(language, 'rowsWord')})
                    </option>
                  ))}
                </select>
              </div>

              <div className="divide-y divide-outline-variant/50 dark:divide-outline/30 border border-outline-variant/70 dark:border-outline/40 rounded-lg overflow-hidden max-h-64 overflow-y-auto bg-surface-container-lowest dark:bg-inverse-surface">
                {rightTable.headers.map((col) => {
                  const isKey = isDateMode ? col === selectedRightDateCol : col === selectedRightKey;
                  const aggMeta = isDateMode
                    ? rightAggMetrics.find((m) => m.col === col)
                    : undefined;
                  return (
                    <button
                      key={col}
                      type="button"
                      onClick={() => (isDateMode ? onChangeRightDateCol(col) : onChangeRightKey(col))}
                      className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-left transition-colors ${
                        isKey
                          ? 'bg-primary-fixed/55 dark:bg-primary-container/30 text-primary dark:text-inverse-primary font-semibold'
                          : 'hover:bg-surface-container-low/60 dark:hover:bg-surface-container-high/10 text-on-surface dark:text-inverse-on-surface'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="material-symbols-outlined text-[15px] shrink-0">
                          {isKey ? (isDateMode ? 'calendar_month' : 'key') : 'view_column'}
                        </span>
                        <span className="font-mono text-[12px] truncate">{col}</span>
                      </div>
                      <span className="text-[11px] text-on-surface-variant dark:text-surface-variant shrink-0 font-mono">
                        {isKey
                          ? isDateMode
                            ? 'DATE KEY'
                            : t(language, 'joinKeyTag')
                          : aggMeta
                          ? `${aggMeta.agg}(daily)`
                          : rightTable.roles[col] || 'dim'}
                      </span>
                    </button>
                  );
                })}
              </div>

              {isDateMode && (
                <div className="text-[11px] text-on-surface-variant dark:text-surface-variant bg-surface-container-low/70 dark:bg-surface-container-high/10 rounded-lg px-3 py-2">
                  <span className="font-semibold text-on-surface dark:text-inverse-on-surface">
                    {t(language, 'dailyTotalsMetricsLabel')}
                  </span>{' '}
                  <span className="font-mono">
                    {rightAggMetrics.length > 0
                      ? rightAggMetrics.map((m) => `${m.agg}(${m.col})`).join(', ')
                      : `COUNT(*) AS ${rightTable.sqlName}_rows`}
                  </span>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* SQL View Definition + Live Joined Preview */}
      {activePreview && !sameTableSelected && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* SQL View Card */}
          <section className="lg:col-span-5 bg-surface-container-lowest dark:bg-inverse-surface border border-outline-variant dark:border-outline/50 rounded-xl p-5 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-[15px] font-semibold text-on-surface dark:text-inverse-on-surface">
                  DuckDB SQL View (<code className="font-mono">{activePreview.viewName}</code>)
                </h3>
                <p className="text-[12px] text-on-surface-variant dark:text-surface-variant">
                  {language === 'hi'
                    ? '"इसकी गणना कैसे हुई?" ड्रॉअर में सहेजा और दिखाया गया।'
                    : 'Saved and shown in the "How was this calculated?" drawer.'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleCopyViewSql}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-surface-container-low dark:bg-[#1b2234] border border-outline-variant dark:border-outline/50 text-[11px] font-medium hover:bg-surface-container transition-colors shrink-0"
              >
                <span className="material-symbols-outlined text-[14px]">content_copy</span>
                <span>{copiedSql ? t(language, 'copied') : t(language, 'copySql')}</span>
              </button>
            </div>
            <pre className="bg-surface dark:bg-[#1b2234] border border-outline-variant dark:border-outline/40 rounded-lg p-3.5 font-mono text-[11px] text-on-surface dark:text-inverse-on-surface overflow-x-auto max-h-64 whitespace-pre">
              {activePreview.viewSql}
            </pre>
          </section>

          {/* Joined Output Preview */}
          <section className="lg:col-span-7 bg-surface-container-lowest dark:bg-inverse-surface border border-outline-variant dark:border-outline/50 rounded-xl overflow-hidden flex flex-col">
            <div className="px-5 py-4 border-b border-outline-variant dark:border-outline/40 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-[15px] font-semibold text-on-surface dark:text-inverse-on-surface">
                  {t(language, 'joinedPreviewTitle')}
                </h3>
                <p className="text-[12px] text-on-surface-variant dark:text-surface-variant tabular-nums">
                  {activePreview.joinedRowCount.toLocaleString()} {t(language, 'rowsWord')} ·{' '}
                  {activePreview.headers.length} {t(language, 'colsWord')}
                  {isDateMode && dateCombineMetrics
                    ? ` · ${dateCombineMetrics.singleTableDatesCount} ${t(language, 'singleTableDatesLabel').toLowerCase()}`
                    : ''}
                </p>
              </div>
              <span className="text-[11px] font-mono text-on-surface-variant dark:text-surface-variant">
                {language === 'hi'
                  ? `शीर्ष ${activePreview.previewRows.length} पंक्तियाँ`
                  : `Showing top ${activePreview.previewRows.length} rows`}
              </span>
            </div>
            <div className="overflow-x-auto flex-1">
              <table className="w-full text-left border-collapse">
                <thead className="bg-surface-container-low dark:bg-surface-container-high/15 border-b border-outline-variant dark:border-outline/40">
                  <tr>
                    {activePreview.headers.slice(0, 8).map((h) => (
                      <th
                        key={h}
                        className="py-2.5 px-3 text-[11px] font-semibold text-on-surface dark:text-inverse-on-surface whitespace-nowrap"
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/60 dark:divide-outline/30 font-mono text-[12px]">
                  {activePreview.previewRows.map((row, rIdx) => (
                    <tr
                      key={rIdx}
                      className="hover:bg-surface-container-low/40 dark:hover:bg-surface-container-high/10"
                    >
                      {activePreview.headers.slice(0, 8).map((h) => {
                        const val = row[h];
                        const isEmpty = !val || val.trim() === '';
                        return (
                          <td
                            key={h}
                            className={`py-2.5 px-3 whitespace-nowrap max-w-[160px] truncate tabular-nums ${
                              isEmpty
                                ? 'text-on-surface-variant/60 italic'
                                : 'text-on-surface dark:text-inverse-on-surface'
                            }`}
                          >
                            {isEmpty ? 'NULL' : val}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* Action Bar: Back, Skip, Accept & Save SQL View */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2">
        <button
          type="button"
          onClick={onBackToConnect}
          className="px-4 py-2.5 rounded-xl border border-outline-variant dark:border-outline/50 bg-surface-container-lowest dark:bg-inverse-surface text-on-surface dark:text-inverse-on-surface text-[14px] font-medium hover:bg-surface-container-low transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
        >
          <span className="material-symbols-outlined text-[18px]">arrow_back</span>
          <span>{t(language, 'backToConnect')}</span>
        </button>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <button
            type="button"
            onClick={onSkipCombine}
            className="px-5 py-3 rounded-xl border border-outline-variant dark:border-outline/50 bg-surface-container-lowest dark:bg-inverse-surface text-on-surface dark:text-inverse-on-surface text-[14px] font-medium hover:bg-surface-container-low transition-colors whitespace-nowrap"
          >
            {t(language, 'skipSingleTable')}
          </button>
          <button
            type="button"
            disabled={
              sameTableSelected ||
              (isDateMode
                ? !selectedLeftDateCol || !selectedRightDateCol || isEvaluatingDateJoin
                : !selectedLeftKey || !selectedRightKey || isEvaluatingJoin) ||
              accepting
            }
            onClick={handleAccept}
            className="px-6 py-3 rounded-xl bg-primary-container text-on-primary hover:bg-primary disabled:opacity-50 disabled:cursor-not-allowed font-semibold text-[15px] shadow-md hover:shadow-lg transition-all duration-150 flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[20px]">
              {isDateMode ? 'calendar_month' : 'join_inner'}
            </span>
            <span>
              {accepting
                ? t(language, 'savingSqlView')
                : isDateMode
                ? t(language, 'acceptSaveDateView')
                : t(language, 'acceptSaveSqlView')}
            </span>
          </button>
        </div>
      </div>
    </main>
  );
};
