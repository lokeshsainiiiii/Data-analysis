import React, { useMemo, useState } from 'react';
import type * as echarts from 'echarts';
import * as XLSX from 'xlsx';
import { t } from '../i18n/translations';
import {
  downloadStandaloneHtmlReport,
  exportCleanedCsv,
  exportPowerPointReport,
} from '../services/exportService';
import {
  ActiveJoinConfig,
  DashboardComputation,
  Language,
  ReportData,
  ThemeMode,
} from '../types/insight';
import { EChartBox } from './EChartBox';

interface ReportScreenProps {
  language: Language;
  theme: ThemeMode;
  fileName: string;
  headers: string[];
  workingRows: Record<string, string>[];
  computation: DashboardComputation | null;
  currencySymbol: string;
  activeJoin?: ActiveJoinConfig | null;
  report: ReportData;
  onUpdateReport: (next: ReportData) => void;
  onRegenerateSection: (
    section: 'overview' | 'keyFindings' | 'recommendations' | 'dataNotes'
  ) => Promise<void>;
  regeneratingSection: string | null;
}

export const ReportScreen: React.FC<ReportScreenProps> = ({
  language,
  theme,
  fileName,
  headers,
  workingRows,
  computation,
  currencySymbol,
  activeJoin = null,
  report,
  onUpdateReport,
  onRegenerateSection,
  regeneratingSection,
}) => {
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [isExportingPptx, setIsExportingPptx] = useState(false);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 2600);
  };

  const isHi = language === 'hi';

  const handlePrintPdf = () => {
    showToast(isHi ? 'PDF प्रिंट डायलॉग खुल रहा है...' : 'Opening print-to-PDF dialog...');
    setTimeout(() => window.print(), 200);
  };

  const handleDownloadHtml = () => {
    downloadStandaloneHtmlReport({
      fileName,
      language,
      report,
      computation,
      currencySymbol,
      activeJoin,
    });
    showToast(
      isHi ? 'शेयर करने योग्य HTML रिपोर्ट डाउनलोड हो गई' : 'Downloaded standalone shareable HTML report'
    );
  };

  const handleExportPowerPoint = async () => {
    if (isExportingPptx) return;
    setIsExportingPptx(true);
    try {
      await exportPowerPointReport({
        fileName,
        report,
        computation,
        currencySymbol,
        activeJoin,
      });
      showToast(
        isHi ? 'PowerPoint (.pptx) प्रेज़ेंटेशन डाउनलोड हो गई' : 'Downloaded PowerPoint (.pptx) presentation'
      );
    } catch {
      showToast(
        isHi ? 'PowerPoint डेक बनाने में समस्या आई' : 'Could not generate PowerPoint deck'
      );
    } finally {
      setIsExportingPptx(false);
    }
  };

  const handleExportCleanedCsv = () => {
    exportCleanedCsv(headers, workingRows, fileName);
    showToast(isHi ? 'साफ डेटासेट CSV डाउनलोड हो गया' : 'Downloaded cleaned dataset CSV');
  };

  const handleExportWorkbook = () => {
    const wb = XLSX.utils.book_new();
    const wsData = XLSX.utils.json_to_sheet(workingRows);
    XLSX.utils.book_append_sheet(wb, wsData, 'Cleaned_Data');
    if (computation) {
      const kpiRows = computation.kpis.map((k) => ({
        Metric: k.label,
        Value: k.value,
        Subtext: k.subtext,
      }));
      const wsKpis = XLSX.utils.json_to_sheet(kpiRows);
      XLSX.utils.book_append_sheet(wb, wsKpis, 'Verified_KPIs');
    }
    XLSX.writeFile(wb, `insightai_verified_report.xlsx`);
    showToast(
      isHi
        ? 'साफ डेटा और KPI के साथ Excel कार्यपुस्तिका निर्यात हो गई'
        : 'Exported Excel workbook with cleaned data & KPIs'
    );
  };

  const handleCopyShareLink = () => {
    navigator.clipboard?.writeText(window.location.href).catch(() => {});
    showToast(isHi ? 'वर्कस्पेस लिंक क्लिपबोर्ड पर कॉपी हो गया' : 'Workspace link copied to clipboard');
  };

  const revChartOption: echarts.EChartsOption = useMemo(() => {
    if (!computation) return {};
    const pts = computation.lineSeries.points.slice(-10);
    return {
      tooltip: { trigger: 'axis' },
      grid: { left: 42, right: 12, top: 16, bottom: 26 },
      xAxis: { type: 'category', data: pts.map((p) => p.label), axisLabel: { fontSize: 10 } },
      yAxis: { type: 'value', axisLabel: { fontSize: 10 } },
      series: [
        {
          type: 'bar',
          data: pts.map((p) => p.value),
          itemStyle: { color: '#4f46e5', borderRadius: [4, 4, 0, 0] },
        },
      ],
    };
  }, [computation]);

  const roasBarOption: echarts.EChartsOption = useMemo(() => {
    if (!computation) return {};
    const pts = computation.barSeries.points;
    return {
      tooltip: { trigger: 'axis' },
      grid: { left: 90, right: 24, top: 10, bottom: 20 },
      xAxis: { type: 'value', axisLabel: { fontSize: 10 } },
      yAxis: {
        type: 'category',
        data: pts.map((p) => p.label),
        axisLabel: { fontSize: 11 },
      },
      series: [
        {
          type: 'bar',
          data: pts.map((p) => p.value),
          itemStyle: { color: '#006c49', borderRadius: [0, 4, 4, 0] },
        },
      ],
    };
  }, [computation]);

  const sections: {
    key: 'overview' | 'keyFindings' | 'recommendations' | 'dataNotes';
    title: string;
    icon: string;
    value: string;
    isBoxed?: boolean;
  }[] = [
    { key: 'overview', title: t(language, 'secOverview'), icon: 'article', value: report.overview },
    { key: 'keyFindings', title: t(language, 'secKeyFindings'), icon: 'lightbulb', value: report.keyFindings },
    { key: 'recommendations', title: t(language, 'secRecommendations'), icon: 'task_alt', value: report.recommendations },
    { key: 'dataNotes', title: t(language, 'secDataNotes'), icon: 'database', value: report.dataNotes, isBoxed: true },
  ];

  return (
    <main className="flex-1 px-4 md:px-8 py-6 pb-24 max-w-5xl w-full mx-auto space-y-6">
      {/* Report Header */}
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-surface-container-lowest dark:bg-inverse-surface border border-outline-variant dark:border-outline/50 rounded-xl p-4 shadow-xs">
        <div>
          <h1 className="text-[22px] font-bold text-on-surface dark:text-inverse-on-surface">
            {report.title}
          </h1>
          <p className="text-[12px] text-on-surface-variant dark:text-surface-variant mt-0.5 tabular-nums">
            {fileName} · {report.rowCount.toLocaleString()}{' '}
            {isHi ? 'पंक्तियाँ DuckDB द्वारा सत्यापित' : 'rows verified via DuckDB'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isExportingPptx}
            onClick={handleExportPowerPoint}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-surface-container-lowest dark:bg-[#1b2234] border border-outline-variant dark:border-outline/50 text-[12px] font-medium text-on-surface dark:text-inverse-on-surface hover:bg-surface-container-low disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[18px] text-primary dark:text-inverse-primary">
              slideshow
            </span>
            <span>{isExportingPptx ? t(language, 'buildingDeck') : t(language, 'powerpointBtn')}</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadHtml}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-surface-container-lowest dark:bg-[#1b2234] border border-outline-variant dark:border-outline/50 text-[12px] font-medium text-on-surface dark:text-inverse-on-surface hover:bg-surface-container-low transition-colors whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[18px] text-tertiary dark:text-tertiary-fixed-dim">
              html
            </span>
            <span>{t(language, 'shareableHtmlBtn')}</span>
          </button>
          <button
            type="button"
            onClick={handleExportCleanedCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-surface-container-lowest dark:bg-[#1b2234] border border-outline-variant dark:border-outline/50 text-[12px] font-medium text-on-surface dark:text-inverse-on-surface hover:bg-surface-container-low transition-colors whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[18px] text-secondary dark:text-secondary-fixed">
              csv
            </span>
            <span>{t(language, 'cleanedCsvBtn')}</span>
          </button>
          <button
            type="button"
            onClick={handleExportWorkbook}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-surface-container-lowest dark:bg-[#1b2234] border border-outline-variant dark:border-outline/50 text-[12px] font-medium text-on-surface dark:text-inverse-on-surface hover:bg-surface-container-low transition-colors whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[18px] text-secondary dark:text-secondary-fixed">
              table_chart
            </span>
            <span>{t(language, 'excelBtn')}</span>
          </button>
          <button
            type="button"
            onClick={handlePrintPdf}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-surface-container-lowest dark:bg-[#1b2234] border border-outline-variant dark:border-outline/50 text-[12px] font-medium text-on-surface dark:text-inverse-on-surface hover:bg-surface-container-low transition-colors whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[18px] text-error dark:text-error-container">
              picture_as_pdf
            </span>
            <span>{t(language, 'exportPdfBtn')}</span>
          </button>
          <button
            type="button"
            onClick={handleCopyShareLink}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-primary-container text-on-primary text-[12px] font-medium hover:bg-primary transition-colors whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[18px]">link</span>
            <span>{t(language, 'shareableLinkBtn')}</span>
          </button>
        </div>
      </div>

      {/* Disclaimer Banner */}
      <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-tertiary-fixed/70 dark:bg-tertiary/25 border border-tertiary-fixed-dim text-on-tertiary-fixed-variant dark:text-tertiary-fixed">
        <div className="flex items-center gap-2.5">
          <span className="material-symbols-outlined text-[20px]">info</span>
          <span className="text-[13px] font-medium">{t(language, 'reportDisclaimer')}</span>
        </div>
        <span className="text-[11px] font-semibold hidden sm:inline no-print">
          {t(language, 'clickToEdit')}
        </span>
      </div>

      {/* Report Document Body */}
      <article className="print-article bg-surface-container-lowest dark:bg-inverse-surface border border-outline-variant dark:border-outline/50 rounded-xl shadow-xs p-6 md:p-10 space-y-8">
        {/* Editable Title for Print */}
        <div className="hidden print:block pb-4 border-b border-outline-variant">
          <h1 className="text-[26px] font-bold">{report.title}</h1>
          <p className="text-[12px] text-on-surface-variant">
            {fileName} · {report.rowCount.toLocaleString()} verified rows
          </p>
        </div>

        {/* Overview & Key Findings */}
        {sections.slice(0, 2).map((sec) => (
          <React.Fragment key={sec.key}>
            <section className="group relative">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-[18px] font-semibold text-on-surface dark:text-inverse-on-surface flex items-center gap-2">
                  <span className="material-symbols-outlined text-[20px] text-primary dark:text-inverse-primary">
                    {sec.icon}
                  </span>
                  <span>{sec.title}</span>
                </h2>
                <button
                  type="button"
                  disabled={regeneratingSection === sec.key}
                  onClick={() => onRegenerateSection(sec.key)}
                  className="no-print opacity-80 group-hover:opacity-100 focus:opacity-100 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface-container-low dark:bg-[#1b2234] border border-outline-variant dark:border-outline/50 text-[11px] font-semibold text-on-surface-variant dark:text-surface-variant hover:text-primary transition-all whitespace-nowrap"
                >
                  <span className="material-symbols-outlined text-[15px]">refresh</span>
                  <span>
                    {regeneratingSection === sec.key ? t(language, 'regenerating') : t(language, 'regenerateSection')}
                  </span>
                </button>
              </div>
              <div
                contentEditable
                suppressContentEditableWarning
                onBlur={(e) =>
                  onUpdateReport({
                    ...report,
                    [sec.key]: e.currentTarget.innerText,
                  })
                }
                className="editable-block text-[15px] text-on-surface dark:text-inverse-on-surface leading-relaxed p-2.5 -mx-2.5 rounded-lg hover:bg-surface-container-low/50 dark:hover:bg-surface-container-high/10 focus:bg-surface-container-low/60 focus:ring-2 focus:ring-primary-container/30 transition-colors whitespace-pre-line"
              >
                {sec.value}
              </div>
            </section>
            <hr className="border-outline-variant/60 dark:border-outline/30" />
          </React.Fragment>
        ))}

        {/* Charts Section */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[18px] font-semibold text-on-surface dark:text-inverse-on-surface flex items-center gap-2">
              <span className="material-symbols-outlined text-[20px] text-primary dark:text-inverse-primary">
                bar_chart
              </span>
              <span>{t(language, 'chartsHeading')}</span>
            </h2>
            <span className="text-[12px] text-on-surface-variant dark:text-surface-variant">
              {t(language, 'twoVerifiedVisuals')}
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="border border-outline-variant dark:border-outline/50 rounded-xl bg-surface-bright dark:bg-[#1b2234] p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[14px] font-semibold text-on-surface dark:text-inverse-on-surface">
                  {computation?.lineSeries.title || 'Daily Revenue Trend'}
                </span>
                <span className="text-[11px] font-semibold text-secondary dark:text-secondary-fixed">
                  {t(language, 'verifiedBadge')}
                </span>
              </div>
              <EChartBox option={revChartOption} theme={theme} className="w-full h-44" />
              <div className="pt-2 border-t border-outline-variant/60 dark:border-outline/30 flex items-center justify-between text-[11px] text-on-surface-variant dark:text-surface-variant">
                <span>{t(language, 'insightFooter')}</span>
                <span className="material-symbols-outlined text-[15px] text-secondary dark:text-secondary-fixed">
                  verified
                </span>
              </div>
            </div>

            <div className="border border-outline-variant dark:border-outline/50 rounded-xl bg-surface-bright dark:bg-[#1b2234] p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[14px] font-semibold text-on-surface dark:text-inverse-on-surface">
                  {computation?.barSeries.title || 'Channel ROAS Breakdown'}
                </span>
                <span className="text-[11px] font-semibold text-primary dark:text-inverse-primary">
                  DuckDB SQL
                </span>
              </div>
              <EChartBox option={roasBarOption} theme={theme} className="w-full h-44" />
              <div className="pt-2 border-t border-outline-variant/60 dark:border-outline/30 flex items-center justify-between text-[11px] text-on-surface-variant dark:text-surface-variant">
                <span>{t(language, 'insightFooter')}</span>
                <span className="material-symbols-outlined text-[15px] text-secondary dark:text-secondary-fixed">
                  verified
                </span>
              </div>
            </div>
          </div>
        </section>

        <hr className="border-outline-variant/60 dark:border-outline/30" />

        {/* Recommendations & Data Notes */}
        {sections.slice(2).map((sec, idx) => (
          <React.Fragment key={sec.key}>
            <section className="group relative">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-[18px] font-semibold text-on-surface dark:text-inverse-on-surface flex items-center gap-2">
                  <span className="material-symbols-outlined text-[20px] text-primary dark:text-inverse-primary">
                    {sec.icon}
                  </span>
                  <span>{sec.title}</span>
                </h2>
                <button
                  type="button"
                  disabled={regeneratingSection === sec.key}
                  onClick={() => onRegenerateSection(sec.key)}
                  className="no-print opacity-80 group-hover:opacity-100 focus:opacity-100 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface-container-low dark:bg-[#1b2234] border border-outline-variant dark:border-outline/50 text-[11px] font-semibold text-on-surface-variant dark:text-surface-variant hover:text-primary transition-all whitespace-nowrap"
                >
                  <span className="material-symbols-outlined text-[15px]">refresh</span>
                  <span>
                    {regeneratingSection === sec.key ? t(language, 'regenerating') : t(language, 'regenerateSection')}
                  </span>
                </button>
              </div>
              <div
                contentEditable
                suppressContentEditableWarning
                onBlur={(e) =>
                  onUpdateReport({
                    ...report,
                    [sec.key]: e.currentTarget.innerText,
                  })
                }
                className={`editable-block leading-relaxed transition-colors whitespace-pre-line ${
                  sec.isBoxed
                    ? 'text-[13px] text-on-surface-variant dark:text-surface-variant bg-surface-bright dark:bg-[#1b2234] border border-outline-variant dark:border-outline/40 rounded-lg p-4 focus:ring-2 focus:ring-primary-container/30'
                    : 'text-[14px] text-on-surface dark:text-inverse-on-surface p-2.5 -mx-2.5 rounded-lg hover:bg-surface-container-low/50 focus:bg-surface-container-low/60 focus:ring-2 focus:ring-primary-container/30'
                }`}
              >
                {sec.value}
              </div>
            </section>
            {idx === 0 && <hr className="border-outline-variant/60 dark:border-outline/30" />}
          </React.Fragment>
        ))}
      </article>

      {/* Toast */}
      {toastMsg && (
        <div className="no-print fixed bottom-20 right-6 z-50 flex items-center gap-2 px-4 py-2.5 rounded-lg bg-inverse-surface text-inverse-on-surface text-[12px] font-medium shadow-lg border border-outline/40">
          <span className="material-symbols-outlined text-[18px] text-secondary-container">
            check_circle
          </span>
          <span>{toastMsg}</span>
        </div>
      )}
    </main>
  );
};
