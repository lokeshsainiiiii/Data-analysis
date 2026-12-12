import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CleanScreen } from './components/CleanScreen';
import { CombineScreen } from './components/CombineScreen';
import { ConnectScreen } from './components/ConnectScreen';
import { DashboardScreen } from './components/DashboardScreen';
import { LandingPage } from './components/LandingPage';
import { LegalPage } from './components/LegalPage';
import {
  ProjectsModal,
  RateLimitModal,
  SettingsModal,
} from './components/Modals';
import { OnboardingTour } from './components/OnboardingTour';
import { ReportScreen } from './components/ReportScreen';
import { SupportPage } from './components/SupportPage';
import { WorkspaceShell } from './components/WorkspaceShell';
import { createDemoDatasetFile } from './data/demoDataset';
import {
  applyCleaningRules,
  autoMapColumns,
  buildCleaningSteps,
  buildCombineTableSources,
  computeDashboardProgressiveFromDuckDB,
  createAndPreviewCombinedView,
  createAndPreviewDateCombinedView,
  detectTableDateColumns,
  evaluateDateCombineInDuckDB,
  evaluateJoinCandidateInDuckDB,
  inferColumnRoles,
  profileDataset,
  runReadOnlyDuckDBQuery,
  suggestJoinsWithDuckDB,
  validateReadOnlySQL,
} from './services/duckdbEngine';
import {
  detectSourceType,
  extractHeadersAndRows,
  parseUploadedFile,
} from './services/fileParser';
import {
  explainSqlResultAI,
  generateDatasetOverviewAI,
  generateInsightExplanationsAI,
  generateSqlForQuestionAI,
  MissingApiKeyError,
  RateLimitError,
  regenerateSingleReportSectionAI,
} from './services/geminiClient';
import {
  downloadPickedDriveFile,
  DriveAuthError,
  exportChartDataToGoogleSheet,
  getInMemoryDriveToken,
  initDriveAuth,
  openGoogleDrivePicker,
  signInWithGoogleDrive,
  signOutGoogleDrive,
} from './services/googleDriveService';
import {
  clearAllBrowserData,
  deleteProjectFromIDB,
  getActiveProjectId,
  getStoredKeys,
  getStoredLanguage,
  getStoredTheme,
  getTourCompleted,
  listProjectsFromIDB,
  saveProjectToIDB,
  saveStoredKeys,
  setActiveKeySlot,
  setActiveProjectId,
  setStoredLanguage,
  setStoredTheme,
  setTourCompleted,
} from './services/storage';
import {
  ActiveJoinConfig,
  ChangeLogEntry,
  ChartExportPayload,
  ChatAskResult,
  CleaningRuleId,
  ColumnMapping,
  ColumnRole,
  DashboardComputation,
  DashboardTemplateId,
  DateCombineMetrics,
  DateJoinType,
  DiscoverProgressState,
  JoinCandidateMetrics,
  JoinMode,
  JoinType,
  Language,
  ReportData,
  SavedProject,
  ScreenId,
  SourceType,
  ThemeMode,
  UploadedDatasetFile,
} from './types/insight';

function buildDeterministicSummary(
  fileName: string,
  rowCount: number,
  colCount: number,
  missingTotal: number,
  duplicateCount: number,
  sourceType: SourceType,
  lang: Language
): string {
  if (lang === 'hi') {
    return `यह ${sourceType} डेटासेट (${fileName}) ${rowCount.toLocaleString()} पंक्तियों और ${colCount} कॉलम को ट्रैक करता है। विश्लेषण से पहले ${missingTotal} खाली मान और ${duplicateCount} डुप्लीकेट पंक्तियों को साफ करने की सलाह दी जाती है।`;
  }
  return `This ${sourceType} dataset (${fileName}) tracks ${rowCount.toLocaleString()} records across ${colCount} columns. Before running final charts, we detected ${missingTotal} missing values and ${duplicateCount} duplicate rows that can be cleaned safely on a working copy.`;
}

function buildDeterministicReport(
  fileName: string,
  comp: DashboardComputation | null,
  changeCount: number,
  lang: Language
): ReportData {
  const rowCount = comp?.matchedRowCount ?? 0;
  const kpiLine = comp
    ? comp.kpis.map((k) => `${k.label}: ${k.value}`).join(' · ')
    : 'Metrics computed via DuckDB-WASM';
  const findingsLines = comp
    ? comp.insights.map((i) => `• ${i.title} (${i.confidence} confidence): ${i.explanation}`).join('\n')
    : '• Upload or connect a dataset to populate verified findings.';

  if (lang === 'hi') {
    return {
      title: `${fileName} — प्रदर्शन और ROAS रिपोर्ट`,
      lastGenerated: Date.now(),
      rowCount,
      overview: `सत्यापित आंकड़े (${rowCount} पंक्तियाँ): ${kpiLine}। सभी गणनाएं आपके ब्राउज़र में DuckDB SQL द्वारा की गई हैं।`,
      keyFindings: findingsLines,
      recommendations:
        '1. उच्च ROAS वाले अभियानों में बजट बढ़ाएं और कम प्रदर्शन वाले अभियानों की समीक्षा करें।\n2. किसी भी असामान्य गिरावट (anomaly) के दिन चेकआउट या ट्रैकिंग लॉग जांचें।',
      dataNotes: `स्रोत फ़ाइल: ${fileName} (${rowCount} सत्यापित पंक्तियाँ)। ${changeCount} क्लीनिंग नियम वर्किंग कॉपी पर लागू किए गए; मूल डेटा अपरिवर्तित है।`,
    };
  }

  return {
    title: `${fileName} — Performance & ROAS Report`,
    lastGenerated: Date.now(),
    rowCount,
    overview: `Verified summary across ${rowCount.toLocaleString()} cleaned records: ${kpiLine}. All metrics and aggregations were computed deterministically by DuckDB-WASM in your browser.`,
    keyFindings: findingsLines,
    recommendations:
      '1. Shift 15% of spend from low-ROAS campaigns into top-performing channels verified in the table.\n2. Audit checkout and tracking events around any flagged daily revenue anomaly dates.\n3. Re-run this report after weekly exports to track ROAS consistency.',
    dataNotes: `Data sourced from ${fileName} (${rowCount.toLocaleString()} verified rows). ${changeCount} cleaning step(s) applied on working_data while keeping original_data immutable.`,
  };
}

export default function App() {
  const [screen, setScreen] = useState<ScreenId>('landing');
  const [language, setLanguage] = useState<Language>(() => getStoredLanguage());
  const [theme, setTheme] = useState<ThemeMode>(() => getStoredTheme());
  const [currencySymbol, setCurrencySymbol] = useState<string>('₹');

  // API Keys
  const initialKeys = useMemo(() => getStoredKeys(), []);
  const [primaryKey, setPrimaryKey] = useState(initialKeys.primaryKey);
  const [backupKey, setBackupKey] = useState(initialKeys.backupKey);

  // Files & Dataset State
  const [uploadedFiles, setUploadedFiles] = useState<UploadedDatasetFile[]>([]);
  const [activeFileIndex, setActiveFileIndex] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Active Immutable Original vs Working Dataset
  const [activeProjectIdState, setActiveProjectIdState] = useState<string | null>(() =>
    getActiveProjectId()
  );
  const [projectName, setProjectName] = useState('Q1 Marketing & Orders');
  const [sourceType, setSourceType] = useState<SourceType>('Google Ads');
  const [originalHeaders, setOriginalHeaders] = useState<string[]>([]);
  const [originalRows, setOriginalRows] = useState<Record<string, string>[]>([]);
  const [columnRoles, setColumnRoles] = useState<Record<string, ColumnRole>>({});
  const [appliedSteps, setAppliedSteps] = useState<CleaningRuleId[]>([]);
  const [disabledSteps, setDisabledSteps] = useState<Set<CleaningRuleId>>(new Set());
  const [changeLog, setChangeLog] = useState<ChangeLogEntry[]>([]);

  // Dashboard & Insights
  const [template, setTemplate] = useState<DashboardTemplateId>('marketing');
  const [columnMapping, setColumnMapping] = useState<ColumnMapping | null>(null);
  const [filters, setFilters] = useState({ dateRange: 'All', channel: 'All', category: 'All' });
  const [computation, setComputation] = useState<DashboardComputation | null>(null);
  const [aiSummary, setAiSummary] = useState('');
  const [isGeneratingSummary, setIsGeneratingSummary] = useState(false);
  const [aiInsightExplanations, setAiInsightExplanations] = useState<Record<string, string>>({});
  const [isExplainingInsights, setIsExplainingInsights] = useState(false);
  const [discoverProgress, setDiscoverProgress] = useState<DiscoverProgressState | null>(null);
  const [discoverNonce, setDiscoverNonce] = useState(0);
  const discoverRunIdRef = useRef(0);
  const lastDiscoverSigRef = useRef<{
    workingRows: Record<string, string>[];
    columnRoles: Record<string, ColumnRole>;
    columnMapping: ColumnMapping;
    template: DashboardTemplateId;
    filters: { dateRange: string; channel: string; category: string };
    currencySymbol: string;
    language: Language;
    discoverNonce: number;
  } | null>(null);
  const [askHistory, setAskHistory] = useState<ChatAskResult[]>([]);
  const [isAsking, setIsAsking] = useState(false);
  const [isRunningFullAnalysis, setIsRunningFullAnalysis] = useState(false);

  // Report
  const [report, setReport] = useState<ReportData>(() =>
    buildDeterministicReport('dataset.csv', null, 0, 'en')
  );
  const [regeneratingSection, setRegeneratingSection] = useState<string | null>(null);

  // Modals & Navigation Support State
  const [projectsList, setProjectsList] = useState<SavedProject[]>([]);
  const [projectsModalOpen, setProjectsModalOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [rateLimitModalOpen, setRateLimitModalOpen] = useState(false);
  const [returnScreen, setReturnScreen] = useState<ScreenId>('landing');
  const [tourOpen, setTourOpen] = useState(false);

  // Google Drive Picker state (strictly in-memory OAuth token; drive.file scope only)
  const [driveUserEmail, setDriveUserEmail] = useState<string | null>(null);
  const [driveNeedsAuth, setDriveNeedsAuth] = useState<boolean>(true);
  const [isDriveBusy, setIsDriveBusy] = useState<boolean>(false);
  const [driveError, setDriveError] = useState<string | null>(null);

  // Combine Files & SQL View state (100% DuckDB-computed)
  const [activeJoin, setActiveJoin] = useState<ActiveJoinConfig | null>(null);
  const [joinMode, setJoinMode] = useState<JoinMode>('key');
  const [joinSuggestions, setJoinSuggestions] = useState<JoinCandidateMetrics[]>([]);
  const [isComputingSuggestions, setIsComputingSuggestions] = useState(false);
  const [selectedLeftId, setSelectedLeftId] = useState('');
  const [selectedRightId, setSelectedRightId] = useState('');
  const [selectedLeftKey, setSelectedLeftKey] = useState('');
  const [selectedRightKey, setSelectedRightKey] = useState('');
  const [selectedJoinType, setSelectedJoinType] = useState<JoinType>('LEFT');
  const [currentJoinMetrics, setCurrentJoinMetrics] = useState<JoinCandidateMetrics | null>(null);
  const [isEvaluatingJoin, setIsEvaluatingJoin] = useState(false);
  const [joinPreviewResult, setJoinPreviewResult] = useState<{
    viewName: string;
    viewSql: string;
    headers: string[];
    previewRows: Record<string, string>[];
    joinedRowCount: number;
  } | null>(null);
  const [selectedLeftDateCol, setSelectedLeftDateCol] = useState('');
  const [selectedRightDateCol, setSelectedRightDateCol] = useState('');
  const [selectedDateJoinType, setSelectedDateJoinType] = useState<DateJoinType>('FULL OUTER');
  const [dateCombineMetrics, setDateCombineMetrics] = useState<DateCombineMetrics | null>(null);
  const [isEvaluatingDateJoin, setIsEvaluatingDateJoin] = useState(false);
  const [datePreviewResult, setDatePreviewResult] = useState<{
    viewName: string;
    viewSql: string;
    headers: string[];
    previewRows: Record<string, string>[];
    joinedRowCount: number;
  } | null>(null);
  const [joinError, setJoinError] = useState<string | null>(null);

  // Sync theme to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
      root.classList.remove('light');
    } else {
      root.classList.remove('dark');
      root.classList.add('light');
    }
    setStoredTheme(theme);
  }, [theme]);

  useEffect(() => {
    setStoredLanguage(language);
  }, [language]);

  // Auto-open interactive onboarding tour once when user first enters the workspace
  useEffect(() => {
    if (screen === 'connect' && !getTourCompleted()) {
      const timer = setTimeout(() => setTourOpen(true), 250);
      return () => clearTimeout(timer);
    }
  }, [screen]);

  // Load saved projects from IndexedDB on boot
  useEffect(() => {
    listProjectsFromIDB()
      .then((list) => setProjectsList(list))
      .catch(() => {});
  }, []);

  // Keep Google Drive Auth status synced with in-memory token
  useEffect(() => {
    const unsubscribe = initDriveAuth(
      (user) => {
        setDriveUserEmail(user.email || user.displayName || 'Google Account');
        setDriveNeedsAuth(false);
      },
      () => {
        setDriveUserEmail(null);
        setDriveNeedsAuth(true);
      }
    );
    return unsubscribe;
  }, []);

  // Derive candidate tables across all loaded files and sheets for Combine Files
  const combineTables = useMemo(
    () => buildCombineTableSources(uploadedFiles),
    [uploadedFiles]
  );

  // Run DuckDB column-name & value-overlap join discovery whenever >= 2 tables exist
  useEffect(() => {
    if (combineTables.length < 2) {
      setJoinSuggestions([]);
      setCurrentJoinMetrics(null);
      setJoinPreviewResult(null);
      setDateCombineMetrics(null);
      setDatePreviewResult(null);
      setJoinMode('key');
      return;
    }

    let cancelled = false;
    setIsComputingSuggestions(true);
    setJoinError(null);

    (async () => {
      try {
        const ranked = await suggestJoinsWithDuckDB(combineTables);
        if (cancelled) return;
        setJoinSuggestions(ranked);

        const top = ranked[0];
        const sortedBySize = [...combineTables].sort((a, b) => b.rows.length - a.rows.length);
        const initLeft =
          (top && combineTables.find((t) => t.id === top.leftTableId)) || sortedBySize[0];
        const initRight =
          (top && combineTables.find((t) => t.id === top.rightTableId)) || sortedBySize[1];

        setSelectedLeftId(initLeft.id);
        setSelectedRightId(initRight.id);
        setSelectedLeftKey(top ? top.leftKey : initLeft.headers[0] || '');
        setSelectedRightKey(top ? top.rightKey : initRight.headers[0] || '');
        setSelectedJoinType(top ? top.joinType : 'LEFT');

        const lDates = detectTableDateColumns(initLeft);
        const rDates = detectTableDateColumns(initRight);
        setSelectedLeftDateCol(lDates[0] || '');
        setSelectedRightDateCol(rDates[0] || '');

        const hasNonDateSharedKey = ranked.some(
          (c) => !c.isDateColumnPair && c.sharedDistinctKeys > 0
        );
        if (!hasNonDateSharedKey && lDates.length > 0 && rDates.length > 0) {
          setJoinMode('date_aggregate');
          setSelectedDateJoinType('FULL OUTER');
        } else {
          setJoinMode('key');
        }
      } catch (err) {
        if (!cancelled) {
          setJoinError(
            err instanceof Error ? err.message : 'Failed to analyze join candidates in DuckDB.'
          );
        }
      } finally {
        if (!cancelled) setIsComputingSuggestions(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [combineTables]);

  const hasSharedIdForSelectedPair = useMemo(() => {
    const matchesPair = (c: JoinCandidateMetrics) =>
      (c.leftTableId === selectedLeftId && c.rightTableId === selectedRightId) ||
      (c.leftTableId === selectedRightId && c.rightTableId === selectedLeftId);

    if (
      joinSuggestions.some(
        (c) => matchesPair(c) && !c.isDateColumnPair && c.isIdPair && c.sharedDistinctKeys > 0
      )
    ) {
      return true;
    }
    if (
      currentJoinMetrics &&
      matchesPair(currentJoinMetrics) &&
      !currentJoinMetrics.isDateColumnPair &&
      currentJoinMetrics.isIdPair &&
      currentJoinMetrics.sharedDistinctKeys > 0
    ) {
      return true;
    }
    return false;
  }, [joinSuggestions, currentJoinMetrics, selectedLeftId, selectedRightId]);

  // Live-recompute DuckDB match %, unmatched counts & SQL view preview for Key Join mode
  useEffect(() => {
    if (combineTables.length < 2 || joinMode !== 'key') return;
    const left = combineTables.find((tbl) => tbl.id === selectedLeftId);
    const right = combineTables.find((tbl) => tbl.id === selectedRightId);
    if (!left || !right || left.id === right.id || !selectedLeftKey || !selectedRightKey) {
      return;
    }
    if (!left.headers.includes(selectedLeftKey) || !right.headers.includes(selectedRightKey)) {
      return;
    }

    let cancelled = false;
    setIsEvaluatingJoin(true);
    setJoinError(null);

    (async () => {
      try {
        const [metrics, preview] = await Promise.all([
          evaluateJoinCandidateInDuckDB(
            left,
            right,
            selectedLeftKey,
            selectedRightKey,
            selectedJoinType
          ),
          createAndPreviewCombinedView(
            left,
            right,
            selectedLeftKey,
            selectedRightKey,
            selectedJoinType,
            8
          ),
        ]);
        if (cancelled) return;
        setCurrentJoinMetrics(metrics);
        setJoinPreviewResult({
          viewName: preview.viewName,
          viewSql: preview.viewSql,
          headers: preview.headers,
          previewRows: preview.previewRows,
          joinedRowCount: preview.joinedRowCount,
        });
      } catch (err) {
        if (!cancelled) {
          setJoinError(err instanceof Error ? err.message : 'Failed to evaluate join in DuckDB.');
        }
      } finally {
        if (!cancelled) setIsEvaluatingJoin(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    combineTables,
    joinMode,
    selectedLeftId,
    selectedRightId,
    selectedLeftKey,
    selectedRightKey,
    selectedJoinType,
  ]);

  // Live-recompute Combine by date metrics (and daily SQL view preview when active)
  useEffect(() => {
    if (combineTables.length < 2) return;
    const left = combineTables.find((tbl) => tbl.id === selectedLeftId);
    const right = combineTables.find((tbl) => tbl.id === selectedRightId);
    if (
      !left ||
      !right ||
      left.id === right.id ||
      !selectedLeftDateCol ||
      !selectedRightDateCol ||
      !left.headers.includes(selectedLeftDateCol) ||
      !right.headers.includes(selectedRightDateCol)
    ) {
      setDateCombineMetrics(null);
      if (joinMode === 'date_aggregate') setDatePreviewResult(null);
      return;
    }

    let cancelled = false;
    if (joinMode === 'date_aggregate') {
      setIsEvaluatingDateJoin(true);
      setJoinError(null);
    }

    (async () => {
      try {
        if (joinMode === 'date_aggregate') {
          const [metrics, preview] = await Promise.all([
            evaluateDateCombineInDuckDB(
              left,
              right,
              selectedLeftDateCol,
              selectedRightDateCol,
              selectedDateJoinType,
              hasSharedIdForSelectedPair
            ),
            createAndPreviewDateCombinedView(
              left,
              right,
              selectedLeftDateCol,
              selectedRightDateCol,
              selectedDateJoinType,
              8
            ),
          ]);
          if (cancelled) return;
          setDateCombineMetrics(metrics);
          setDatePreviewResult({
            viewName: preview.viewName,
            viewSql: preview.viewSql,
            headers: preview.headers,
            previewRows: preview.previewRows,
            joinedRowCount: preview.joinedRowCount,
          });
        } else {
          const metrics = await evaluateDateCombineInDuckDB(
            left,
            right,
            selectedLeftDateCol,
            selectedRightDateCol,
            selectedDateJoinType,
            hasSharedIdForSelectedPair
          );
          if (!cancelled) setDateCombineMetrics(metrics);
        }
      } catch (err) {
        if (!cancelled && joinMode === 'date_aggregate') {
          setJoinError(
            err instanceof Error ? err.message : 'Failed to combine tables by date in DuckDB.'
          );
        }
      } finally {
        if (!cancelled && joinMode === 'date_aggregate') {
          setIsEvaluatingDateJoin(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    combineTables,
    joinMode,
    selectedLeftId,
    selectedRightId,
    selectedLeftDateCol,
    selectedRightDateCol,
    selectedDateJoinType,
    hasSharedIdForSelectedPair,
  ]);

  // Derive workingRows deterministically from immutable originalRows + appliedSteps
  const workingRows = useMemo(() => {
    if (originalRows.length === 0) return [];
    return applyCleaningRules(originalHeaders, originalRows, columnRoles, appliedSteps, columnMapping);
  }, [originalHeaders, originalRows, columnRoles, appliedSteps, columnMapping]);

  const workingHeaders = useMemo(() => {
    if (workingRows.length === 0) return originalHeaders;
    const keys = Object.keys(workingRows[0] || {});
    const extras = keys.filter((k) => !originalHeaders.includes(k));
    return extras.length ? [...originalHeaders, ...extras] : originalHeaders;
  }, [originalHeaders, workingRows]);

  const workingColumnRoles = useMemo(() => {
    const next = { ...columnRoles };
    if (workingHeaders.includes('revenue') && !next['revenue']) next['revenue'] = 'metric';
    return next;
  }, [columnRoles, workingHeaders]);

  const profile = useMemo(() => {
    return profileDataset(workingHeaders, workingRows, workingColumnRoles);
  }, [workingHeaders, workingRows, workingColumnRoles]);

  const originalProfile = useMemo(() => {
    return profileDataset(originalHeaders, originalRows, columnRoles);
  }, [originalHeaders, originalRows, columnRoles]);

  const cleaningSteps = useMemo(() => {
    const base = buildCleaningSteps(originalHeaders, originalRows, columnRoles, appliedSteps, columnMapping);
    return base.map((step) => ({
      ...step,
      enabled: !disabledSteps.has(step.id),
    }));
  }, [originalHeaders, originalRows, columnRoles, appliedSteps, disabledSteps, columnMapping]);

  // Available filter options from workingRows
  const { availableChannels, availableCategories } = useMemo(() => {
    if (!columnMapping || workingRows.length === 0) {
      return { availableChannels: [], availableCategories: [] };
    }
    const channels = new Set<string>();
    const cats = new Set<string>();
    const catCol =
      template === 'ecommerce' && columnMapping.productCol
        ? columnMapping.productCol
        : columnMapping.campaignCol || columnMapping.productCol;

    workingRows.forEach((r) => {
      if (columnMapping.channelCol && r[columnMapping.channelCol]) {
        channels.add(String(r[columnMapping.channelCol]));
      }
      if (catCol && r[catCol]) {
        cats.add(String(r[catCol]));
      }
    });
    return {
      availableChannels: Array.from(channels).sort(),
      availableCategories: Array.from(cats).sort(),
    };
  }, [columnMapping, workingRows, template]);

  // Live elapsed timer ticker while Discover is running
  useEffect(() => {
    if (!discoverProgress?.isRunning) return;
    const timer = setInterval(() => {
      setDiscoverProgress((prev) =>
        prev && prev.isRunning
          ? { ...prev, elapsedMs: performance.now() - prev.startedAt }
          : prev
      );
    }, 100);
    return () => clearInterval(timer);
  }, [discoverProgress?.isRunning]);

  // Progressive parallel Discover pipeline when viewing Dashboard (Discover)
  useEffect(() => {
    if (
      screen !== 'dashboard' ||
      originalHeaders.length === 0 ||
      originalRows.length === 0 ||
      !columnMapping
    ) {
      return;
    }

    const prevSig = lastDiscoverSigRef.current;
    if (
      prevSig &&
      prevSig.workingRows === workingRows &&
      prevSig.columnRoles === columnRoles &&
      prevSig.columnMapping === columnMapping &&
      prevSig.template === template &&
      prevSig.filters === filters &&
      prevSig.currencySymbol === currencySymbol &&
      prevSig.language === language &&
      prevSig.discoverNonce === discoverNonce
    ) {
      return;
    }

    let cancelled = false;
    const runId = ++discoverRunIdRef.current;
    const tTotalStart = performance.now();

    setIsRunningFullAnalysis(true);
    setIsExplainingInsights(false);
    setAiInsightExplanations({});
    setDiscoverProgress({
      isRunning: true,
      startedAt: tTotalStart,
      elapsedMs: 0,
      steps: {
        profiling: { status: 'active', durationMs: null },
        finding_trends: { status: 'pending', durationMs: null },
        detecting_outliers: { status: 'pending', durationMs: null },
        writing_explanations: { status: 'pending', durationMs: null },
      },
      rowCount: workingRows.length,
      totalNumericCols: 0,
      checkedNumericCols: 0,
      cappedAt20: false,
    });

    (async () => {
      try {
        const finalComp = await computeDashboardProgressiveFromDuckDB(
          template,
          columnMapping,
          filters,
          currencySymbol,
          profile.missingTotal,
          {
            headers: originalHeaders,
            originalRows,
            workingRows,
            columnRoles,
          },
          {
            onStep: (ev) => {
              if (cancelled || discoverRunIdRef.current !== runId) return;
              setDiscoverProgress((prev) => {
                if (!prev) return prev;
                return {
                  ...prev,
                  elapsedMs: performance.now() - prev.startedAt,
                  rowCount: ev.meta?.rowCount ?? prev.rowCount,
                  totalNumericCols: ev.meta?.totalNumericCols ?? prev.totalNumericCols,
                  checkedNumericCols: ev.meta?.checkedNumericCols ?? prev.checkedNumericCols,
                  cappedAt20: ev.meta?.cappedAt20 ?? prev.cappedAt20,
                  steps: {
                    ...prev.steps,
                    [ev.step]: {
                      status: ev.status,
                      durationMs: ev.durationMs ?? prev.steps[ev.step].durationMs,
                    },
                  },
                };
              });
            },
            onPartial: (partial) => {
              if (cancelled || discoverRunIdRef.current !== runId) return;
              setComputation(partial);
            },
          }
        );

        if (cancelled || discoverRunIdRef.current !== runId) return;

        setComputation(finalComp);
        setReport(buildDeterministicReport(projectName, finalComp, appliedSteps.length, language));

        // Step 4: ONE batched Gemini JSON array request for all insight explanations
        if (primaryKey || backupKey) {
          setIsExplainingInsights(true);
          setDiscoverProgress((prev) =>
            prev
              ? {
                  ...prev,
                  elapsedMs: performance.now() - prev.startedAt,
                  steps: {
                    ...prev.steps,
                    writing_explanations: { status: 'active', durationMs: null },
                  },
                }
              : prev
          );
          const tExplainStart = performance.now();
          try {
            const batchedExps = await generateInsightExplanationsAI(finalComp.insights, language);
            const explainMs = performance.now() - tExplainStart;
            console.info(
              `[Discover] Writing explanations (1 batched Gemini JSON array request): ${explainMs.toFixed(1)} ms`
            );
            if (!cancelled && discoverRunIdRef.current === runId) {
              setAiInsightExplanations(batchedExps);
              setDiscoverProgress((prev) =>
                prev
                  ? {
                      ...prev,
                      steps: {
                        ...prev.steps,
                        writing_explanations: { status: 'done', durationMs: explainMs },
                      },
                    }
                  : prev
              );
            }
          } catch (err) {
            const explainMs = performance.now() - tExplainStart;
            console.info(`[Discover] Writing explanations stopped after ${explainMs.toFixed(1)} ms`);
            if (!cancelled && discoverRunIdRef.current === runId) {
              if (err instanceof RateLimitError) {
                setRateLimitModalOpen(true);
              }
              setDiscoverProgress((prev) =>
                prev
                  ? {
                      ...prev,
                      steps: {
                        ...prev.steps,
                        writing_explanations: { status: 'skipped', durationMs: explainMs },
                      },
                    }
                  : prev
              );
            }
          } finally {
            if (!cancelled && discoverRunIdRef.current === runId) {
              setIsExplainingInsights(false);
            }
          }
        } else {
          console.info('[Discover] Writing explanations: 0.0 ms (skipped — no Gemini API key)');
          setDiscoverProgress((prev) =>
            prev
              ? {
                  ...prev,
                  steps: {
                    ...prev.steps,
                    writing_explanations: { status: 'skipped', durationMs: 0 },
                  },
                }
              : prev
          );
        }

        if (!cancelled && discoverRunIdRef.current === runId) {
          const totalMs = performance.now() - tTotalStart;
          console.info(`[Discover] Total elapsed time: ${totalMs.toFixed(1)} ms`);
          lastDiscoverSigRef.current = {
            workingRows,
            columnRoles,
            columnMapping,
            template,
            filters,
            currencySymbol,
            language,
            discoverNonce,
          };
          setDiscoverProgress((prev) =>
            prev ? { ...prev, isRunning: false, elapsedMs: totalMs } : prev
          );
          setIsRunningFullAnalysis(false);
        }
      } catch (err) {
        console.error('DuckDB computation error:', err);
        if (!cancelled && discoverRunIdRef.current === runId) {
          const totalMs = performance.now() - tTotalStart;
          setDiscoverProgress((prev) =>
            prev ? { ...prev, isRunning: false, elapsedMs: totalMs } : prev
          );
          setIsExplainingInsights(false);
          setIsRunningFullAnalysis(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    screen,
    originalHeaders,
    originalRows,
    workingRows,
    columnRoles,
    columnMapping,
    template,
    filters,
    currencySymbol,
    profile.missingTotal,
    language,
    discoverNonce,
    primaryKey,
    backupKey,
    projectName,
    appliedSteps.length,
  ]);

  // Autosave active project to IndexedDB
  useEffect(() => {
    if (!activeProjectIdState || originalRows.length === 0) return;
    const proj: SavedProject = {
      id: activeProjectIdState,
      name: projectName,
      updatedAt: Date.now(),
      fileName: projectName,
      sourceType,
      originalHeaders,
      originalRows,
      columnRoles,
      appliedSteps,
      changeLog,
      columnMapping: columnMapping ?? undefined,
      aiDatasetSummary: aiSummary,
      aiInsightExplanations,
      report,
      activeJoin,
    };
    saveProjectToIDB(proj)
      .then(() => listProjectsFromIDB().then(setProjectsList))
      .catch(() => {});
  }, [
    activeProjectIdState,
    projectName,
    sourceType,
    originalHeaders,
    originalRows,
    columnRoles,
    appliedSteps,
    changeLog,
    columnMapping,
    aiSummary,
    aiInsightExplanations,
    report,
    activeJoin,
  ]);

  const initializeDatasetFromFile = useCallback(
    (file: UploadedDatasetFile, targetScreen?: ScreenId) => {
      const sheet = file.sheets[file.activeSheetIndex] || file.sheets[0];
      const { headers, rows } = extractHeadersAndRows(sheet.rawGrid, file.headerRowOverride);
      const roles = inferColumnRoles(headers, rows);
      const mapping = autoMapColumns(headers, roles);
      const newProjId = `proj_${Date.now()}`;

      setActiveProjectId(newProjId);
      setActiveProjectIdState(newProjId);
      setProjectName(file.fileName);
      setSourceType(file.sourceType);
      setOriginalHeaders(headers);
      setOriginalRows(rows);
      setColumnRoles(roles);
      setAppliedSteps([]);
      setDisabledSteps(new Set());
      setChangeLog([]);
      setColumnMapping(mapping);
      setFilters({ dateRange: 'All', channel: 'All', category: 'All' });
      setAskHistory([]);
      setAiInsightExplanations({});

      const prof = profileDataset(headers, rows, roles);
      setAiSummary(
        buildDeterministicSummary(
          file.fileName,
          prof.rowCount,
          prof.colCount,
          prof.missingTotal,
          prof.duplicateCount,
          file.sourceType,
          language
        )
      );
      setReport(buildDeterministicReport(file.fileName, null, 0, language));
      if (targetScreen) setScreen(targetScreen);
    },
    [language]
  );

  const handleLoadDemo = useCallback(
    (goToClean = false) => {
      const demo = createDemoDatasetFile();
      setUploadedFiles([demo]);
      setActiveFileIndex(0);
      setUploadError(null);
      setActiveJoin(null);
      initializeDatasetFromFile(demo, goToClean ? 'clean' : undefined);
    },
    [initializeDatasetFromFile]
  );

  const handleUploadFiles = async (fileList: FileList | File[]) => {
    setUploadError(null);
    const items = Array.from(fileList);
    const parsed: UploadedDatasetFile[] = [];
    for (let i = 0; i < items.length; i++) {
      try {
        const res = await parseUploadedFile(items[i]);
        parsed.push(res);
      } catch (err) {
        setUploadError(err instanceof Error ? err.message : 'Failed to parse uploaded file.');
        return;
      }
    }
    if (parsed.length > 0) {
      setActiveJoin(null);
      const existingRealFiles = uploadedFiles.filter((f) => f.fileType !== 'demo');
      const incomingNames = new Set(parsed.map((p) => p.fileName));
      const merged = [
        ...existingRealFiles.filter((f) => !incomingNames.has(f.fileName)),
        ...parsed,
      ];
      setUploadedFiles(merged);
      const firstNewIdx = merged.findIndex((f) => f.id === parsed[0].id);
      const nextIdx = firstNewIdx >= 0 ? firstNewIdx : 0;
      setActiveFileIndex(nextIdx);
      initializeDatasetFromFile(merged[nextIdx]);
    }
  };

  const handleRemoveFile = (idx: number) => {
    const remaining = uploadedFiles.filter((_, i) => i !== idx);
    setUploadedFiles(remaining);
    setActiveJoin(null);
    if (remaining.length > 0) {
      const nextIdx = Math.min(idx, remaining.length - 1);
      setActiveFileIndex(nextIdx);
      initializeDatasetFromFile(remaining[nextIdx]);
    } else {
      setActiveFileIndex(0);
      setOriginalHeaders([]);
      setOriginalRows([]);
    }
  };

  const handleAcceptJoin = async () => {
    const left = combineTables.find((tbl) => tbl.id === selectedLeftId);
    const right = combineTables.find((tbl) => tbl.id === selectedRightId);
    if (!left || !right || left.id === right.id) {
      return;
    }

    if (joinMode === 'date_aggregate') {
      if (!selectedLeftDateCol || !selectedRightDateCol) return;
      setJoinError(null);
      try {
        const [metrics, combined] = await Promise.all([
          evaluateDateCombineInDuckDB(
            left,
            right,
            selectedLeftDateCol,
            selectedRightDateCol,
            selectedDateJoinType,
            hasSharedIdForSelectedPair
          ),
          createAndPreviewDateCombinedView(
            left,
            right,
            selectedLeftDateCol,
            selectedRightDateCol,
            selectedDateJoinType,
            8
          ),
        ]);

        const roles = inferColumnRoles(combined.headers, combined.rows);
        const mapping = autoMapColumns(combined.headers, roles);
        const combinedName = `${left.displayName} + ${right.displayName} (Daily)`;
        const newProjId = `proj_${Date.now()}`;

        setActiveProjectId(newProjId);
        setActiveProjectIdState(newProjId);
        setProjectName(combinedName);
        setOriginalHeaders(combined.headers);
        setOriginalRows(combined.rows);
        setColumnRoles(roles);
        setAppliedSteps([]);
        setDisabledSteps(new Set());
        setChangeLog([]);
        setColumnMapping(mapping);
        setFilters({ dateRange: 'All', channel: 'All', category: 'All' });
        setAskHistory([]);
        setAiInsightExplanations({});

        const joinCfg: ActiveJoinConfig = {
          status: 'accepted',
          joinMode: 'date_aggregate',
          viewName: combined.viewName,
          viewSql: combined.viewSql,
          leftTableId: left.id,
          rightTableId: right.id,
          leftTableDisplayName: left.displayName,
          rightTableDisplayName: right.displayName,
          leftKey: selectedLeftDateCol,
          rightKey: selectedRightDateCol,
          joinType: selectedDateJoinType,
          matchPercentage: metrics.dateMatchPercentage,
          matchedLeftRows: metrics.matchedDates,
          unmatchedLeftRows: metrics.leftOnlyDates,
          unmatchedRightRows: metrics.rightOnlyDates,
          joinedRowCount: combined.joinedRowCount,
          matchedDates: metrics.matchedDates,
          leftOnlyDates: metrics.leftOnlyDates,
          rightOnlyDates: metrics.rightOnlyDates,
          singleTableDatesCount: metrics.singleTableDatesCount,
          warningMessage: 'Joined by date only. Rows are not linked to each other.',
        };
        setActiveJoin(joinCfg);

        const prof = profileDataset(combined.headers, combined.rows, roles);
        setAiSummary(
          buildDeterministicSummary(
            combinedName,
            prof.rowCount,
            prof.colCount,
            prof.missingTotal,
            prof.duplicateCount,
            sourceType,
            language
          )
        );
        setReport(buildDeterministicReport(combinedName, null, 0, language));
        setScreen('clean');
      } catch (err) {
        setJoinError(err instanceof Error ? err.message : 'Failed to save daily date join view.');
      }
      return;
    }

    if (!selectedLeftKey || !selectedRightKey) {
      return;
    }
    setJoinError(null);
    try {
      const [metrics, combined] = await Promise.all([
        evaluateJoinCandidateInDuckDB(
          left,
          right,
          selectedLeftKey,
          selectedRightKey,
          selectedJoinType
        ),
        createAndPreviewCombinedView(
          left,
          right,
          selectedLeftKey,
          selectedRightKey,
          selectedJoinType,
          8
        ),
      ]);

      const roles = inferColumnRoles(combined.headers, combined.rows);
      const mapping = autoMapColumns(combined.headers, roles);
      const combinedName = `${left.displayName} + ${right.displayName}`;
      const newProjId = `proj_${Date.now()}`;

      setActiveProjectId(newProjId);
      setActiveProjectIdState(newProjId);
      setProjectName(combinedName);
      setOriginalHeaders(combined.headers);
      setOriginalRows(combined.rows);
      setColumnRoles(roles);
      setAppliedSteps([]);
      setDisabledSteps(new Set());
      setChangeLog([]);
      setColumnMapping(mapping);
      setFilters({ dateRange: 'All', channel: 'All', category: 'All' });
      setAskHistory([]);
      setAiInsightExplanations({});

      const joinCfg: ActiveJoinConfig = {
        status: 'accepted',
        joinMode: 'key',
        viewName: combined.viewName,
        viewSql: combined.viewSql,
        leftTableId: left.id,
        rightTableId: right.id,
        leftTableDisplayName: left.displayName,
        rightTableDisplayName: right.displayName,
        leftKey: selectedLeftKey,
        rightKey: selectedRightKey,
        joinType: selectedJoinType,
        matchPercentage: metrics.matchPercentage,
        matchedLeftRows: metrics.matchedLeftRows,
        unmatchedLeftRows: metrics.unmatchedLeftRows,
        unmatchedRightRows: metrics.unmatchedRightRows,
        joinedRowCount: combined.joinedRowCount,
      };
      setActiveJoin(joinCfg);

      const prof = profileDataset(combined.headers, combined.rows, roles);
      setAiSummary(
        buildDeterministicSummary(
          combinedName,
          prof.rowCount,
          prof.colCount,
          prof.missingTotal,
          prof.duplicateCount,
          sourceType,
          language
        )
      );
      setReport(buildDeterministicReport(combinedName, null, 0, language));
      setScreen('clean');
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : 'Failed to save SQL join view.');
    }
  };

  const handleSkipCombine = () => {
    setActiveJoin(null);
    const activeFile = uploadedFiles[activeFileIndex];
    if (activeFile) {
      initializeDatasetFromFile(activeFile, 'clean');
    } else {
      setScreen('clean');
    }
  };

  const pickAndDownloadFromDrive = async (token: string) => {
    const pickedDocs = await openGoogleDrivePicker(token);
    if (pickedDocs.length === 0) return;
    const downloadedFiles: File[] = [];
    for (const doc of pickedDocs) {
      const downloaded = await downloadPickedDriveFile(doc, token);
      downloadedFiles.push(downloaded);
    }
    if (downloadedFiles.length > 0) {
      await handleUploadFiles(downloadedFiles);
    }
  };

  const handleDriveSignIn = async () => {
    setDriveError(null);
    setIsDriveBusy(true);
    try {
      const { user, accessToken } = await signInWithGoogleDrive();
      setDriveUserEmail(user.email || user.displayName || 'Google Account');
      setDriveNeedsAuth(false);
      await pickAndDownloadFromDrive(accessToken);
    } catch (err) {
      if (err instanceof DriveAuthError && err.code === 'permission-denied') {
        setDriveNeedsAuth(true);
      }
      setDriveError(
        err instanceof Error
          ? err.message
          : 'Could not connect to Google Drive. Please try again.'
      );
    } finally {
      setIsDriveBusy(false);
    }
  };

  const handleDrivePickFiles = async () => {
    const token = getInMemoryDriveToken();
    if (!token) {
      setDriveNeedsAuth(true);
      setDriveError('Your Google Drive session expired. Please sign in with Google again.');
      return;
    }
    setDriveError(null);
    setIsDriveBusy(true);
    try {
      await pickAndDownloadFromDrive(token);
    } catch (err) {
      if (err instanceof DriveAuthError && err.code === 'permission-denied') {
        setDriveNeedsAuth(true);
      }
      setDriveError(
        err instanceof Error
          ? err.message
          : 'Failed to select or download files from Google Drive.'
      );
    } finally {
      setIsDriveBusy(false);
    }
  };

  const handleDriveSignOut = async () => {
    setDriveError(null);
    await signOutGoogleDrive();
    setDriveUserEmail(null);
    setDriveNeedsAuth(true);
  };

  const handleCreateGoogleSheet = async (
    payload: ChartExportPayload
  ): Promise<{ id: string; webViewLink: string }> => {
    setDriveError(null);
    let token = getInMemoryDriveToken();
    if (!token) {
      setIsDriveBusy(true);
      try {
        const { user, accessToken } = await signInWithGoogleDrive();
        setDriveUserEmail(user.email || user.displayName || 'Google Account');
        setDriveNeedsAuth(false);
        token = accessToken;
      } catch (err) {
        if (err instanceof DriveAuthError && err.code === 'permission-denied') {
          setDriveNeedsAuth(true);
        }
        throw err;
      } finally {
        setIsDriveBusy(false);
      }
    }
    try {
      return await exportChartDataToGoogleSheet(payload, token);
    } catch (err) {
      if (err instanceof DriveAuthError && err.code === 'permission-denied') {
        setDriveNeedsAuth(true);
      }
      throw err;
    }
  };

  const handleChangeSheet = (sheetIdx: number) => {
    const file = uploadedFiles[activeFileIndex];
    if (!file) return;
    const sheet = file.sheets[sheetIdx];
    const updated: UploadedDatasetFile = {
      ...file,
      activeSheetIndex: sheetIdx,
      headerRowOverride: sheet.detectedHeaderRow,
      sourceType: detectSourceType(
        extractHeadersAndRows(sheet.rawGrid, sheet.detectedHeaderRow).headers
      ),
    };
    const nextFiles = uploadedFiles.map((f, i) => (i === activeFileIndex ? updated : f));
    setUploadedFiles(nextFiles);
    initializeDatasetFromFile(updated);
  };

  const handleChangeHeaderRow = (rowNum: number) => {
    const file = uploadedFiles[activeFileIndex];
    if (!file) return;
    const updated: UploadedDatasetFile = {
      ...file,
      headerRowOverride: rowNum,
    };
    const nextFiles = uploadedFiles.map((f, i) => (i === activeFileIndex ? updated : f));
    setUploadedFiles(nextFiles);
    initializeDatasetFromFile(updated);
  };

  const handleChangeSourceType = (src: SourceType) => {
    setSourceType(src);
    const file = uploadedFiles[activeFileIndex];
    if (!file) return;
    const updated = { ...file, sourceType: src };
    setUploadedFiles(uploadedFiles.map((f, i) => (i === activeFileIndex ? updated : f)));
  };

  const handleApplySingleStep = (stepId: CleaningRuleId) => {
    if (appliedSteps.includes(stepId)) return;
    const step = cleaningSteps.find((s) => s.id === stepId);
    if (!step) return;
    setAppliedSteps((prev) => [...prev, stepId]);
    setChangeLog((prev) => [
      {
        id: `log_${Date.now()}_${stepId}`,
        stepId,
        label: step.label,
        affectedRows: step.affectedRows,
        timestamp: Date.now(),
        sql: step.sqlPreview,
      },
      ...prev,
    ]);
  };

  const handleApplyAllSteps = () => {
    const toApply = cleaningSteps.filter((s) => !s.applied && s.enabled);
    if (toApply.length === 0) return;
    setAppliedSteps((prev) => [...prev, ...toApply.map((s) => s.id)]);
    const entries: ChangeLogEntry[] = toApply.map((step) => ({
      id: `log_${Date.now()}_${step.id}`,
      stepId: step.id,
      label: step.label,
      affectedRows: step.affectedRows,
      timestamp: Date.now(),
      sql: step.sqlPreview,
    }));
    setChangeLog((prev) => [...entries.reverse(), ...prev]);
  };

  const handleUndoLogEntry = (stepId: CleaningRuleId) => {
    setAppliedSteps((prev) => prev.filter((id) => id !== stepId));
    setChangeLog((prev) => prev.filter((entry) => entry.stepId !== stepId));
  };

  const handleResetToOriginal = () => {
    setAppliedSteps([]);
    setChangeLog([]);
  };

  const handleRefreshAiSummary = async () => {
    if (originalRows.length === 0) return;
    setIsGeneratingSummary(true);
    try {
      const text = await generateDatasetOverviewAI(originalProfile, workingRows, language);
      setAiSummary(text);
    } catch (err) {
      if (err instanceof RateLimitError) {
        setRateLimitModalOpen(true);
      } else if (err instanceof MissingApiKeyError) {
        setAiSummary(
          buildDeterministicSummary(
            projectName,
            originalProfile.rowCount,
            originalProfile.colCount,
            originalProfile.missingTotal,
            originalProfile.duplicateCount,
            sourceType,
            language
          ) + ' (Add a Gemini API key in Connect or Settings for AI-written narrative.)'
        );
      } else {
        setAiSummary(
          buildDeterministicSummary(
            projectName,
            originalProfile.rowCount,
            originalProfile.colCount,
            originalProfile.missingTotal,
            originalProfile.duplicateCount,
            sourceType,
            language
          )
        );
      }
    } finally {
      setIsGeneratingSummary(false);
    }
  };

  // 1-Click Full Analysis Pipeline: apply cleaning steps and launch progressive Discover immediately
  const handleRunFullAnalysis = () => {
    if (originalRows.length === 0) return;

    const allPending = cleaningSteps.filter((s) => !s.applied && s.enabled);
    if (allPending.length > 0) {
      const nextApplied = [...appliedSteps, ...allPending.map((s) => s.id)];
      setAppliedSteps(nextApplied);
      setChangeLog((prev) => [
        ...allPending.map((step) => ({
          id: `log_${Date.now()}_${step.id}`,
          stepId: step.id,
          label: step.label,
          affectedRows: step.affectedRows,
          timestamp: Date.now(),
          sql: step.sqlPreview,
        })),
        ...prev,
      ]);
    }

    lastDiscoverSigRef.current = null;
    setDiscoverNonce((n) => n + 1);
    setScreen('dashboard');
  };

  // Docked "Ask your data" handler (Gemini generates DuckDB SELECT SQL -> validated -> executed -> explained)
  const handleAskData = async (question: string) => {
    setIsAsking(true);
    try {
      let sqlToRun = '';
      if (primaryKey || backupKey) {
        const draft = await generateSqlForQuestionAI(question, profile, workingRows);
        sqlToRun = draft.sql;
      } else {
        // Fallback read-only SQL templates when no API key is entered yet
        const dateCol = columnMapping?.dateCol || 'date_utc';
        const revCol = columnMapping?.revenueCol || 'revenue';
        const spCol = columnMapping?.spendCol || 'spend';
        const chCol = columnMapping?.channelCol || 'channel';
        const campCol = columnMapping?.campaignCol || chCol;

        if (/drop|dip|march|low/i.test(question)) {
          sqlToRun = `SELECT "${dateCol}" AS date, ROUND(SUM("${revCol}"), 2) AS revenue, ROUND(SUM("${spCol}"), 2) AS spend FROM working_data GROUP BY "${dateCol}" ORDER BY revenue ASC LIMIT 5`;
        } else if (/channel|roas/i.test(question)) {
          sqlToRun = `SELECT "${chCol}" AS channel, ROUND(SUM("${revCol}") / NULLIF(SUM("${spCol}"), 0), 2) AS roas, ROUND(SUM("${revCol}"), 2) AS revenue FROM working_data GROUP BY "${chCol}" ORDER BY roas DESC LIMIT 5`;
        } else {
          sqlToRun = `SELECT "${campCol}" AS campaign, ROUND(SUM("${revCol}"), 2) AS revenue, ROUND(SUM("${spCol}"), 2) AS spend FROM working_data GROUP BY "${campCol}" ORDER BY revenue DESC LIMIT 5`;
        }
      }

      const check = validateReadOnlySQL(sqlToRun);
      if (!check.valid) {
        throw new Error(check.error || 'Blocked non-SELECT SQL.');
      }

      const queryRes = await runReadOnlyDuckDBQuery(check.cleanedSql);
      let explanation = '';

      if (primaryKey || backupKey) {
        explanation = await explainSqlResultAI(
          question,
          check.cleanedSql,
          queryRes.rows,
          language
        );
      } else {
        const topRow = queryRes.rows[0];
        explanation = topRow
          ? `DuckDB returned ${queryRes.rows.length} row(s). Top result: ${Object.entries(topRow)
              .map(([k, v]) => `${k}: ${v}`)
              .join(', ')}. (Add a Gemini API key in Settings for full AI commentary.)`
          : 'Query returned 0 rows.';
      }

      setAskHistory((prev) => [
        {
          id: `ask_${Date.now()}`,
          question,
          sql: check.cleanedSql,
          answer: explanation,
          columns: queryRes.columns,
          rows: queryRes.rows,
        },
        ...prev,
      ]);
    } catch (err) {
      if (err instanceof RateLimitError) {
        setRateLimitModalOpen(true);
      }
      setAskHistory((prev) => [
        {
          id: `ask_${Date.now()}`,
          question,
          sql: '',
          answer: '',
          columns: [],
          rows: [],
          error: err instanceof Error ? err.message : 'Failed to run query.',
        },
        ...prev,
      ]);
    } finally {
      setIsAsking(false);
    }
  };

  const handleRegenerateReportSection = async (
    section: 'overview' | 'keyFindings' | 'recommendations' | 'dataNotes'
  ) => {
    setRegeneratingSection(section);
    try {
      if (!primaryKey && !backupKey) {
        const fresh = buildDeterministicReport(
          projectName,
          computation,
          appliedSteps.length,
          language
        );
        setReport((prev) => ({ ...prev, [section]: fresh[section] }));
        return;
      }
      const nextText = await regenerateSingleReportSectionAI(
        section,
        {
          fileName: projectName,
          rowCount: computation?.matchedRowCount ?? workingRows.length,
          kpis: (computation?.kpis ?? []).map((k) => ({ label: k.label, value: k.value })),
          insights: (computation?.insights ?? []).map((i) => ({
            title: i.title,
            explanation: i.explanation,
          })),
        },
        language
      );
      setReport((prev) => ({ ...prev, [section]: nextText }));
    } catch (err) {
      if (err instanceof RateLimitError) {
        setRateLimitModalOpen(true);
      }
    } finally {
      setRegeneratingSection(null);
    }
  };

  const handleSelectProject = (proj: SavedProject) => {
    setActiveProjectId(proj.id);
    setActiveProjectIdState(proj.id);
    setProjectName(proj.name);
    setSourceType(proj.sourceType);
    setOriginalHeaders(proj.originalHeaders);
    setOriginalRows(proj.originalRows);
    setColumnRoles(proj.columnRoles);
    setAppliedSteps(proj.appliedSteps);
    setChangeLog(proj.changeLog || []);
    setColumnMapping(proj.columnMapping ?? autoMapColumns(proj.originalHeaders, proj.columnRoles));
    setAiSummary(proj.aiDatasetSummary || '');
    setAiInsightExplanations(proj.aiInsightExplanations || {});
    setActiveJoin(proj.activeJoin ?? null);
    if (proj.report) setReport(proj.report);
    setScreen('clean');
  };

  const handleDeleteProject = async (id: string) => {
    await deleteProjectFromIDB(id);
    const remaining = await listProjectsFromIDB();
    setProjectsList(remaining);
    if (id === activeProjectIdState) {
      setActiveProjectId(null);
      setActiveProjectIdState(null);
      setOriginalHeaders([]);
      setOriginalRows([]);
      setScreen('connect');
    }
  };

  const handleSaveKeys = (p: string, b: string) => {
    saveStoredKeys(p, b);
    setPrimaryKey(p.trim());
    setBackupKey(b.trim());
    setActiveKeySlot('primary');
  };

  const handleDeleteAllBrowserData = async () => {
    await clearAllBrowserData();
    setPrimaryKey('');
    setBackupKey('');
    setProjectsList([]);
    setActiveProjectIdState(null);
    setUploadedFiles([]);
    setOriginalHeaders([]);
    setOriginalRows([]);
    setComputation(null);
    setScreen('landing');
  };

  const hasDataset = originalRows.length > 0;

  // Keep report synchronized if user goes to Report before running full analysis
  const openReportScreen = () => {
    if (report.rowCount === 0 && computation) {
      setReport(buildDeterministicReport(projectName, computation, appliedSteps.length, language));
    }
    setScreen('report');
  };

  return (
    <>
      {screen === 'landing' ? (
        <LandingPage
          language={language}
          onToggleLanguage={() => setLanguage((l) => (l === 'en' ? 'hi' : 'en'))}
          theme={theme}
          onToggleTheme={() => setTheme((th) => (th === 'light' ? 'dark' : 'light'))}
          onTryDemo={() => handleLoadDemo(true)}
          onConnectData={() => setScreen('connect')}
          onOpenLegalModal={(type) => {
            setReturnScreen('landing');
            setScreen(type);
          }}
          onOpenSupport={() => {
            setReturnScreen('landing');
            setScreen('support');
          }}
        />
      ) : screen === 'privacy' || screen === 'terms' ? (
        <LegalPage
          activeTab={screen}
          onChangeTab={(tab) => setScreen(tab)}
          language={language}
          onToggleLanguage={() => setLanguage((l) => (l === 'en' ? 'hi' : 'en'))}
          theme={theme}
          onToggleTheme={() => setTheme((th) => (th === 'light' ? 'dark' : 'light'))}
          onBack={() => setScreen(returnScreen)}
          onDeleteAllBrowserData={handleDeleteAllBrowserData}
        />
      ) : screen === 'support' ? (
        <SupportPage
          language={language}
          onToggleLanguage={() => setLanguage((l) => (l === 'en' ? 'hi' : 'en'))}
          theme={theme}
          onToggleTheme={() => setTheme((th) => (th === 'light' ? 'dark' : 'light'))}
          onBack={() => setScreen(returnScreen)}
        />
      ) : (
        <WorkspaceShell
          activeScreen={screen}
          onNavigate={(s) => {
            if (s === 'privacy' || s === 'terms' || s === 'support') {
              setReturnScreen(screen);
              setScreen(s);
            } else if (s === 'report') {
              openReportScreen();
            } else {
              setScreen(s);
            }
          }}
          onRunFullAnalysis={handleRunFullAnalysis}
          isRunningFullAnalysis={isRunningFullAnalysis}
          hasDataset={hasDataset}
          language={language}
          onToggleLanguage={() => setLanguage((l) => (l === 'en' ? 'hi' : 'en'))}
          theme={theme}
          onToggleTheme={() => setTheme((th) => (th === 'light' ? 'dark' : 'light'))}
          onOpenProjects={() => setProjectsModalOpen(true)}
          onOpenSettings={() => setSettingsModalOpen(true)}
          onOpenTour={() => setTourOpen(true)}
          activeProjectName={projectName}
          hasMultipleTables={combineTables.length >= 2}
        >
          {screen === 'connect' && (
            <ConnectScreen
              language={language}
              files={uploadedFiles}
              activeFileIndex={activeFileIndex}
              onSelectFileIndex={(idx) => {
                setActiveFileIndex(idx);
                setActiveJoin(null);
                if (uploadedFiles[idx]) initializeDatasetFromFile(uploadedFiles[idx]);
              }}
              onUploadFiles={handleUploadFiles}
              onLoadDemo={() => handleLoadDemo(false)}
              onChangeSheet={handleChangeSheet}
              onChangeHeaderRow={handleChangeHeaderRow}
              onChangeSourceType={handleChangeSourceType}
              onAnalyzeData={() => setScreen('clean')}
              uploadError={uploadError}
              onClearError={() => setUploadError(null)}
              primaryKey={primaryKey}
              backupKey={backupKey}
              onSaveKeys={handleSaveKeys}
              driveUserEmail={driveUserEmail}
              driveNeedsAuth={driveNeedsAuth}
              isDriveBusy={isDriveBusy}
              driveError={driveError}
              onClearDriveError={() => setDriveError(null)}
              onDriveSignIn={handleDriveSignIn}
              onDrivePickFiles={handleDrivePickFiles}
              onDriveSignOut={handleDriveSignOut}
              tableCount={combineTables.length}
              onRemoveFile={handleRemoveFile}
              onGoToCombine={() => setScreen('combine')}
            />
          )}

          {screen === 'combine' && (
            <CombineScreen
              language={language}
              tables={combineTables}
              suggestions={joinSuggestions}
              isComputingSuggestions={isComputingSuggestions}
              activeJoin={activeJoin}
              joinMode={joinMode}
              onChangeJoinMode={setJoinMode}
              hasSharedIdForSelectedPair={hasSharedIdForSelectedPair}
              selectedLeftId={selectedLeftId}
              selectedRightId={selectedRightId}
              selectedLeftKey={selectedLeftKey}
              selectedRightKey={selectedRightKey}
              selectedJoinType={selectedJoinType}
              currentMetrics={currentJoinMetrics}
              isEvaluatingJoin={isEvaluatingJoin}
              previewResult={joinPreviewResult}
              selectedLeftDateCol={selectedLeftDateCol}
              selectedRightDateCol={selectedRightDateCol}
              selectedDateJoinType={selectedDateJoinType}
              dateCombineMetrics={dateCombineMetrics}
              isEvaluatingDateJoin={isEvaluatingDateJoin}
              datePreviewResult={datePreviewResult}
              joinError={joinError}
              onSelectSuggestion={(sug) => {
                setJoinMode('key');
                setSelectedLeftId(sug.leftTableId);
                setSelectedRightId(sug.rightTableId);
                setSelectedLeftKey(sug.leftKey);
                setSelectedRightKey(sug.rightKey);
                setSelectedJoinType(sug.joinType);
                const lTbl = combineTables.find((t) => t.id === sug.leftTableId);
                const rTbl = combineTables.find((t) => t.id === sug.rightTableId);
                if (lTbl) setSelectedLeftDateCol(detectTableDateColumns(lTbl)[0] || '');
                if (rTbl) setSelectedRightDateCol(detectTableDateColumns(rTbl)[0] || '');
              }}
              onChangeLeftTable={(id) => {
                setSelectedLeftId(id);
                const nextTbl = combineTables.find((t) => t.id === id);
                if (nextTbl) {
                  if (!nextTbl.headers.includes(selectedLeftKey)) {
                    const matchingCol = nextTbl.headers.find(
                      (h) => h.toLowerCase() === selectedRightKey.toLowerCase()
                    );
                    setSelectedLeftKey(matchingCol || nextTbl.headers[0] || '');
                  }
                  const lDates = detectTableDateColumns(nextTbl);
                  if (!lDates.includes(selectedLeftDateCol)) {
                    setSelectedLeftDateCol(lDates[0] || '');
                  }
                }
              }}
              onChangeRightTable={(id) => {
                setSelectedRightId(id);
                const nextTbl = combineTables.find((t) => t.id === id);
                if (nextTbl) {
                  if (!nextTbl.headers.includes(selectedRightKey)) {
                    const matchingCol = nextTbl.headers.find(
                      (h) => h.toLowerCase() === selectedLeftKey.toLowerCase()
                    );
                    setSelectedRightKey(matchingCol || nextTbl.headers[0] || '');
                  }
                  const rDates = detectTableDateColumns(nextTbl);
                  if (!rDates.includes(selectedRightDateCol)) {
                    setSelectedRightDateCol(rDates[0] || '');
                  }
                }
              }}
              onChangeLeftKey={setSelectedLeftKey}
              onChangeRightKey={setSelectedRightKey}
              onChangeJoinType={setSelectedJoinType}
              onChangeLeftDateCol={setSelectedLeftDateCol}
              onChangeRightDateCol={setSelectedRightDateCol}
              onChangeDateJoinType={setSelectedDateJoinType}
              onSwapTables={() => {
                setSelectedLeftId(selectedRightId);
                setSelectedRightId(selectedLeftId);
                setSelectedLeftKey(selectedRightKey);
                setSelectedRightKey(selectedLeftKey);
                setSelectedLeftDateCol(selectedRightDateCol);
                setSelectedRightDateCol(selectedLeftDateCol);
              }}
              onAcceptJoin={handleAcceptJoin}
              onSkipCombine={handleSkipCombine}
              onBackToConnect={() => setScreen('connect')}
            />
          )}

          {screen === 'clean' && hasDataset && (
            <CleanScreen
              language={language}
              fileName={projectName}
              originalRows={originalRows}
              workingRows={workingRows}
              headers={workingHeaders}
              profile={originalProfile}
              columnRoles={workingColumnRoles}
              onChangeColumnRole={(col, role) =>
                setColumnRoles((prev) => ({ ...prev, [col]: role }))
              }
              cleaningSteps={cleaningSteps}
              onToggleStepEnabled={(stepId) => {
                setDisabledSteps((prev) => {
                  const next = new Set(prev);
                  if (next.has(stepId)) next.delete(stepId);
                  else next.add(stepId);
                  return next;
                });
              }}
              onApplyAllSteps={handleApplyAllSteps}
              onApplySingleStep={handleApplySingleStep}
              changeLog={changeLog}
              onUndoLogEntry={handleUndoLogEntry}
              onResetToOriginal={handleResetToOriginal}
              aiSummary={aiSummary}
              isGeneratingSummary={isGeneratingSummary}
              onRefreshAiSummary={handleRefreshAiSummary}
              onProceedToDashboard={() => setScreen('dashboard')}
            />
          )}

          {screen === 'dashboard' && hasDataset && columnMapping && (
            <DashboardScreen
              language={language}
              theme={theme}
              fileName={projectName}
              workingRows={workingRows}
              template={template}
              onChangeTemplate={(tpl) => {
                setTemplate(tpl);
                setFilters({ dateRange: 'All', channel: 'All', category: 'All' });
              }}
              headers={workingHeaders}
              mapping={columnMapping}
              onUpdateMapping={setColumnMapping}
              filters={filters}
              onChangeFilters={setFilters}
              availableChannels={availableChannels}
              availableCategories={availableCategories}
              computation={computation}
              currencySymbol={currencySymbol}
              aiInsightExplanations={aiInsightExplanations}
              isExplainingInsights={isExplainingInsights}
              discoverProgress={discoverProgress}
              onAskData={handleAskData}
              askHistory={askHistory}
              isAsking={isAsking}
              onGoToReport={openReportScreen}
              activeJoin={activeJoin}
              driveNeedsAuth={driveNeedsAuth}
              isDriveBusy={isDriveBusy}
              onCreateGoogleSheet={handleCreateGoogleSheet}
            />
          )}

          {screen === 'report' && hasDataset && (
            <ReportScreen
              language={language}
              theme={theme}
              fileName={projectName}
              headers={originalHeaders}
              workingRows={workingRows}
              computation={computation}
              currencySymbol={currencySymbol}
              activeJoin={activeJoin}
              report={report}
              onUpdateReport={setReport}
              onRegenerateSection={handleRegenerateReportSection}
              regeneratingSection={regeneratingSection}
            />
          )}
        </WorkspaceShell>
      )}

      {/* Global Modals */}
      <ProjectsModal
        open={projectsModalOpen}
        language={language}
        onClose={() => setProjectsModalOpen(false)}
        projects={projectsList}
        activeProjectId={activeProjectIdState}
        onSelectProject={handleSelectProject}
        onDeleteProject={handleDeleteProject}
        onCreateNew={() => setScreen('connect')}
      />

      <SettingsModal
        open={settingsModalOpen}
        onClose={() => setSettingsModalOpen(false)}
        primaryKey={primaryKey}
        backupKey={backupKey}
        onSaveKeys={handleSaveKeys}
        language={language}
        onChangeLanguage={setLanguage}
        theme={theme}
        onChangeTheme={setTheme}
        currencySymbol={currencySymbol}
        onChangeCurrency={setCurrencySymbol}
        onDeleteAllBrowserData={handleDeleteAllBrowserData}
      />

      <RateLimitModal
        open={rateLimitModalOpen}
        language={language}
        onClose={() => setRateLimitModalOpen(false)}
        hasBackupKey={Boolean(backupKey)}
        onSwitchToBackup={() => setActiveKeySlot('backup')}
        onOpenSettings={() => setSettingsModalOpen(true)}
      />

      <OnboardingTour
        open={tourOpen}
        language={language}
        onClose={() => {
          setTourOpen(false);
          setTourCompleted(true);
        }}
      />
    </>
  );
}
