export type ScreenId =
  | 'landing'
  | 'connect'
  | 'combine'
  | 'clean'
  | 'dashboard'
  | 'report'
  | 'privacy'
  | 'terms'
  | 'support';
export type Language = 'en' | 'hi';
export type ThemeMode = 'light' | 'dark';

export type ColumnRole = 'metric' | 'dimension' | 'date' | 'id';
export type InferredType = 'number' | 'date' | 'string' | 'boolean';
export type SourceType = 'Google Ads' | 'Meta Ads' | 'GA4' | 'Shopify' | 'Generic';

export interface ColumnSchema {
  name: string;
  inferredType: InferredType;
  role: ColumnRole;
  missingCount: number;
  uniqueCount: number;
  sampleValues: string[];
}

export interface ParsedSheet {
  name: string;
  rawGrid: string[][];
  detectedHeaderRow: number; // 1-indexed for display
  mergedCellCount: number;
}

export interface UploadedDatasetFile {
  id: string;
  fileName: string;
  fileSize: number;
  fileType: 'csv' | 'excel' | 'demo';
  sheets: ParsedSheet[];
  activeSheetIndex: number;
  headerRowOverride: number; // 1-indexed
  sourceType: SourceType;
}

export type CleaningRuleId =
  | 'remove_duplicates'
  | 'fix_dates'
  | 'strip_currency'
  | 'trim_standardize'
  | 'fix_types'
  | 'handle_missing'
  | 'cap_outliers'
  | 'create_revenue_column';

export interface CleaningStep {
  id: CleaningRuleId;
  label: string;
  description: string;
  affectedRows: number;
  enabled: boolean;
  applied: boolean;
  sqlPreview: string;
  severity: 'error' | 'warning' | 'info';
}

export interface ChangeLogEntry {
  id: string;
  stepId: CleaningRuleId;
  label: string;
  affectedRows: number;
  timestamp: number;
  sql: string;
}

export type CellIssueType = 'missing' | 'duplicate' | 'outlier' | 'currency' | 'date' | 'whitespace';

export interface DatasetProfile {
  rowCount: number;
  colCount: number;
  numericCols: number;
  textCols: number;
  missingTotal: number;
  duplicateCount: number;
  outlierCount: number;
  columns: ColumnSchema[];
  problemCells: Record<number, Record<string, CellIssueType>>;
  duplicateRowIndices: number[];
  outlierThresholdLabel: string;
}

export interface VerificationMetadata {
  title: string;
  metricValue: string;
  formula: string;
  sql: string;
  python: string;
  columnsUsed: string[];
  rowCount: number;
  filtersApplied: string;
}

export type DashboardTemplateId =
  | 'marketing'
  | 'ecommerce'
  | 'executive'
  | 'comparison'
  | 'cac_ltv'
  | 'channel_mix'
  | 'seo';

export interface ColumnMapping {
  dateCol: string;
  channelCol: string;
  campaignCol: string;
  productCol: string;
  customerCol: string;
  orderIdCol: string;
  spendCol: string;
  revenueCol: string;
  clicksCol: string;
  impressionsCol: string;
  conversionsCol: string;
  ordersCol: string;
  roasCol: string;
  ltvCol: string;
  positionCol: string;
  quantityCol: string;
  discountCol: string;
  needsConfirmation: boolean;
  uncertainFields: string[];
}

export interface ChartExportPayload {
  title: string;
  subtitle: string;
  headers: string[];
  rows: (string | number)[][];
  sql?: string;
}

export interface KpiCardData {
  id: string;
  label: string;
  value: string;
  deltaLabel: string;
  deltaPositive: boolean | null;
  subtext: string;
  verification: VerificationMetadata;
}

export interface ChartSeriesPoint {
  label: string;
  value: number;
  secondaryValue?: number;
  isAnomaly?: boolean;
}

export interface TopTableRow {
  name: string;
  channel: string;
  spend: number;
  revenue: number;
  roas: number;
  ctr: number;
  orders: number;
  isLowPerformer?: boolean;
}

export interface InsightCardData {
  id: 'trend' | 'top_performer' | 'anomaly' | 'correlation';
  type: 'trend' | 'top_performer' | 'anomaly' | 'correlation';
  title: string;
  explanation: string;
  confidence: 'High' | 'Medium' | 'Low';
  confidenceNote: string;
  verification: VerificationMetadata;
}

export interface DashboardReadyState {
  kpis: boolean;
  line: boolean;
  bar: boolean;
  pie: boolean;
  table: boolean;
  insights: {
    trend: boolean;
    top_performer: boolean;
    anomaly: boolean;
    correlation: boolean;
  };
}

export type DiscoverStepId =
  | 'profiling'
  | 'finding_trends'
  | 'detecting_outliers'
  | 'writing_explanations';

export type DiscoverStepStatus = 'pending' | 'active' | 'done' | 'skipped';

export interface DiscoverProgressState {
  isRunning: boolean;
  startedAt: number;
  elapsedMs: number;
  steps: Record<
    DiscoverStepId,
    {
      status: DiscoverStepStatus;
      durationMs: number | null;
    }
  >;
  rowCount: number;
  totalNumericCols: number;
  checkedNumericCols: number;
  cappedAt20: boolean;
}

export interface DashboardComputation {
  matchedRowCount: number;
  kpis: KpiCardData[];
  lineSeries: {
    title: string;
    subtitle: string;
    points: ChartSeriesPoint[];
    primaryLabel: string;
    secondaryLabel: string;
    verification: VerificationMetadata;
  };
  barSeries: {
    title: string;
    subtitle: string;
    points: ChartSeriesPoint[];
    valueSuffix: string;
    verification: VerificationMetadata;
  };
  pieSeries: {
    title: string;
    subtitle: string;
    points: ChartSeriesPoint[];
    verification: VerificationMetadata;
  };
  tableData: {
    title: string;
    subtitle: string;
    rows: TopTableRow[];
    totalAvailable: number;
    verification: VerificationMetadata;
  };
  insights: InsightCardData[];
  readySections?: DashboardReadyState;
  correlationMeta?: {
    totalNumericCols: number;
    checkedNumericCols: number;
    checkedColNames: string[];
    cappedAt20: boolean;
  };
}

export interface ChatAskResult {
  id: string;
  question: string;
  sql: string;
  answer: string;
  columns: string[];
  rows: Record<string, unknown>[];
  error?: string;
  sparkline?: number[];
  sparklineHighlightIdx?: number;
  sparklineBadge?: string;
}

export interface ReportData {
  title: string;
  lastGenerated: number;
  rowCount: number;
  overview: string;
  keyFindings: string;
  recommendations: string;
  dataNotes: string;
}

export interface CombineTableSource {
  id: string;
  sqlName: string;
  displayName: string;
  fileName: string;
  sheetName: string;
  headers: string[];
  rows: Record<string, string>[];
  roles: Record<string, ColumnRole>;
}

export type JoinType = 'LEFT' | 'INNER';
export type DateJoinType = 'FULL OUTER' | 'LEFT' | 'INNER';
export type JoinMode = 'key' | 'date_aggregate';

export interface JoinCandidateMetrics {
  id: string;
  leftTableId: string;
  rightTableId: string;
  leftTableSqlName: string;
  rightTableSqlName: string;
  leftTableDisplayName: string;
  rightTableDisplayName: string;
  leftKey: string;
  rightKey: string;
  joinType: JoinType;
  nameSimilarity: number;
  leftTotalRows: number;
  rightTotalRows: number;
  matchedLeftRows: number;
  unmatchedLeftRows: number;
  matchedRightRows: number;
  unmatchedRightRows: number;
  matchPercentage: number;
  rightMatchPercentage: number;
  sharedDistinctKeys: number;
  leftDistinctKeys: number;
  rightDistinctKeys: number;
  rightHasDuplicates: boolean;
  score: number;
  isDateColumnPair?: boolean;
  isIdPair?: boolean;
}

export interface DateCombineMetrics {
  leftTableId: string;
  rightTableId: string;
  leftTableSqlName: string;
  rightTableSqlName: string;
  leftTableDisplayName: string;
  rightTableDisplayName: string;
  leftDateCol: string;
  rightDateCol: string;
  joinType: DateJoinType;
  leftRawRows: number;
  rightRawRows: number;
  leftUniqueDates: number;
  rightUniqueDates: number;
  matchedDates: number;
  leftOnlyDates: number;
  rightOnlyDates: number;
  singleTableDatesCount: number;
  leftUnparsedDates: number;
  rightUnparsedDates: number;
  dateMatchPercentage: number;
  leftAggregatedMetrics: { col: string; agg: 'SUM' | 'AVG' }[];
  rightAggregatedMetrics: { col: string; agg: 'SUM' | 'AVG' }[];
  hasSharedId: boolean;
}

export interface ActiveJoinConfig {
  status: 'accepted' | 'skipped';
  joinMode?: JoinMode;
  viewName: string;
  viewSql: string;
  leftTableId: string;
  rightTableId: string;
  leftTableDisplayName: string;
  rightTableDisplayName: string;
  leftKey: string;
  rightKey: string;
  joinType: JoinType | DateJoinType;
  matchPercentage: number;
  matchedLeftRows: number;
  unmatchedLeftRows: number;
  unmatchedRightRows: number;
  joinedRowCount: number;
  matchedDates?: number;
  leftOnlyDates?: number;
  rightOnlyDates?: number;
  singleTableDatesCount?: number;
  warningMessage?: string;
}

export interface SavedProject {
  id: string;
  name: string;
  updatedAt: number;
  fileName: string;
  sourceType: SourceType;
  originalHeaders: string[];
  originalRows: Record<string, string>[];
  columnRoles: Record<string, ColumnRole>;
  appliedSteps: CleaningRuleId[];
  changeLog: ChangeLogEntry[];
  columnMapping?: ColumnMapping;
  aiDatasetSummary?: string;
  aiInsightExplanations?: Record<string, string>;
  report?: ReportData;
  activeJoin?: ActiveJoinConfig | null;
}
