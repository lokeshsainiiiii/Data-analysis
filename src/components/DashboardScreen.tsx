import React, { useMemo, useState } from 'react';
import type * as echarts from 'echarts';
import { t } from '../i18n/translations';
import { exportChartCsv, exportCleanedCsv } from '../services/exportService';
import {
  ActiveJoinConfig,
  ChartExportPayload,
  ChatAskResult,
  ColumnMapping,
  DashboardComputation,
  DashboardTemplateId,
  DiscoverProgressState,
  DiscoverStepId,
  InsightCardData,
  Language,
  ThemeMode,
  VerificationMetadata,
} from '../types/insight';
import { EChartBox } from './EChartBox';

interface DashboardScreenProps {
  language: Language;
  theme: ThemeMode;
  fileName: string;
  workingRows: Record<string, string>[];
  template: DashboardTemplateId;
  onChangeTemplate: (tpl: DashboardTemplateId) => void;
  headers: string[];
  mapping: ColumnMapping;
  onUpdateMapping: (next: ColumnMapping) => void;
  filters: { dateRange: string; channel: string; category: string };
  onChangeFilters: (next: { dateRange: string; channel: string; category: string }) => void;
  availableChannels: string[];
  availableCategories: string[];
  computation: DashboardComputation | null;
  currencySymbol: string;
  aiInsightExplanations: Record<string, string>;
  isExplainingInsights: boolean;
  discoverProgress: DiscoverProgressState | null;
  onAskData: (question: string) => Promise<void>;
  askHistory: ChatAskResult[];
  isAsking: boolean;
  onGoToReport: () => void;
  activeJoin?: ActiveJoinConfig | null;
  driveNeedsAuth: boolean;
  isDriveBusy: boolean;
  onCreateGoogleSheet: (payload: ChartExportPayload) => Promise<{ id: string; webViewLink: string }>;
}

export const DashboardScreen: React.FC<DashboardScreenProps> = ({
  language,
  theme,
  fileName,
  workingRows,
  template,
  onChangeTemplate,
  headers,
  mapping,
  onUpdateMapping,
  filters,
  onChangeFilters,
  availableChannels,
  availableCategories,
  computation,
  currencySymbol,
  aiInsightExplanations,
  isExplainingInsights,
  discoverProgress,
  onAskData,
  askHistory,
  isAsking,
  onGoToReport,
  activeJoin = null,
  driveNeedsAuth,
  isDriveBusy,
  onCreateGoogleSheet,
}) => {
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [drawerTab, setDrawerTab] = useState<'formula' | 'sql' | 'python' | 'data'>('formula');
  const [selectedVerification, setSelectedVerification] = useState<VerificationMetadata | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [showMappingEditor, setShowMappingEditor] = useState(mapping.needsConfirmation);
  const [questionInput, setQuestionInput] = useState('');
  const [sheetsExportTarget, setSheetsExportTarget] = useState<ChartExportPayload | null>(null);
  const [isExportingSheet, setIsExportingSheet] = useState(false);
  const [createdSheetUrl, setCreatedSheetUrl] = useState<string | null>(null);
  const [sheetExportError, setSheetExportError] = useState<string | null>(null);

  const openSheetsModal = (payload: ChartExportPayload) => {
    setSheetsExportTarget(payload);
    setCreatedSheetUrl(null);
    setSheetExportError(null);
  };

  const handleConfirmExportToSheets = async () => {
    if (!sheetsExportTarget || isExportingSheet) return;
    setIsExportingSheet(true);
    setSheetExportError(null);
    try {
      const res = await onCreateGoogleSheet(sheetsExportTarget);
      setCreatedSheetUrl(res.webViewLink);
    } catch (err) {
      setSheetExportError(
        err instanceof Error ? err.message : 'Could not export chart data to Google Sheets.'
      );
    } finally {
      setIsExportingSheet(false);
    }
  };

  const activeVerification =
    selectedVerification ?? computation?.kpis[0]?.verification ?? null;

  const openVerification = (v: VerificationMetadata) => {
    setSelectedVerification(v);
    setDrawerOpen(true);
  };

  const hasActiveJoinView = activeJoin?.status === 'accepted' && Boolean(activeJoin.viewSql);

  const combinedSqlForDrawer = useMemo(() => {
    if (!activeVerification) return '';
    if (!hasActiveJoinView || !activeJoin) return activeVerification.sql;
    return `${activeVerification.sql}\n\n-- Saved SQL View (${activeJoin.viewName}) combining ${activeJoin.leftTableDisplayName} & ${activeJoin.rightTableDisplayName}:\n${activeJoin.viewSql}`;
  }, [activeVerification, hasActiveJoinView, activeJoin]);

  const handleCopyCode = () => {
    if (!activeVerification) return;
    const content =
      drawerTab === 'formula'
        ? activeVerification.formula
        : drawerTab === 'sql'
        ? combinedSqlForDrawer
        : drawerTab === 'python'
        ? activeVerification.python
        : `Columns: ${activeVerification.columnsUsed.join(', ')}\nRows matched: ${activeVerification.rowCount}\nFilters: ${activeVerification.filtersApplied}${
            hasActiveJoinView && activeJoin ? `\nSQL View: ${activeJoin.viewName}\n${activeJoin.viewSql}` : ''
          }`;
    navigator.clipboard?.writeText(content).catch(() => {});
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1500);
  };

  const templates: { id: DashboardTemplateId; label: string }[] = [
    { id: 'marketing', label: t(language, 'tplMarketing') },
    { id: 'ecommerce', label: t(language, 'tplEcommerce') },
    { id: 'executive', label: t(language, 'tplExecutive') },
    { id: 'comparison', label: t(language, 'tplComparison') },
    { id: 'cac_ltv', label: t(language, 'tplCacLtv') },
    { id: 'channel_mix', label: t(language, 'tplChannelMix') },
    { id: 'seo', label: t(language, 'tplSeo') },
  ];

  // ECharts Options (computed deterministically from DuckDB results)
  const lineOption: echarts.EChartsOption = useMemo(() => {
    if (!computation) return {};
    const pts = computation.lineSeries.points;
    return {
      tooltip: { trigger: 'axis' },
      grid: { left: 48, right: 20, top: 20, bottom: 28 },
      xAxis: {
        type: 'category',
        data: pts.map((p) => p.label),
        axisLabel: { fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        axisLabel: { fontSize: 11 },
        splitLine: { lineStyle: { type: 'dashed', opacity: 0.35 } },
      },
      series: [
        {
          name: computation.lineSeries.primaryLabel,
          type: 'line',
          smooth: true,
          data: pts.map((p) => ({
            value: p.value,
            itemStyle: p.isAnomaly ? { color: '#ba1a1a' } : { color: '#4f46e5' },
            symbolSize: p.isAnomaly ? 10 : 6,
          })),
          lineStyle: { width: 2.5, color: '#4f46e5' },
        },
        {
          name: computation.lineSeries.secondaryLabel,
          type: 'line',
          smooth: true,
          data: pts.map((p) => p.secondaryValue ?? 0),
          lineStyle: { width: 2, type: 'dashed', color: '#006c49' },
          itemStyle: { color: '#006c49' },
        },
      ],
    };
  }, [computation]);

  const barOption: echarts.EChartsOption = useMemo(() => {
    if (!computation) return {};
    const pts = computation.barSeries.points;
    const palette = ['#4f46e5', '#3525cd', '#006c49', '#885500', '#777587', '#4edea3'];
    return {
      tooltip: { trigger: 'axis' },
      grid: { left: 45, right: 16, top: 24, bottom: 32 },
      xAxis: {
        type: 'category',
        data: pts.map((p) => p.label),
        axisLabel: { fontSize: 11, interval: 0, overflow: 'truncate', width: 70 },
      },
      yAxis: {
        type: 'value',
        axisLabel: { fontSize: 11 },
        splitLine: { lineStyle: { type: 'dashed', opacity: 0.35 } },
      },
      series: [
        {
          type: 'bar',
          barMaxWidth: 42,
          data: pts.map((p, idx) => ({
            value: p.value,
            itemStyle: {
              color: palette[idx % palette.length],
              borderRadius: [6, 6, 0, 0],
            },
          })),
          label: {
            show: true,
            position: 'top',
            formatter: `{c}${computation.barSeries.valueSuffix}`,
            fontSize: 11,
          },
        },
      ],
    };
  }, [computation]);

  const pieOption: echarts.EChartsOption = useMemo(() => {
    if (!computation) return {};
    const pts = computation.pieSeries.points;
    const palette = ['#4f46e5', '#006c49', '#885500', '#777587', '#3525cd', '#4edea3'];
    return {
      tooltip: { trigger: 'item', formatter: '{b}: {c} ({d}%)' },
      legend: {
        orient: 'vertical',
        right: 8,
        top: 'middle',
        textStyle: { fontSize: 11 },
      },
      series: [
        {
          type: 'pie',
          radius: ['46%', '74%'],
          center: ['32%', '50%'],
          avoidLabelOverlap: true,
          label: { show: false },
          data: pts.map((p, idx) => ({
            name: p.label,
            value: p.value,
            itemStyle: { color: palette[idx % palette.length] },
          })),
        },
      ],
    };
  }, [computation]);

  const latestAsk = askHistory[0] ?? null;

  const handleSubmitQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = questionInput.trim();
    if (!q || isAsking) return;
    setQuestionInput('');
    await onAskData(q);
  };

  return (
    <div className="flex flex-1 min-w-0 relative">
      {/* Main Analytical Canvas */}
      <main className="flex-1 min-w-0 px-4 md:px-8 py-6 pb-56 max-w-7xl mx-auto w-full flex flex-col gap-6">
        {/* Header + Template Tabs */}
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div>
              <h1 className="text-[24px] md:text-[32px] font-bold tracking-tight text-on-surface dark:text-inverse-on-surface">
                {t(language, 'dashboardTitle')}
              </h1>
              <p className="text-[14px] text-on-surface-variant dark:text-surface-variant mt-0.5">
                {t(language, 'dashboardSubtitle')}
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              {hasActiveJoinView && activeJoin && (
                <button
                  type="button"
                  onClick={() => {
                    const isDateJoin = activeJoin.joinMode === 'date_aggregate';
                    const singleDates =
                      activeJoin.singleTableDatesCount ??
                      activeJoin.unmatchedLeftRows + activeJoin.unmatchedRightRows;
                    setSelectedVerification({
                      title: isDateJoin
                        ? `Combined Daily Date View (${activeJoin.viewName})`
                        : `Combined View (${activeJoin.viewName})`,
                      metricValue: isDateJoin
                        ? `${activeJoin.joinedRowCount} dates (${activeJoin.matchPercentage}% overlap)`
                        : `${activeJoin.joinedRowCount} rows (${activeJoin.matchPercentage}% match)`,
                      formula: isDateJoin
                        ? `Warning: ${activeJoin.warningMessage || t(language, 'dateOnlyWarning')}\nDaily aggregation: ${activeJoin.leftTableDisplayName} (${activeJoin.leftKey}) ${activeJoin.joinType} JOIN ${activeJoin.rightTableDisplayName} (${activeJoin.rightKey})\nMatched dates: ${activeJoin.matchedDates ?? activeJoin.matchedLeftRows} · Dates in only one table: ${singleDates} (Left only: ${activeJoin.leftOnlyDates ?? activeJoin.unmatchedLeftRows}, Right only: ${activeJoin.rightOnlyDates ?? activeJoin.unmatchedRightRows})`
                        : `${activeJoin.leftTableDisplayName} ${activeJoin.joinType} JOIN ${activeJoin.rightTableDisplayName}\nON ${activeJoin.leftKey} = ${activeJoin.rightKey}\nMatched: ${activeJoin.matchedLeftRows} · Unmatched Left: ${activeJoin.unmatchedLeftRows} · Unmatched Right: ${activeJoin.unmatchedRightRows}`,
                      sql: activeJoin.viewSql,
                      python: isDateJoin
                        ? `left_daily = left_df.groupby(clean_date).sum(numeric_only=True)\nright_daily = right_df.groupby(clean_date).sum(numeric_only=True)\nmerged = left_daily.merge(right_daily, left_index=True, right_index=True, how='outer')`
                        : `merged = left_df.merge(right_df, left_on='${activeJoin.leftKey}', right_on='${activeJoin.rightKey}', how='${activeJoin.joinType.toLowerCase()}')`,
                      columnsUsed: [activeJoin.leftKey, activeJoin.rightKey],
                      rowCount: activeJoin.joinedRowCount,
                      filtersApplied: isDateJoin
                        ? `Joined by date only (${singleDates} single-table dates)`
                        : `${activeJoin.joinType} JOIN view (${activeJoin.matchPercentage}% match)`,
                    });
                    setDrawerTab('sql');
                    setDrawerOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-surface-container-lowest dark:bg-inverse-surface border border-outline-variant dark:border-outline/50 text-[12px] font-medium text-secondary dark:text-secondary-fixed hover:bg-surface-container-low transition-colors whitespace-nowrap"
                >
                  <span className="material-symbols-outlined text-[16px]">
                    {activeJoin.joinMode === 'date_aggregate' ? 'calendar_month' : 'join_inner'}
                  </span>
                  <span>{t(language, 'joinSqlViewBtn')}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowMappingEditor((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-surface-container-lowest dark:bg-inverse-surface border border-outline-variant dark:border-outline/50 text-[12px] font-medium text-on-surface dark:text-inverse-on-surface hover:bg-surface-container-low transition-colors whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[16px]">schema</span>
                <span>{t(language, 'columnMappingBtn')}</span>
              </button>
              <button
                type="button"
                onClick={() => exportCleanedCsv(headers, workingRows, fileName)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-surface-container-lowest dark:bg-inverse-surface border border-outline-variant dark:border-outline/50 text-[12px] font-medium text-on-surface dark:text-inverse-on-surface hover:bg-surface-container-low transition-colors whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[16px] text-secondary dark:text-secondary-fixed">
                  download
                </span>
                <span>{t(language, 'cleanedCsvBtn')}</span>
              </button>
              <button
                type="button"
                onClick={() => setDrawerOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-surface-container-lowest dark:bg-inverse-surface border border-outline-variant dark:border-outline/50 text-on-surface dark:text-inverse-on-surface text-[12px] font-medium hover:bg-surface-container-low transition-colors whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[18px] text-primary dark:text-inverse-primary">
                  code
                </span>
                <span>{t(language, 'verificationDrawer')}</span>
              </button>
              <button
                type="button"
                onClick={onGoToReport}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-primary-container text-on-primary text-[12px] font-medium hover:bg-primary transition-colors whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[16px]">summarize</span>
                <span>{t(language, 'viewReportBtn')}</span>
              </button>
            </div>
          </div>

          {/* Template Picker Tabs */}
          <div aria-label="Dashboard Templates" className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1" role="tablist">
            {templates.map((tpl) => {
              const active = template === tpl.id;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onChangeTemplate(tpl.id)}
                  className={`shrink-0 px-4 py-2 rounded-lg text-[12px] font-medium transition-colors duration-150 whitespace-nowrap ${
                    active
                      ? 'bg-primary-container text-on-primary'
                      : 'bg-surface-container-lowest dark:bg-inverse-surface border border-outline-variant dark:border-outline/50 text-on-surface-variant dark:text-surface-variant hover:bg-surface-container-low hover:text-on-surface'
                  }`}
                >
                  {tpl.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Column Mapping Confirmation Bar (shown when uncertain or toggled) */}
        {showMappingEditor && (
          <section className="bg-tertiary-fixed/40 dark:bg-tertiary/20 border border-tertiary-fixed-dim/60 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[20px] text-tertiary dark:text-tertiary-fixed-dim">
                  tune
                </span>
                <div>
                  <h2 className="text-[14px] font-semibold text-on-surface dark:text-inverse-on-surface">
                    {mapping.needsConfirmation
                      ? t(language, 'confirmMappingTitle')
                      : t(language, 'templateMappingTitle')}
                  </h2>
                  <p className="text-[12px] text-on-surface-variant dark:text-surface-variant">
                    {t(language, 'mappingDesc')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onUpdateMapping({ ...mapping, needsConfirmation: false });
                  setShowMappingEditor(false);
                }}
                className="px-3 py-1.5 rounded-lg bg-primary-container text-on-primary text-[12px] font-medium hover:bg-primary"
              >
                {t(language, 'confirmMappingBtn')}
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { key: 'dateCol', label: language === 'hi' ? 'तिथि कॉलम (Date)' : 'Date Column' },
                { key: 'channelCol', label: language === 'hi' ? 'चैनल कॉलम' : 'Channel Column' },
                { key: 'campaignCol', label: language === 'hi' ? 'कैंपेन / क्वेरी कॉलम' : 'Campaign / Query Column' },
                { key: 'productCol', label: language === 'hi' ? 'उत्पाद / पेज कॉलम' : 'Product / Page Column' },
                { key: 'spendCol', label: language === 'hi' ? 'खर्च कॉलम (Spend)' : 'Spend / Cost Column' },
                { key: 'revenueCol', label: language === 'hi' ? 'राजस्व कॉलम (Revenue)' : 'Revenue Column' },
                { key: 'customerCol', label: language === 'hi' ? 'ग्राहक ID (CAC/LTV)' : 'Customer ID (CAC/LTV)' },
                { key: 'ltvCol', label: language === 'hi' ? 'LTV कॉलम (वैकल्पिक)' : 'LTV Column (Optional)' },
                { key: 'clicksCol', label: language === 'hi' ? 'क्लिक्स (SEO / विज्ञापन)' : 'Clicks (SEO / Ads)' },
                { key: 'impressionsCol', label: language === 'hi' ? 'इंप्रेशन (SEO / विज्ञापन)' : 'Impressions (SEO / Ads)' },
                { key: 'positionCol', label: language === 'hi' ? 'औसत पोजीशन (SEO)' : 'Avg Position (SEO)' },
              ].map((field) => (
                <label key={field.key} className="space-y-1">
                  <span className="block text-[11px] font-medium text-on-surface-variant dark:text-surface-variant">
                    {field.label}
                  </span>
                  <select
                    value={(mapping as unknown as Record<string, string>)[field.key] || ''}
                    onChange={(e) =>
                      onUpdateMapping({
                        ...mapping,
                        [field.key]: e.target.value,
                      })
                    }
                    className="w-full rounded-lg border border-outline-variant dark:border-outline/50 bg-surface-container-lowest dark:bg-[#1b2234] px-2.5 py-1.5 text-[12px] text-on-surface dark:text-inverse-on-surface"
                  >
                    <option value="">{language === 'hi' ? '(कोई नहीं)' : '(None)'}</option>
                    {headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          </section>
        )}

        {/* Discover Pipeline Progress Bar with 4 Steps & Elapsed Time */}
        {discoverProgress && (
          <section
            aria-label="Discover Progress"
            className="bg-surface-container-lowest dark:bg-inverse-surface border border-outline-variant dark:border-outline/50 rounded-xl p-4 space-y-3"
          >
            {(() => {
              const stepDefs: { id: DiscoverStepId; label: string }[] = [
                { id: 'profiling', label: t(language, 'stepProfiling') },
                { id: 'finding_trends', label: t(language, 'stepFindingTrends') },
                { id: 'detecting_outliers', label: t(language, 'stepDetectingOutliers') },
                { id: 'writing_explanations', label: t(language, 'stepWritingExplanations') },
              ];
              const completedCount = stepDefs.filter((s) => {
                const st = discoverProgress.steps[s.id].status;
                return st === 'done' || st === 'skipped';
              }).length;
              const activeCount = stepDefs.filter(
                (s) => discoverProgress.steps[s.id].status === 'active'
              ).length;
              const pct = discoverProgress.isRunning
                ? Math.min(95, Math.max(12, Math.round(((completedCount + activeCount * 0.45) / stepDefs.length) * 100)))
                : 100;

              const fmtDuration = (ms: number | null) => {
                if (ms === null) return '';
                if (ms < 1000) return `${Math.round(ms)}ms`;
                return `${(ms / 1000).toFixed(1)}s`;
              };

              return (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`material-symbols-outlined text-[18px] ${
                          discoverProgress.isRunning
                            ? 'text-primary dark:text-inverse-primary animate-spin'
                            : 'text-secondary dark:text-secondary-fixed'
                        }`}
                      >
                        {discoverProgress.isRunning ? 'progress_activity' : 'check_circle'}
                      </span>
                      <span className="text-[13px] font-semibold text-on-surface dark:text-inverse-on-surface">
                        {discoverProgress.isRunning
                          ? t(language, 'discoverRunning')
                          : t(language, 'discoverComplete')}
                      </span>
                      {discoverProgress.cappedAt20 && (
                        <span className="text-[11px] font-medium text-on-surface-variant dark:text-surface-variant bg-surface-container-low dark:bg-[#1b2234] px-2 py-0.5 rounded-md border border-outline-variant/60 dark:border-outline/40">
                          {t(language, 'fullDataCorrLimitNote')}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 font-mono text-[12px] text-on-surface-variant dark:text-surface-variant tabular-nums shrink-0">
                      <span>{t(language, 'elapsedLabel')}:</span>
                      <strong className="text-on-surface dark:text-inverse-on-surface">
                        {(discoverProgress.elapsedMs / 1000).toFixed(1)}s
                      </strong>
                    </div>
                  </div>

                  {/* Linear Progress Track */}
                  <div className="w-full h-1.5 rounded-full bg-surface-container dark:bg-[#1b2234] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        discoverProgress.isRunning ? 'bg-primary-container' : 'bg-secondary'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  {/* 4 Step Pills */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                    {stepDefs.map((s, idx) => {
                      const info = discoverProgress.steps[s.id];
                      const isDone = info.status === 'done';
                      const isActive = info.status === 'active';
                      const isSkipped = info.status === 'skipped';
                      return (
                        <div
                          key={s.id}
                          className={`flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg border text-[12px] transition-colors ${
                            isActive
                              ? 'border-primary/60 bg-primary-fixed/30 dark:bg-primary-container/20 text-on-surface dark:text-inverse-on-surface font-medium'
                              : isDone
                              ? 'border-secondary/40 bg-secondary-container/30 dark:bg-secondary/15 text-on-surface dark:text-inverse-on-surface'
                              : 'border-outline-variant/60 dark:border-outline/30 bg-surface dark:bg-[#1b2234]/60 text-on-surface-variant dark:text-surface-variant'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            {isActive ? (
                              <span className="material-symbols-outlined text-[15px] text-primary dark:text-inverse-primary animate-spin shrink-0">
                                progress_activity
                              </span>
                            ) : isDone ? (
                              <span className="material-symbols-outlined text-[15px] text-secondary dark:text-secondary-fixed shrink-0">
                                check_circle
                              </span>
                            ) : isSkipped ? (
                              <span className="material-symbols-outlined text-[15px] text-on-surface-variant/70 shrink-0">
                                remove_circle_outline
                              </span>
                            ) : (
                              <span className="w-4 h-4 rounded-full bg-surface-container dark:bg-surface-container-high/20 text-[10px] font-semibold flex items-center justify-center shrink-0">
                                {idx + 1}
                              </span>
                            )}
                            <span className="truncate">{s.label}</span>
                          </div>
                          {info.durationMs !== null && (
                            <span className="font-mono text-[11px] text-on-surface-variant dark:text-surface-variant tabular-nums shrink-0">
                              {fmtDuration(info.durationMs)}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              );
            })()}
          </section>
        )}

        {/* Filter Bar */}
        <section
          aria-label="Dashboard Filters"
          className="bg-surface-container-lowest dark:bg-inverse-surface border border-outline-variant dark:border-outline/50 rounded-xl p-4 flex flex-wrap items-center gap-4"
        >
          <div className="flex items-center gap-2 text-on-surface-variant dark:text-surface-variant text-[12px] font-medium">
            <span className="material-symbols-outlined text-[18px]">filter_list</span>
            <span>{t(language, 'filtersLabel')}</span>
          </div>
          <div className="flex flex-wrap items-center gap-3 flex-1">
            <label className="flex items-center gap-2 bg-surface dark:bg-[#1b2234] border border-outline-variant dark:border-outline/50 rounded-lg px-3 py-1.5">
              <span className="text-[11px] font-semibold text-on-surface-variant dark:text-surface-variant">
                {t(language, 'dateRangeLabel')}
              </span>
              <select
                value={filters.dateRange}
                onChange={(e) => onChangeFilters({ ...filters, dateRange: e.target.value })}
                className="bg-transparent border-0 p-0 pr-4 text-[13px] text-on-surface dark:text-inverse-on-surface outline-none"
              >
                <option value="All">{t(language, 'allDates')}</option>
                <option value="Last 14 Days">{t(language, 'last14Days')}</option>
                <option value="Last 7 Days">{t(language, 'last7Days')}</option>
              </select>
            </label>

            <label className="flex items-center gap-2 bg-surface dark:bg-[#1b2234] border border-outline-variant dark:border-outline/50 rounded-lg px-3 py-1.5">
              <span className="text-[11px] font-semibold text-on-surface-variant dark:text-surface-variant">
                {t(language, 'channelLabel')}
              </span>
              <select
                value={filters.channel}
                onChange={(e) => onChangeFilters({ ...filters, channel: e.target.value })}
                className="bg-transparent border-0 p-0 pr-4 text-[13px] text-on-surface dark:text-inverse-on-surface outline-none"
              >
                <option value="All">{t(language, 'allChannels')}</option>
                {availableChannels.map((ch) => (
                  <option key={ch} value={ch}>
                    {ch}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-center gap-2 bg-surface dark:bg-[#1b2234] border border-outline-variant dark:border-outline/50 rounded-lg px-3 py-1.5">
              <span className="text-[11px] font-semibold text-on-surface-variant dark:text-surface-variant">
                {template === 'ecommerce' ? t(language, 'productLabel') : t(language, 'campaignLabel')}
              </span>
              <select
                value={filters.category}
                onChange={(e) => onChangeFilters({ ...filters, category: e.target.value })}
                className="bg-transparent border-0 p-0 pr-4 text-[13px] text-on-surface dark:text-inverse-on-surface outline-none"
              >
                <option value="All">
                  {t(language, 'allItems')} ({availableCategories.length})
                </option>
                {availableCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <span className="text-[12px] font-mono text-on-surface-variant dark:text-surface-variant tabular-nums">
            {computation
              ? `${computation.matchedRowCount.toLocaleString()} ${t(language, 'rowsMatched')}`
              : t(language, 'computing')}
          </span>
        </section>

        {/* Top Row: 4 KPI Cards (render immediately when aggSql resolves) */}
        {(() => {
          const ready = computation?.readySections;
          const kpisReady = Boolean(computation && (ready ? ready.kpis : computation.kpis.length > 0));
          const lineReady = Boolean(computation && (ready ? ready.line : true));
          const barReady = Boolean(computation && (ready ? ready.bar : true));
          const pieReady = Boolean(computation && (ready ? ready.pie : true));
          const tableReady = Boolean(computation && (ready ? ready.table : true));

          const insightOrder: InsightCardData['id'][] = [
            'trend',
            'top_performer',
            'anomaly',
            'correlation',
          ];

          return (
            <>
              <section aria-label="Key Performance Indicators" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
                {kpisReady && computation
                  ? computation.kpis.map((kpi) => (
                      <div
                        key={kpi.id}
                        className="bg-surface-container-lowest dark:bg-inverse-surface border border-outline-variant dark:border-outline/50 rounded-xl p-5 flex flex-col justify-between gap-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[12px] font-medium text-on-surface-variant dark:text-surface-variant">
                            {kpi.label}
                          </span>
                          <span
                            className={`text-[11px] font-semibold tabular-nums ${
                              kpi.deltaPositive === true
                                ? 'text-secondary dark:text-secondary-fixed'
                                : kpi.deltaPositive === false
                                ? 'text-error dark:text-error-container'
                                : 'text-on-surface-variant dark:text-surface-variant'
                            }`}
                          >
                            {kpi.deltaLabel}
                          </span>
                        </div>
                        <div className="text-[28px] font-bold text-on-surface dark:text-inverse-on-surface tabular-nums">
                          {kpi.value}
                        </div>
                        <div className="flex items-center justify-between pt-2 border-t border-outline-variant/70 dark:border-outline/40">
                          <span className="text-[12px] text-on-surface-variant dark:text-surface-variant truncate">
                            {kpi.subtext}
                          </span>
                          <button
                            type="button"
                            onClick={() => openVerification(kpi.verification)}
                            className="text-[11px] font-semibold text-primary dark:text-inverse-primary hover:underline flex items-center gap-1 whitespace-nowrap shrink-0"
                          >
                            <span className="material-symbols-outlined text-[14px]">functions</span>
                            <span>{t(language, 'howCalculated')}</span>
                          </button>
                        </div>
                      </div>
                    ))
                  : [0, 1, 2, 3].map((idx) => (
                      <div
                        key={idx}
                        className="bg-surface-container-lowest dark:bg-inverse-surface border border-outline-variant dark:border-outline/50 rounded-xl p-5 flex flex-col justify-between gap-3 animate-pulse"
                      >
                        <div className="h-3.5 w-24 rounded bg-surface-container dark:bg-[#1b2234]" />
                        <div className="h-8 w-28 rounded bg-surface-container dark:bg-[#1b2234]" />
                        <div className="h-3 w-full rounded bg-surface-container dark:bg-[#1b2234]" />
                      </div>
                    ))}
              </section>

              {/* Charts Grid (each chart renders immediately as its DuckDB SQL resolves) */}
              <section aria-label="Visualizations and Data" className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* Card 1: Line Chart */}
                <div className="bg-surface-container-lowest dark:bg-inverse-surface border border-outline-variant dark:border-outline/50 rounded-xl p-5 flex flex-col justify-between gap-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="text-[17px] font-semibold text-on-surface dark:text-inverse-on-surface">
                        {computation?.lineSeries.title || t(language, 'computingSection')}
                      </h2>
                      <p className="text-[12px] text-on-surface-variant dark:text-surface-variant">
                        {lineReady && computation
                          ? computation.lineSeries.subtitle
                          : t(language, 'computingSection')}
                      </p>
                    </div>
                    {lineReady && computation && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            openSheetsModal({
                              title: computation.lineSeries.title,
                              subtitle: computation.lineSeries.subtitle,
                              headers: [
                                mapping.dateCol || 'Date',
                                computation.lineSeries.primaryLabel,
                                computation.lineSeries.secondaryLabel,
                                'Anomaly Flagged',
                              ],
                              rows: computation.lineSeries.points.map((p) => [
                                p.label,
                                p.value,
                                p.secondaryValue ?? 0,
                                p.isAnomaly ? 'Yes' : 'No',
                              ]),
                              sql: computation.lineSeries.verification.sql,
                            })
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-surface-container-low dark:bg-surface-container-high/15 text-secondary dark:text-secondary-fixed text-[11px] font-semibold hover:bg-surface-container transition-colors flex items-center gap-1 whitespace-nowrap"
                        >
                          <span className="material-symbols-outlined text-[15px]">table_view</span>
                          <span>{t(language, 'verifyInSheets')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openVerification(computation.lineSeries.verification)}
                          className="px-2.5 py-1.5 rounded-lg bg-surface-container-low dark:bg-surface-container-high/15 text-primary dark:text-inverse-primary text-[11px] font-semibold hover:bg-surface-container transition-colors flex items-center gap-1 whitespace-nowrap"
                        >
                          <span className="material-symbols-outlined text-[15px]">code</span>
                          <span>{t(language, 'howCalculated')}</span>
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="w-full rounded-lg bg-surface dark:bg-[#1b2234] border border-outline-variant/70 dark:border-outline/40 p-2">
                    {lineReady && computation ? (
                      <EChartBox option={lineOption} theme={theme} className="w-full h-52" />
                    ) : (
                      <div className="w-full h-52 flex items-center justify-center gap-2 text-[13px] text-on-surface-variant dark:text-surface-variant animate-pulse">
                        <span className="material-symbols-outlined text-[18px] animate-spin">progress_activity</span>
                        <span>{t(language, 'computingSection')}</span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-outline-variant/70 dark:border-outline/40 text-[11px] text-on-surface-variant dark:text-surface-variant">
                    <span>{t(language, 'insightFooter')}</span>
                    <span className="font-mono tabular-nums">
                      {lineReady && computation ? `${computation.lineSeries.points.length} snapshots` : '...'}
                    </span>
                  </div>
                </div>

                {/* Card 2: Bar Chart */}
                <div className="bg-surface-container-lowest dark:bg-inverse-surface border border-outline-variant dark:border-outline/50 rounded-xl p-5 flex flex-col justify-between gap-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="text-[17px] font-semibold text-on-surface dark:text-inverse-on-surface">
                        {computation?.barSeries.title || t(language, 'computingSection')}
                      </h2>
                      <p className="text-[12px] text-on-surface-variant dark:text-surface-variant">
                        {barReady && computation
                          ? computation.barSeries.subtitle
                          : t(language, 'computingSection')}
                      </p>
                    </div>
                    {barReady && computation && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            openSheetsModal({
                              title: computation.barSeries.title,
                              subtitle: computation.barSeries.subtitle,
                              headers: ['Segment', computation.barSeries.title],
                              rows: computation.barSeries.points.map((p) => [p.label, p.value]),
                              sql: computation.barSeries.verification.sql,
                            })
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-surface-container-low dark:bg-surface-container-high/15 text-secondary dark:text-secondary-fixed text-[11px] font-semibold hover:bg-surface-container transition-colors flex items-center gap-1 whitespace-nowrap"
                        >
                          <span className="material-symbols-outlined text-[15px]">table_view</span>
                          <span>{t(language, 'verifyInSheets')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openVerification(computation.barSeries.verification)}
                          className="px-2.5 py-1.5 rounded-lg bg-surface-container-low dark:bg-surface-container-high/15 text-primary dark:text-inverse-primary text-[11px] font-semibold hover:bg-surface-container transition-colors flex items-center gap-1 whitespace-nowrap"
                        >
                          <span className="material-symbols-outlined text-[15px]">code</span>
                          <span>{t(language, 'howCalculated')}</span>
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="w-full rounded-lg bg-surface dark:bg-[#1b2234] border border-outline-variant/70 dark:border-outline/40 p-2">
                    {barReady && computation ? (
                      <EChartBox option={barOption} theme={theme} className="w-full h-52" />
                    ) : (
                      <div className="w-full h-52 flex items-center justify-center gap-2 text-[13px] text-on-surface-variant dark:text-surface-variant animate-pulse">
                        <span className="material-symbols-outlined text-[18px] animate-spin">progress_activity</span>
                        <span>{t(language, 'computingSection')}</span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-outline-variant/70 dark:border-outline/40 text-[11px] text-on-surface-variant dark:text-surface-variant">
                    <span>{t(language, 'insightFooter')}</span>
                    <span className="font-mono tabular-nums">
                      {barReady && computation ? `${computation.barSeries.points.length} segments` : '...'}
                    </span>
                  </div>
                </div>

                {/* Card 3: Pie Chart */}
                <div className="bg-surface-container-lowest dark:bg-inverse-surface border border-outline-variant dark:border-outline/50 rounded-xl p-5 flex flex-col justify-between gap-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="text-[17px] font-semibold text-on-surface dark:text-inverse-on-surface">
                        {computation?.pieSeries.title || t(language, 'computingSection')}
                      </h2>
                      <p className="text-[12px] text-on-surface-variant dark:text-surface-variant">
                        {pieReady && computation
                          ? computation.pieSeries.subtitle
                          : t(language, 'computingSection')}
                      </p>
                    </div>
                    {pieReady && computation && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            openSheetsModal({
                              title: computation.pieSeries.title,
                              subtitle: computation.pieSeries.subtitle,
                              headers: ['Source', computation.pieSeries.title],
                              rows: computation.pieSeries.points.map((p) => [p.label, p.value]),
                              sql: computation.pieSeries.verification.sql,
                            })
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-surface-container-low dark:bg-surface-container-high/15 text-secondary dark:text-secondary-fixed text-[11px] font-semibold hover:bg-surface-container transition-colors flex items-center gap-1 whitespace-nowrap"
                        >
                          <span className="material-symbols-outlined text-[15px]">table_view</span>
                          <span>{t(language, 'verifyInSheets')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openVerification(computation.pieSeries.verification)}
                          className="px-2.5 py-1.5 rounded-lg bg-surface-container-low dark:bg-surface-container-high/15 text-primary dark:text-inverse-primary text-[11px] font-semibold hover:bg-surface-container transition-colors flex items-center gap-1 whitespace-nowrap"
                        >
                          <span className="material-symbols-outlined text-[15px]">code</span>
                          <span>{t(language, 'howCalculated')}</span>
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="w-full rounded-lg bg-surface dark:bg-[#1b2234] border border-outline-variant/70 dark:border-outline/40 p-2">
                    {pieReady && computation ? (
                      <EChartBox option={pieOption} theme={theme} className="w-full h-52" />
                    ) : (
                      <div className="w-full h-52 flex items-center justify-center gap-2 text-[13px] text-on-surface-variant dark:text-surface-variant animate-pulse">
                        <span className="material-symbols-outlined text-[18px] animate-spin">progress_activity</span>
                        <span>{t(language, 'computingSection')}</span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-outline-variant/70 dark:border-outline/40 text-[11px] text-on-surface-variant dark:text-surface-variant">
                    <span>{t(language, 'insightFooter')}</span>
                    <span className="font-mono tabular-nums">
                      {pieReady && computation ? `${computation.pieSeries.points.length} sources` : '...'}
                    </span>
                  </div>
                </div>

                {/* Card 4: Data Table */}
                <div className="bg-surface-container-lowest dark:bg-inverse-surface border border-outline-variant dark:border-outline/50 rounded-xl p-5 flex flex-col justify-between gap-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="text-[17px] font-semibold text-on-surface dark:text-inverse-on-surface">
                        {computation?.tableData.title || t(language, 'computingSection')}
                      </h2>
                      <p className="text-[12px] text-on-surface-variant dark:text-surface-variant">
                        {tableReady && computation
                          ? computation.tableData.subtitle
                          : t(language, 'computingSection')}
                      </p>
                    </div>
                    {tableReady && computation && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            openSheetsModal({
                              title: computation.tableData.title,
                              subtitle: computation.tableData.subtitle,
                              headers: [
                                template === 'seo' ? 'Query / Segment' : 'Name',
                                'Channel',
                                template === 'seo' ? 'Clicks' : 'Spend',
                                'Revenue',
                                'ROAS',
                                'CTR (%)',
                              ],
                              rows: computation.tableData.rows.map((r) => [
                                r.name,
                                r.channel || '-',
                                template === 'seo' ? Math.round(r.orders) : Number(r.spend.toFixed(2)),
                                Number(r.revenue.toFixed(2)),
                                Number(r.roas.toFixed(2)),
                                Number(r.ctr.toFixed(2)),
                              ]),
                              sql: computation.tableData.verification.sql,
                            })
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-surface-container-low dark:bg-surface-container-high/15 text-secondary dark:text-secondary-fixed text-[11px] font-semibold hover:bg-surface-container transition-colors flex items-center gap-1 whitespace-nowrap"
                        >
                          <span className="material-symbols-outlined text-[15px]">table_view</span>
                          <span>{t(language, 'verifyInSheets')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openVerification(computation.tableData.verification)}
                          className="px-2.5 py-1.5 rounded-lg bg-surface-container-low dark:bg-surface-container-high/15 text-primary dark:text-inverse-primary text-[11px] font-semibold hover:bg-surface-container transition-colors flex items-center gap-1 whitespace-nowrap"
                        >
                          <span className="material-symbols-outlined text-[15px]">code</span>
                          <span>{t(language, 'howCalculated')}</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {tableReady && computation ? (
                    <div className="overflow-x-auto border border-outline-variant dark:border-outline/40 rounded-lg">
                      <table className="w-full text-left border-collapse">
                        <thead className="bg-surface dark:bg-[#1b2234] border-b border-outline-variant dark:border-outline/40">
                          <tr className="text-[11px] font-semibold text-on-surface-variant dark:text-surface-variant">
                            <th className="py-2.5 px-3">{template === 'seo' ? 'Query / Segment' : 'Name'}</th>
                            <th className="py-2.5 px-3 text-right">{template === 'seo' ? 'Clicks' : 'Spend'}</th>
                            <th className="py-2.5 px-3 text-right">{template === 'seo' ? 'Revenue' : 'ROAS'}</th>
                            <th className="py-2.5 px-3 text-right">CTR</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-outline-variant/60 dark:divide-outline/30 text-[13px]">
                          {computation.tableData.rows.map((row) => (
                            <tr
                              key={row.name}
                              className={
                                row.isLowPerformer
                                  ? 'bg-error-container/40 dark:bg-error-container/15'
                                  : 'hover:bg-surface-container-low/50 dark:hover:bg-surface-container-high/10'
                              }
                            >
                              <td className="py-2.5 px-3 font-medium text-on-surface dark:text-inverse-on-surface max-w-[160px] truncate">
                                {row.name}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                                {template === 'seo'
                                  ? Math.round(row.orders).toLocaleString()
                                  : `${currencySymbol}${Math.round(row.spend).toLocaleString()}`}
                              </td>
                              <td
                                className={`py-2.5 px-3 text-right font-mono font-semibold tabular-nums ${
                                  template === 'seo'
                                    ? ''
                                    : row.isLowPerformer
                                    ? 'text-error dark:text-error-container'
                                    : row.roas >= 4
                                    ? 'text-secondary dark:text-secondary-fixed'
                                    : ''
                                }`}
                              >
                                {template === 'seo'
                                  ? `${currencySymbol}${Math.round(row.revenue).toLocaleString()}`
                                  : `${row.roas.toFixed(2)}x`}
                              </td>
                              <td
                                className={`py-2.5 px-3 text-right font-mono tabular-nums ${
                                  template === 'seo' && row.isLowPerformer
                                    ? 'text-error dark:text-error-container font-semibold'
                                    : ''
                                }`}
                              >
                                {row.ctr.toFixed(2)}%
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="w-full h-52 rounded-lg bg-surface dark:bg-[#1b2234] border border-outline-variant/70 dark:border-outline/40 flex items-center justify-center gap-2 text-[13px] text-on-surface-variant dark:text-surface-variant animate-pulse">
                      <span className="material-symbols-outlined text-[18px] animate-spin">progress_activity</span>
                      <span>{t(language, 'computingSection')}</span>
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-2 border-t border-outline-variant/70 dark:border-outline/40 text-[11px] text-on-surface-variant dark:text-surface-variant">
                    <span>{t(language, 'insightFooter')}</span>
                    <span className="font-mono tabular-nums">
                      {tableReady && computation
                        ? `Showing ${computation.tableData.rows.length} of ${computation.tableData.totalAvailable}`
                        : '...'}
                    </span>
                  </div>
                </div>
              </section>

              {/* Insight Cards Section: show numbers immediately when computed; fill AI explanation afterwards with small loading indicator */}
              <section aria-label="AI-Explained Insights" className="flex flex-col gap-4">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h2 className="text-[22px] font-semibold text-on-surface dark:text-inverse-on-surface">
                    {t(language, 'keyInsights')}
                  </h2>
                  <div className="flex items-center gap-3">
                    {isExplainingInsights && (
                      <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-primary dark:text-inverse-primary">
                        <span className="material-symbols-outlined text-[15px] animate-spin">
                          progress_activity
                        </span>
                        <span>{t(language, 'writingAiExplanation')}</span>
                      </span>
                    )}
                    <span className="text-[12px] text-on-surface-variant dark:text-surface-variant">
                      {computation?.insights.length ?? 0} {t(language, 'codeVerifiedFindings')}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {insightOrder.map((insightId) => {
                    const ins = computation?.insights.find((item) => item.id === insightId);
                    if (!ins) {
                      return (
                        <article
                          key={insightId}
                          className="bg-surface-container-lowest dark:bg-inverse-surface border border-outline-variant dark:border-outline/50 rounded-xl p-5 flex flex-col justify-between gap-3 animate-pulse min-h-[168px]"
                        >
                          <div className="flex items-center justify-between">
                            <div className="h-4 w-32 rounded bg-surface-container dark:bg-[#1b2234]" />
                            <div className="h-4 w-24 rounded bg-surface-container dark:bg-[#1b2234]" />
                          </div>
                          <div className="space-y-2">
                            <div className="h-3.5 w-full rounded bg-surface-container dark:bg-[#1b2234]" />
                            <div className="h-3.5 w-4/5 rounded bg-surface-container dark:bg-[#1b2234]" />
                          </div>
                          <div className="text-[11px] text-on-surface-variant dark:text-surface-variant">
                            {t(language, 'computingSection')}
                          </div>
                        </article>
                      );
                    }

                    const iconMap: Record<typeof ins.type, { icon: string; style: string }> = {
                      trend: {
                        icon: 'trending_up',
                        style: 'bg-primary-fixed dark:bg-primary-container/30 text-primary dark:text-inverse-primary',
                      },
                      top_performer: {
                        icon: 'emoji_events',
                        style: 'bg-secondary-container/70 dark:bg-secondary/25 text-on-secondary-container dark:text-secondary-fixed',
                      },
                      anomaly: {
                        icon: 'warning',
                        style: 'bg-error-container text-on-error-container',
                      },
                      correlation: {
                        icon: 'hub',
                        style: 'bg-surface-container dark:bg-surface-container-high/20 text-primary dark:text-inverse-primary',
                      },
                    };
                    const confColor =
                      ins.confidence === 'High'
                        ? 'bg-secondary-container text-on-secondary-container'
                        : ins.confidence === 'Medium'
                        ? 'bg-tertiary-fixed text-on-tertiary-fixed-variant'
                        : 'bg-error-container text-on-error-container';

                    const hasAiText = Boolean(aiInsightExplanations[ins.id]);
                    const awaitingAi = isExplainingInsights && !hasAiText;

                    return (
                      <article
                        key={ins.id}
                        className="bg-surface-container-lowest dark:bg-inverse-surface border border-outline-variant dark:border-outline/50 rounded-xl p-5 flex flex-col justify-between gap-3"
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-2">
                            <span className={`p-1.5 rounded-lg ${iconMap[ins.type].style}`}>
                              <span className="material-symbols-outlined text-[18px]">
                                {iconMap[ins.type].icon}
                              </span>
                            </span>
                            <span className="text-[14px] font-semibold text-on-surface dark:text-inverse-on-surface">
                              {ins.title}
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-surface dark:bg-[#1b2234] border border-outline-variant/60 dark:border-outline/40 font-mono text-[11px] font-semibold text-on-surface dark:text-inverse-on-surface tabular-nums">
                              {ins.verification.metricValue}
                            </span>
                          </div>
                          <span className={`px-2.5 py-0.5 rounded-md text-[11px] font-semibold ${confColor}`}>
                            {ins.confidence} {t(language, 'confidenceWord')}
                          </span>
                        </div>

                        <div className="space-y-1.5">
                          <p className="text-[14px] text-on-surface dark:text-inverse-on-surface leading-relaxed">
                            {aiInsightExplanations[ins.id] || ins.explanation}
                          </p>
                          {awaitingAi && (
                            <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-primary dark:text-inverse-primary">
                              <span className="material-symbols-outlined text-[14px] animate-spin">
                                progress_activity
                              </span>
                              <span>{t(language, 'writingAiExplanation')}</span>
                            </div>
                          )}
                        </div>

                        <div className="space-y-1.5 pt-2 border-t border-outline-variant/70 dark:border-outline/40">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`text-[11px] font-medium ${
                                ins.confidence === 'Low'
                                  ? 'text-error dark:text-error-container'
                                  : ins.confidence === 'Medium'
                                  ? 'text-tertiary dark:text-tertiary-fixed-dim'
                                  : 'text-on-surface-variant dark:text-surface-variant'
                              }`}
                            >
                              {ins.confidenceNote}
                            </span>
                            <button
                              type="button"
                              onClick={() => openVerification(ins.verification)}
                              className="text-[11px] font-semibold text-primary dark:text-inverse-primary hover:underline whitespace-nowrap shrink-0"
                            >
                              {t(language, 'howCalculated')}
                            </button>
                          </div>
                          <div className="text-[11px] text-on-surface-variant/80 dark:text-surface-variant/70">
                            {t(language, 'insightFooter')}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            </>
          );
        })()}
      </main>

      {/* Right-Side Open Verification Drawer */}
      {drawerOpen && activeVerification && (
        <aside
          id="verification-drawer"
          className="fixed xl:sticky right-0 top-16 h-[calc(100vh-4rem)] w-88 sm:w-96 shrink-0 bg-surface-container-lowest dark:bg-inverse-surface border-l border-outline-variant dark:border-outline/50 flex flex-col z-30 shadow-lg xl:shadow-none"
        >
          <div className="p-5 border-b border-outline-variant dark:border-outline/40 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-semibold text-primary dark:text-inverse-primary uppercase tracking-wider">
                {t(language, 'verificationTitle')}
              </span>
              <h3 className="text-[16px] font-semibold text-on-surface dark:text-inverse-on-surface">
                {t(language, 'howCalculated')}
              </h3>
            </div>
            <button
              type="button"
              aria-label="Close verification drawer"
              onClick={() => setDrawerOpen(false)}
              className="p-1.5 rounded-lg text-on-surface-variant dark:text-surface-variant hover:bg-surface-container-low dark:hover:bg-surface-container-high/15"
            >
              <span className="material-symbols-outlined text-[20px]">close</span>
            </button>
          </div>

          {/* Drawer Tabs */}
          <div className="flex border-b border-outline-variant dark:border-outline/40 px-5 gap-4" role="tablist">
            {(
              [
                { id: 'formula', label: t(language, 'tabFormula') },
                { id: 'sql', label: t(language, 'tabSql') },
                { id: 'python', label: t(language, 'tabPython') },
                { id: 'data', label: t(language, 'tabDataUsed') },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setDrawerTab(tab.id)}
                className={`py-3 text-[12px] font-medium transition-colors whitespace-nowrap ${
                  drawerTab === tab.id
                    ? 'text-primary dark:text-inverse-primary border-b-2 border-primary dark:border-inverse-primary font-semibold'
                    : 'text-on-surface-variant dark:text-surface-variant hover:text-on-surface'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Drawer Content */}
          <div className="p-5 flex-1 overflow-y-auto flex flex-col gap-4 pb-44">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] text-on-surface-variant dark:text-surface-variant truncate">
                {t(language, 'metricLabel')}{' '}
                <strong className="text-on-surface dark:text-inverse-on-surface">
                  {activeVerification.title} ({activeVerification.metricValue})
                </strong>
              </span>
              <button
                type="button"
                onClick={handleCopyCode}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface-container-low dark:bg-surface-container-high/15 text-on-surface dark:text-inverse-on-surface text-[11px] font-medium hover:bg-surface-container transition-colors shrink-0"
              >
                <span className="material-symbols-outlined text-[14px]">content_copy</span>
                <span>{copiedCode ? t(language, 'copied') : t(language, 'copyCode')}</span>
              </button>
            </div>

            {drawerTab === 'data' ? (
              <div className="space-y-3">
                <div className="bg-surface dark:bg-[#1b2234] border border-outline-variant dark:border-outline/40 rounded-xl p-4 space-y-2.5 text-[12px]">
                  <div>
                    <span className="text-on-surface-variant dark:text-surface-variant">
                      {t(language, 'tableLabel')}
                    </span>{' '}
                    <code className="font-mono font-semibold">working_data</code>
                    {hasActiveJoinView && activeJoin && (
                      <span className="text-on-surface-variant dark:text-surface-variant">
                        {' '}
                        ({activeJoin.viewName})
                      </span>
                    )}
                  </div>
                  <div>
                    <span className="text-on-surface-variant dark:text-surface-variant">
                      {t(language, 'rowsEvaluatedLabel')}
                    </span>{' '}
                    <strong className="font-mono tabular-nums">{activeVerification.rowCount}</strong>
                  </div>
                  <div>
                    <span className="text-on-surface-variant dark:text-surface-variant">
                      {t(language, 'columnsUsedLabel')}
                    </span>{' '}
                    <code className="font-mono">
                      {activeVerification.columnsUsed.join(', ') || 'All columns'}
                    </code>
                  </div>
                  <div>
                    <span className="text-on-surface-variant dark:text-surface-variant">
                      {t(language, 'activeFiltersLabel')}
                    </span>{' '}
                    <span>{activeVerification.filtersApplied}</span>
                  </div>
                </div>

                {hasActiveJoinView && activeJoin && (
                  <div className="bg-surface dark:bg-[#1b2234] border border-outline-variant dark:border-outline/40 rounded-xl p-4 space-y-2 text-[12px]">
                    <div className="font-semibold text-on-surface dark:text-inverse-on-surface">
                      {t(language, 'joinSqlViewBtn')} ({activeJoin.viewName})
                    </div>
                    {activeJoin.joinMode === 'date_aggregate' && (
                      <div className="rounded-lg bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-700/60 px-3 py-2 text-[11px] font-semibold text-amber-950 dark:text-amber-100 flex items-center gap-2">
                        <span className="material-symbols-outlined text-[16px] text-amber-600 dark:text-amber-400 shrink-0">
                          warning
                        </span>
                        <span>{t(language, 'dateOnlyWarning')}</span>
                      </div>
                    )}
                    <div className="text-on-surface-variant dark:text-surface-variant tabular-nums">
                      {activeJoin.joinMode === 'date_aggregate' ? (
                        <>
                          {activeJoin.leftTableDisplayName} {activeJoin.joinType} JOIN{' '}
                          {activeJoin.rightTableDisplayName} on cleaned date (
                          <code className="font-mono">
                            {activeJoin.leftKey} = {activeJoin.rightKey}
                          </code>
                          ) · {activeJoin.matchPercentage}% ·{' '}
                          {(
                            activeJoin.singleTableDatesCount ??
                            activeJoin.unmatchedLeftRows + activeJoin.unmatchedRightRows
                          ).toLocaleString()}{' '}
                          {t(language, 'singleTableDatesLabel').toLowerCase()}
                        </>
                      ) : (
                        <>
                          {activeJoin.leftTableDisplayName} {activeJoin.joinType} JOIN{' '}
                          {activeJoin.rightTableDisplayName} on{' '}
                          <code className="font-mono">
                            {activeJoin.leftKey} = {activeJoin.rightKey}
                          </code>{' '}
                          · {activeJoin.matchPercentage}% ({activeJoin.unmatchedLeftRows}{' '}
                          {t(language, 'unmatchedLeftWord')})
                        </>
                      )}
                    </div>
                    <pre className="pt-1 font-mono text-[11px] text-on-surface dark:text-inverse-on-surface overflow-x-auto whitespace-pre-wrap">
                      {activeJoin.viewSql}
                    </pre>
                  </div>
                )}
              </div>
            ) : (
              <pre className="bg-surface dark:bg-[#1b2234] border border-outline-variant dark:border-outline/40 rounded-xl p-4 font-mono text-[12px] text-on-surface dark:text-inverse-on-surface overflow-x-auto whitespace-pre-wrap">
                {drawerTab === 'formula'
                  ? activeVerification.formula
                  : drawerTab === 'sql'
                  ? combinedSqlForDrawer
                  : activeVerification.python}
              </pre>
            )}

            <div className="bg-surface-container-low dark:bg-surface-container-high/10 rounded-xl p-4 flex flex-col gap-2">
              <div className="flex items-center gap-2 text-secondary dark:text-secondary-fixed text-[12px] font-semibold">
                <span className="material-symbols-outlined text-[18px] material-symbols-filled">
                  verified
                </span>
                <span>{t(language, 'deterministicHeading')}</span>
              </div>
              <p className="text-[12px] text-on-surface-variant dark:text-surface-variant leading-relaxed">
                {t(language, 'deterministicDesc')}
              </p>
            </div>
          </div>
        </aside>
      )}

      {/* Bottom Docked "Ask your data" Chat Box */}
      <div className="fixed bottom-0 left-0 lg:left-60 right-0 z-30 bg-surface-container-lowest/95 dark:bg-inverse-surface/95 backdrop-blur-md border-t border-outline-variant dark:border-outline/50 shadow-lg px-4 md:px-8 py-3 no-print">
        <div className="max-w-5xl mx-auto flex flex-col gap-2.5">
          {latestAsk ? (
            <div className="bg-surface-container-low dark:bg-surface-container-high/10 border border-outline-variant dark:border-outline/40 rounded-xl p-3 flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <span className="p-1.5 rounded-lg bg-primary-container text-on-primary shrink-0">
                  <span className="material-symbols-outlined text-[16px]">smart_toy</span>
                </span>
                <div className="flex flex-col gap-0.5 min-w-0">
                  <span className="text-[11px] font-semibold text-primary dark:text-inverse-primary truncate">
                    Q: &ldquo;{latestAsk.question}&rdquo;
                  </span>
                  {latestAsk.error ? (
                    <p className="text-[13px] text-error dark:text-error-container">{latestAsk.error}</p>
                  ) : (
                    <p className="text-[13px] text-on-surface dark:text-inverse-on-surface">
                      {latestAsk.answer}
                    </p>
                  )}
                  {latestAsk.sql && (
                    <code className="font-mono text-[11px] text-on-surface-variant dark:text-surface-variant truncate">
                      SQL: {latestAsk.sql}
                    </code>
                  )}
                </div>
              </div>
              {latestAsk.sql && !latestAsk.error && (
                <button
                  type="button"
                  onClick={() =>
                    openVerification({
                      title: 'Ask Your Data Query',
                      metricValue: `${latestAsk.rows.length} rows`,
                      formula: latestAsk.answer,
                      sql: latestAsk.sql,
                      python: `# Executed via DuckDB-WASM\nresult = con.execute("""${latestAsk.sql}""").fetchdf()`,
                      columnsUsed: latestAsk.columns,
                      rowCount: latestAsk.rows.length,
                      filtersApplied: 'Read-only DuckDB SELECT',
                    })
                  }
                  className="shrink-0 px-2.5 py-1.5 rounded-lg bg-surface-container-lowest dark:bg-[#1b2234] border border-outline-variant dark:border-outline/50 text-[11px] font-semibold text-primary dark:text-inverse-primary hover:underline whitespace-nowrap"
                >
                  {t(language, 'inspectSql')} ({latestAsk.rows.length} {t(language, 'rowsWord')})
                </button>
              )}
            </div>
          ) : (
            <div className="bg-surface-container-low dark:bg-surface-container-high/10 border border-outline-variant dark:border-outline/40 rounded-xl p-2.5 flex flex-wrap items-center justify-between gap-2 text-[12px]">
              <span className="text-on-surface-variant dark:text-surface-variant">
                {t(language, 'tryAsking')}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {(language === 'hi'
                  ? [
                      'मार्च में बिक्री क्यों घटी?',
                      'किस चैनल का ROAS सबसे अधिक है?',
                      'राजस्व के अनुसार शीर्ष 5 कैंपेन दिखाएं',
                    ]
                  : [
                      'Why did sales drop in March?',
                      'Which channel has the highest ROAS?',
                      'Show top 5 campaigns by revenue',
                    ]
                ).map((sampleQ) => (
                  <button
                    key={sampleQ}
                    type="button"
                    onClick={() => setQuestionInput(sampleQ)}
                    className="px-2.5 py-1 rounded-md bg-surface-container-lowest dark:bg-[#1b2234] border border-outline-variant dark:border-outline/40 text-on-surface dark:text-inverse-on-surface hover:border-primary text-[11px] font-medium transition-colors"
                  >
                    {sampleQ}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Input Bar */}
          <form onSubmit={handleSubmitQuestion} className="flex items-center gap-2">
            <div className="relative flex-1">
              <input
                type="text"
                value={questionInput}
                onChange={(e) => setQuestionInput(e.target.value)}
                placeholder={t(language, 'askPlaceholder')}
                className="w-full pl-4 pr-12 py-2.5 rounded-xl bg-surface dark:bg-[#1b2234] border border-outline-variant dark:border-outline/50 text-[14px] text-on-surface dark:text-inverse-on-surface placeholder:text-on-surface-variant/70 focus:ring-2 focus:ring-primary-container focus:border-primary-container outline-none"
              />
              <button
                type="submit"
                disabled={isAsking || !questionInput.trim()}
                aria-label="Send question"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg bg-primary-container text-on-primary hover:bg-primary disabled:opacity-40 transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]">
                  {isAsking ? 'hourglass_top' : 'send'}
                </span>
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Verify in Google Sheets Modal */}
      {sheetsExportTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="sheets-verify-title"
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-surface-container-lowest dark:bg-inverse-surface border border-outline-variant dark:border-outline/50 rounded-2xl max-w-2xl w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-secondary dark:text-secondary-fixed">
                  {t(language, 'verifySheetsModalTag')}
                </div>
                <h3
                  id="sheets-verify-title"
                  className="text-[18px] font-bold text-on-surface dark:text-inverse-on-surface"
                >
                  {sheetsExportTarget.title}
                </h3>
                <p className="text-[12px] text-on-surface-variant dark:text-surface-variant mt-0.5">
                  {sheetsExportTarget.subtitle} · {sheetsExportTarget.rows.length}{' '}
                  {t(language, 'underlyingRowsWord')}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setSheetsExportTarget(null)}
                className="p-1.5 rounded-lg text-on-surface-variant hover:bg-surface-container-low"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <div className="overflow-x-auto max-h-60 border border-outline-variant dark:border-outline/40 rounded-xl">
              <table className="w-full text-left border-collapse text-[12px]">
                <thead className="bg-surface dark:bg-[#1b2234] border-b border-outline-variant dark:border-outline/40">
                  <tr>
                    {sheetsExportTarget.headers.map((h) => (
                      <th
                        key={h}
                        className="py-2 px-3 font-semibold text-on-surface-variant dark:text-surface-variant whitespace-nowrap"
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/50 dark:divide-outline/30 font-mono">
                  {sheetsExportTarget.rows.slice(0, 12).map((row, idx) => (
                    <tr key={idx}>
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="py-2 px-3 whitespace-nowrap tabular-nums">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {sheetExportError && (
              <div className="p-3 rounded-xl bg-error-container/60 border border-error/40 text-on-error-container text-[12px]">
                {sheetExportError}
              </div>
            )}

            {createdSheetUrl ? (
              <div className="p-4 rounded-xl bg-secondary-container/60 dark:bg-secondary/20 border border-secondary/40 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-[13px] font-medium text-on-secondary-container dark:text-secondary-fixed">
                  <span className="material-symbols-outlined text-[20px]">check_circle</span>
                  <span>{t(language, 'googleSheetCreatedMsg')}</span>
                </div>
                <a
                  href={createdSheetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-secondary text-white text-[12px] font-semibold hover:opacity-90"
                >
                  <span>{t(language, 'openInGoogleSheets')}</span>
                  <span className="material-symbols-outlined text-[16px]">open_in_new</span>
                </a>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <span className="text-[11px] text-on-surface-variant dark:text-surface-variant">
                  {t(language, 'driveScopeNote')}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => exportChartCsv(sheetsExportTarget)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-outline-variant dark:border-outline/50 bg-surface-container-low dark:bg-[#1b2234] text-[12px] font-medium text-on-surface dark:text-inverse-on-surface hover:bg-surface-container"
                  >
                    <span className="material-symbols-outlined text-[16px]">download</span>
                    <span>{t(language, 'downloadCsvBtn')}</span>
                  </button>
                  <button
                    type="button"
                    disabled={isExportingSheet || isDriveBusy}
                    onClick={handleConfirmExportToSheets}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary-container text-on-primary text-[12px] font-semibold hover:bg-primary disabled:opacity-50"
                  >
                    <span className="material-symbols-outlined text-[16px]">add_to_drive</span>
                    <span>
                      {isExportingSheet || isDriveBusy
                        ? t(language, 'creatingSheet')
                        : driveNeedsAuth
                        ? t(language, 'signInAndExportSheets')
                        : t(language, 'exportToSheets')}
                    </span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
