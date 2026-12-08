import React, { useState } from 'react';
import { t } from '../i18n/translations';
import { exportCleanedCsv } from '../services/exportService';
import {
  ChangeLogEntry,
  CleaningRuleId,
  CleaningStep,
  ColumnRole,
  DatasetProfile,
  Language,
} from '../types/insight';

interface CleanScreenProps {
  language: Language;
  fileName: string;
  originalRows: Record<string, string>[];
  workingRows: Record<string, string>[];
  headers: string[];
  profile: DatasetProfile;
  columnRoles: Record<string, ColumnRole>;
  onChangeColumnRole: (col: string, role: ColumnRole) => void;
  cleaningSteps: CleaningStep[];
  onToggleStepEnabled: (stepId: CleaningRuleId) => void;
  onApplyAllSteps: () => void;
  onApplySingleStep: (stepId: CleaningRuleId) => void;
  changeLog: ChangeLogEntry[];
  onUndoLogEntry: (stepId: CleaningRuleId) => void;
  onResetToOriginal: () => void;
  aiSummary: string;
  isGeneratingSummary: boolean;
  onRefreshAiSummary: () => void;
  onProceedToDashboard: () => void;
}

export const CleanScreen: React.FC<CleanScreenProps> = ({
  language,
  fileName,
  originalRows,
  workingRows,
  headers,
  profile,
  columnRoles,
  onChangeColumnRole,
  cleaningSteps,
  onToggleStepEnabled,
  onApplyAllSteps,
  onApplySingleStep,
  changeLog,
  onUndoLogEntry,
  onResetToOriginal,
  aiSummary,
  isGeneratingSummary,
  onRefreshAiSummary,
  onProceedToDashboard,
}) => {
  const [previewMode, setPreviewMode] = useState<'after' | 'before'>('after');
  const [reviewIndex, setReviewIndex] = useState<number | null>(null);
  const [showAllColsRoles, setShowAllColsRoles] = useState(false);

  const activeRows = previewMode === 'before' ? originalRows : workingRows;

  // Sort rows so flagged problem rows appear first in Preview
  const sortedPreviewIndices = [...activeRows.keys()].sort((a, b) => {
    const aIssues = Object.keys(profile.problemCells[a] || {}).length;
    const bIssues = Object.keys(profile.problemCells[b] || {}).length;
    return bIssues - aIssues;
  });

  const pendingSteps = cleaningSteps.filter((s) => !s.applied);
  const currentReviewStep =
    reviewIndex !== null && pendingSteps[reviewIndex] ? pendingSteps[reviewIndex] : null;

  const visibleRoleCols = showAllColsRoles ? headers : headers.slice(0, 8);

  return (
    <main className="flex-1 w-full max-w-7xl mx-auto px-4 md:px-8 py-6 pb-28 space-y-6">
      {/* Top Info Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-surface-container-low dark:bg-surface-container-high/10 border border-outline-variant dark:border-outline/40 rounded-xl px-4 py-3">
        <div className="flex items-center gap-3">
          <span className="material-symbols-outlined text-[20px] text-primary dark:text-inverse-primary">
            shield_lock
          </span>
          <p className="text-[14px] text-on-surface dark:text-inverse-on-surface">
            {t(language, 'originalNeverModified')}
          </p>
        </div>
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="font-mono text-[12px] text-on-surface-variant dark:text-surface-variant bg-surface-container-lowest dark:bg-inverse-surface px-2.5 py-1 rounded border border-outline-variant dark:border-outline/50">
            {fileName}
          </span>
          <button
            type="button"
            onClick={() => exportCleanedCsv(headers, workingRows, fileName)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-container-lowest dark:bg-inverse-surface border border-outline-variant dark:border-outline/50 text-[12px] font-medium text-on-surface dark:text-inverse-on-surface hover:bg-surface-container transition-colors whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[16px] text-secondary dark:text-secondary-fixed">
              download
            </span>
            <span>{t(language, 'exportCleanedCsv')}</span>
          </button>
        </div>
      </div>

      {/* 5 Summary KPI Cards */}
      <section aria-label="Dataset Summary KPIs" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        <div className="bg-surface-container-lowest dark:bg-inverse-surface border border-outline-variant dark:border-outline/50 rounded-xl p-4">
          <div className="flex items-center justify-between text-on-surface-variant dark:text-surface-variant mb-1">
            <span className="text-[12px] font-medium">{t(language, 'kpiRows')}</span>
            <span className="material-symbols-outlined text-[18px]">table_rows</span>
          </div>
          <div className="text-[24px] font-bold text-on-surface dark:text-inverse-on-surface tabular-nums">
            {workingRows.length.toLocaleString()}
          </div>
          <div className="text-[12px] text-on-surface-variant dark:text-surface-variant mt-0.5 tabular-nums">
            {t(language, 'kpiOriginal')}: {originalRows.length.toLocaleString()}
          </div>
        </div>

        <div className="bg-surface-container-lowest dark:bg-inverse-surface border border-outline-variant dark:border-outline/50 rounded-xl p-4">
          <div className="flex items-center justify-between text-on-surface-variant dark:text-surface-variant mb-1">
            <span className="text-[12px] font-medium">{t(language, 'kpiColumns')}</span>
            <span className="material-symbols-outlined text-[18px]">view_column</span>
          </div>
          <div className="text-[24px] font-bold text-on-surface dark:text-inverse-on-surface tabular-nums">
            {profile.colCount}
          </div>
          <div className="text-[12px] text-on-surface-variant dark:text-surface-variant mt-0.5 tabular-nums">
            {profile.numericCols} {t(language, 'kpiNumeric')} · {profile.textCols} {t(language, 'kpiText')}
          </div>
        </div>

        <div className="bg-surface-container-lowest dark:bg-inverse-surface border border-outline-variant dark:border-outline/50 rounded-xl p-4">
          <div className="flex items-center justify-between text-on-error-container dark:text-error-container mb-1">
            <span className="text-[12px] font-medium">{t(language, 'kpiMissing')}</span>
            <span className="material-symbols-outlined text-[18px]">help_outline</span>
          </div>
          <div className="text-[24px] font-bold text-on-error-container dark:text-error-container tabular-nums">
            {profile.missingTotal}
          </div>
          <div className="text-[12px] text-on-surface-variant dark:text-surface-variant mt-0.5">
            {t(language, 'kpiMissingSub')}
          </div>
        </div>

        <div className="bg-surface-container-lowest dark:bg-inverse-surface border border-outline-variant dark:border-outline/50 rounded-xl p-4">
          <div className="flex items-center justify-between text-on-error-container dark:text-error-container mb-1">
            <span className="text-[12px] font-medium">{t(language, 'kpiDuplicates')}</span>
            <span className="material-symbols-outlined text-[18px]">content_copy</span>
          </div>
          <div className="text-[24px] font-bold text-on-error-container dark:text-error-container tabular-nums">
            {profile.duplicateCount}
          </div>
          <div className="text-[12px] text-on-surface-variant dark:text-surface-variant mt-0.5">
            {t(language, 'kpiDuplicatesSub')}
          </div>
        </div>

        <div className="bg-surface-container-lowest dark:bg-inverse-surface border border-outline-variant dark:border-outline/50 rounded-xl p-4 col-span-2 sm:col-span-1">
          <div className="flex items-center justify-between text-on-tertiary-fixed-variant dark:text-tertiary-fixed-dim mb-1">
            <span className="text-[12px] font-medium">{t(language, 'kpiOutliers')}</span>
            <span className="material-symbols-outlined text-[18px]">warning_amber</span>
          </div>
          <div className="text-[24px] font-bold text-on-tertiary-fixed-variant dark:text-tertiary-fixed-dim tabular-nums">
            {profile.outlierCount}
          </div>
          <div className="text-[12px] text-on-surface-variant dark:text-surface-variant mt-0.5 truncate">
            {profile.outlierThresholdLabel}
          </div>
        </div>
      </section>

      {/* Plain-English "What this data is about" Summary Card + Editable Column Roles */}
      <section className="bg-surface-container-lowest dark:bg-inverse-surface border border-outline-variant dark:border-outline/50 rounded-xl p-5 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-primary-fixed dark:bg-primary-container/30 text-primary dark:text-inverse-primary flex items-center justify-center shrink-0 mt-0.5">
              <span className="material-symbols-outlined text-[20px]">auto_awesome</span>
            </div>
            <div className="space-y-1">
              <h2 className="text-[17px] font-semibold text-on-surface dark:text-inverse-on-surface">
                {t(language, 'whatDataIsAbout')}
              </h2>
              <p className="text-[14px] text-on-surface-variant dark:text-surface-variant leading-relaxed">
                {isGeneratingSummary ? t(language, 'analyzingSchemaAi') : aiSummary}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isGeneratingSummary}
            onClick={onRefreshAiSummary}
            className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-outline-variant dark:border-outline/50 bg-surface-container-low dark:bg-surface-container-high/15 text-[12px] font-medium text-on-surface dark:text-inverse-on-surface hover:bg-surface-container transition-colors whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[15px]">refresh</span>
            <span>{t(language, 'aiSummaryBtn')}</span>
          </button>
        </div>

        {/* Editable Column Roles */}
        <div className="pt-3 border-t border-outline-variant/60 dark:border-outline/30">
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-[12px] font-semibold text-on-surface-variant dark:text-surface-variant">
              {t(language, 'editableColumnRoles')}
            </span>
            {headers.length > 8 && (
              <button
                type="button"
                onClick={() => setShowAllColsRoles((v) => !v)}
                className="text-[12px] font-medium text-primary dark:text-inverse-primary hover:underline"
              >
                {showAllColsRoles
                  ? t(language, 'showFewer')
                  : `${t(language, 'showAllCols')} (${headers.length})`}
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5">
            {visibleRoleCols.map((col) => (
              <div
                key={col}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-surface-container-low/70 dark:bg-surface-container-high/10 border border-outline-variant/70 dark:border-outline/40"
              >
                <span className="font-mono text-[12px] text-on-surface dark:text-inverse-on-surface truncate">
                  {col}
                </span>
                <select
                  aria-label={`Role for ${col}`}
                  value={columnRoles[col] || 'dimension'}
                  onChange={(e) => onChangeColumnRole(col, e.target.value as ColumnRole)}
                  className="rounded border border-outline-variant dark:border-outline/50 bg-surface-container-lowest dark:bg-[#1b2234] px-2 py-1 text-[11px] font-medium text-on-surface dark:text-inverse-on-surface outline-none"
                >
                  <option value="metric">{t(language, 'roleMetric')}</option>
                  <option value="dimension">{t(language, 'roleDimension')}</option>
                  <option value="date">{t(language, 'roleDate')}</option>
                  <option value="id">{t(language, 'roleId')}</option>
                </select>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Main Two-Column Area */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column (8 cols): AI Cleaning Plan + Data Table Preview */}
        <div className="lg:col-span-8 space-y-6">
          {/* AI Cleaning Plan Checklist */}
          <section className="bg-surface-container-lowest dark:bg-inverse-surface border border-outline-variant dark:border-outline/50 rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-[17px] font-semibold text-on-surface dark:text-inverse-on-surface">
                  {t(language, 'aiCleaningPlan')}
                </h2>
                <p className="text-[13px] text-on-surface-variant dark:text-surface-variant">
                  {t(language, 'aiCleaningPlanSub')}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={pendingSteps.length === 0}
                  onClick={() => setReviewIndex(0)}
                  className="px-3.5 py-2 rounded-lg border border-outline-variant dark:border-outline/50 bg-surface-container-lowest dark:bg-[#1b2234] text-on-surface dark:text-inverse-on-surface text-[12px] font-medium hover:bg-surface-container-low disabled:opacity-40 transition-colors whitespace-nowrap"
                >
                  {t(language, 'reviewOneByOne')}
                </button>
                <button
                  type="button"
                  disabled={pendingSteps.length === 0}
                  onClick={onApplyAllSteps}
                  className="px-4 py-2 rounded-lg bg-primary-container text-on-primary text-[12px] font-semibold hover:bg-primary disabled:opacity-40 transition-colors whitespace-nowrap"
                >
                  {t(language, 'applyAll')}
                </button>
              </div>
            </div>

            {/* Step-by-step Review Banner */}
            {currentReviewStep && (
              <div className="rounded-xl bg-primary-fixed/40 dark:bg-primary-container/20 border border-primary/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-[11px] font-semibold text-primary dark:text-inverse-primary">
                    {t(language, 'tourStepWord')} {(reviewIndex ?? 0) + 1} {t(language, 'tourOfWord')} {pendingSteps.length}
                  </div>
                  <div className="text-[14px] font-semibold text-on-surface dark:text-inverse-on-surface">
                    {currentReviewStep.label}
                  </div>
                  <p className="text-[12px] text-on-surface-variant dark:text-surface-variant">
                    {currentReviewStep.description}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      if (reviewIndex !== null && reviewIndex + 1 < pendingSteps.length) {
                        setReviewIndex(reviewIndex + 1);
                      } else {
                        setReviewIndex(null);
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg border border-outline-variant dark:border-outline/50 bg-surface-container-lowest dark:bg-[#1b2234] text-[12px] font-medium"
                  >
                    {t(language, 'skipBtn')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onApplySingleStep(currentReviewStep.id);
                      if (pendingSteps.length <= 1) setReviewIndex(null);
                      else if (reviewIndex !== null && reviewIndex >= pendingSteps.length - 1) {
                        setReviewIndex(0);
                      }
                    }}
                    className="px-3.5 py-1.5 rounded-lg bg-primary-container text-on-primary text-[12px] font-semibold hover:bg-primary"
                  >
                    {t(language, 'applyFix')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setReviewIndex(null)}
                    className="p-1 text-on-surface-variant hover:text-on-surface"
                    aria-label="Close review"
                  >
                    <span className="material-symbols-outlined text-[18px]">close</span>
                  </button>
                </div>
              </div>
            )}

            <div className="divide-y divide-outline-variant/60 dark:divide-outline/30 border border-outline-variant dark:border-outline/40 rounded-lg overflow-hidden">
              {cleaningSteps.map((step) => (
                <div
                  key={step.id}
                  className="flex items-center justify-between gap-4 p-3.5 bg-surface-container-lowest dark:bg-inverse-surface hover:bg-surface-container-low/60 dark:hover:bg-surface-container-high/10 transition-colors"
                >
                  <label className="flex items-center gap-3 cursor-pointer flex-1 min-w-0">
                    <input
                      type="checkbox"
                      checked={step.applied || step.enabled}
                      disabled={step.applied}
                      onChange={() => onToggleStepEnabled(step.id)}
                      className="w-4 h-4 rounded text-primary border-outline focus:ring-primary"
                    />
                    <div className="min-w-0">
                      <div className="text-[14px] font-medium text-on-surface dark:text-inverse-on-surface flex items-center gap-2 flex-wrap">
                        <span>{step.label}</span>
                        {step.applied && (
                          <span className="text-[11px] font-semibold text-secondary dark:text-secondary-fixed">
                            {t(language, 'appliedTag')}
                          </span>
                        )}
                      </div>
                      <div className="text-[12px] text-on-surface-variant dark:text-surface-variant mt-0.5">
                        {step.description}
                      </div>
                    </div>
                  </label>

                  <div className="flex items-center gap-3 shrink-0">
                    <span
                      className={`text-[12px] font-mono font-semibold tabular-nums ${
                        step.severity === 'error'
                          ? 'text-error dark:text-error-container'
                          : step.severity === 'warning'
                          ? 'text-tertiary dark:text-tertiary-fixed-dim'
                          : 'text-on-surface-variant dark:text-surface-variant'
                      }`}
                    >
                      {step.affectedRows} {t(language, 'rowsWord')}
                    </span>
                    {!step.applied && (
                      <button
                        type="button"
                        onClick={() => onApplySingleStep(step.id)}
                        className="px-2.5 py-1 rounded border border-outline-variant dark:border-outline/50 bg-surface-container-low dark:bg-[#1b2234] text-[11px] font-medium text-on-surface dark:text-inverse-on-surface hover:bg-surface-container"
                      >
                        {t(language, 'applyBtn')}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Data Table Preview with Before/After Toggle */}
          <section className="bg-surface-container-lowest dark:bg-inverse-surface border border-outline-variant dark:border-outline/50 rounded-xl overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-outline-variant dark:border-outline/40">
              <div>
                <h2 className="text-[17px] font-semibold text-on-surface dark:text-inverse-on-surface">
                  {t(language, 'dataPreview')}
                </h2>
                <p className="text-[12px] text-on-surface-variant dark:text-surface-variant">
                  {previewMode === 'before'
                    ? t(language, 'previewBeforeDesc')
                    : t(language, 'previewAfterDesc')}
                </p>
              </div>

              <div className="flex items-center gap-4">
                <div className="flex items-center gap-3 text-[11px] font-medium">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-error-container border border-error" />
                    <span className="text-on-surface-variant dark:text-surface-variant">
                      {t(language, 'missingDupLegend')}
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-tertiary-fixed border border-tertiary" />
                    <span className="text-on-surface-variant dark:text-surface-variant">
                      {t(language, 'outlierFormatLegend')}
                    </span>
                  </span>
                </div>

                {/* Before / After Toggle */}
                <div className="flex items-center p-1 rounded-lg bg-surface-container-low dark:bg-[#1b2234] border border-outline-variant/70 dark:border-outline/40">
                  <button
                    type="button"
                    onClick={() => setPreviewMode('before')}
                    className={`px-3 py-1 rounded-md text-[12px] font-medium transition-colors whitespace-nowrap ${
                      previewMode === 'before'
                        ? 'bg-surface-container-lowest dark:bg-inverse-surface text-on-surface dark:text-inverse-on-surface shadow-xs'
                        : 'text-on-surface-variant dark:text-surface-variant'
                    }`}
                  >
                    {t(language, 'beforeBtn')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewMode('after')}
                    className={`px-3 py-1 rounded-md text-[12px] font-medium transition-colors whitespace-nowrap ${
                      previewMode === 'after'
                        ? 'bg-surface-container-lowest dark:bg-inverse-surface text-on-surface dark:text-inverse-on-surface shadow-xs'
                        : 'text-on-surface-variant dark:text-surface-variant'
                    }`}
                  >
                    {t(language, 'afterBtn')} ({changeLog.length} {t(language, 'fixesWord')})
                  </button>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-surface-container-low dark:bg-surface-container-high/15 border-b border-outline-variant dark:border-outline/40 text-[11px] font-semibold text-on-surface-variant dark:text-surface-variant">
                    {headers.slice(0, 8).map((h) => (
                      <th key={h} className="py-3 px-4 whitespace-nowrap">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/60 dark:divide-outline/30 font-mono text-[12px]">
                  {sortedPreviewIndices.slice(0, 12).map((rowIdx) => {
                    const row = activeRows[rowIdx];
                    if (!row) return null;
                    const rowIssues = profile.problemCells[rowIdx] || {};
                    return (
                      <tr
                        key={rowIdx}
                        className="hover:bg-surface-container-low/50 dark:hover:bg-surface-container-high/10"
                      >
                        {headers.slice(0, 8).map((h) => {
                          const issue = previewMode === 'before' ? rowIssues[h] : undefined;
                          const val = row[h];
                          const isMissing = !val || val.trim() === '' || /^null$/i.test(val.trim());

                          let cellClass = 'text-on-surface dark:text-inverse-on-surface';
                          if (issue === 'missing' || isMissing || issue === 'duplicate') {
                            cellClass = 'bg-error-container text-on-error-container font-medium';
                          } else if (issue === 'outlier' || issue === 'currency' || issue === 'date') {
                            cellClass = 'bg-tertiary-fixed text-on-tertiary-fixed-variant font-medium';
                          }

                          return (
                            <td
                              key={h}
                              className={`py-2.5 px-4 whitespace-nowrap tabular-nums max-w-[180px] truncate ${cellClass}`}
                            >
                              {isMissing ? 'NULL' : val}
                              {issue === 'duplicate' && previewMode === 'before' ? ' (dup)' : ''}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        {/* Right Column (4 cols): Change Log Panel */}
        <aside className="lg:col-span-4 bg-surface-container-lowest dark:bg-inverse-surface border border-outline-variant dark:border-outline/50 rounded-xl p-5 space-y-4 sticky top-24">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[20px] text-primary dark:text-inverse-primary">
                history
              </span>
              <h2 className="text-[17px] font-semibold text-on-surface dark:text-inverse-on-surface">
                {t(language, 'changeLog')}
              </h2>
            </div>
            <button
              type="button"
              disabled={changeLog.length === 0}
              onClick={onResetToOriginal}
              className="text-[12px] font-medium text-error dark:text-error-container hover:underline disabled:opacity-40"
            >
              {t(language, 'resetOriginal')}
            </button>
          </div>

          <div className="space-y-2.5 max-h-[380px] overflow-y-auto">
            {changeLog.length === 0 ? (
              <div className="p-4 rounded-lg bg-surface-container-low/70 dark:bg-surface-container-high/10 border border-outline-variant/60 dark:border-outline/30 text-[13px] text-on-surface-variant dark:text-surface-variant">
                {t(language, 'noCleaningYet')}
              </div>
            ) : (
              changeLog.map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-start justify-between gap-3 p-3 rounded-lg bg-surface-container-low dark:bg-surface-container-high/10 border border-outline-variant/80 dark:border-outline/40"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="text-[13px] font-medium text-on-surface dark:text-inverse-on-surface">
                      {entry.label}
                    </div>
                    <div className="text-[11px] text-on-secondary-container dark:text-secondary-fixed tabular-nums">
                      {t(language, 'appliedTag')} · {entry.affectedRows} {t(language, 'rowsWord')}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onUndoLogEntry(entry.stepId)}
                    className="shrink-0 px-2.5 py-1 rounded border border-outline-variant dark:border-outline/50 bg-surface-container-lowest dark:bg-[#1b2234] text-on-surface dark:text-inverse-on-surface text-[11px] font-medium hover:bg-surface-container transition-colors"
                  >
                    {t(language, 'undoBtn')}
                  </button>
                </div>
              ))
            )}
          </div>

          <div className="pt-3 border-t border-outline-variant dark:border-outline/40 space-y-3">
            <p className="text-[12px] text-on-surface-variant dark:text-surface-variant">
              {language === 'hi' ? (
                <>
                  सभी सुधार <code className="font-mono">working_data</code> पर लागू होते हैं जबकि <code className="font-mono">original_data</code> पूरी तरह अपरिवर्तित रहता है।
                </>
              ) : (
                <>
                  All transformations run deterministically on <code className="font-mono">working_data</code> while <code className="font-mono">original_data</code> remains immutable.
                </>
              )}
            </p>
            <button
              type="button"
              onClick={onProceedToDashboard}
              className="w-full py-2.5 px-4 rounded-lg bg-primary-container text-on-primary hover:bg-primary font-semibold text-[14px] flex items-center justify-center gap-2 transition-colors"
            >
              <span>{t(language, 'exploreDashboardBtn')}</span>
              <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
            </button>
          </div>
        </aside>
      </div>
    </main>
  );
};
