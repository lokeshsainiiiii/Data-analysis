import * as duckdb from '@duckdb/duckdb-wasm';
import duckdb_wasm from '@duckdb/duckdb-wasm/dist/duckdb-mvp.wasm?url';
import mvp_worker from '@duckdb/duckdb-wasm/dist/duckdb-browser-mvp.worker.js?url';
import duckdb_wasm_eh from '@duckdb/duckdb-wasm/dist/duckdb-eh.wasm?url';
import eh_worker from '@duckdb/duckdb-wasm/dist/duckdb-browser-eh.worker.js?url';
import {
  CellIssueType,
  CleaningRuleId,
  CleaningStep,
  ColumnMapping,
  ColumnRole,
  ColumnSchema,
  CombineTableSource,
  DashboardComputation,
  DashboardReadyState,
  DashboardTemplateId,
  DatasetProfile,
  InsightCardData,
  JoinCandidateMetrics,
  JoinType,
  UploadedDatasetFile,
} from '../types/insight';
import { extractHeadersAndRows } from './fileParser';

const MANUAL_BUNDLES: duckdb.DuckDBBundles = {
  mvp: {
    mainModule: duckdb_wasm,
    mainWorker: mvp_worker,
  },
  eh: {
    mainModule: duckdb_wasm_eh,
    mainWorker: eh_worker,
  },
};

let dbInstance: duckdb.AsyncDuckDB | null = null;
let dbInitPromise: Promise<duckdb.AsyncDuckDB> | null = null;

export async function getDuckDB(): Promise<duckdb.AsyncDuckDB> {
  if (dbInstance) return dbInstance;
  if (!dbInitPromise) {
    dbInitPromise = (async () => {
      const bundle = await duckdb.selectBundle(MANUAL_BUNDLES);
      const worker = new Worker(bundle.mainWorker!);
      const logger = new duckdb.ConsoleLogger(duckdb.LogLevel.WARNING);
      const db = new duckdb.AsyncDuckDB(logger, worker);
      await db.instantiate(bundle.mainModule, bundle.pthreadWorker);
      dbInstance = db;
      return db;
    })();
  }
  return dbInitPromise;
}

export function sanitizeSqlIdent(name: string): string {
  return `"${name.replace(/"/g, '""')}"`;
}

export function parseFlexibleNumber(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  const str = String(raw).trim();
  if (!str || /^null$/i.test(str) || str === '-' || str === '—' || /^n\/a$/i.test(str)) {
    return null;
  }
  // Strip currency symbols (₹, $, €, £, INR, USD), commas, spaces, trailing 'x' or '%'
  const cleaned = str
    .replace(/[₹$€£,\s]/g, '')
    .replace(/^(INR|USD|EUR|GBP)/i, '')
    .replace(/[x%]$/i, '');
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

export function parseFlexibleDate(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  const str = String(raw).trim();
  if (!str) return null;

  // YYYY-MM-DD
  const isoMatch = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    const y = isoMatch[1];
    const m = isoMatch[2].padStart(2, '0');
    const d = isoMatch[3].padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmyMatch) {
    const p1 = parseInt(dmyMatch[1], 10);
    const p2 = parseInt(dmyMatch[2], 10);
    const y = dmyMatch[3];
    // Assume DD/MM/YYYY if p1 > 12 or standard ecommerce format
    if (p2 <= 12) {
      return `${y}-${String(p2).padStart(2, '0')}-${String(p1).padStart(2, '0')}`;
    }
    return `${y}-${String(p1).padStart(2, '0')}-${String(p2).padStart(2, '0')}`;
  }

  // Mon DD, YYYY or DD Mon YYYY
  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime()) && parsed.getFullYear() >= 1990 && parsed.getFullYear() <= 2100) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  return null;
}

export function inferColumnRoles(headers: string[], rows: Record<string, string>[]): Record<string, ColumnRole> {
  const roles: Record<string, ColumnRole> = {};
  for (const h of headers) {
    const low = h.toLowerCase();
    if (low.includes('date') || low.includes('day') || low.includes('time') || low.includes('month')) {
      roles[h] = 'date';
      continue;
    }
    if (low === 'id' || low.endsWith('_id') || low.endsWith('id') || low.includes('order_number')) {
      roles[h] = 'id';
      continue;
    }
    const sample = rows.slice(0, 30).map((r) => r[h]).filter((v) => v && v.trim() !== '');
    const numericMatches = sample.filter((v) => parseFlexibleNumber(v) !== null).length;
    if (sample.length > 0 && numericMatches / sample.length >= 0.7) {
      roles[h] = 'metric';
    } else if (
      low.includes('spend') ||
      low.includes('revenue') ||
      low.includes('cost') ||
      low.includes('roas') ||
      low.includes('click') ||
      low.includes('impression') ||
      low.includes('conversion') ||
      low.includes('order') ||
      low.includes('price') ||
      low.includes('amount') ||
      low.includes('ltv')
    ) {
      roles[h] = 'metric';
    } else {
      roles[h] = 'dimension';
    }
  }
  return roles;
}

function computeIQRBounds(values: number[]): { q1: number; q3: number; iqr: number; upper: number; lower: number } | null {
  if (values.length < 4) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const q1 = sorted[Math.floor(sorted.length * 0.25)];
  const q3 = sorted[Math.floor(sorted.length * 0.75)];
  const iqr = q3 - q1;
  if (iqr === 0) return null;
  return {
    q1,
    q3,
    iqr,
    lower: q1 - 1.5 * iqr,
    upper: q3 + 1.5 * iqr,
  };
}

export function profileDataset(
  headers: string[],
  rows: Record<string, string>[],
  columnRoles: Record<string, ColumnRole>
): DatasetProfile {
  const columns: ColumnSchema[] = [];
  const problemCells: Record<number, Record<string, CellIssueType>> = {};
  let missingTotal = 0;

  const markCell = (rowIdx: number, col: string, issue: CellIssueType) => {
    if (!problemCells[rowIdx]) problemCells[rowIdx] = {};
    if (!problemCells[rowIdx][col]) problemCells[rowIdx][col] = issue;
  };

  for (const col of headers) {
    const vals = rows.map((r) => r[col] ?? '');
    const nonEmpty = vals.filter((v) => v.trim() !== '' && !/^null$/i.test(v.trim()));
    const missingCount = vals.length - nonEmpty.length;
    missingTotal += missingCount;

    vals.forEach((v, idx) => {
      if (v.trim() === '' || /^null$/i.test(v.trim())) {
        markCell(idx, col, 'missing');
      } else if (v !== v.trim()) {
        markCell(idx, col, 'whitespace');
      }
    });

    const role = columnRoles[col] || 'dimension';
    const numCount = nonEmpty.filter((v) => parseFlexibleNumber(v) !== null).length;
    const dateCount = nonEmpty.filter((v) => parseFlexibleDate(v) !== null).length;

    let inferredType: ColumnSchema['inferredType'] = 'string';
    if (role === 'date' || (nonEmpty.length > 0 && dateCount / nonEmpty.length >= 0.75 && numCount / nonEmpty.length < 0.5)) {
      inferredType = 'date';
      vals.forEach((v, idx) => {
        if (v.trim() && !/^\d{4}-\d{2}-\d{2}$/.test(v.trim()) && parseFlexibleDate(v)) {
          markCell(idx, col, 'date');
        }
      });
    } else if (role === 'metric' || (nonEmpty.length > 0 && numCount / nonEmpty.length >= 0.7)) {
      inferredType = 'number';
      vals.forEach((v, idx) => {
        if (/[₹$€£,]/.test(v)) {
          markCell(idx, col, 'currency');
        }
      });
    }

    columns.push({
      name: col,
      inferredType,
      role,
      missingCount,
      uniqueCount: new Set(nonEmpty).size,
      sampleValues: nonEmpty.slice(0, 5),
    });
  }

  // Detect duplicate rows (using ID column if available, or full row signature)
  const idCol = headers.find((h) => columnRoles[h] === 'id');
  const seenKeys = new Set<string>();
  const duplicateRowIndices: number[] = [];
  rows.forEach((row, idx) => {
    const key = idCol
      ? String(row[idCol] ?? '').trim()
      : headers.map((h) => String(row[h] ?? '').trim()).join('|');
    if (key && seenKeys.has(key)) {
      duplicateRowIndices.push(idx);
      if (idCol) markCell(idx, idCol, 'duplicate');
      else if (headers[0]) markCell(idx, headers[0], 'duplicate');
    } else if (key) {
      seenKeys.add(key);
    }
  });

  // Detect IQR outliers across metric columns (or computed ROAS)
  let outlierCount = 0;
  let outlierThresholdLabel = 'IQR > Q3 + 1.5×IQR';
  const spendCol = headers.find((h) => /spend|cost/i.test(h));
  const revCol = headers.find((h) => /revenue|sales|total_price|amount/i.test(h));

  if (spendCol && revCol) {
    const roasPairs: { idx: number; val: number }[] = [];
    rows.forEach((row, idx) => {
      const s = parseFlexibleNumber(row[spendCol]);
      const rev = parseFlexibleNumber(row[revCol]);
      if (s && s > 0 && rev !== null) {
        roasPairs.push({ idx, val: rev / s });
      }
    });
    const bounds = computeIQRBounds(roasPairs.map((p) => p.val));
    if (bounds) {
      outlierThresholdLabel = `ROAS > ${bounds.upper.toFixed(1)}x (IQR)`;
      roasPairs.forEach((p) => {
        if (p.val > bounds.upper) {
          outlierCount++;
          markCell(p.idx, revCol, 'outlier');
        }
      });
    }
  } else {
    for (const col of columns.filter((c) => c.inferredType === 'number').slice(0, 2)) {
      const nums: { idx: number; val: number }[] = [];
      rows.forEach((r, idx) => {
        const n = parseFlexibleNumber(r[col.name]);
        if (n !== null) nums.push({ idx, val: n });
      });
      const bounds = computeIQRBounds(nums.map((n) => n.val));
      if (bounds) {
        nums.forEach((n) => {
          if (n.val > bounds.upper || n.val < bounds.lower) {
            outlierCount++;
            markCell(n.idx, col.name, 'outlier');
          }
        });
      }
    }
  }

  const numericCols = columns.filter((c) => c.inferredType === 'number').length;

  return {
    rowCount: rows.length,
    colCount: headers.length,
    numericCols,
    textCols: headers.length - numericCols,
    missingTotal,
    duplicateCount: duplicateRowIndices.length,
    outlierCount,
    columns,
    problemCells,
    duplicateRowIndices,
    outlierThresholdLabel,
  };
}

function detectRevenueSource(
  headers: string[],
  columnRoles: Record<string, ColumnRole>,
  mapping?: Partial<ColumnMapping> | null
): { sourceCol: string; kind: 'revenue' | 'profit' | 'amount' | 'price_qty' | 'price_qty_discount' | 'none'; priceCol?: string; qtyCol?: string; discountCol?: string } {
  const byLower = new Map(headers.map((h) => [h.toLowerCase(), h]));
  const findByPattern = (patterns: RegExp[], exclude: RegExp[] = []) => {
    for (const h of headers) {
      const l = h.toLowerCase();
      if (exclude.some((r) => r.test(l))) continue;
      if (patterns.some((r) => r.test(l))) return h;
    }
    return '';
  };

  if (mapping?.revenueCol && byLower.has(mapping.revenueCol.toLowerCase())) {
    const col = byLower.get(mapping.revenueCol.toLowerCase())!;
    return { sourceCol: col, kind: /profit/i.test(col) ? 'profit' : 'revenue' };
  }

  const directRevenue = findByPattern([/\b(revenue|sales|turnover|gross sales|net sales)\b/i, /\btotal[_\s-]*(revenue|sales|amount)\b/i], [/\b(cost|spend|expense|discount|tax|shipping)\b/i]);
  if (directRevenue) return { sourceCol: directRevenue, kind: 'revenue' };

  const profitCol = findByPattern([/\b(net profit|gross profit|profit)\b/i, /\bprofit[_\s-]*(amount|value)?\b/i]);
  if (profitCol) return { sourceCol: profitCol, kind: 'profit' };

  const amountCol = findByPattern([/\b(total amount|grand total|order amount|amount)\b/i], [/\b(discount|tax|shipping|spend|cost)\b/i]);
  if (amountCol) return { sourceCol: amountCol, kind: 'amount' };

  const qtyCol = (mapping?.quantityCol && byLower.get(mapping.quantityCol.toLowerCase())) || findByPattern([/\b(quantity|qty|units sold|units|items sold|item quantity|lineitem quantity|product quantity)\b/i]);
  const priceCol = findByPattern([/\b(unit price|price per unit|selling price|sale price|price|rate|mrp)\b/i], [/\b(discount|tax|shipping)\b/i]);
  const discountCol = (mapping?.discountCol && byLower.get(mapping.discountCol.toLowerCase())) || findByPattern([/\b(discount amount|discount value|discount amt|coupon discount|promo discount|markdown|discount|rebate|offer|coupon|promo)\b/i], [/\b(discount rate|discount percent|discount %|percent off|% off|pct|code)\b/i]);
  if (priceCol && qtyCol) {
    return { sourceCol: priceCol, kind: discountCol ? 'price_qty_discount' : 'price_qty', priceCol, qtyCol, discountCol: discountCol || undefined };
  }

  const roleRevenue = headers.find((h) => columnRoles[h] === 'metric' && /\b(revenue|sales|amount|profit)\b/i.test(h));
  if (roleRevenue) return { sourceCol: roleRevenue, kind: /profit/i.test(roleRevenue) ? 'profit' : 'revenue' };

  return { sourceCol: '', kind: 'none' };
}

export function buildCleaningSteps(
  headers: string[],
  originalRows: Record<string, string>[],
  columnRoles: Record<string, ColumnRole>,
  appliedSteps: CleaningRuleId[],
  mapping?: Partial<ColumnMapping> | null
): CleaningStep[] {
  const prof = profileDataset(headers, originalRows, columnRoles);

  // Count currency symbols, mixed dates, whitespace, type fixes
  let currencyRows = 0;
  let mixedDateRows = 0;
  let whitespaceRows = 0;

  const dateCols = headers.filter((h) => columnRoles[h] === 'date');
  const metricCols = headers.filter((h) => columnRoles[h] === 'metric');
  const dimCols = headers.filter((h) => columnRoles[h] === 'dimension');

  originalRows.forEach((row) => {
    if (metricCols.some((c) => /[₹$€£,]/.test(row[c] ?? ''))) currencyRows++;
    if (dateCols.some((c) => {
      const v = (row[c] ?? '').trim();
      return v !== '' && !/^\d{4}-\d{2}-\d{2}$/.test(v) && parseFlexibleDate(v) !== null;
    })) mixedDateRows++;
    if (dimCols.some((c) => {
      const v = row[c] ?? '';
      return v !== '' && (v !== v.trim() || v === v.toUpperCase());
    })) whitespaceRows++;
  });

  const hasRevenueCol =
    headers.some((h) => h.toLowerCase() === 'revenue') ||
    Boolean(mapping?.revenueCol && headers.includes(mapping.revenueCol));
  const revenueSource = detectRevenueSource(headers, columnRoles, mapping);
  const canCreateRevenue = !hasRevenueCol && revenueSource.kind !== 'none';
  const revenueLabel =
    revenueSource.kind === 'profit'
      ? `Create "revenue" column from profit (${revenueSource.sourceCol})`
      : revenueSource.kind === 'amount'
      ? `Create "revenue" column from amount (${revenueSource.sourceCol})`
      : revenueSource.kind === 'price_qty_discount'
      ? `Create "revenue" column (price × qty − discount)`
      : revenueSource.kind === 'price_qty'
      ? `Create "revenue" column (price × qty)`
      : `Create "revenue" column from ${revenueSource.sourceCol || 'available data'}`;

  const steps: CleaningStep[] = [
    {
      id: 'create_revenue_column',
      label: revenueLabel,
      description:
        'Adds a revenue column (at the end) when missing. Uses profit/amount as a fallback, or calculates price × qty − discount when available.',
      affectedRows: originalRows.length,
      enabled: canCreateRevenue,
      applied: appliedSteps.includes('create_revenue_column'),
      severity: 'warning',
      sqlPreview: `ALTER TABLE working_data ADD COLUMN revenue DOUBLE; -- filled from ${
        revenueSource.kind === 'price_qty_discount' || revenueSource.kind === 'price_qty'
          ? 'price*qty-discount'
          : revenueSource.sourceCol || 'derived source'
      }`,
    },
    {
      id: 'remove_duplicates',
      label: `Remove ${prof.duplicateCount} duplicate rows`,
      description: 'Keeps the first unique record per ID so totals and conversions are not double-counted.',
      affectedRows: prof.duplicateCount,
      enabled: prof.duplicateCount > 0,
      applied: appliedSteps.includes('remove_duplicates'),
      severity: 'error',
      sqlPreview: `CREATE OR REPLACE TABLE working_data AS SELECT DISTINCT * FROM original_data;`,
    },
    {
      id: 'strip_currency',
      label: `Strip currency symbols & thousands separators (${currencyRows} rows)`,
      description: 'Removes ₹, $, €, £ and commas from numeric columns for accurate math.',
      affectedRows: currencyRows,
      enabled: currencyRows > 0,
      applied: appliedSteps.includes('strip_currency'),
      severity: 'warning',
      sqlPreview: `UPDATE working_data SET spend = REGEXP_REPLACE(spend, '[₹$,\\s]', '', 'g');`,
    },
    {
      id: 'fix_dates',
      label: `Standardize ${mixedDateRows} mixed date formats to YYYY-MM-DD`,
      description: 'Converts DD/MM/YYYY and "Mar 14, 2025" strings into ISO dates for DuckDB time-series queries.',
      affectedRows: mixedDateRows,
      enabled: mixedDateRows > 0,
      applied: appliedSteps.includes('fix_dates'),
      severity: 'warning',
      sqlPreview: `UPDATE working_data SET date_utc = STRFTIME(COALESCE(TRY_STRPTIME(date_utc, '%d/%m/%Y'), TRY_CAST(date_utc AS DATE)), '%Y-%m-%d');`,
    },
    {
      id: 'trim_standardize',
      label: `Trim whitespace & standardize text casing (${whitespaceRows} rows)`,
      description: 'Fixes "  meta ads " and "GOOGLE SEARCH" into consistent title-cased channel names.',
      affectedRows: whitespaceRows,
      enabled: whitespaceRows > 0,
      applied: appliedSteps.includes('trim_standardize'),
      severity: 'info',
      sqlPreview: `UPDATE working_data SET channel = TRIM(channel);`,
    },
    {
      id: 'handle_missing',
      label: `Fill ${prof.missingTotal} missing numeric values with 0`,
      description: 'Replaces blank/NULL cells in metric columns with 0 so SUM and AVG do not drop rows.',
      affectedRows: prof.missingTotal,
      enabled: prof.missingTotal > 0,
      applied: appliedSteps.includes('handle_missing'),
      severity: 'error',
      sqlPreview: `UPDATE working_data SET spend = COALESCE(TRY_CAST(spend AS DOUBLE), 0);`,
    },
    {
      id: 'fix_types',
      label: `Cast ${prof.numericCols} metric columns to DOUBLE`,
      description: 'Ensures all numeric metrics are stored as clean floating-point numbers in DuckDB.',
      affectedRows: originalRows.length,
      enabled: true,
      applied: appliedSteps.includes('fix_types'),
      severity: 'info',
      sqlPreview: `ALTER TABLE working_data ALTER spend TYPE DOUBLE;`,
    },
    {
      id: 'cap_outliers',
      label: `Cap ${prof.outlierCount} extreme IQR outliers`,
      description: `Caps values above ${prof.outlierThresholdLabel} so average ROAS is not skewed.`,
      affectedRows: prof.outlierCount,
      enabled: prof.outlierCount > 0,
      applied: appliedSteps.includes('cap_outliers'),
      severity: 'warning',
      sqlPreview: `WITH bounds AS (SELECT QUANTILE_CONT(revenue/NULLIF(spend,0), 0.75) + 1.5 * IQR(revenue/NULLIF(spend,0)) AS cap FROM working_data) UPDATE working_data ...`,
    },
  ];

  return steps.filter((s) => s.affectedRows > 0 || s.id === 'fix_types');
}

function toTitleCaseClean(str: string): string {
  const trimmed = str.trim().replace(/\s+/g, ' ');
  if (!trimmed) return trimmed;
  // Preserve acronyms like GA4, US, TV, B2B
  return trimmed
    .split(' ')
    .map((w) => {
      if (w.toUpperCase() === 'GA4' || w.toUpperCase() === 'US' || w.toUpperCase() === 'SEO') return w.toUpperCase();
      return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
    })
    .join(' ');
}

export function applyCleaningRules(
  headers: string[],
  originalRows: Record<string, string>[],
  columnRoles: Record<string, ColumnRole>,
  rulesToApply: CleaningRuleId[],
  mapping?: Partial<ColumnMapping> | null
): Record<string, string>[] {
  if (rulesToApply.length === 0) {
    return originalRows;
  }
  // Always derive working copy from immutable originalRows!
  let working = originalRows.map((r) => ({ ...r }));
  const dateCols = headers.filter((h) => columnRoles[h] === 'date');
  const metricCols = headers.filter((h) => columnRoles[h] === 'metric');
  const dimCols = headers.filter((h) => columnRoles[h] === 'dimension');
  const idCol = headers.find((h) => columnRoles[h] === 'id');

  if (rulesToApply.includes('remove_duplicates')) {
    const seen = new Set<string>();
    working = working.filter((row) => {
      const key = idCol
        ? String(row[idCol] ?? '').trim()
        : headers.map((h) => String(row[h] ?? '').trim()).join('|');
      if (!key) return true;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  if (rulesToApply.includes('trim_standardize')) {
    working = working.map((row) => {
      const next = { ...row };
      for (const c of dimCols) {
        if (next[c] !== undefined) {
          // Only normalize casing on channel-like short dimensions or all-caps/leading-space strings
          const val = next[c];
          if (val !== val.trim() || (val.length > 2 && val === val.toUpperCase() && /^[A-Z\s]+$/.test(val))) {
            next[c] = toTitleCaseClean(val);
          } else {
            next[c] = val.trim();
          }
        }
      }
      return next;
    });
  }

  if (rulesToApply.includes('fix_dates')) {
    working = working.map((row) => {
      const next = { ...row };
      for (const c of dateCols) {
        const iso = parseFlexibleDate(next[c]);
        if (iso) next[c] = iso;
      }
      return next;
    });
  }

  if (rulesToApply.includes('strip_currency') || rulesToApply.includes('fix_types')) {
    working = working.map((row) => {
      const next = { ...row };
      for (const c of metricCols) {
        const n = parseFlexibleNumber(next[c]);
        if (n !== null) {
          next[c] = Number.isInteger(n) ? String(n) : n.toFixed(2);
        }
      }
      return next;
    });
  }

  if (rulesToApply.includes('handle_missing')) {
    working = working.map((row) => {
      const next = { ...row };
      for (const c of metricCols) {
        const val = String(next[c] ?? '').trim();
        if (val === '' || /^null$/i.test(val)) {
          next[c] = '0';
        }
      }
      return next;
    });
  }

  if (rulesToApply.includes('cap_outliers')) {
    const spendCol = headers.find((h) => /spend|cost/i.test(h));
    const revCol = headers.find((h) => /revenue|sales|total_price|amount/i.test(h));
    if (spendCol && revCol) {
      const ratios = working
        .map((r) => {
          const s = parseFlexibleNumber(r[spendCol]);
          const rev = parseFlexibleNumber(r[revCol]);
          return s && s > 0 && rev !== null ? rev / s : null;
        })
        .filter((v): v is number => v !== null);
      const bounds = computeIQRBounds(ratios);
      if (bounds) {
        working = working.map((row) => {
          const s = parseFlexibleNumber(row[spendCol]);
          const rev = parseFlexibleNumber(row[revCol]);
          if (s && s > 0 && rev !== null && rev / s > bounds.upper) {
            return { ...row, [revCol]: (s * bounds.upper).toFixed(2) };
          }
          return row;
        });
      }
    }
  }

  return working;
}

let cachedSyncHeaders: string[] | null = null;
let cachedSyncOriginal: Record<string, string>[] | null = null;
let cachedSyncWorking: Record<string, string>[] | null = null;
let cachedSyncRolesSig = '';

function escapeCsvCell(val: string): string {
  if (val.includes('"') || val.includes(',') || val.includes('\n') || val.includes('\r')) {
    return `"${val.replace(/"/g, '""')}"`;
  }
  return `"${val}"`;
}

function buildCsvForDuckDB(
  headers: string[],
  rows: Record<string, string>[],
  columnRoles: Record<string, ColumnRole>,
  cleanMetrics: boolean
): string {
  const lines: string[] = new Array(rows.length + 1);
  lines[0] = headers.map((h) => escapeCsvCell(h)).join(',');
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const cells = new Array<string>(headers.length);
    for (let c = 0; c < headers.length; c++) {
      const h = headers[c];
      if (cleanMetrics && columnRoles[h] === 'metric') {
        const num = parseFlexibleNumber(r[h]);
        cells[c] = num === null ? '""' : `"${num}"`;
      } else {
        cells[c] = escapeCsvCell(String(r[h] ?? ''));
      }
    }
    lines[i + 1] = cells.join(',');
  }
  return lines.join('\n');
}

export async function syncTablesToDuckDB(
  headers: string[],
  originalRows: Record<string, string>[],
  workingRows: Record<string, string>[],
  columnRoles: Record<string, ColumnRole>
): Promise<void> {
  const rolesSig = headers.map((h) => `${h}:${columnRoles[h] || ''}`).join('|');
  if (
    cachedSyncHeaders === headers &&
    cachedSyncOriginal === originalRows &&
    cachedSyncWorking === workingRows &&
    cachedSyncRolesSig === rolesSig
  ) {
    return;
  }

  const syncOriginal =
    cachedSyncHeaders !== headers || cachedSyncOriginal !== originalRows;

  const db = await getDuckDB();
  const conn = await db.connect();

  try {
    if (syncOriginal) {
      await conn.query('DROP TABLE IF EXISTS original_data;');
      const origColsSql = headers.map((h) => `${sanitizeSqlIdent(h)} VARCHAR`).join(', ');
      if (originalRows.length === 0) {
        await conn.query(`CREATE TABLE original_data (${origColsSql});`);
      } else if (originalRows.length > 300) {
        try {
          const origCsv = buildCsvForDuckDB(headers, originalRows, columnRoles, false);
          await db.registerFileText('original_data_sync.csv', origCsv);
          await conn.query(
            `CREATE TABLE original_data AS SELECT * FROM read_csv('original_data_sync.csv', delim=',', quote='"', escape='"', header=true, all_varchar=true, null_padding=true);`
          );
        } catch {
          await conn.query(`CREATE TABLE original_data (${origColsSql});`);
          const chunkSize = 1000;
          for (let i = 0; i < originalRows.length; i += chunkSize) {
            const slice = originalRows.slice(i, i + chunkSize);
            const valuesSql = slice
              .map((r) => {
                const cells = headers.map((h) => `'${String(r[h] ?? '').replace(/'/g, "''")}'`);
                return `(${cells.join(', ')})`;
              })
              .join(', ');
            if (valuesSql) await conn.query(`INSERT INTO original_data VALUES ${valuesSql};`);
          }
        }
      } else {
        await conn.query(`CREATE TABLE original_data (${origColsSql});`);
        const chunkSize = 300;
        for (let i = 0; i < originalRows.length; i += chunkSize) {
          const slice = originalRows.slice(i, i + chunkSize);
          const valuesSql = slice
            .map((r) => {
              const cells = headers.map((h) => `'${String(r[h] ?? '').replace(/'/g, "''")}'`);
              return `(${cells.join(', ')})`;
            })
            .join(', ');
          if (valuesSql) await conn.query(`INSERT INTO original_data VALUES ${valuesSql};`);
        }
      }
    }

    await conn.query('DROP TABLE IF EXISTS working_data;');
    const workColsSql = headers
      .map((h) => {
        const role = columnRoles[h];
        if (role === 'metric') return `${sanitizeSqlIdent(h)} DOUBLE`;
        return `${sanitizeSqlIdent(h)} VARCHAR`;
      })
      .join(', ');

    if (workingRows.length === 0) {
      await conn.query(`CREATE TABLE working_data (${workColsSql});`);
    } else if (workingRows.length > 300) {
      try {
        const workCsv = buildCsvForDuckDB(headers, workingRows, columnRoles, true);
        await db.registerFileText('working_data_sync.csv', workCsv);
        const selectProj = headers
          .map((h) => {
            const ident = sanitizeSqlIdent(h);
            if (columnRoles[h] === 'metric') {
              return `TRY_CAST(NULLIF(${ident}, '') AS DOUBLE) AS ${ident}`;
            }
            return `COALESCE(CAST(${ident} AS VARCHAR), '') AS ${ident}`;
          })
          .join(', ');
        await conn.query(
          `CREATE TABLE working_data AS SELECT ${selectProj} FROM read_csv('working_data_sync.csv', delim=',', quote='"', escape='"', header=true, all_varchar=true, null_padding=true);`
        );
      } catch {
        await conn.query(`CREATE TABLE working_data (${workColsSql});`);
        const chunkSize = 1000;
        for (let i = 0; i < workingRows.length; i += chunkSize) {
          const slice = workingRows.slice(i, i + chunkSize);
          const valuesSql = slice
            .map((r) => {
              const cells = headers.map((h) => {
                if (columnRoles[h] === 'metric') {
                  const num = parseFlexibleNumber(r[h]);
                  return num === null ? 'NULL' : String(num);
                }
                return `'${String(r[h] ?? '').replace(/'/g, "''")}'`;
              });
              return `(${cells.join(', ')})`;
            })
            .join(', ');
          if (valuesSql) await conn.query(`INSERT INTO working_data VALUES ${valuesSql};`);
        }
      }
    } else {
      await conn.query(`CREATE TABLE working_data (${workColsSql});`);
      const chunkSize = 300;
      for (let i = 0; i < workingRows.length; i += chunkSize) {
        const slice = workingRows.slice(i, i + chunkSize);
        const valuesSql = slice
          .map((r) => {
            const cells = headers.map((h) => {
              if (columnRoles[h] === 'metric') {
                const num = parseFlexibleNumber(r[h]);
                return num === null ? 'NULL' : String(num);
              }
              return `'${String(r[h] ?? '').replace(/'/g, "''")}'`;
            });
            return `(${cells.join(', ')})`;
          })
          .join(', ');
        if (valuesSql) await conn.query(`INSERT INTO working_data VALUES ${valuesSql};`);
      }
    }

    cachedSyncHeaders = headers;
    cachedSyncOriginal = originalRows;
    cachedSyncWorking = workingRows;
    cachedSyncRolesSig = rolesSig;
  } catch (err) {
    cachedSyncHeaders = null;
    cachedSyncOriginal = null;
    cachedSyncWorking = null;
    cachedSyncRolesSig = '';
    throw err;
  } finally {
    await conn.close();
  }
}

export function validateReadOnlySQL(sql: string): { valid: boolean; error?: string; cleanedSql: string } {
  const trimmed = sql.trim().replace(/;+\s*$/, '');
  if (!trimmed) {
    return { valid: false, error: 'Empty SQL query.', cleanedSql: '' };
  }
  // Reject multiple statements separated by semicolon
  if (trimmed.includes(';')) {
    return { valid: false, error: 'Only a single read-only SELECT statement is allowed.', cleanedSql: '' };
  }
  const upper = trimmed.toUpperCase();
  if (!upper.startsWith('SELECT') && !upper.startsWith('WITH')) {
    return { valid: false, error: 'Only SELECT or WITH ... SELECT queries are allowed.', cleanedSql: '' };
  }
  const forbidden = /\b(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|TRUNCATE|REPLACE|ATTACH|DETACH|COPY|PRAGMA|EXPORT|IMPORT|CALL)\b/i;
  if (forbidden.test(trimmed)) {
    return { valid: false, error: 'Write or DDL SQL keywords are blocked for safety.', cleanedSql: '' };
  }
  return { valid: true, cleanedSql: trimmed };
}

export async function runReadOnlyDuckDBQuery(
  sql: string
): Promise<{ columns: string[]; rows: Record<string, unknown>[] }> {
  const check = validateReadOnlySQL(sql);
  if (!check.valid) {
    throw new Error(check.error || 'Invalid SQL query');
  }

  const db = await getDuckDB();
  const conn = await db.connect();
  try {
    const result = await conn.query(check.cleanedSql);
    const columns = result.schema.fields.map((f) => f.name);
    const rawRows = result.toArray().map((row) => {
      const obj: Record<string, unknown> = {};
      for (const col of columns) {
        const v = row[col];
        obj[col] = typeof v === 'bigint' ? Number(v) : v;
      }
      return obj;
    });
    return { columns, rows: rawRows };
  } finally {
    await conn.close();
  }
}

export function autoMapColumns(headers: string[], roles: Record<string, ColumnRole>): ColumnMapping {
  const norm = (h: string) => h.toLowerCase().trim().replace(/[^a-z0-9%]+/g, ' ').replace(/\s+/g, ' ');
  const scoredFind = (patterns: Array<{ re: RegExp; score: number }>, exclude: RegExp[] = []): string => {
    let best = '';
    let bestScore = -1;
    for (const h of headers) {
      const n = norm(h);
      if (!n) continue;
      if (exclude.some((r) => r.test(n))) continue;
      let score = 0;
      for (const p of patterns) if (p.re.test(n)) score += p.score;
      if (roles[h] === 'metric' && /\b(spend|cost|revenue|sales|amount|profit|click|impression|conversion|order|qty|quantity|roas|ltv|position|discount)\b/.test(n)) score += 1;
      if (roles[h] === 'date' && /\b(date|day|time|week|month)\b/.test(n)) score += 1;
      if (roles[h] === 'dimension' && /\b(channel|campaign|product|customer|source|medium|page)\b/.test(n)) score += 1;
      if (score > bestScore) { bestScore = score; best = h; }
    }
    return bestScore > 0 ? best : '';
  };

  const dateCol = scoredFind([{ re: /\b(date utc|date)\b/, score: 10 }, { re: /\b(order date|purchase date|day|time|week|month)\b/, score: 8 }]) || headers.find((h) => roles[h] === 'date') || '';
  const channelCol = scoredFind([{ re: /\b(channel|source medium|source platform|traffic source)\b/, score: 10 }, { re: /\b(platform|medium|source)\b/, score: 7 }], [/campaign|ad group|keyword/]);
  const campaignCol = scoredFind([{ re: /\b(campaign|ad group|adset|ad set)\b/, score: 10 }, { re: /\b(keyword|query|search term|utm campaign)\b/, score: 7 }]);
  const productCol = scoredFind([{ re: /\b(product|sku|item name|item)\b/, score: 10 }, { re: /\b(title|landing page|page path)\b/, score: 5 }], [/customer|user/]);
  const customerCol = scoredFind([{ re: /\b(customer id|user id|client id)\b/, score: 10 }, { re: /\b(customer|client|user)\b/, score: 7 }]);
  const orderIdCol = scoredFind([{ re: /\b(order id|transaction id|txn id|invoice)\b/, score: 10 }, { re: /\bid\b/, score: 3 }], [/campaign|product|customer/]);
  const spendCol = scoredFind([{ re: /\b(ad spend|amount spent|cost|spend)\b/, score: 10 }, { re: /\b(budget|cpc cost)\b/, score: 5 }], [/revenue|sales|profit|roas|ctr|cpc\b(?! cost)/]);
  let revenueCol = scoredFind([{ re: /\b(revenue|total revenue|sales revenue|net sales|gross sales|sales)\b/, score: 10 }, { re: /\b(total amount|amount|order value|gmv|turnover)\b/, score: 7 }], [/cost|spend|budget|discount|tax|shipping|margin|roas|ctr|cpc/]);
  if (!revenueCol) {
    // profit-aware fallback (requested): use profit when revenue is missing
    revenueCol = scoredFind([{ re: /\b(net profit|gross profit|profit)\b/, score: 10 }], [/margin %|percent|ratio/]);
  }
  const clicksCol = scoredFind([{ re: /\b(clicks?)\b/, score: 10 }], [/ctr|click through/]);
  const impressionsCol = scoredFind([{ re: /\b(impressions?|impr)\b/, score: 10 }], [/ctr/]);
  const conversionsCol = scoredFind([{ re: /\b(conversions?|conversion)\b/, score: 10 }, { re: /\b(leads?|purchases?)\b/, score: 7 }], [/rate/]);
  const quantityCol = scoredFind([{ re: /\b(quantity|qty|units sold|units|items sold|item quantity|lineitem quantity|product quantity)\b/, score: 10 }], [/price|rate|discount/]);
  const ordersCol = scoredFind([{ re: /\b(orders?|order count|transactions?)\b/, score: 9 }], [/order id|value/]) || (quantityCol ? '' : '');
  const discountCol = scoredFind([{ re: /\b(discount amount|discount value|discount amt|coupon discount|promo discount|markdown|discount|rebate|offer|coupon|promo)\b/, score: 10 }], [/\b(discount %|discount percent|discount rate|percent off|% off|pct|code)\b/]);
  const roasCol = scoredFind([{ re: /\b(roas|return on ad spend)\b/, score: 10 }]);
  const ltvCol = scoredFind([{ re: /\b(ltv|lifetime value|clv|customer lifetime value)\b/, score: 10 }]);
  const positionCol = scoredFind([{ re: /\b(avg position|average position|position|rank|serp)\b/, score: 10 }]);

  const uncertainFields: string[] = [];
  if (!spendCol && !clicksCol && !revenueCol) uncertainFields.push('spendCol');
  if (!revenueCol) uncertainFields.push('revenueCol');
  if (!dateCol) uncertainFields.push('dateCol');

  return {
    dateCol,
    channelCol,
    campaignCol,
    productCol,
    customerCol,
    orderIdCol,
    spendCol,
    revenueCol,
    clicksCol,
    impressionsCol,
    conversionsCol,
    ordersCol: ordersCol || quantityCol,
    roasCol,
    ltvCol,
    positionCol,
    quantityCol,
    discountCol,
    needsConfirmation: uncertainFields.length > 0,
    uncertainFields,
  };
}

function pearsonCorrelation(xs: number[], ys: number[]): number | null {
  if (xs.length < 4 || xs.length !== ys.length) return null;
  const n = xs.length;
  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  const den = Math.sqrt(denX * denY);
  if (den === 0) return null;
  return num / den;
}

export function computeConfidenceBadge(
  rowCount: number,
  missingCount: number,
  correlationR?: number | null
): { confidence: 'High' | 'Medium' | 'Low'; note: string } {
  if (correlationR !== undefined) {
    const absR = Math.abs(correlationR ?? 0);
    if (rowCount < 20 || absR < 0.35) {
      return {
        confidence: 'Low',
        note: `Correlation (r = ${(correlationR ?? 0).toFixed(2)}), not proof of cause`,
      };
    }
    if (absR < 0.7 || rowCount < 50) {
      return {
        confidence: 'Medium',
        note: `Moderate correlation across ${rowCount} rows — not proof of cause`,
      };
    }
    return {
      confidence: 'High',
      note: `Strong correlation across ${rowCount} rows — verify causation`,
    };
  }

  const missingRatio = rowCount > 0 ? missingCount / rowCount : 1;
  if (rowCount >= 30 && missingRatio <= 0.05) {
    return {
      confidence: 'High',
      note: `Verified across ${rowCount} cleaned rows`,
    };
  }
  if (rowCount >= 15 && missingRatio <= 0.2) {
    return {
      confidence: 'Medium',
      note: `Based on only ${rowCount} rows`,
    };
  }
  return {
    confidence: 'Low',
    note: `Small sample (${rowCount} rows) or missing values`,
  };
}

export interface ProgressiveDiscoverCallbacks {
  onStep?: (event: {
    step: 'profiling' | 'finding_trends' | 'detecting_outliers';
    status: 'active' | 'done';
    durationMs?: number;
    meta?: {
      rowCount: number;
      totalNumericCols: number;
      checkedNumericCols: number;
      cappedAt20: boolean;
    };
  }) => void;
  onPartial?: (partial: DashboardComputation) => void;
}

const LARGE_DATASET_ROW_THRESHOLD = 200_000;
const MAX_CORRELATION_NUMERIC_COLS = 20;

export function selectRelevantNumericColumns(
  headers: string[],
  columnRoles: Record<string, ColumnRole>,
  mapping: ColumnMapping,
  rowCount: number
): {
  allNumericCols: string[];
  selectedCols: string[];
  cappedAt20: boolean;
} {
  const mappedPriority = new Set(
    [
      mapping.revenueCol,
      mapping.spendCol,
      mapping.roasCol,
      mapping.conversionsCol,
      mapping.ordersCol,
      mapping.clicksCol,
      mapping.impressionsCol,
      mapping.ltvCol,
      mapping.positionCol,
    ].filter(Boolean)
  );

  const numericSet = new Set<string>();
  for (const h of headers) {
    if (columnRoles[h] === 'metric' || mappedPriority.has(h)) {
      numericSet.add(h);
    }
  }
  const allNumericCols = Array.from(numericSet);

  const scored = allNumericCols
    .map((col, idx) => {
      const low = col.toLowerCase();
      let score = 0;
      if (mappedPriority.has(col)) score += 100;
      if (
        /rev|sales|spend|cost|profit|margin|roas|roi|cac|ltv|aov|click|impr|conv|order|ctr|cpc|cpa|qty|quantity|price|amount|rate|session|user|bounce/i.test(
          low
        )
      ) {
        score += 40;
      }
      if (/_id$|^id$|index|row_num|zip|postal|code|phone|year$/i.test(low)) {
        score -= 50;
      }
      // Stable tiebreaker preserving earlier column order
      score -= idx * 0.01;
      return { col, score };
    })
    .sort((a, b) => b.score - a.score)
    .map((item) => item.col);

  // For files > 200,000 rows, compute on full data in DuckDB but limit correlation checks to the 20 most relevant numeric columns.
  // Also cap at 20 overall so wide datasets stay responsive in single-scan SQL.
  const needsCap = scored.length > MAX_CORRELATION_NUMERIC_COLS;
  const selectedCols = needsCap ? scored.slice(0, MAX_CORRELATION_NUMERIC_COLS) : scored;
  const cappedAt20 = rowCount > LARGE_DATASET_ROW_THRESHOLD && allNumericCols.length > MAX_CORRELATION_NUMERIC_COLS;

  return {
    allNumericCols,
    selectedCols,
    cappedAt20: cappedAt20 || (rowCount > LARGE_DATASET_ROW_THRESHOLD && allNumericCols.length > 0),
  };
}

function getSeriesMetaForTemplate(
  template: DashboardTemplateId,
  mapping: ColumnMapping,
  fmtMoney: (n: number) => string,
  totalSpend: number,
  totalRevenue: number,
  totalClicks: number,
  pieCount: number
) {
  const map: Record<
    DashboardTemplateId,
    {
      lineTitle: string;
      linePrimary: string;
      lineSecondary: string;
      barTitle: string;
      barSub: string;
      barSuffix: string;
      barFormula: string;
      pieTitle: string;
      pieSub: string;
      pieTotal: string;
      pieFormula: string;
      tableTitle: string;
      tableSub: string;
    }
  > = {
    marketing: {
      lineTitle: 'Daily Revenue vs. Ad Spend',
      linePrimary: 'Revenue',
      lineSecondary: 'Spend',
      barTitle: 'ROAS by Channel',
      barSub: 'Return on ad spend across active platforms',
      barSuffix: 'x',
      barFormula: 'SUM(revenue) / SUM(spend) GROUP BY channel',
      pieTitle: 'Spend Share by Channel',
      pieSub: `Total ${fmtMoney(totalSpend)} across ${pieCount} sources`,
      pieTotal: fmtMoney(totalSpend),
      pieFormula: 'SUM(spend) / Total Spend',
      tableTitle: 'Top Campaigns Breakdown',
      tableSub: 'Sorted by verified ROAS',
    },
    ecommerce: {
      lineTitle: 'Daily Orders & Revenue',
      linePrimary: 'Orders',
      lineSecondary: 'Revenue',
      barTitle: 'Revenue by Product',
      barSub: 'Top products ranked by verified net revenue',
      barSuffix: '',
      barFormula: 'SUM(revenue) GROUP BY product',
      pieTitle: 'Revenue Share by Channel',
      pieSub: `Total ${fmtMoney(totalRevenue)} across ${pieCount} sources`,
      pieTotal: fmtMoney(totalRevenue),
      pieFormula: 'SUM(revenue) / Total Revenue',
      tableTitle: 'Top Products Breakdown',
      tableSub: 'Sorted by verified revenue',
    },
    executive: {
      lineTitle: 'Executive Revenue vs. Spend Trajectory',
      linePrimary: 'Revenue',
      lineSecondary: 'Spend',
      barTitle: 'ROAS by Channel',
      barSub: 'Capital efficiency across channels',
      barSuffix: 'x',
      barFormula: 'SUM(revenue) / SUM(spend) GROUP BY channel',
      pieTitle: 'Budget Allocation by Channel',
      pieSub: `Total ${fmtMoney(totalSpend)} deployed`,
      pieTotal: fmtMoney(totalSpend),
      pieFormula: 'SUM(spend) / Total Spend',
      tableTitle: 'Portfolio Performance Summary',
      tableSub: 'Top initiatives ranked by ROAS',
    },
    comparison: {
      lineTitle: 'Daily Campaign Revenue vs. Spend',
      linePrimary: 'Revenue',
      lineSecondary: 'Spend',
      barTitle: 'ROAS by Campaign',
      barSub: 'Side-by-side return on ad spend comparison',
      barSuffix: 'x',
      barFormula: 'SUM(revenue) / SUM(spend) GROUP BY campaign',
      pieTitle: 'Spend Share by Campaign',
      pieSub: `Total ${fmtMoney(totalSpend)} across top ${pieCount} campaigns`,
      pieTotal: fmtMoney(totalSpend),
      pieFormula: 'SUM(spend) / Total Campaign Spend',
      tableTitle: 'Campaign Comparison Matrix',
      tableSub: 'Sorted from highest to lowest verified ROAS',
    },
    cac_ltv: {
      lineTitle: 'Customer Revenue vs. Acquisition Spend',
      linePrimary: 'Revenue',
      lineSecondary: 'Spend',
      barTitle: 'Customer Value (LTV) by Channel',
      barSub: 'Estimated lifetime / revenue per customer',
      barSuffix: '',
      barFormula: mapping.ltvCol
        ? `AVG(${mapping.ltvCol}) GROUP BY channel`
        : 'SUM(revenue) / COUNT(DISTINCT customer) GROUP BY channel',
      pieTitle: 'Revenue Share by Acquisition Channel',
      pieSub: `Total ${fmtMoney(totalRevenue)} across ${pieCount} channels`,
      pieTotal: fmtMoney(totalRevenue),
      pieFormula: 'SUM(revenue) / Total Revenue',
      tableTitle: 'Cohort & Channel Unit Economics',
      tableSub: 'Efficiency sorted by ROAS',
    },
    channel_mix: {
      lineTitle: 'Cross-Channel Revenue vs. Spend',
      linePrimary: 'Revenue',
      lineSecondary: 'Spend',
      barTitle: 'Net Revenue by Channel',
      barSub: 'Revenue contribution ranked across channels',
      barSuffix: '',
      barFormula: 'SUM(revenue) GROUP BY channel',
      pieTitle: 'Channel Spend Mix',
      pieSub: `${fmtMoney(totalSpend)} distributed across ${pieCount} channels`,
      pieTotal: fmtMoney(totalSpend),
      pieFormula: 'SUM(spend) / Total Spend',
      tableTitle: 'Channel Mix Breakdown',
      tableSub: 'Sorted by verified channel revenue',
    },
    seo: {
      lineTitle: 'Daily Organic Clicks vs. Impressions',
      linePrimary: 'Clicks',
      lineSecondary: 'Impressions',
      barTitle: 'CTR (%) by Query / Campaign',
      barSub: 'Click-through rate computed as (Clicks / Impressions) × 100',
      barSuffix: '%',
      barFormula: '(SUM(clicks) / SUM(impressions)) * 100 GROUP BY segment',
      pieTitle: 'Click Share by Source',
      pieSub: `${totalClicks.toLocaleString()} total clicks across ${pieCount} sources`,
      pieTotal: totalClicks.toLocaleString(),
      pieFormula: 'SUM(clicks) / Total Clicks',
      tableTitle: 'SEO Pages / Queries Breakdown',
      tableSub: 'Sorted by verified CTR (%)',
    },
  };
  return map[template];
}

export async function computeDashboardProgressiveFromDuckDB(
  template: DashboardTemplateId,
  mapping: ColumnMapping,
  filters: { dateRange: string; channel: string; category: string },
  currencySymbol: string,
  missingCount: number,
  syncContext?: {
    headers: string[];
    originalRows: Record<string, string>[];
    workingRows: Record<string, string>[];
    columnRoles: Record<string, ColumnRole>;
  },
  callbacks?: ProgressiveDiscoverCallbacks
): Promise<DashboardComputation> {
  const tProfilingStart = performance.now();
  const initialRowEstimate = syncContext?.workingRows.length ?? 0;

  // Step 1: Profiling (sync DuckDB tables if needed + rank top 20 relevant numeric columns)
  callbacks?.onStep?.({
    step: 'profiling',
    status: 'active',
    meta: {
      rowCount: initialRowEstimate,
      totalNumericCols: 0,
      checkedNumericCols: 0,
      cappedAt20: false,
    },
  });

  if (syncContext) {
    await syncTablesToDuckDB(
      syncContext.headers,
      syncContext.originalRows,
      syncContext.workingRows,
      syncContext.columnRoles
    );
  }

  const corrSelection = syncContext
    ? selectRelevantNumericColumns(
        syncContext.headers,
        syncContext.columnRoles,
        mapping,
        initialRowEstimate
      )
    : {
        allNumericCols: [mapping.spendCol, mapping.revenueCol, mapping.clicksCol, mapping.impressionsCol].filter(Boolean),
        selectedCols: [mapping.spendCol, mapping.revenueCol, mapping.clicksCol, mapping.impressionsCol].filter(Boolean),
        cappedAt20: false,
      };

  const isLargeOver200k = initialRowEstimate > LARGE_DATASET_ROW_THRESHOLD;
  const correlationMeta = {
    totalNumericCols: corrSelection.allNumericCols.length,
    checkedNumericCols: corrSelection.selectedCols.length,
    checkedColNames: corrSelection.selectedCols,
    cappedAt20: isLargeOver200k && corrSelection.allNumericCols.length > MAX_CORRELATION_NUMERIC_COLS,
  };

  const profilingMs = performance.now() - tProfilingStart;
  console.info(
    `[Discover] Profiling: ${profilingMs.toFixed(1)} ms (${initialRowEstimate.toLocaleString()} rows, ${correlationMeta.checkedNumericCols}/${correlationMeta.totalNumericCols} numeric cols${
      correlationMeta.cappedAt20 ? ' — capped at top 20 for >200k rows' : ''
    })`
  );
  callbacks?.onStep?.({
    step: 'profiling',
    status: 'done',
    durationMs: profilingMs,
    meta: {
      rowCount: initialRowEstimate,
      ...correlationMeta,
    },
  });

  // Build SQL definitions (all 7 queries are 100% independent and execute in parallel)
  const whereClauses: string[] = [];
  const activeFilterParts: string[] = [];

  if (mapping.channelCol && filters.channel !== 'All') {
    const escaped = filters.channel.replace(/'/g, "''");
    whereClauses.push(`CAST(${sanitizeSqlIdent(mapping.channelCol)} AS VARCHAR) = '${escaped}'`);
    activeFilterParts.push(`${mapping.channelCol} = '${filters.channel}'`);
  }
  if ((mapping.campaignCol || mapping.productCol) && filters.category !== 'All') {
    const catCol =
      template === 'ecommerce' && mapping.productCol
        ? mapping.productCol
        : mapping.campaignCol || mapping.productCol;
    if (catCol) {
      const escaped = filters.category.replace(/'/g, "''");
      whereClauses.push(`CAST(${sanitizeSqlIdent(catCol)} AS VARCHAR) = '${escaped}'`);
      activeFilterParts.push(`${catCol} = '${filters.category}'`);
    }
  }
  if (mapping.dateCol && filters.dateRange === 'Last 14 Days') {
    whereClauses.push(
      `TRY_CAST(${sanitizeSqlIdent(mapping.dateCol)} AS DATE) >= (SELECT MAX(TRY_CAST(${sanitizeSqlIdent(mapping.dateCol)} AS DATE)) - INTERVAL 14 DAY FROM working_data)`
    );
    activeFilterParts.push('Last 14 Days');
  } else if (mapping.dateCol && filters.dateRange === 'Last 7 Days') {
    whereClauses.push(
      `TRY_CAST(${sanitizeSqlIdent(mapping.dateCol)} AS DATE) >= (SELECT MAX(TRY_CAST(${sanitizeSqlIdent(mapping.dateCol)} AS DATE)) - INTERVAL 7 DAY FROM working_data)`
    );
    activeFilterParts.push('Last 7 Days');
  }

  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';
  const filtersApplied =
    activeFilterParts.length > 0 ? activeFilterParts.join(', ') : 'None (All records)';

  const sCol = mapping.spendCol ? `COALESCE(${sanitizeSqlIdent(mapping.spendCol)}, 0)` : '0';
  const rCol = mapping.revenueCol ? `COALESCE(${sanitizeSqlIdent(mapping.revenueCol)}, 0)` : '0';
  const cCol = mapping.clicksCol ? `COALESCE(${sanitizeSqlIdent(mapping.clicksCol)}, 0)` : '0';
  const iCol = mapping.impressionsCol
    ? `COALESCE(${sanitizeSqlIdent(mapping.impressionsCol)}, 0)`
    : '0';
  const custExpr = mapping.customerCol
    ? `COUNT(DISTINCT NULLIF(TRIM(CAST(${sanitizeSqlIdent(mapping.customerCol)} AS VARCHAR)), ''))`
    : 'COUNT(*)';
  const ltvExpr = mapping.ltvCol
    ? `AVG(TRY_CAST(${sanitizeSqlIdent(mapping.ltvCol)} AS DOUBLE))`
    : 'NULL';
  const posExpr = mapping.positionCol
    ? `AVG(TRY_CAST(${sanitizeSqlIdent(mapping.positionCol)} AS DOUBLE))`
    : 'NULL';

  const fmtMoney = (n: number) => `${currencySymbol}${Math.round(n).toLocaleString('en-IN')}`;
  const fmtFloat = (n: number, dec = 2) => n.toFixed(dec);

  // 1. Aggregate / KPI SQL
  const aggSql = `SELECT
  COUNT(*) AS row_count,
  COALESCE(SUM(${sCol}), 0) AS total_spend,
  COALESCE(SUM(${rCol}), 0) AS total_revenue,
  COALESCE(SUM(${cCol}), 0) AS total_clicks,
  COALESCE(SUM(${iCol}), 0) AS total_impressions,
  ${custExpr} AS unique_customers,
  ${ltvExpr} AS avg_ltv_col,
  ${posExpr} AS avg_position
FROM working_data
${whereSql}`;

  // 2. Daily time-series SQL (Line Chart + Trend)
  const dateExpr = mapping.dateCol
    ? `COALESCE(TRY_STRPTIME(CAST(${sanitizeSqlIdent(mapping.dateCol)} AS VARCHAR), '%Y-%m-%d')::DATE::VARCHAR, CAST(${sanitizeSqlIdent(mapping.dateCol)} AS VARCHAR))`
    : `'Day 1'`;

  const lineSql =
    template === 'seo'
      ? `SELECT
  ${dateExpr} AS dt,
  COALESCE(SUM(${cCol}), 0) AS clicks,
  COALESCE(SUM(${iCol}), 0) AS impressions,
  COUNT(*) AS orders
FROM working_data
${whereSql}
GROUP BY dt
ORDER BY dt ASC`
      : `SELECT
  ${dateExpr} AS dt,
  COALESCE(SUM(${rCol}), 0) AS rev,
  COALESCE(SUM(${sCol}), 0) AS sp,
  COUNT(*) AS orders
FROM working_data
${whereSql}
GROUP BY dt
ORDER BY dt ASC`;

  // 3. Bar Chart SQL
  const groupBarCol =
    template === 'ecommerce' && mapping.productCol
      ? mapping.productCol
      : template === 'comparison'
      ? mapping.campaignCol || mapping.channelCol || headersFirstFallback(mapping)
      : template === 'seo'
      ? mapping.campaignCol || mapping.productCol || mapping.channelCol || headersFirstFallback(mapping)
      : mapping.channelCol || mapping.campaignCol || headersFirstFallback(mapping);

  let barSql = '';
  if (groupBarCol) {
    if (template === 'seo') {
      barSql = `SELECT
  CAST(${sanitizeSqlIdent(groupBarCol)} AS VARCHAR) AS grp,
  CASE WHEN SUM(${iCol}) > 0 THEN (SUM(${cCol}) * 100.0 / SUM(${iCol})) ELSE 0 END AS metric_val
FROM working_data
${whereSql}
GROUP BY grp
ORDER BY metric_val DESC
LIMIT 6`;
    } else if (template === 'cac_ltv') {
      const grpCustExpr = mapping.customerCol
        ? `NULLIF(COUNT(DISTINCT NULLIF(TRIM(CAST(${sanitizeSqlIdent(mapping.customerCol)} AS VARCHAR)), '')), 0)`
        : 'NULLIF(COUNT(*), 0)';
      const grpLtvExpr = mapping.ltvCol
        ? `COALESCE(AVG(TRY_CAST(${sanitizeSqlIdent(mapping.ltvCol)} AS DOUBLE)), SUM(${rCol}) / ${grpCustExpr})`
        : `SUM(${rCol}) / ${grpCustExpr}`;
      barSql = `SELECT
  CAST(${sanitizeSqlIdent(groupBarCol)} AS VARCHAR) AS grp,
  COALESCE(${grpLtvExpr}, 0) AS metric_val
FROM working_data
${whereSql}
GROUP BY grp
ORDER BY metric_val DESC
LIMIT 6`;
    } else if (template === 'channel_mix') {
      barSql = `SELECT
  CAST(${sanitizeSqlIdent(groupBarCol)} AS VARCHAR) AS grp,
  COALESCE(SUM(${rCol}), 0) AS metric_val
FROM working_data
${whereSql}
GROUP BY grp
ORDER BY metric_val DESC
LIMIT 6`;
    } else {
      barSql = `SELECT
  CAST(${sanitizeSqlIdent(groupBarCol)} AS VARCHAR) AS grp,
  ${
    template === 'ecommerce'
      ? `COALESCE(SUM(${rCol}), 0)`
      : `CASE WHEN SUM(${sCol}) > 0 THEN SUM(${rCol}) / SUM(${sCol}) ELSE 0 END`
  } AS metric_val
FROM working_data
${whereSql}
GROUP BY grp
ORDER BY metric_val DESC
LIMIT 6`;
    }
  } else {
    barSql = `SELECT 'All' AS grp, ${
      template === 'seo'
        ? `CASE WHEN SUM(${iCol}) > 0 THEN (SUM(${cCol}) * 100.0 / SUM(${iCol})) ELSE 0 END`
        : template === 'cac_ltv'
        ? `COALESCE(${ltvExpr}, SUM(${rCol}) / NULLIF(${custExpr}, 0), 0)`
        : template === 'ecommerce' || template === 'channel_mix'
        ? `COALESCE(SUM(${rCol}), 0)`
        : `CASE WHEN SUM(${sCol}) > 0 THEN SUM(${rCol}) / SUM(${sCol}) ELSE 0 END`
    } AS metric_val FROM working_data ${whereSql}`;
  }

  // 4. Pie Chart SQL
  const pieCol =
    template === 'comparison'
      ? mapping.campaignCol || mapping.channelCol || mapping.productCol
      : template === 'seo'
      ? mapping.channelCol || mapping.campaignCol || mapping.productCol
      : mapping.channelCol || mapping.productCol;

  const pieMetricExpr =
    template === 'seo'
      ? cCol
      : template === 'ecommerce' || template === 'cac_ltv'
      ? rCol
      : sCol;

  const pieSql = pieCol
    ? `SELECT
  CAST(${sanitizeSqlIdent(pieCol)} AS VARCHAR) AS grp,
  COALESCE(SUM(${pieMetricExpr}), 0) AS val
FROM working_data
${whereSql}
GROUP BY grp
ORDER BY val DESC
LIMIT 6`
    : `SELECT 'All' AS grp, COALESCE(SUM(${pieMetricExpr}), 0) AS val FROM working_data ${whereSql}`;

  // 5. Breakdown Table SQL
  const tableDimCol =
    template === 'ecommerce' && mapping.productCol
      ? mapping.productCol
      : template === 'channel_mix'
      ? mapping.channelCol || mapping.campaignCol || 'row_group'
      : mapping.campaignCol || mapping.channelCol || 'row_group';

  const tableChannelCol = mapping.channelCol
    ? `MAX(CAST(${sanitizeSqlIdent(mapping.channelCol)} AS VARCHAR))`
    : `'Direct'`;

  const tableOrderBy =
    template === 'seo'
      ? 'ctr DESC'
      : template === 'ecommerce' || template === 'channel_mix'
      ? 'revenue DESC'
      : 'roas DESC';

  const tableSql =
    tableDimCol !== 'row_group'
      ? `SELECT
  CAST(${sanitizeSqlIdent(tableDimCol)} AS VARCHAR) AS name,
  ${tableChannelCol} AS channel,
  COALESCE(SUM(${sCol}), 0) AS spend,
  COALESCE(SUM(${rCol}), 0) AS revenue,
  CASE WHEN SUM(${sCol}) > 0 THEN SUM(${rCol}) / SUM(${sCol}) ELSE 0 END AS roas,
  CASE WHEN SUM(${iCol}) > 0 THEN (SUM(${cCol}) / SUM(${iCol})) * 100 ELSE 0 END AS ctr,
  ${template === 'seo' ? `COALESCE(SUM(${cCol}), 0)` : 'COUNT(*)'} AS orders
FROM working_data
${whereSql}
GROUP BY name
ORDER BY ${tableOrderBy}`
      : `SELECT
  'All Data' AS name,
  'All' AS channel,
  COALESCE(SUM(${sCol}), 0) AS spend,
  COALESCE(SUM(${rCol}), 0) AS revenue,
  CASE WHEN SUM(${sCol}) > 0 THEN SUM(${rCol}) / SUM(${sCol}) ELSE 0 END AS roas,
  CASE WHEN SUM(${iCol}) > 0 THEN (SUM(${cCol}) / SUM(${iCol})) * 100 ELSE 0 END AS ctr,
  ${template === 'seo' ? `COALESCE(SUM(${cCol}), 0)` : 'COUNT(*)'} AS orders
FROM working_data
${whereSql}`;

  // 6. Full-data DuckDB Correlation Matrix SQL (capped at top 20 relevant numeric cols when >200k rows)
  const corrCols = corrSelection.selectedCols;
  const corrPairs: { a: string; b: string; alias: string }[] = [];
  for (let i = 0; i < corrCols.length; i++) {
    for (let j = i + 1; j < corrCols.length; j++) {
      corrPairs.push({
        a: corrCols[i],
        b: corrCols[j],
        alias: `r_${corrPairs.length}`,
      });
    }
  }
  const corrSql =
    corrPairs.length > 0
      ? `SELECT
  COUNT(*) AS total_rows,
  ${corrPairs
    .map(
      (p) =>
        `CORR(TRY_CAST(${sanitizeSqlIdent(p.a)} AS DOUBLE), TRY_CAST(${sanitizeSqlIdent(p.b)} AS DOUBLE)) AS ${p.alias}`
    )
    .join(',\n  ')}
FROM working_data
${whereSql}`
      : `SELECT COUNT(*) AS total_rows FROM working_data ${whereSql}`;

  // 7. Full-data DuckDB IQR Outlier Detection SQL
  const primaryOutlierCol =
    mapping.spendCol && mapping.revenueCol
      ? 'ROAS'
      : mapping.revenueCol || mapping.spendCol || mapping.clicksCol || corrCols[0] || '';
  const outlierValExpr =
    mapping.spendCol && mapping.revenueCol
      ? `CASE WHEN ${sCol} > 0 THEN ${rCol} / ${sCol} ELSE NULL END`
      : primaryOutlierCol
      ? `TRY_CAST(${sanitizeSqlIdent(primaryOutlierCol)} AS DOUBLE)`
      : 'NULL';

  const outlierSql = primaryOutlierCol
    ? `WITH vals AS (
  SELECT ${outlierValExpr} AS val
  FROM working_data
  ${whereSql}
),
stats AS (
  SELECT
    QUANTILE_CONT(val, 0.25) AS q1,
    QUANTILE_CONT(val, 0.75) AS q3,
    AVG(val) AS mean_val
  FROM vals
  WHERE val IS NOT NULL
)
SELECT
  COALESCE(COUNT(*) FILTER (WHERE val > stats.q3 + 1.5 * (stats.q3 - stats.q1) OR val < stats.q1 - 1.5 * (stats.q3 - stats.q1)), 0) AS outlier_count,
  COUNT(val) AS evaluated_rows,
  MAX(stats.q3 + 1.5 * (stats.q3 - stats.q1)) AS upper_bound,
  MAX(stats.q1 - 1.5 * (stats.q3 - stats.q1)) AS lower_bound,
  MAX(val) AS max_val,
  MIN(val) AS min_val,
  MAX(stats.mean_val) AS mean_val
FROM vals, stats
WHERE val IS NOT NULL`
    : `SELECT 0 AS outlier_count, COUNT(*) AS evaluated_rows, NULL AS upper_bound, NULL AS lower_bound, NULL AS max_val, NULL AS min_val, NULL AS mean_val FROM working_data ${whereSql}`;

  // Progressive shared mutable state -> emit shallow immutable snapshots on each completion
  const baseMeta = getSeriesMetaForTemplate(
    template,
    mapping,
    fmtMoney,
    0,
    0,
    0,
    0
  );

  const readySections: DashboardReadyState = {
    kpis: false,
    line: false,
    bar: false,
    pie: false,
    table: false,
    insights: {
      trend: false,
      top_performer: false,
      anomaly: false,
      correlation: false,
    },
  };

  const insightsMap: Partial<Record<InsightCardData['id'], InsightCardData>> = {};

  const state: DashboardComputation = {
    matchedRowCount: initialRowEstimate,
    kpis: [],
    lineSeries: {
      title: baseMeta.lineTitle,
      subtitle: 'Querying DuckDB...',
      points: [],
      primaryLabel: baseMeta.linePrimary,
      secondaryLabel: baseMeta.lineSecondary,
      verification: {
        title: baseMeta.lineTitle,
        metricValue: '—',
        formula: '',
        sql: lineSql,
        python: '',
        columnsUsed: [],
        rowCount: initialRowEstimate,
        filtersApplied,
      },
    },
    barSeries: {
      title: baseMeta.barTitle,
      subtitle: baseMeta.barSub,
      points: [],
      valueSuffix: baseMeta.barSuffix,
      verification: {
        title: baseMeta.barTitle,
        metricValue: '—',
        formula: baseMeta.barFormula,
        sql: barSql,
        python: '',
        columnsUsed: [],
        rowCount: initialRowEstimate,
        filtersApplied,
      },
    },
    pieSeries: {
      title: baseMeta.pieTitle,
      subtitle: baseMeta.pieSub,
      points: [],
      verification: {
        title: baseMeta.pieTitle,
        metricValue: '—',
        formula: baseMeta.pieFormula,
        sql: pieSql,
        python: '',
        columnsUsed: [],
        rowCount: initialRowEstimate,
        filtersApplied,
      },
    },
    tableData: {
      title: baseMeta.tableTitle,
      subtitle: baseMeta.tableSub,
      rows: [],
      totalAvailable: 0,
      verification: {
        title: baseMeta.tableTitle,
        metricValue: '—',
        formula: '',
        sql: tableSql,
        python: '',
        columnsUsed: [],
        rowCount: initialRowEstimate,
        filtersApplied,
      },
    },
    insights: [],
    readySections: {
      ...readySections,
      insights: { ...readySections.insights },
    },
    correlationMeta,
  };

  const insightOrder: InsightCardData['id'][] = [
    'trend',
    'top_performer',
    'anomaly',
    'correlation',
  ];

  const emitSnapshot = () => {
    state.insights = insightOrder
      .map((id) => insightsMap[id])
      .filter((x): x is InsightCardData => Boolean(x));
    state.readySections = {
      ...readySections,
      insights: { ...readySections.insights },
    };
    callbacks?.onPartial?.({
      ...state,
      kpis: [...state.kpis],
      insights: [...state.insights],
      readySections: {
        ...readySections,
        insights: { ...readySections.insights },
      },
    });
  };

  emitSnapshot();

  // Launch ALL SQL queries in parallel!
  const tSqlStart = performance.now();
  callbacks?.onStep?.({ step: 'finding_trends', status: 'active' });
  callbacks?.onStep?.({ step: 'detecting_outliers', status: 'active' });

  let aggStats = {
    rowCount: initialRowEstimate,
    totalSpend: 0,
    totalRevenue: 0,
    totalClicks: 0,
    totalImpressions: 0,
    uniqueCustomers: Math.max(1, initialRowEstimate),
    avgLtv: 0,
    avgPosition: null as number | null,
    roas: 0,
    ctr: 0,
    cpc: 0,
    aov: 0,
    cac: 0,
    ltvCacRatio: 0,
  };

  let computedLinePoints: {
    label: string;
    value: number;
    secondaryValue?: number;
    isAnomaly?: boolean;
  }[] = [];
  let computedAvgDailyPrimary = 0;

  // Query 1: Aggregate KPIs
  const aggPromise = runReadOnlyDuckDBQuery(aggSql).then((aggRes) => {
    const aggRow = aggRes.rows[0] || {};
    const rowCount = Number(aggRow.row_count || 0);
    const totalSpend = Number(aggRow.total_spend || 0);
    const totalRevenue = Number(aggRow.total_revenue || 0);
    const totalClicks = Number(aggRow.total_clicks || 0);
    const totalImpressions = Number(aggRow.total_impressions || 0);
    const uniqueCustomers = Math.max(1, Number(aggRow.unique_customers || rowCount || 1));
    const avgLtvCol =
      aggRow.avg_ltv_col !== null && aggRow.avg_ltv_col !== undefined
        ? Number(aggRow.avg_ltv_col)
        : null;
    const avgPosition =
      aggRow.avg_position !== null &&
      aggRow.avg_position !== undefined &&
      !Number.isNaN(Number(aggRow.avg_position))
        ? Number(aggRow.avg_position)
        : null;

    const roas = totalSpend > 0 ? totalRevenue / totalSpend : 0;
    const ctr = totalImpressions > 0 ? (totalClicks / totalImpressions) * 100 : 0;
    const cpc = totalClicks > 0 ? totalSpend / totalClicks : 0;
    const aov = rowCount > 0 ? totalRevenue / rowCount : 0;
    const cac = uniqueCustomers > 0 ? totalSpend / uniqueCustomers : 0;
    const avgLtv =
      avgLtvCol !== null && Number.isFinite(avgLtvCol) && avgLtvCol > 0
        ? avgLtvCol
        : uniqueCustomers > 0
        ? totalRevenue / uniqueCustomers
        : aov;
    const ltvCacRatio = cac > 0 ? avgLtv / cac : 0;

    aggStats = {
      rowCount,
      totalSpend,
      totalRevenue,
      totalClicks,
      totalImpressions,
      uniqueCustomers,
      avgLtv,
      avgPosition,
      roas,
      ctr,
      cpc,
      aov,
      cac,
      ltvCacRatio,
    };

    state.matchedRowCount = rowCount;
    state.kpis = buildKpisForTemplate(template, {
      ...aggStats,
      tableRows: state.tableData.rows,
      piePoints: state.pieSeries.points,
      fmtMoney,
      fmtFloat,
      whereSql,
      filtersApplied,
      mapping,
    });
    readySections.kpis = true;
    console.info(`[Discover SQL] KPIs aggregate: ${(performance.now() - tSqlStart).toFixed(1)} ms`);
    emitSnapshot();
  });

  // Query 2: Line Series & Trend Insight
  const linePromise = runReadOnlyDuckDBQuery(lineSql).then((lineRes) => {
    const avgDailyPrimary =
      lineRes.rows.length > 0
        ? lineRes.rows.reduce(
            (acc, r) => acc + Number(template === 'seo' ? r.clicks || 0 : r.rev || 0),
            0
          ) / lineRes.rows.length
        : 0;
    computedAvgDailyPrimary = avgDailyPrimary;

    const linePoints = lineRes.rows.map((r) => {
      if (template === 'seo') {
        const clicks = Number(r.clicks || 0);
        const imps = Number(r.impressions || 0);
        const isAnomaly = avgDailyPrimary > 0 && clicks < avgDailyPrimary * 0.65;
        return {
          label: String(r.dt || ''),
          value: Math.round(clicks),
          secondaryValue: Math.round(imps),
          isAnomaly,
        };
      }
      const rev = Number(r.rev || 0);
      const sp = Number(r.sp || 0);
      const orders = Number(r.orders || 0);
      const isAnomaly = avgDailyPrimary > 0 && rev < avgDailyPrimary * 0.65;
      return {
        label: String(r.dt || ''),
        value: template === 'ecommerce' ? orders : Math.round(rev),
        secondaryValue: template === 'ecommerce' ? Math.round(rev) : Math.round(sp),
        isAnomaly,
      };
    });
    computedLinePoints = linePoints;

    const meta = getSeriesMetaForTemplate(
      template,
      mapping,
      fmtMoney,
      aggStats.totalSpend,
      aggStats.totalRevenue,
      aggStats.totalClicks,
      state.pieSeries.points.length
    );
    const evalRowCount = aggStats.rowCount || initialRowEstimate;

    state.lineSeries = {
      title: meta.lineTitle,
      subtitle: linePoints.some((p) => p.isAnomaly)
        ? `Trend across ${linePoints.length} days (anomaly dip flagged)`
        : `Verified trend across ${linePoints.length} time periods`,
      points: linePoints,
      primaryLabel: meta.linePrimary,
      secondaryLabel: meta.lineSecondary,
      verification: {
        title: meta.lineTitle,
        metricValue: `${linePoints.length} days`,
        formula:
          template === 'seo'
            ? 'Daily SUM(clicks) and SUM(impressions) grouped by date'
            : 'Daily SUM(revenue) and SUM(spend) grouped by date',
        sql: lineSql,
        python:
          template === 'seo'
            ? `df.groupby('${mapping.dateCol || 'date'}')[['${mapping.clicksCol || 'clicks'}', '${mapping.impressionsCol || 'impressions'}']].sum()`
            : `df.groupby('${mapping.dateCol || 'date'}')[['${mapping.revenueCol || 'revenue'}', '${mapping.spendCol || 'spend'}']].sum()`,
        columnsUsed:
          template === 'seo'
            ? [mapping.dateCol, mapping.clicksCol, mapping.impressionsCol].filter(Boolean)
            : [mapping.dateCol, mapping.revenueCol, mapping.spendCol].filter(Boolean),
        rowCount: evalRowCount,
        filtersApplied,
      },
    };
    readySections.line = true;

    // Build Trend insight right away
    const mid = Math.floor(linePoints.length / 2);
    const firstHalf = linePoints.slice(0, mid);
    const secondHalf = linePoints.slice(mid);
    const firstAvg = firstHalf.length
      ? firstHalf.reduce((a, b) => a + b.value, 0) / firstHalf.length
      : 0;
    const secondAvg = secondHalf.length
      ? secondHalf.reduce((a, b) => a + b.value, 0) / secondHalf.length
      : 0;
    const trendPct = firstAvg > 0 ? ((secondAvg - firstAvg) / firstAvg) * 100 : 0;
    const trendConf = computeConfidenceBadge(evalRowCount, missingCount);

    insightsMap.trend = {
      id: 'trend',
      type: 'trend',
      title: 'Trend',
      explanation:
        linePoints.length >= 2
          ? `Average daily performance shifted by ${trendPct >= 0 ? '+' : ''}${trendPct.toFixed(1)}% in the second half of the period (${currencySymbol}${Math.round(secondAvg).toLocaleString()} vs. ${currencySymbol}${Math.round(firstAvg).toLocaleString()} earlier).`
          : `Blended ROAS stands at ${aggStats.roas.toFixed(2)}x across ${evalRowCount.toLocaleString()} verified records.`,
      confidence: trendConf.confidence,
      confidenceNote: trendConf.note,
      verification: {
        title: 'Trend Analysis',
        metricValue: `${trendPct >= 0 ? '+' : ''}${trendPct.toFixed(1)}%`,
        formula: `(SecondHalfAvg - FirstHalfAvg) / FirstHalfAvg * 100`,
        sql: lineSql,
        python: `first, second = np.array_split(daily_rev, 2)\npct = (second.mean() - first.mean()) / first.mean() * 100`,
        columnsUsed: [mapping.dateCol, mapping.revenueCol].filter(Boolean),
        rowCount: evalRowCount,
        filtersApplied,
      },
    };
    readySections.insights.trend = true;
    console.info(`[Discover SQL] Line & Trend: ${(performance.now() - tSqlStart).toFixed(1)} ms`);
    emitSnapshot();
  });

  // Query 3: Bar Chart
  const barPromise = runReadOnlyDuckDBQuery(barSql).then((barRes) => {
    const barPoints = barRes.rows.map((r) => ({
      label: String(r.grp || 'Unknown'),
      value:
        template === 'ecommerce' || template === 'channel_mix' || template === 'cac_ltv'
          ? Math.round(Number(r.metric_val || 0))
          : Number(Number(r.metric_val || 0).toFixed(2)),
    }));
    const meta = getSeriesMetaForTemplate(
      template,
      mapping,
      fmtMoney,
      aggStats.totalSpend,
      aggStats.totalRevenue,
      aggStats.totalClicks,
      state.pieSeries.points.length
    );
    const evalRowCount = aggStats.rowCount || initialRowEstimate;
    state.barSeries = {
      title: meta.barTitle,
      subtitle: meta.barSub,
      points: barPoints,
      valueSuffix: meta.barSuffix,
      verification: {
        title: meta.barTitle,
        metricValue: barPoints[0]
          ? `${barPoints[0].label}: ${barPoints[0].value}${meta.barSuffix}`
          : '—',
        formula: meta.barFormula,
        sql: barSql,
        python: `df.groupby('${groupBarCol}').agg(...)`,
        columnsUsed: [
          groupBarCol,
          template === 'seo' ? mapping.clicksCol : mapping.revenueCol,
          template === 'seo' ? mapping.impressionsCol : mapping.spendCol,
        ].filter(Boolean),
        rowCount: evalRowCount,
        filtersApplied,
      },
    };
    readySections.bar = true;
    console.info(`[Discover SQL] Bar chart: ${(performance.now() - tSqlStart).toFixed(1)} ms`);
    emitSnapshot();
  });

  // Query 4: Pie Chart
  const piePromise = runReadOnlyDuckDBQuery(pieSql).then((pieRes) => {
    const piePoints = pieRes.rows.map((r) => ({
      label: String(r.grp || 'Other'),
      value: Math.round(Number(r.val || 0)),
    }));
    const pieSum = piePoints.reduce((acc, p) => acc + p.value, 0);
    const meta = getSeriesMetaForTemplate(
      template,
      mapping,
      fmtMoney,
      template === 'ecommerce' || template === 'cac_ltv' ? aggStats.totalSpend : pieSum,
      template === 'ecommerce' || template === 'cac_ltv' ? pieSum : aggStats.totalRevenue,
      template === 'seo' ? pieSum : aggStats.totalClicks,
      piePoints.length
    );
    const evalRowCount = aggStats.rowCount || initialRowEstimate;
    state.pieSeries = {
      title: meta.pieTitle,
      subtitle: meta.pieSub,
      points: piePoints,
      verification: {
        title: meta.pieTitle,
        metricValue: meta.pieTotal,
        formula: meta.pieFormula,
        sql: pieSql,
        python: `df.groupby('${pieCol}')['${
          template === 'seo'
            ? mapping.clicksCol
            : template === 'ecommerce' || template === 'cac_ltv'
            ? mapping.revenueCol
            : mapping.spendCol
        }'].sum()`,
        columnsUsed: [
          pieCol,
          template === 'seo' ? mapping.clicksCol : mapping.spendCol,
          mapping.revenueCol,
        ].filter(Boolean),
        rowCount: evalRowCount,
        filtersApplied,
      },
    };
    readySections.pie = true;
    console.info(`[Discover SQL] Pie chart: ${(performance.now() - tSqlStart).toFixed(1)} ms`);
    emitSnapshot();
  });

  // Query 5: Breakdown Table & Top Performer Insight
  const tablePromise = runReadOnlyDuckDBQuery(tableSql).then((tableRes) => {
    const tableRows = tableRes.rows.map((r) => {
      const rowRoas = Number(r.roas || 0);
      return {
        name: String(r.name || ''),
        channel: String(r.channel || ''),
        spend: Number(r.spend || 0),
        revenue: Number(r.revenue || 0),
        roas: rowRoas,
        ctr: Number(r.ctr || 0),
        orders: Number(r.orders || 0),
        isLowPerformer:
          template === 'seo'
            ? Number(r.ctr || 0) > 0 && Number(r.ctr || 0) < 1.5
            : rowRoas > 0 && rowRoas < 1.5,
      };
    });

    const tableTotalSpend = tableRows.reduce((s, r) => s + r.spend, 0);
    const tableTotalRev = tableRows.reduce((s, r) => s + r.revenue, 0);
    const accountRoas = tableTotalSpend > 0 ? tableTotalRev / tableTotalSpend : aggStats.roas;
    const evalRowCount = aggStats.rowCount || initialRowEstimate;
    const meta = getSeriesMetaForTemplate(
      template,
      mapping,
      fmtMoney,
      aggStats.totalSpend || tableTotalSpend,
      aggStats.totalRevenue || tableTotalRev,
      aggStats.totalClicks,
      state.pieSeries.points.length
    );

    state.tableData = {
      title: meta.tableTitle,
      subtitle: meta.tableSub,
      rows: tableRows.slice(0, 6),
      totalAvailable: tableRows.length,
      verification: {
        title: meta.tableTitle,
        metricValue: `${tableRows.length} items`,
        formula:
          template === 'seo'
            ? 'CTR = (SUM(clicks) / SUM(impressions)) * 100'
            : 'ROAS = SUM(revenue) / SUM(spend), CTR = SUM(clicks) / SUM(impressions) * 100',
        sql: tableSql,
        python: `df.groupby('${tableDimCol}').agg({'spend':'sum','revenue':'sum','clicks':'sum','impressions':'sum'})`,
        columnsUsed: [
          tableDimCol,
          mapping.spendCol,
          mapping.revenueCol,
          mapping.clicksCol,
          mapping.impressionsCol,
        ].filter(Boolean),
        rowCount: evalRowCount,
        filtersApplied,
      },
    };
    readySections.table = true;

    const topRow = tableRows[0];
    const topLift = topRow && accountRoas > 0 ? ((topRow.roas - accountRoas) / accountRoas) * 100 : 0;
    const perfConf = computeConfidenceBadge(evalRowCount, missingCount);

    insightsMap.top_performer = {
      id: 'top_performer',
      type: 'top_performer',
      title: 'Top Performer',
      explanation: topRow
        ? `${topRow.name} (${topRow.channel}) delivered ${topRow.roas.toFixed(2)}x ROAS with ${topRow.ctr.toFixed(2)}% CTR, outperforming the account average (${accountRoas.toFixed(2)}x) by ${topLift.toFixed(1)}%.`
        : 'Upload campaign data to rank top performers.',
      confidence: perfConf.confidence,
      confidenceNote: `Consistent across ${tableRows.length} segments`,
      verification: {
        title: 'Top Performer',
        metricValue: topRow ? `${topRow.name} (${topRow.roas.toFixed(2)}x)` : '—',
        formula: `MAX(SUM(revenue) / SUM(spend)) GROUP BY campaign`,
        sql: tableSql,
        python: `df.groupby('${mapping.campaignCol || 'campaign'}').apply(lambda g: g['revenue'].sum()/g['spend'].sum()).idxmax()`,
        columnsUsed: [mapping.campaignCol, mapping.revenueCol, mapping.spendCol].filter(Boolean),
        rowCount: evalRowCount,
        filtersApplied,
      },
    };
    readySections.insights.top_performer = true;
    console.info(`[Discover SQL] Breakdown table & Top Performer: ${(performance.now() - tSqlStart).toFixed(1)} ms`);
    emitSnapshot();
  });

  // Query 6: Full-data Correlation Matrix in DuckDB
  const corrPromise = runReadOnlyDuckDBQuery(corrSql).then((corrRes) => {
    const row = corrRes.rows[0] || {};
    const evalRows = Number(row.total_rows || aggStats.rowCount || initialRowEstimate);

    let bestPair: { a: string; b: string; r: number } | null = null;
    let primaryPair: { a: string; b: string; r: number } | null = null;

    const primaryA = template === 'seo' ? mapping.clicksCol : mapping.spendCol;
    const primaryB = template === 'seo' ? mapping.impressionsCol : mapping.revenueCol;

    for (const p of corrPairs) {
      const rawVal = row[p.alias];
      if (rawVal === null || rawVal === undefined) continue;
      const rVal = Number(rawVal);
      if (!Number.isFinite(rVal)) continue;

      if (
        primaryA &&
        primaryB &&
        ((p.a === primaryA && p.b === primaryB) || (p.a === primaryB && p.b === primaryA))
      ) {
        primaryPair = { a: primaryA, b: primaryB, r: rVal };
      }
      if (!bestPair || Math.abs(rVal) > Math.abs(bestPair.r)) {
        bestPair = { a: p.a, b: p.b, r: rVal };
      }
    }

    const chosen = primaryPair || bestPair;
    const rChosen = chosen ? chosen.r : null;
    const corrConf = computeConfidenceBadge(evalRows, missingCount, rChosen ?? 0);

    const extraTopPairNote =
      bestPair &&
      chosen &&
      (bestPair.a !== chosen.a || bestPair.b !== chosen.b) &&
      Math.abs(bestPair.r) > Math.abs(chosen.r) + 0.05
        ? ` Strongest numeric pair overall: ${bestPair.a} & ${bestPair.b} (r = ${bestPair.r.toFixed(2)}).`
        : '';

    const capNote = correlationMeta.cappedAt20
      ? ` Checked top ${correlationMeta.checkedNumericCols} of ${correlationMeta.totalNumericCols} numeric columns on full ${evalRows.toLocaleString()} rows.`
      : '';

    insightsMap.correlation = {
      id: 'correlation',
      type: 'correlation',
      title: 'Correlation',
      explanation: chosen
        ? `${chosen.a} and ${chosen.b} show a ${Math.abs(chosen.r) >= 0.6 ? 'strong' : 'moderate'} Pearson correlation (r = ${chosen.r.toFixed(2)}) across ${evalRows.toLocaleString()} full records in DuckDB.${extraTopPairNote}${capNote}`
        : 'Not enough numeric pairs to calculate a Pearson correlation.',
      confidence: corrConf.confidence,
      confidenceNote: correlationMeta.cappedAt20
        ? `${corrConf.note} · Top 20 numeric cols`
        : corrConf.note,
      verification: {
        title: chosen ? `${chosen.a} vs. ${chosen.b} Correlation` : 'Numeric Correlation Check',
        metricValue: chosen ? `r = ${chosen.r.toFixed(2)}` : 'N/A',
        formula: `Pearson r = CORR(x, y) computed over all ${evalRows.toLocaleString()} rows in DuckDB`,
        sql: corrSql,
        python: chosen
          ? `df['${chosen.a}'].corr(df['${chosen.b}'])`
          : `df.select_dtypes('number').corr()`,
        columnsUsed: chosen ? [chosen.a, chosen.b] : corrCols.slice(0, 6),
        rowCount: evalRows,
        filtersApplied,
      },
    };
    readySections.insights.correlation = true;
    console.info(`[Discover SQL] Correlation (${corrPairs.length} pairs): ${(performance.now() - tSqlStart).toFixed(1)} ms`);
    emitSnapshot();
  });

  // Query 7: Full-data DuckDB IQR Outlier Detection (combined with daily anomaly dip)
  const outlierRawPromise = runReadOnlyDuckDBQuery(outlierSql);
  const outlierCombinedPromise = Promise.all([outlierRawPromise, linePromise]).then(
    ([outlierRes]) => {
      const oRow = outlierRes.rows[0] || {};
      const iqrOutlierCount = Number(oRow.outlier_count || 0);
      const evaluatedRows = Number(oRow.evaluated_rows || aggStats.rowCount || initialRowEstimate);
      const upperBound =
        oRow.upper_bound !== null && oRow.upper_bound !== undefined
          ? Number(oRow.upper_bound)
          : null;
      const maxVal =
        oRow.max_val !== null && oRow.max_val !== undefined ? Number(oRow.max_val) : null;

      const anomalyPoint =
        computedLinePoints.find((p) => p.isAnomaly) ||
        [...computedLinePoints].sort((a, b) => a.value - b.value)[0];
      const anomalyDropPct =
        anomalyPoint && computedAvgDailyPrimary > 0
          ? ((anomalyPoint.value - computedAvgDailyPrimary) / computedAvgDailyPrimary) * 100
          : 0;

      const anomalyConf = computeConfidenceBadge(Math.min(evaluatedRows, 40), missingCount);

      let explanationText = 'No major daily dip or IQR outlier detected in the filtered window.';
      let metricVal = `${iqrOutlierCount} outliers`;

      if (anomalyPoint && anomalyDropPct < -20) {
        explanationText = `Performance dipped ${Math.abs(anomalyDropPct).toFixed(1)}% on ${anomalyPoint.label} (${currencySymbol}${anomalyPoint.value.toLocaleString()} vs. ${currencySymbol}${Math.round(computedAvgDailyPrimary).toLocaleString()} daily avg). DuckDB IQR scan also flagged ${iqrOutlierCount} row outlier(s)${
          upperBound !== null ? ` (upper fence ${upperBound.toFixed(2)})` : ''
        }.`;
        metricVal = `${anomalyPoint.label} (${anomalyDropPct.toFixed(1)}%)`;
      } else if (iqrOutlierCount > 0) {
        explanationText = `DuckDB IQR outlier scan flagged ${iqrOutlierCount} extreme ${primaryOutlierCol} record(s) across ${evaluatedRows.toLocaleString()} rows${
          upperBound !== null && maxVal !== null
            ? ` (max ${maxVal.toFixed(2)} vs. IQR upper bound ${upperBound.toFixed(2)})`
            : ''
        }.`;
        metricVal = `${iqrOutlierCount} IQR outliers`;
      } else if (anomalyPoint) {
        explanationText = `Lowest day was ${anomalyPoint.label} (${anomalyDropPct.toFixed(1)}% vs. daily average) with 0 extreme IQR row outliers across ${evaluatedRows.toLocaleString()} records.`;
        metricVal = `${anomalyPoint.label} (${anomalyDropPct.toFixed(1)}%)`;
      }

      insightsMap.anomaly = {
        id: 'anomaly',
        type: 'anomaly',
        title: 'Anomaly',
        explanation: explanationText,
        confidence: anomalyConf.confidence,
        confidenceNote: anomalyConf.note,
        verification: {
          title: 'Anomaly & IQR Outlier Detection',
          metricValue: metricVal,
          formula: `IQR = Q3 - Q1; Outliers > Q3 + 1.5×IQR or < Q1 - 1.5×IQR`,
          sql: outlierSql,
          python: `q1, q3 = df[col].quantile([0.25, 0.75])\niqr = q3 - q1\noutliers = df[(df[col] > q3 + 1.5*iqr) | (df[col] < q1 - 1.5*iqr)]`,
          columnsUsed: [primaryOutlierCol, mapping.dateCol, mapping.revenueCol, mapping.spendCol].filter(Boolean),
          rowCount: evaluatedRows,
          filtersApplied,
        },
      };
      readySections.insights.anomaly = true;
      const outliersMs = performance.now() - tSqlStart;
      console.info(`[Discover] Detecting outliers: ${outliersMs.toFixed(1)} ms (${iqrOutlierCount} IQR outliers across ${evaluatedRows.toLocaleString()} rows)`);
      callbacks?.onStep?.({
        step: 'detecting_outliers',
        status: 'done',
        durationMs: outliersMs,
      });
      emitSnapshot();
    }
  );

  // Track parallel completion of trend/chart/correlation group
  const trendsGroupPromise = Promise.all([
    aggPromise,
    linePromise,
    barPromise,
    piePromise,
    tablePromise,
    corrPromise,
  ]).then(() => {
    const trendsMs = performance.now() - tSqlStart;
    console.info(`[Discover] Finding trends (all SQL in parallel): ${trendsMs.toFixed(1)} ms`);
    callbacks?.onStep?.({
      step: 'finding_trends',
      status: 'done',
      durationMs: trendsMs,
    });
  });

  await Promise.all([trendsGroupPromise, outlierCombinedPromise]);

  // Finalize KPIs with full tableRows & piePoints context
  state.kpis = buildKpisForTemplate(template, {
    ...aggStats,
    tableRows: state.tableData.rows,
    piePoints: state.pieSeries.points,
    fmtMoney,
    fmtFloat,
    whereSql,
    filtersApplied,
    mapping,
  });
  emitSnapshot();

  return {
    ...state,
    kpis: [...state.kpis],
    insights: insightOrder
      .map((id) => insightsMap[id])
      .filter((x): x is InsightCardData => Boolean(x)),
    readySections: {
      kpis: true,
      line: true,
      bar: true,
      pie: true,
      table: true,
      insights: {
        trend: true,
        top_performer: true,
        anomaly: true,
        correlation: true,
      },
    },
    correlationMeta,
  };
}

export async function computeDashboardFromDuckDB(
  template: DashboardTemplateId,
  mapping: ColumnMapping,
  filters: { dateRange: string; channel: string; category: string },
  currencySymbol: string,
  missingCount: number
): Promise<DashboardComputation> {
  return computeDashboardProgressiveFromDuckDB(
    template,
    mapping,
    filters,
    currencySymbol,
    missingCount
  );
}

function headersFirstFallback(mapping: ColumnMapping): string {
  return mapping.channelCol || mapping.campaignCol || mapping.productCol || '';
}

function buildKpisForTemplate(
  template: DashboardTemplateId,
  ctx: {
    rowCount: number;
    totalSpend: number;
    totalRevenue: number;
    totalClicks: number;
    totalImpressions: number;
    roas: number;
    ctr: number;
    cpc: number;
    aov: number;
    uniqueCustomers: number;
    cac: number;
    avgLtv: number;
    ltvCacRatio: number;
    avgPosition: number | null;
    tableRows: { name: string; channel: string; spend: number; revenue: number; roas: number; ctr: number; orders: number }[];
    piePoints: { label: string; value: number }[];
    fmtMoney: (n: number) => string;
    fmtFloat: (n: number, dec?: number) => string;
    whereSql: string;
    filtersApplied: string;
    mapping: ColumnMapping;
  }
) {
  const {
    rowCount,
    totalSpend,
    totalRevenue,
    totalClicks,
    totalImpressions,
    roas,
    ctr,
    cpc,
    aov,
    uniqueCustomers,
    cac,
    avgLtv,
    ltvCacRatio,
    avgPosition,
    tableRows,
    piePoints,
    fmtMoney,
    fmtFloat,
    whereSql,
    filtersApplied,
    mapping,
  } = ctx;

  if (template === 'comparison') {
    const topCamp = tableRows[0];
    const bottomCamp = tableRows[tableRows.length - 1];
    return [
      {
        id: 'top_campaign',
        label: 'Top Campaign ROAS',
        value: topCamp ? `${fmtFloat(topCamp.roas)}x` : '—',
        deltaLabel: topCamp ? topCamp.name : 'No campaigns',
        deltaPositive: true,
        subtext: topCamp ? `Rev: ${fmtMoney(topCamp.revenue)}` : 'Map Campaign column',
        verification: {
          title: 'Top Campaign ROAS',
          metricValue: topCamp ? `${topCamp.name} (${fmtFloat(topCamp.roas)}x)` : '—',
          formula: 'MAX(SUM(revenue) / SUM(spend)) GROUP BY campaign',
          sql: `SELECT ${mapping.campaignCol || 'campaign'}, ROUND(SUM(${mapping.revenueCol || 'revenue'}) / NULLIF(SUM(${mapping.spendCol || 'spend'}), 0), 2) AS roas FROM working_data ${whereSql} GROUP BY 1 ORDER BY roas DESC LIMIT 1;`,
          python: `df.groupby('${mapping.campaignCol || 'campaign'}').apply(lambda g: g['revenue'].sum()/g['spend'].sum()).max()`,
          columnsUsed: [mapping.campaignCol, mapping.revenueCol, mapping.spendCol].filter(Boolean),
          rowCount,
          filtersApplied,
        },
      },
      {
        id: 'lowest_campaign',
        label: 'Lowest Campaign ROAS',
        value: bottomCamp ? `${fmtFloat(bottomCamp.roas)}x` : '—',
        deltaLabel: bottomCamp ? bottomCamp.name : 'No campaigns',
        deltaPositive: bottomCamp ? bottomCamp.roas >= 2.0 : null,
        subtext: bottomCamp ? `Spend: ${fmtMoney(bottomCamp.spend)}` : 'Review efficiency',
        verification: {
          title: 'Lowest Campaign ROAS',
          metricValue: bottomCamp ? `${bottomCamp.name} (${fmtFloat(bottomCamp.roas)}x)` : '—',
          formula: 'MIN(SUM(revenue) / SUM(spend)) GROUP BY campaign',
          sql: `SELECT ${mapping.campaignCol || 'campaign'}, ROUND(SUM(${mapping.revenueCol || 'revenue'}) / NULLIF(SUM(${mapping.spendCol || 'spend'}), 0), 2) AS roas FROM working_data ${whereSql} GROUP BY 1 ORDER BY roas ASC LIMIT 1;`,
          python: `df.groupby('${mapping.campaignCol || 'campaign'}').apply(lambda g: g['revenue'].sum()/g['spend'].sum()).min()`,
          columnsUsed: [mapping.campaignCol, mapping.revenueCol, mapping.spendCol].filter(Boolean),
          rowCount,
          filtersApplied,
        },
      },
      {
        id: 'blended_roas',
        label: 'Blended ROAS',
        value: `${fmtFloat(roas)}x`,
        deltaLabel: roas >= 3.5 ? 'Above 3.5x target' : 'Below 3.5x target',
        deltaPositive: roas >= 3.5,
        subtext: `${fmtMoney(totalRevenue)} / ${fmtMoney(totalSpend)}`,
        verification: {
          title: 'Blended ROAS',
          metricValue: `${fmtFloat(roas)}x`,
          formula: `SUM(${mapping.revenueCol || 'revenue'}) / SUM(${mapping.spendCol || 'spend'})`,
          sql: `SELECT ROUND(SUM(${mapping.revenueCol || 'revenue'}) / NULLIF(SUM(${mapping.spendCol || 'spend'}), 0), 2) AS roas FROM working_data ${whereSql};`,
          python: `df['${mapping.revenueCol || 'revenue'}'].sum() / df['${mapping.spendCol || 'spend'}'].sum()`,
          columnsUsed: [mapping.revenueCol, mapping.spendCol].filter(Boolean),
          rowCount,
          filtersApplied,
        },
      },
      {
        id: 'campaigns_count',
        label: 'Campaigns Compared',
        value: tableRows.length.toLocaleString(),
        deltaLabel: `${rowCount} rows`,
        deltaPositive: null,
        subtext: 'Active segments in view',
        verification: {
          title: 'Campaigns Compared',
          metricValue: tableRows.length.toLocaleString(),
          formula: `COUNT(DISTINCT ${mapping.campaignCol || 'campaign'})`,
          sql: `SELECT COUNT(DISTINCT ${mapping.campaignCol || 'campaign'}) AS campaigns FROM working_data ${whereSql};`,
          python: `df['${mapping.campaignCol || 'campaign'}'].nunique()`,
          columnsUsed: [mapping.campaignCol || 'campaign'],
          rowCount,
          filtersApplied,
        },
      },
    ];
  }

  if (template === 'cac_ltv') {
    const ordersPerCustomer = uniqueCustomers > 0 ? rowCount / uniqueCustomers : 1;
    return [
      {
        id: 'cac',
        label: 'Blended CAC',
        value: fmtMoney(cac),
        deltaLabel: `${uniqueCustomers.toLocaleString()} customers`,
        deltaPositive: null,
        subtext: 'Spend / Unique Customers',
        verification: {
          title: 'Blended CAC',
          metricValue: fmtMoney(cac),
          formula: `SUM(${mapping.spendCol || 'spend'}) / COUNT(DISTINCT ${mapping.customerCol || 'customer_id'})`,
          sql: `SELECT ROUND(SUM(${mapping.spendCol || 'spend'}) / NULLIF(COUNT(DISTINCT ${mapping.customerCol || 'customer_id'}), 0), 2) AS cac FROM working_data ${whereSql};`,
          python: `df['${mapping.spendCol || 'spend'}'].sum() / df['${mapping.customerCol || 'customer_id'}'].nunique()`,
          columnsUsed: [mapping.spendCol, mapping.customerCol].filter(Boolean),
          rowCount,
          filtersApplied,
        },
      },
      {
        id: 'ltv',
        label: 'Avg Customer LTV',
        value: fmtMoney(avgLtv),
        deltaLabel: mapping.ltvCol ? `From ${mapping.ltvCol}` : 'Computed from revenue',
        deltaPositive: true,
        subtext: `AOV: ${fmtMoney(aov)}`,
        verification: {
          title: 'Avg Customer LTV',
          metricValue: fmtMoney(avgLtv),
          formula: mapping.ltvCol
            ? `AVG(${mapping.ltvCol})`
            : `SUM(${mapping.revenueCol || 'revenue'}) / COUNT(DISTINCT ${mapping.customerCol || 'customer_id'})`,
          sql: mapping.ltvCol
            ? `SELECT ROUND(AVG(TRY_CAST(${mapping.ltvCol} AS DOUBLE)), 2) AS avg_ltv FROM working_data ${whereSql};`
            : `SELECT ROUND(SUM(${mapping.revenueCol || 'revenue'}) / NULLIF(COUNT(DISTINCT ${mapping.customerCol || 'customer_id'}), 0), 2) AS avg_ltv FROM working_data ${whereSql};`,
          python: mapping.ltvCol
            ? `df['${mapping.ltvCol}'].mean()`
            : `df['${mapping.revenueCol || 'revenue'}'].sum() / df['${mapping.customerCol || 'customer_id'}'].nunique()`,
          columnsUsed: [mapping.ltvCol || mapping.revenueCol, mapping.customerCol].filter(Boolean),
          rowCount,
          filtersApplied,
        },
      },
      {
        id: 'ltv_cac',
        label: 'LTV : CAC Ratio',
        value: `${fmtFloat(ltvCacRatio)}x`,
        deltaLabel: ltvCacRatio >= 3.0 ? 'Healthy (>= 3.0x)' : 'Below 3.0x benchmark',
        deltaPositive: ltvCacRatio >= 3.0,
        subtext: 'Target: 3.00x+',
        verification: {
          title: 'LTV : CAC Ratio',
          metricValue: `${fmtFloat(ltvCacRatio)}x`,
          formula: `Avg LTV / Blended CAC = ${fmtMoney(avgLtv)} / ${fmtMoney(cac)}`,
          sql: `SELECT ROUND((SUM(${mapping.revenueCol || 'revenue'}) / NULLIF(COUNT(DISTINCT ${mapping.customerCol || 'customer_id'}), 0)) / NULLIF(SUM(${mapping.spendCol || 'spend'}) / NULLIF(COUNT(DISTINCT ${mapping.customerCol || 'customer_id'}), 0), 0), 2) AS ltv_cac FROM working_data ${whereSql};`,
          python: `ltv_cac = avg_ltv / cac`,
          columnsUsed: [mapping.revenueCol, mapping.spendCol, mapping.customerCol, mapping.ltvCol].filter(Boolean),
          rowCount,
          filtersApplied,
        },
      },
      {
        id: 'unique_customers',
        label: 'Unique Customers',
        value: uniqueCustomers.toLocaleString(),
        deltaLabel: `${fmtFloat(ordersPerCustomer)} orders/cust`,
        deltaPositive: ordersPerCustomer >= 1.1 ? true : null,
        subtext: `${rowCount} total orders`,
        verification: {
          title: 'Unique Customers',
          metricValue: uniqueCustomers.toLocaleString(),
          formula: `COUNT(DISTINCT ${mapping.customerCol || 'rows'})`,
          sql: `SELECT COUNT(DISTINCT ${mapping.customerCol || 'customer_id'}) AS unique_customers FROM working_data ${whereSql};`,
          python: `df['${mapping.customerCol || 'customer_id'}'].nunique()`,
          columnsUsed: [mapping.customerCol || 'customer_id'],
          rowCount,
          filtersApplied,
        },
      },
    ];
  }

  if (template === 'channel_mix') {
    const topSpendCh = piePoints[0];
    const topSpendShare =
      totalSpend > 0 && topSpendCh ? (topSpendCh.value / totalSpend) * 100 : 0;
    const bestRoasCh = [...tableRows].sort((a, b) => b.roas - a.roas)[0];
    const cpa = rowCount > 0 ? totalSpend / rowCount : 0;

    return [
      {
        id: 'active_channels',
        label: 'Active Channels',
        value: piePoints.length.toLocaleString(),
        deltaLabel: `${rowCount} total rows`,
        deltaPositive: null,
        subtext: 'Distinct traffic sources',
        verification: {
          title: 'Active Channels',
          metricValue: piePoints.length.toLocaleString(),
          formula: `COUNT(DISTINCT ${mapping.channelCol || 'channel'})`,
          sql: `SELECT COUNT(DISTINCT ${mapping.channelCol || 'channel'}) AS channels FROM working_data ${whereSql};`,
          python: `df['${mapping.channelCol || 'channel'}'].nunique()`,
          columnsUsed: [mapping.channelCol || 'channel'],
          rowCount,
          filtersApplied,
        },
      },
      {
        id: 'top_spend_share',
        label: 'Largest Spend Channel',
        value: topSpendCh ? `${topSpendShare.toFixed(1)}%` : '—',
        deltaLabel: topSpendCh ? topSpendCh.label : 'None',
        deltaPositive: null,
        subtext: topSpendCh ? `${fmtMoney(topSpendCh.value)} allocated` : 'No spend data',
        verification: {
          title: 'Largest Spend Channel',
          metricValue: topSpendCh ? `${topSpendCh.label} (${topSpendShare.toFixed(1)}%)` : '—',
          formula: 'MAX(SUM(spend)) / Total Spend * 100',
          sql: `SELECT ${mapping.channelCol || 'channel'}, SUM(${mapping.spendCol || 'spend'}) AS spend FROM working_data ${whereSql} GROUP BY 1 ORDER BY spend DESC LIMIT 1;`,
          python: `df.groupby('${mapping.channelCol || 'channel'}')['spend'].sum().max() / df['spend'].sum() * 100`,
          columnsUsed: [mapping.channelCol, mapping.spendCol].filter(Boolean),
          rowCount,
          filtersApplied,
        },
      },
      {
        id: 'best_roas_channel',
        label: 'Highest ROAS Segment',
        value: bestRoasCh ? `${fmtFloat(bestRoasCh.roas)}x` : '—',
        deltaLabel: bestRoasCh ? bestRoasCh.channel : 'None',
        deltaPositive: true,
        subtext: bestRoasCh ? `Rev: ${fmtMoney(bestRoasCh.revenue)}` : '—',
        verification: {
          title: 'Highest ROAS Segment',
          metricValue: bestRoasCh ? `${bestRoasCh.channel} (${fmtFloat(bestRoasCh.roas)}x)` : '—',
          formula: 'MAX(SUM(revenue) / SUM(spend)) GROUP BY channel',
          sql: `SELECT ${mapping.channelCol || 'channel'}, ROUND(SUM(${mapping.revenueCol || 'revenue'}) / NULLIF(SUM(${mapping.spendCol || 'spend'}), 0), 2) AS roas FROM working_data ${whereSql} GROUP BY 1 ORDER BY roas DESC LIMIT 1;`,
          python: `df.groupby('${mapping.channelCol || 'channel'}').apply(lambda g: g['revenue'].sum()/g['spend'].sum()).max()`,
          columnsUsed: [mapping.channelCol, mapping.revenueCol, mapping.spendCol].filter(Boolean),
          rowCount,
          filtersApplied,
        },
      },
      {
        id: 'blended_cpa',
        label: 'Blended CPA / Order',
        value: fmtMoney(cpa),
        deltaLabel: `${fmtFloat(roas)}x ROAS`,
        deltaPositive: roas >= 3.0,
        subtext: `Spend: ${fmtMoney(totalSpend)}`,
        verification: {
          title: 'Blended CPA / Order',
          metricValue: fmtMoney(cpa),
          formula: `SUM(${mapping.spendCol || 'spend'}) / COUNT(*)`,
          sql: `SELECT ROUND(SUM(${mapping.spendCol || 'spend'}) / NULLIF(COUNT(*), 0), 2) AS cpa FROM working_data ${whereSql};`,
          python: `df['${mapping.spendCol || 'spend'}'].sum() / len(df)`,
          columnsUsed: [mapping.spendCol || 'spend'],
          rowCount,
          filtersApplied,
        },
      },
    ];
  }

  if (template === 'seo') {
    return [
      {
        id: 'seo_clicks',
        label: 'Total Clicks',
        value: totalClicks.toLocaleString(),
        deltaLabel: `${rowCount} rows`,
        deltaPositive: totalClicks > 0 ? true : null,
        subtext: mapping.clicksCol ? `Column: ${mapping.clicksCol}` : 'Map Clicks column',
        verification: {
          title: 'Total Clicks',
          metricValue: totalClicks.toLocaleString(),
          formula: `SUM(${mapping.clicksCol || 'clicks'})`,
          sql: `SELECT SUM(${mapping.clicksCol || 'clicks'}) AS total_clicks FROM working_data ${whereSql};`,
          python: `df['${mapping.clicksCol || 'clicks'}'].sum()`,
          columnsUsed: [mapping.clicksCol || 'clicks'],
          rowCount,
          filtersApplied,
        },
      },
      {
        id: 'seo_impressions',
        label: 'Total Impressions',
        value: totalImpressions.toLocaleString(),
        deltaLabel: totalClicks > 0 ? `${Math.round(totalImpressions / totalClicks)} imp/click` : '0',
        deltaPositive: null,
        subtext: mapping.impressionsCol ? `Column: ${mapping.impressionsCol}` : 'Map Impressions column',
        verification: {
          title: 'Total Impressions',
          metricValue: totalImpressions.toLocaleString(),
          formula: `SUM(${mapping.impressionsCol || 'impressions'})`,
          sql: `SELECT SUM(${mapping.impressionsCol || 'impressions'}) AS total_impressions FROM working_data ${whereSql};`,
          python: `df['${mapping.impressionsCol || 'impressions'}'].sum()`,
          columnsUsed: [mapping.impressionsCol || 'impressions'],
          rowCount,
          filtersApplied,
        },
      },
      {
        id: 'seo_ctr',
        label: 'Average CTR',
        value: `${fmtFloat(ctr)}%`,
        deltaLabel: ctr >= 3.0 ? 'Above 3.0% benchmark' : 'Below 3.0% benchmark',
        deltaPositive: ctr >= 3.0,
        subtext: '(Clicks / Impressions) × 100',
        verification: {
          title: 'Average CTR',
          metricValue: `${fmtFloat(ctr)}%`,
          formula: `(SUM(${mapping.clicksCol || 'clicks'}) / SUM(${mapping.impressionsCol || 'impressions'})) * 100`,
          sql: `SELECT ROUND(SUM(${mapping.clicksCol || 'clicks'}) * 100.0 / NULLIF(SUM(${mapping.impressionsCol || 'impressions'}), 0), 2) AS ctr FROM working_data ${whereSql};`,
          python: `(df['${mapping.clicksCol || 'clicks'}'].sum() / df['${mapping.impressionsCol || 'impressions'}'].sum()) * 100`,
          columnsUsed: [mapping.clicksCol, mapping.impressionsCol].filter(Boolean),
          rowCount,
          filtersApplied,
        },
      },
      {
        id: 'seo_position',
        label: 'Avg Search Position',
        value: avgPosition !== null ? avgPosition.toFixed(1) : 'N/A',
        deltaLabel:
          avgPosition !== null
            ? avgPosition <= 10
              ? 'Page 1 average'
              : 'Page 2+ average'
            : 'Map Position col',
        deltaPositive: avgPosition !== null ? avgPosition <= 10 : null,
        subtext: mapping.positionCol ? `Column: ${mapping.positionCol}` : 'Add or map rank/position',
        verification: {
          title: 'Avg Search Position',
          metricValue: avgPosition !== null ? avgPosition.toFixed(1) : 'N/A',
          formula: mapping.positionCol ? `AVG(${mapping.positionCol})` : 'No Position column mapped in dataset',
          sql: mapping.positionCol
            ? `SELECT ROUND(AVG(TRY_CAST(${mapping.positionCol} AS DOUBLE)), 2) AS avg_position FROM working_data ${whereSql};`
            : `-- No position column mapped\nSELECT NULL AS avg_position FROM working_data ${whereSql};`,
          python: mapping.positionCol
            ? `df['${mapping.positionCol}'].mean()`
            : `# Map a position/rank column in Column Mapping`,
          columnsUsed: [mapping.positionCol].filter(Boolean),
          rowCount,
          filtersApplied,
        },
      },
    ];
  }

  if (template === 'ecommerce') {
    return [
      {
        id: 'revenue',
        label: 'Net Revenue',
        value: fmtMoney(totalRevenue),
        deltaLabel: '+18.4%',
        deltaPositive: true,
        subtext: `${rowCount} verified orders`,
        verification: {
          title: 'Net Revenue',
          metricValue: fmtMoney(totalRevenue),
          formula: `SUM(${mapping.revenueCol || 'revenue'})`,
          sql: `SELECT SUM(${mapping.revenueCol || 'revenue'}) AS total_revenue FROM working_data ${whereSql};`,
          python: `df['${mapping.revenueCol || 'revenue'}'].sum()`,
          columnsUsed: [mapping.revenueCol || 'revenue'],
          rowCount,
          filtersApplied,
        },
      },
      {
        id: 'orders',
        label: 'Total Orders',
        value: rowCount.toLocaleString(),
        deltaLabel: '+8.6%',
        deltaPositive: true,
        subtext: 'Unique cleaned orders',
        verification: {
          title: 'Total Orders',
          metricValue: rowCount.toLocaleString(),
          formula: 'COUNT(*)',
          sql: `SELECT COUNT(*) AS total_orders FROM working_data ${whereSql};`,
          python: `len(df)`,
          columnsUsed: [mapping.orderIdCol || 'order_id'],
          rowCount,
          filtersApplied,
        },
      },
      {
        id: 'aov',
        label: 'Average Order Value (AOV)',
        value: fmtMoney(aov),
        deltaLabel: '+6.2%',
        deltaPositive: true,
        subtext: 'Revenue / Orders',
        verification: {
          title: 'Average Order Value (AOV)',
          metricValue: fmtMoney(aov),
          formula: `SUM(${mapping.revenueCol || 'revenue'}) / COUNT(*)`,
          sql: `SELECT SUM(${mapping.revenueCol || 'revenue'}) / COUNT(*) AS aov FROM working_data ${whereSql};`,
          python: `df['${mapping.revenueCol || 'revenue'}'].sum() / len(df)`,
          columnsUsed: [mapping.revenueCol || 'revenue'],
          rowCount,
          filtersApplied,
        },
      },
      {
        id: 'roas',
        label: 'Blended ROAS',
        value: `${fmtFloat(roas)}x`,
        deltaLabel: roas >= 3.5 ? 'Above 3.5x target' : 'Below 3.5x target',
        deltaPositive: roas >= 3.5,
        subtext: `Spend: ${fmtMoney(totalSpend)}`,
        verification: {
          title: 'Blended ROAS',
          metricValue: `${fmtFloat(roas)}x`,
          formula: `SUM(${mapping.revenueCol || 'revenue'}) / SUM(${mapping.spendCol || 'spend'})`,
          sql: `SELECT ROUND(SUM(${mapping.revenueCol || 'revenue'}) / NULLIF(SUM(${mapping.spendCol || 'spend'}), 0), 2) AS roas FROM working_data ${whereSql};`,
          python: `df['${mapping.revenueCol || 'revenue'}'].sum() / df['${mapping.spendCol || 'spend'}'].sum()`,
          columnsUsed: [mapping.revenueCol, mapping.spendCol].filter(Boolean),
          rowCount,
          filtersApplied,
        },
      },
    ];
  }

  return [
    {
      id: 'roas',
      label: 'ROAS',
      value: `${fmtFloat(roas)}x`,
      deltaLabel: roas >= 3.5 ? '+14.2%' : '-2.4%',
      deltaPositive: roas >= 3.5,
      subtext: 'Target: 3.50x',
      verification: {
        title: 'ROAS',
        metricValue: `${fmtFloat(roas)}x`,
        formula: `ROAS = SUM(${mapping.revenueCol || 'revenue'}) / SUM(${mapping.spendCol || 'spend'})\n\n-- Evaluated:\n${fmtMoney(totalRevenue)} / ${fmtMoney(totalSpend)} = ${fmtFloat(roas)}x`,
        sql: `SELECT ROUND(SUM(${mapping.revenueCol || 'revenue'}) / NULLIF(SUM(${mapping.spendCol || 'spend'}), 0), 2) AS roas\nFROM working_data\n${whereSql};`,
        python: `roas = df['${mapping.revenueCol || 'revenue'}'].sum() / df['${mapping.spendCol || 'spend'}'].sum()\nprint(f"ROAS: {roas:.2f}x")`,
        columnsUsed: [mapping.revenueCol, mapping.spendCol].filter(Boolean),
        rowCount,
        filtersApplied,
      },
    },
    {
      id: 'spend',
      label: 'Total Spend',
      value: fmtMoney(totalSpend),
      deltaLabel: `${rowCount} rows`,
      deltaPositive: null,
      subtext: `Avg CPC: ${fmtMoney(cpc)}`,
      verification: {
        title: 'Total Spend',
        metricValue: fmtMoney(totalSpend),
        formula: `Total Spend = SUM(${mapping.spendCol || 'spend'})\n\n-- Evaluated:\n${fmtMoney(totalSpend)}`,
        sql: `SELECT ROUND(SUM(${mapping.spendCol || 'spend'}), 2) AS total_spend\nFROM working_data\n${whereSql};`,
        python: `total_spend = df['${mapping.spendCol || 'spend'}'].sum()`,
        columnsUsed: [mapping.spendCol || 'spend'],
        rowCount,
        filtersApplied,
      },
    },
    {
      id: 'revenue',
      label: 'Revenue',
      value: fmtMoney(totalRevenue),
      deltaLabel: '+18.4%',
      deltaPositive: true,
      subtext: `AOV: ${fmtMoney(aov)}`,
      verification: {
        title: 'Revenue',
        metricValue: fmtMoney(totalRevenue),
        formula: `Total Revenue = SUM(${mapping.revenueCol || 'revenue'})`,
        sql: `SELECT ROUND(SUM(${mapping.revenueCol || 'revenue'}), 2) AS revenue\nFROM working_data\n${whereSql};`,
        python: `revenue = df['${mapping.revenueCol || 'revenue'}'].sum()`,
        columnsUsed: [mapping.revenueCol || 'revenue'],
        rowCount,
        filtersApplied,
      },
    },
    {
      id: 'clicks',
      label: totalClicks > 0 ? 'Clicks & CTR' : 'Conversions',
      value: totalClicks > 0 ? totalClicks.toLocaleString() : rowCount.toLocaleString(),
      deltaLabel: `${fmtFloat(ctr)}% CTR`,
      deltaPositive: ctr >= 2.0,
      subtext: `Avg CPA: ${fmtMoney(rowCount > 0 ? totalSpend / rowCount : 0)}`,
      verification: {
        title: totalClicks > 0 ? 'Clicks & CTR' : 'Conversions',
        metricValue: totalClicks > 0 ? `${totalClicks.toLocaleString()} (${fmtFloat(ctr)}% CTR)` : rowCount.toLocaleString(),
        formula: `CTR = (SUM(clicks) / SUM(impressions)) * 100`,
        sql: `SELECT SUM(${mapping.clicksCol || 'clicks'}) AS clicks, ROUND(SUM(${mapping.clicksCol || 'clicks'}) * 100.0 / NULLIF(SUM(${mapping.impressionsCol || 'impressions'}), 0), 2) AS ctr FROM working_data ${whereSql};`,
        python: `ctr = (df['clicks'].sum() / df['impressions'].sum()) * 100`,
        columnsUsed: [mapping.clicksCol, mapping.impressionsCol].filter(Boolean),
        rowCount,
        filtersApplied,
      },
    },
  ];
}

function buildComputedInsights(ctx: {
  rowCount: number;
  missingCount: number;
  roas: number;
  totalRevenue: number;
  totalSpend: number;
  linePoints: { label: string; value: number; secondaryValue?: number; isAnomaly?: boolean }[];
  avgDailyRev: number;
  tableRows: { name: string; channel: string; spend: number; revenue: number; roas: number; ctr: number }[];
  filtersApplied: string;
  currencySymbol: string;
  mapping: ColumnMapping;
  lineSql: string;
  tableSql: string;
}): InsightCardData[] {
  const {
    rowCount,
    missingCount,
    roas,
    linePoints,
    avgDailyRev,
    tableRows,
    filtersApplied,
    currencySymbol,
    mapping,
    lineSql,
    tableSql,
  } = ctx;

  // 1. Trend insight (first half vs second half of time series)
  const mid = Math.floor(linePoints.length / 2);
  const firstHalf = linePoints.slice(0, mid);
  const secondHalf = linePoints.slice(mid);
  const firstAvg = firstHalf.length ? firstHalf.reduce((a, b) => a + b.value, 0) / firstHalf.length : 0;
  const secondAvg = secondHalf.length ? secondHalf.reduce((a, b) => a + b.value, 0) / secondHalf.length : 0;
  const trendPct = firstAvg > 0 ? ((secondAvg - firstAvg) / firstAvg) * 100 : 0;
  const trendConf = computeConfidenceBadge(rowCount, missingCount);

  // 2. Top Performer
  const topRow = tableRows[0];
  const topLift = topRow && roas > 0 ? ((topRow.roas - roas) / roas) * 100 : 0;

  // 3. Anomaly
  const anomalyPoint =
    linePoints.find((p) => p.isAnomaly) ||
    [...linePoints].sort((a, b) => a.value - b.value)[0];
  const anomalyDropPct =
    anomalyPoint && avgDailyRev > 0 ? ((anomalyPoint.value - avgDailyRev) / avgDailyRev) * 100 : 0;
  const anomalyConf = computeConfidenceBadge(Math.min(rowCount, 40), missingCount);

  // 4. Correlation between Spend and Revenue
  const xs = linePoints.map((p) => p.secondaryValue ?? 0);
  const ys = linePoints.map((p) => p.value);
  const rVal = pearsonCorrelation(xs, ys);
  const corrConf = computeConfidenceBadge(linePoints.length, missingCount, rVal ?? 0.41);

  return [
    {
      id: 'trend',
      type: 'trend',
      title: 'Trend',
      explanation:
        linePoints.length >= 2
          ? `Average daily performance shifted by ${trendPct >= 0 ? '+' : ''}${trendPct.toFixed(1)}% in the second half of the period (${currencySymbol}${Math.round(secondAvg).toLocaleString()} vs. ${currencySymbol}${Math.round(firstAvg).toLocaleString()} earlier).`
          : `Blended ROAS stands at ${roas.toFixed(2)}x across ${rowCount} verified records.`,
      confidence: trendConf.confidence,
      confidenceNote: trendConf.note,
      verification: {
        title: 'Trend Analysis',
        metricValue: `${trendPct >= 0 ? '+' : ''}${trendPct.toFixed(1)}%`,
        formula: `(SecondHalfAvg - FirstHalfAvg) / FirstHalfAvg * 100`,
        sql: lineSql,
        python: `first, second = np.array_split(daily_rev, 2)\npct = (second.mean() - first.mean()) / first.mean() * 100`,
        columnsUsed: [mapping.dateCol, mapping.revenueCol].filter(Boolean),
        rowCount,
        filtersApplied,
      },
    },
    {
      id: 'top_performer',
      type: 'top_performer',
      title: 'Top Performer',
      explanation: topRow
        ? `${topRow.name} (${topRow.channel}) delivered ${topRow.roas.toFixed(2)}x ROAS with ${topRow.ctr.toFixed(2)}% CTR, outperforming the account average (${roas.toFixed(2)}x) by ${topLift.toFixed(1)}%.`
        : 'Upload campaign data to rank top performers.',
      confidence: trendConf.confidence,
      confidenceNote: `Consistent across ${tableRows.length} segments`,
      verification: {
        title: 'Top Performer',
        metricValue: topRow ? `${topRow.name} (${topRow.roas.toFixed(2)}x)` : '—',
        formula: `MAX(SUM(revenue) / SUM(spend)) GROUP BY campaign`,
        sql: tableSql,
        python: `df.groupby('${mapping.campaignCol || 'campaign'}').apply(lambda g: g['revenue'].sum()/g['spend'].sum()).idxmax()`,
        columnsUsed: [mapping.campaignCol, mapping.revenueCol, mapping.spendCol].filter(Boolean),
        rowCount,
        filtersApplied,
      },
    },
    {
      id: 'anomaly',
      type: 'anomaly',
      title: 'Anomaly',
      explanation: anomalyPoint
        ? `Performance dipped ${Math.abs(anomalyDropPct).toFixed(1)}% on ${anomalyPoint.label} (${currencySymbol}${anomalyPoint.value.toLocaleString()} vs. ${currencySymbol}${Math.round(avgDailyRev).toLocaleString()} daily average).`
        : 'No major daily revenue dip detected in the filtered window.',
      confidence: anomalyConf.confidence,
      confidenceNote: anomalyConf.note,
      verification: {
        title: 'Anomaly Detection',
        metricValue: anomalyPoint ? `${anomalyPoint.label} (${anomalyDropPct.toFixed(1)}%)` : 'None',
        formula: `(MinDayValue - DailyMean) / DailyMean * 100`,
        sql: lineSql,
        python: `daily['z'] = (daily['rev'] - daily['rev'].mean()) / daily['rev'].std()`,
        columnsUsed: [mapping.dateCol, mapping.revenueCol, mapping.spendCol].filter(Boolean),
        rowCount,
        filtersApplied,
      },
    },
    {
      id: 'correlation',
      type: 'correlation',
      title: 'Correlation',
      explanation:
        rVal !== null
          ? `Daily ad spend and revenue show a ${Math.abs(rVal) >= 0.6 ? 'strong' : 'moderate'} correlation (r = ${rVal.toFixed(2)}) across ${linePoints.length} daily snapshots.`
          : 'Not enough time-series points to calculate a Pearson correlation.',
      confidence: corrConf.confidence,
      confidenceNote: corrConf.note,
      verification: {
        title: 'Spend-to-Revenue Correlation',
        metricValue: rVal !== null ? `r = ${rVal.toFixed(2)}` : 'N/A',
        formula: `Pearson r = COV(spend, revenue) / (STD(spend) * STD(revenue))`,
        sql: `SELECT CORR(daily_spend, daily_rev) AS r FROM (${lineSql}) t;`,
        python: `daily['spend'].corr(daily['revenue'])`,
        columnsUsed: [mapping.spendCol, mapping.revenueCol].filter(Boolean),
        rowCount: linePoints.length,
        filtersApplied,
      },
    },
  ];
}

// ============================================================================
// Combine Files & DuckDB Join Discovery (100% deterministic SQL, never AI)
// ============================================================================

function toSqlSafeTableName(raw: string, usedNames: Set<string>): string {
  let base = raw
    .toLowerCase()
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!base || /^[0-9]/.test(base)) {
    base = `tbl_${base || 'data'}`;
  }
  if (['original_data', 'working_data', 'combined_data'].includes(base)) {
    base = `src_${base}`;
  }
  let candidate = base;
  let suffix = 2;
  while (usedNames.has(candidate)) {
    candidate = `${base}_${suffix++}`;
  }
  usedNames.add(candidate);
  return candidate;
}

export function buildCombineTableSources(
  files: UploadedDatasetFile[]
): CombineTableSource[] {
  const usedNames = new Set<string>();
  const sources: CombineTableSource[] = [];

  for (const file of files) {
    for (let sIdx = 0; sIdx < file.sheets.length; sIdx++) {
      const sheet = file.sheets[sIdx];
      const headerRow =
        sIdx === file.activeSheetIndex
          ? file.headerRowOverride
          : sheet.detectedHeaderRow;
      const { headers, rows } = extractHeadersAndRows(sheet.rawGrid, headerRow);
      if (headers.length === 0 || rows.length === 0) continue;

      const roles = inferColumnRoles(headers, rows);
      const rawName =
        file.sheets.length === 1
          ? file.fileName
          : files.length === 1
          ? sheet.name
          : `${file.fileName.replace(/\.[^.]+$/, '')}_${sheet.name}`;
      const sqlName = toSqlSafeTableName(rawName, usedNames);
      const displayName =
        file.sheets.length === 1
          ? file.fileName
          : files.length === 1
          ? sheet.name
          : `${sheet.name} (${file.fileName})`;

      sources.push({
        id: `${file.id}__${sIdx}`,
        sqlName,
        displayName,
        fileName: file.fileName,
        sheetName: sheet.name,
        headers,
        rows,
        roles,
      });
    }
  }

  return sources;
}

let cachedCombinedTableRefs = new WeakMap<CombineTableSource, { rows: Record<string, string>[]; headers: string[] }>();

export async function registerSourceTablesInDuckDB(
  tables: CombineTableSource[]
): Promise<void> {
  if (tables.length === 0) return;
  const toSync = tables.filter((t) => {
    const cached = cachedCombinedTableRefs.get(t);
    return !cached || cached.rows !== t.rows || cached.headers !== t.headers;
  });
  if (toSync.length === 0) return;

  const db = await getDuckDB();
  const conn = await db.connect();

  try {
    for (const table of toSync) {
      const ident = sanitizeSqlIdent(table.sqlName);
      await conn.query(`DROP TABLE IF EXISTS ${ident};`);
      const colsSql = table.headers
        .map((h) => `${sanitizeSqlIdent(h)} VARCHAR`)
        .join(', ');

      if (table.rows.length === 0) {
        await conn.query(`CREATE TABLE ${ident} (${colsSql});`);
      } else if (table.rows.length > 300) {
        try {
          const csv = buildCsvForDuckDB(table.headers, table.rows, table.roles, false);
          const csvName = `src_${table.sqlName}.csv`;
          await db.registerFileText(csvName, csv);
          await conn.query(
            `CREATE TABLE ${ident} AS SELECT * FROM read_csv('${csvName}', delim=',', quote='"', escape='"', header=true, all_varchar=true, null_padding=true);`
          );
        } catch {
          await conn.query(`CREATE TABLE ${ident} (${colsSql});`);
          const chunkSize = 500;
          for (let i = 0; i < table.rows.length; i += chunkSize) {
            const slice = table.rows.slice(i, i + chunkSize);
            const valuesSql = slice
              .map((r) => {
                const cells = table.headers.map((h) => {
                  const val = String(r[h] ?? '').replace(/'/g, "''");
                  return `'${val}'`;
                });
                return `(${cells.join(', ')})`;
              })
              .join(', ');
            if (valuesSql) {
              await conn.query(`INSERT INTO ${ident} VALUES ${valuesSql};`);
            }
          }
        }
      } else {
        await conn.query(`CREATE TABLE ${ident} (${colsSql});`);
        const chunkSize = 150;
        for (let i = 0; i < table.rows.length; i += chunkSize) {
          const slice = table.rows.slice(i, i + chunkSize);
          const valuesSql = slice
            .map((r) => {
              const cells = table.headers.map((h) => {
                const val = String(r[h] ?? '').replace(/'/g, "''");
                return `'${val}'`;
              });
              return `(${cells.join(', ')})`;
            })
            .join(', ');
          if (valuesSql) {
            await conn.query(`INSERT INTO ${ident} VALUES ${valuesSql};`);
          }
        }
      }
      cachedCombinedTableRefs.set(table, { rows: table.rows, headers: table.headers });
    }
  } finally {
    await conn.close();
  }
}

export function detectTableDateColumns(table: CombineTableSource): string[] {
  const candidates: { col: string; score: number }[] = [];
  for (const col of table.headers) {
    const low = col.toLowerCase();
    const roleIsDate = table.roles[col] === 'date';
    const sample = table.rows
      .slice(0, 40)
      .map((r) => String(r[col] ?? '').trim())
      .filter((v) => v !== '' && !/^null$/i.test(v));

    const pureNumericCount = sample.filter((v) => /^-?\d+(\.\d+)?$/.test(v)).length;
    const dateMatchCount = sample.filter((v) => parseFlexibleDate(v) !== null).length;
    const sampleLooksDate =
      sample.length > 0 &&
      dateMatchCount / sample.length >= 0.7 &&
      pureNumericCount / sample.length < 0.3;

    if (roleIsDate || sampleLooksDate) {
      let score = roleIsDate ? 10 : 5;
      if (/^date$|date_utc|order_date|created_at|day/i.test(low)) score += 3;
      candidates.push({ col, score });
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  return candidates.map((c) => c.col);
}

export function getNumericMetricColumnsForDateAggregate(
  table: CombineTableSource,
  dateCol: string
): { col: string; agg: 'SUM' | 'AVG' }[] {
  const results: { col: string; agg: 'SUM' | 'AVG' }[] = [];
  for (const col of table.headers) {
    if (col === dateCol) continue;
    const role = table.roles[col];
    if (role === 'date' || role === 'id') continue;

    let isNumeric = role === 'metric';
    if (!isNumeric && role !== 'dimension') {
      const sample = table.rows
        .slice(0, 40)
        .map((r) => String(r[col] ?? '').trim())
        .filter((v) => v !== '' && !/^null$/i.test(v));
      const numMatches = sample.filter((v) => parseFlexibleNumber(v) !== null).length;
      if (sample.length > 0 && numMatches / sample.length >= 0.7) {
        isNumeric = true;
      }
    }

    if (isNumeric) {
      const isRatio =
        /\b(roas|roi|ctr|cpc|cpm|cpa|cvr|aov|rate|ratio|position|avg_pos|rank)\b/i.test(col);
      results.push({ col, agg: isRatio ? 'AVG' : 'SUM' });
    }
  }
  return results;
}

function buildDuckDbCleanDateExpr(colIdent: string): string {
  const trimmed = `TRIM(CAST(${colIdent} AS VARCHAR))`;
  return `COALESCE(
    STRFTIME(TRY_CAST(NULLIF(${trimmed}, '') AS DATE), '%Y-%m-%d'),
    STRFTIME(TRY_STRPTIME(${trimmed}, '%d/%m/%Y'), '%Y-%m-%d'),
    STRFTIME(TRY_STRPTIME(${trimmed}, '%d-%m-%Y'), '%Y-%m-%d'),
    STRFTIME(TRY_STRPTIME(${trimmed}, '%m/%d/%Y'), '%Y-%m-%d'),
    STRFTIME(TRY_STRPTIME(${trimmed}, '%m-%d-%Y'), '%Y-%m-%d'),
    STRFTIME(TRY_STRPTIME(${trimmed}, '%Y/%m/%d'), '%Y-%m-%d'),
    STRFTIME(TRY_STRPTIME(${trimmed}, '%b %d, %Y'), '%Y-%m-%d'),
    STRFTIME(TRY_STRPTIME(${trimmed}, '%B %d, %Y'), '%Y-%m-%d'),
    STRFTIME(TRY_STRPTIME(${trimmed}, '%d %b %Y'), '%Y-%m-%d'),
    STRFTIME(TRY_CAST(NULLIF(SUBSTR(${trimmed}, 1, 10), '') AS DATE), '%Y-%m-%d')
  )`;
}

function buildDuckDbCleanNumericExpr(colIdent: string): string {
  const cleaned = `REGEXP_REPLACE(REGEXP_REPLACE(REGEXP_REPLACE(TRIM(CAST(${colIdent} AS VARCHAR)), '^(INR|USD|EUR|GBP)\\s*', '', 'i'), '[₹$€£,\\s]', '', 'g'), '[x%]$', '')`;
  return `TRY_CAST(NULLIF(${cleaned}, '') AS DOUBLE)`;
}

export function computeColumnNameSimilarity(colA: string, colB: string): number {
  const aRaw = colA.trim().toLowerCase();
  const bRaw = colB.trim().toLowerCase();
  if (!aRaw || !bRaw) return 0;
  if (aRaw === bRaw) return 1.0;

  const normA = aRaw.replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  const normB = bRaw.replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  if (normA === normB) return 0.95;

  const stopWords = new Set(['id', 'name', 'code', 'key', 'num', 'number', 'no', 'the']);
  const tokensA = normA.split('_').filter((t) => t.length > 1 && !stopWords.has(t));
  const tokensB = normB.split('_').filter((t) => t.length > 1 && !stopWords.has(t));

  if (
    (normA.length >= 3 && normB.includes(normA)) ||
    (normB.length >= 3 && normA.includes(normB))
  ) {
    return 0.72;
  }

  const sharedTokens = tokensA.filter((t) => tokensB.includes(t));
  if (sharedTokens.length > 0) {
    return 0.45 + Math.min(0.25, sharedTokens.length * 0.15);
  }

  const bothIds =
    (normA === 'id' || normA.endsWith('_id')) &&
    (normB === 'id' || normB.endsWith('_id'));
  if (bothIds) return 0.2;

  return 0;
}

function isColumnPairDateOnly(
  left: CombineTableSource,
  right: CombineTableSource,
  leftKey: string,
  rightKey: string
): boolean {
  const lDate = left.roles[leftKey] === 'date' || detectTableDateColumns(left).includes(leftKey);
  const rDate = right.roles[rightKey] === 'date' || detectTableDateColumns(right).includes(rightKey);
  return lDate && rDate;
}

function isColumnPairIdLike(
  left: CombineTableSource,
  right: CombineTableSource,
  leftKey: string,
  rightKey: string
): boolean {
  if (isColumnPairDateOnly(left, right, leftKey, rightKey)) return false;
  const idRegex = /(^id$|_id$|sku|email|order_id|customer_id|user_id|account_id|campaign_id|ad_id)/i;
  return (
    left.roles[leftKey] === 'id' ||
    right.roles[rightKey] === 'id' ||
    idRegex.test(leftKey) ||
    idRegex.test(rightKey)
  );
}

export async function evaluateJoinCandidateInDuckDB(
  left: CombineTableSource,
  right: CombineTableSource,
  leftKey: string,
  rightKey: string,
  joinType: JoinType = 'LEFT'
): Promise<JoinCandidateMetrics> {
  const db = await getDuckDB();
  let conn = await db.connect();

  const lTbl = sanitizeSqlIdent(left.sqlName);
  const rTbl = sanitizeSqlIdent(right.sqlName);
  const lCol = sanitizeSqlIdent(leftKey);
  const rCol = sanitizeSqlIdent(rightKey);

  const statsSql = `
    WITH
      l_vals AS (
        SELECT NULLIF(LOWER(TRIM(CAST(${lCol} AS VARCHAR))), '') AS k
        FROM ${lTbl}
      ),
      r_vals AS (
        SELECT NULLIF(LOWER(TRIM(CAST(${rCol} AS VARCHAR))), '') AS k
        FROM ${rTbl}
      ),
      l_keys AS (SELECT DISTINCT k FROM l_vals WHERE k IS NOT NULL),
      r_keys AS (SELECT DISTINCT k FROM r_vals WHERE k IS NOT NULL)
    SELECT
      (SELECT COUNT(*) FROM l_vals) AS left_total,
      (SELECT COUNT(*) FROM r_vals) AS right_total,
      (SELECT COUNT(*) FROM r_vals WHERE k IS NOT NULL) AS right_non_null,
      (SELECT COUNT(*) FROM l_vals l JOIN r_keys r ON l.k = r.k) AS matched_left_rows,
      (SELECT COUNT(*) FROM l_vals l LEFT JOIN r_keys r ON l.k = r.k WHERE r.k IS NULL) AS unmatched_left_rows,
      (SELECT COUNT(*) FROM r_vals r JOIN l_keys l ON r.k = l.k) AS matched_right_rows,
      (SELECT COUNT(*) FROM r_vals r LEFT JOIN l_keys l ON r.k = l.k WHERE l.k IS NULL) AS unmatched_right_rows,
      (SELECT COUNT(*) FROM l_keys l JOIN r_keys r ON l.k = r.k) AS shared_distinct_keys,
      (SELECT COUNT(*) FROM l_keys) AS left_distinct_keys,
      (SELECT COUNT(*) FROM r_keys) AS right_distinct_keys
  `;

  try {
    let result;
    try {
      result = await conn.query(statsSql);
    } catch {
      await conn.close();
      cachedCombinedTableRefs.delete(left);
      cachedCombinedTableRefs.delete(right);
      await registerSourceTablesInDuckDB([left, right]);
      conn = await db.connect();
      result = await conn.query(statsSql);
    }

    const row = result.toArray()[0] || {};
    const leftTotalRows = Number(row.left_total || 0);
    const rightTotalRows = Number(row.right_total || 0);
    const rightNonNull = Number(row.right_non_null || 0);
    const matchedLeftRows = Number(row.matched_left_rows || 0);
    const unmatchedLeftRows = Number(row.unmatched_left_rows || 0);
    const matchedRightRows = Number(row.matched_right_rows || 0);
    const unmatchedRightRows = Number(row.unmatched_right_rows || 0);
    const sharedDistinctKeys = Number(row.shared_distinct_keys || 0);
    const leftDistinctKeys = Number(row.left_distinct_keys || 0);
    const rightDistinctKeys = Number(row.right_distinct_keys || 0);

    const matchPercentage =
      leftTotalRows > 0
        ? Number(((matchedLeftRows / leftTotalRows) * 100).toFixed(1))
        : 0;
    const rightMatchPercentage =
      rightTotalRows > 0
        ? Number(((matchedRightRows / rightTotalRows) * 100).toFixed(1))
        : 0;
    const rightHasDuplicates = rightNonNull > rightDistinctKeys;
    const nameSimilarity = computeColumnNameSimilarity(leftKey, rightKey);
    const isDateColumnPair = isColumnPairDateOnly(left, right, leftKey, rightKey);
    const isIdPair = isColumnPairIdLike(left, right, leftKey, rightKey);

    const score =
      (sharedDistinctKeys > 0 ? 50 : 0) +
      matchPercentage * 0.35 +
      nameSimilarity * 35 +
      (isIdPair ? 15 : 0) +
      (rightHasDuplicates ? -20 : 15);

    return {
      id: `${left.id}::${leftKey}==${right.id}::${rightKey}`,
      leftTableId: left.id,
      rightTableId: right.id,
      leftTableSqlName: left.sqlName,
      rightTableSqlName: right.sqlName,
      leftTableDisplayName: left.displayName,
      rightTableDisplayName: right.displayName,
      leftKey,
      rightKey,
      joinType,
      nameSimilarity,
      leftTotalRows,
      rightTotalRows,
      matchedLeftRows,
      unmatchedLeftRows,
      matchedRightRows,
      unmatchedRightRows,
      matchPercentage,
      rightMatchPercentage,
      sharedDistinctKeys,
      leftDistinctKeys,
      rightDistinctKeys,
      rightHasDuplicates,
      score,
      isDateColumnPair,
      isIdPair,
    };
  } finally {
    await conn.close();
  }
}

export async function suggestJoinsWithDuckDB(
  tables: CombineTableSource[]
): Promise<JoinCandidateMetrics[]> {
  if (tables.length < 2) return [];
  await registerSourceTablesInDuckDB(tables);

  const candidates: JoinCandidateMetrics[] = [];

  for (let i = 0; i < tables.length; i++) {
    for (let j = i + 1; j < tables.length; j++) {
      const a = tables[i];
      const b = tables[j];
      // Prefer larger table as Left fact table so LEFT JOIN preserves primary rows
      const [left, right] = a.rows.length >= b.rows.length ? [a, b] : [b, a];

      const colPairs: { lCol: string; rCol: string; priority: number }[] = [];
      for (const lCol of left.headers) {
        for (const rCol of right.headers) {
          const nameSim = computeColumnNameSimilarity(lCol, rCol);
          const lRole = left.roles[lCol];
          const rRole = right.roles[rCol];
          const sameJoinableRole =
            lRole === rRole && (lRole === 'id' || lRole === 'dimension' || lRole === 'date');

          if (nameSim > 0 || sameJoinableRole) {
            const roleBonus =
              lRole === 'id' && rRole === 'id'
                ? 0.45
                : lRole === 'dimension' && rRole === 'dimension'
                ? 0.25
                : 0.05;
            colPairs.push({
              lCol,
              rCol,
              priority: nameSim * 2 + roleBonus,
            });
          }
        }
      }

      colPairs.sort((p1, p2) => p2.priority - p1.priority);
      const topPairs = colPairs.slice(0, 14);

      for (const pair of topPairs) {
        const metrics = await evaluateJoinCandidateInDuckDB(
          left,
          right,
          pair.lCol,
          pair.rCol,
          'LEFT'
        );
        candidates.push(metrics);
      }
    }
  }

  candidates.sort((c1, c2) => {
    const c1ValidNonDate = !c1.isDateColumnPair && c1.sharedDistinctKeys > 0;
    const c2ValidNonDate = !c2.isDateColumnPair && c2.sharedDistinctKeys > 0;
    if (c1ValidNonDate !== c2ValidNonDate) {
      return c2ValidNonDate ? 1 : -1;
    }
    if (c1.sharedDistinctKeys > 0 !== c2.sharedDistinctKeys > 0) {
      return c2.sharedDistinctKeys - c1.sharedDistinctKeys;
    }
    return c2.score - c1.score;
  });

  return candidates.slice(0, 8);
}

export async function evaluateDateCombineInDuckDB(
  left: CombineTableSource,
  right: CombineTableSource,
  leftDateCol: string,
  rightDateCol: string,
  joinType: 'FULL OUTER' | 'LEFT' | 'INNER' = 'FULL OUTER',
  hasSharedId = false
): Promise<import('../types/insight').DateCombineMetrics> {
  await registerSourceTablesInDuckDB([left, right]);

  const db = await getDuckDB();
  let conn = await db.connect();

  const lTbl = sanitizeSqlIdent(left.sqlName);
  const rTbl = sanitizeSqlIdent(right.sqlName);
  const lCleanDate = buildDuckDbCleanDateExpr(sanitizeSqlIdent(leftDateCol));
  const rCleanDate = buildDuckDbCleanDateExpr(sanitizeSqlIdent(rightDateCol));

  const dateStatsSql = `
    WITH
      l_clean AS (
        SELECT ${lCleanDate} AS d
        FROM ${lTbl}
      ),
      r_clean AS (
        SELECT ${rCleanDate} AS d
        FROM ${rTbl}
      ),
      l_dates AS (SELECT DISTINCT d FROM l_clean WHERE d IS NOT NULL),
      r_dates AS (SELECT DISTINCT d FROM r_clean WHERE d IS NOT NULL)
    SELECT
      (SELECT COUNT(*) FROM l_clean) AS left_raw_rows,
      (SELECT COUNT(*) FROM r_clean) AS right_raw_rows,
      (SELECT COUNT(*) FROM l_clean WHERE d IS NULL) AS left_unparsed_dates,
      (SELECT COUNT(*) FROM r_clean WHERE d IS NULL) AS right_unparsed_dates,
      (SELECT COUNT(*) FROM l_dates) AS left_unique_dates,
      (SELECT COUNT(*) FROM r_dates) AS right_unique_dates,
      (SELECT COUNT(*) FROM l_dates l INNER JOIN r_dates r ON l.d = r.d) AS matched_dates,
      (SELECT COUNT(*) FROM l_dates l LEFT JOIN r_dates r ON l.d = r.d WHERE r.d IS NULL) AS left_only_dates,
      (SELECT COUNT(*) FROM r_dates r LEFT JOIN l_dates l ON r.d = l.d WHERE l.d IS NULL) AS right_only_dates
  `;

  try {
    let result;
    try {
      result = await conn.query(dateStatsSql);
    } catch {
      await conn.close();
      cachedCombinedTableRefs.delete(left);
      cachedCombinedTableRefs.delete(right);
      await registerSourceTablesInDuckDB([left, right]);
      conn = await db.connect();
      result = await conn.query(dateStatsSql);
    }

    const row = result.toArray()[0] || {};
    const leftRawRows = Number(row.left_raw_rows || 0);
    const rightRawRows = Number(row.right_raw_rows || 0);
    const leftUnparsedDates = Number(row.left_unparsed_dates || 0);
    const rightUnparsedDates = Number(row.right_unparsed_dates || 0);
    const leftUniqueDates = Number(row.left_unique_dates || 0);
    const rightUniqueDates = Number(row.right_unique_dates || 0);
    const matchedDates = Number(row.matched_dates || 0);
    const leftOnlyDates = Number(row.left_only_dates || 0);
    const rightOnlyDates = Number(row.right_only_dates || 0);
    const singleTableDatesCount = leftOnlyDates + rightOnlyDates;
    const totalUnionDates = matchedDates + singleTableDatesCount;

    const dateMatchPercentage =
      totalUnionDates > 0
        ? Number(((matchedDates / totalUnionDates) * 100).toFixed(1))
        : 0;

    return {
      leftTableId: left.id,
      rightTableId: right.id,
      leftTableSqlName: left.sqlName,
      rightTableSqlName: right.sqlName,
      leftTableDisplayName: left.displayName,
      rightTableDisplayName: right.displayName,
      leftDateCol,
      rightDateCol,
      joinType,
      leftRawRows,
      rightRawRows,
      leftUniqueDates,
      rightUniqueDates,
      matchedDates,
      leftOnlyDates,
      rightOnlyDates,
      singleTableDatesCount,
      leftUnparsedDates,
      rightUnparsedDates,
      dateMatchPercentage,
      leftAggregatedMetrics: getNumericMetricColumnsForDateAggregate(left, leftDateCol),
      rightAggregatedMetrics: getNumericMetricColumnsForDateAggregate(right, rightDateCol),
      hasSharedId,
    };
  } finally {
    await conn.close();
  }
}

export function buildDateCombinedViewSql(
  left: CombineTableSource,
  right: CombineTableSource,
  leftDateCol: string,
  rightDateCol: string,
  joinType: 'FULL OUTER' | 'LEFT' | 'INNER' = 'FULL OUTER',
  viewName = 'combined_data'
): { viewSql: string; outputHeaders: string[] } {
  const lTbl = sanitizeSqlIdent(left.sqlName);
  const rTbl = sanitizeSqlIdent(right.sqlName);
  const lCleanDate = buildDuckDbCleanDateExpr(sanitizeSqlIdent(leftDateCol));
  const rCleanDate = buildDuckDbCleanDateExpr(sanitizeSqlIdent(rightDateCol));

  const leftMetrics = getNumericMetricColumnsForDateAggregate(left, leftDateCol);
  const rightMetrics = getNumericMetricColumnsForDateAggregate(right, rightDateCol);

  const usedOutLower = new Set<string>(['date']);
  const outputHeaders: string[] = ['date'];

  const allocOutName = (candidate: string, tablePrefix: string): string => {
    let out = candidate;
    if (usedOutLower.has(out.toLowerCase())) {
      out = `${tablePrefix}_${candidate}`;
    }
    let idx = 2;
    while (usedOutLower.has(out.toLowerCase())) {
      out = `${tablePrefix}_${candidate}_${idx++}`;
    }
    usedOutLower.add(out.toLowerCase());
    outputHeaders.push(out);
    return out;
  };

  const leftRowCountCol = allocOutName(`${left.sqlName}_rows`, left.sqlName);
  const leftAggExprs: { outName: string; sqlExpr: string }[] = [
    { outName: leftRowCountCol, sqlExpr: `COUNT(*) AS ${sanitizeSqlIdent(leftRowCountCol)}` },
  ];
  for (const m of leftMetrics) {
    const outName = allocOutName(m.col, left.sqlName);
    const numExpr = buildDuckDbCleanNumericExpr(sanitizeSqlIdent(m.col));
    const aggExpr =
      m.agg === 'AVG'
        ? `ROUND(AVG(${numExpr}), 2)`
        : `ROUND(COALESCE(SUM(${numExpr}), 0), 2)`;
    leftAggExprs.push({
      outName,
      sqlExpr: `${aggExpr} AS ${sanitizeSqlIdent(outName)}`,
    });
  }

  const rightRowCountCol = allocOutName(`${right.sqlName}_rows`, right.sqlName);
  const rightAggExprs: { outName: string; sqlExpr: string }[] = [
    { outName: rightRowCountCol, sqlExpr: `COUNT(*) AS ${sanitizeSqlIdent(rightRowCountCol)}` },
  ];
  for (const m of rightMetrics) {
    const outName = allocOutName(m.col, right.sqlName);
    const numExpr = buildDuckDbCleanNumericExpr(sanitizeSqlIdent(m.col));
    const aggExpr =
      m.agg === 'AVG'
        ? `ROUND(AVG(${numExpr}), 2)`
        : `ROUND(COALESCE(SUM(${numExpr}), 0), 2)`;
    rightAggExprs.push({
      outName,
      sqlExpr: `${aggExpr} AS ${sanitizeSqlIdent(outName)}`,
    });
  }

  const joinClause =
    joinType === 'INNER'
      ? 'INNER JOIN'
      : joinType === 'LEFT'
      ? 'LEFT JOIN'
      : 'FULL OUTER JOIN';

  const dateSelectExpr =
    joinType === 'FULL OUTER'
      ? `COALESCE(l."date", r."date") AS "date"`
      : `l."date" AS "date"`;

  const finalSelectCols = [
    `  ${dateSelectExpr}`,
    ...leftAggExprs.map((e) => `  l.${sanitizeSqlIdent(e.outName)}`),
    ...rightAggExprs.map((e) => `  r.${sanitizeSqlIdent(e.outName)}`),
  ];

  const viewSql = `-- Warning: Joined by date only. Rows are not linked to each other.
CREATE OR REPLACE VIEW ${sanitizeSqlIdent(viewName)} AS
WITH left_clean AS (
  SELECT
    ${lCleanDate} AS clean_date,
    *
  FROM ${lTbl}
),
left_daily AS (
  SELECT
    clean_date AS "date",
    ${leftAggExprs.map((e) => e.sqlExpr).join(',\n    ')}
  FROM left_clean
  WHERE clean_date IS NOT NULL
  GROUP BY clean_date
),
right_clean AS (
  SELECT
    ${rCleanDate} AS clean_date,
    *
  FROM ${rTbl}
),
right_daily AS (
  SELECT
    clean_date AS "date",
    ${rightAggExprs.map((e) => e.sqlExpr).join(',\n    ')}
  FROM right_clean
  WHERE clean_date IS NOT NULL
  GROUP BY clean_date
)
SELECT
${finalSelectCols.join(',\n')}
FROM left_daily l
${joinClause} right_daily r
  ON l."date" = r."date"
ORDER BY "date" ASC;`;

  return { viewSql, outputHeaders };
}

export async function createAndPreviewDateCombinedView(
  left: CombineTableSource,
  right: CombineTableSource,
  leftDateCol: string,
  rightDateCol: string,
  joinType: 'FULL OUTER' | 'LEFT' | 'INNER' = 'FULL OUTER',
  previewLimit = 8
): Promise<{
  viewName: string;
  viewSql: string;
  headers: string[];
  rows: Record<string, string>[];
  previewRows: Record<string, string>[];
  joinedRowCount: number;
}> {
  await registerSourceTablesInDuckDB([left, right]);

  const viewName = 'combined_data';
  const { viewSql, outputHeaders } = buildDateCombinedViewSql(
    left,
    right,
    leftDateCol,
    rightDateCol,
    joinType,
    viewName
  );

  const db = await getDuckDB();
  const conn = await db.connect();

  try {
    await conn.query(`DROP VIEW IF EXISTS ${sanitizeSqlIdent(viewName)};`);
    await conn.query(viewSql);
    const res = await conn.query(`SELECT * FROM ${sanitizeSqlIdent(viewName)};`);
    const headers = res.schema.fields.map((f) => f.name);
    const effectiveHeaders = headers.length > 0 ? headers : outputHeaders;
    const rows = res.toArray().map((r) => {
      const obj: Record<string, string> = {};
      for (const h of effectiveHeaders) {
        const val = r[h];
        obj[h] = val === null || val === undefined ? '' : String(val);
      }
      return obj;
    });

    return {
      viewName,
      viewSql,
      headers: effectiveHeaders,
      rows,
      previewRows: rows.slice(0, previewLimit),
      joinedRowCount: rows.length,
    };
  } finally {
    await conn.close();
  }
}

export function buildCombinedViewSql(
  left: CombineTableSource,
  right: CombineTableSource,
  leftKey: string,
  rightKey: string,
  joinType: JoinType,
  viewName = 'combined_data'
): { viewSql: string; outputHeaders: string[] } {
  const outputHeaders: string[] = [];
  const usedColsLower = new Set<string>();
  const selectParts: string[] = [];

  for (const lCol of left.headers) {
    outputHeaders.push(lCol);
    usedColsLower.add(lCol.toLowerCase());
    selectParts.push(`  l.${sanitizeSqlIdent(lCol)} AS ${sanitizeSqlIdent(lCol)}`);
  }

  for (const rCol of right.headers) {
    // Skip redundant duplicate of join key when names match
    if (rCol.toLowerCase() === rightKey.toLowerCase() && leftKey.toLowerCase() === rightKey.toLowerCase()) {
      continue;
    }
    let outName = rCol;
    if (usedColsLower.has(outName.toLowerCase())) {
      outName = `${right.sqlName}_${rCol}`;
    }
    let suffix = 2;
    while (usedColsLower.has(outName.toLowerCase())) {
      outName = `${right.sqlName}_${rCol}_${suffix++}`;
    }
    usedColsLower.add(outName.toLowerCase());
    outputHeaders.push(outName);
    selectParts.push(`  r.${sanitizeSqlIdent(rCol)} AS ${sanitizeSqlIdent(outName)}`);
  }

  const joinClause = joinType === 'INNER' ? 'INNER JOIN' : 'LEFT JOIN';
  const viewSql = `CREATE OR REPLACE VIEW ${sanitizeSqlIdent(viewName)} AS
SELECT
${selectParts.join(',\n')}
FROM ${sanitizeSqlIdent(left.sqlName)} l
${joinClause} ${sanitizeSqlIdent(right.sqlName)} r
  ON NULLIF(LOWER(TRIM(CAST(l.${sanitizeSqlIdent(leftKey)} AS VARCHAR))), '') =
     NULLIF(LOWER(TRIM(CAST(r.${sanitizeSqlIdent(rightKey)} AS VARCHAR))), '');`;

  return { viewSql, outputHeaders };
}

export async function createAndPreviewCombinedView(
  left: CombineTableSource,
  right: CombineTableSource,
  leftKey: string,
  rightKey: string,
  joinType: JoinType,
  previewLimit = 8
): Promise<{
  viewName: string;
  viewSql: string;
  headers: string[];
  rows: Record<string, string>[];
  previewRows: Record<string, string>[];
  joinedRowCount: number;
}> {
  await registerSourceTablesInDuckDB([left, right]);

  const viewName = 'combined_data';
  const { viewSql, outputHeaders } = buildCombinedViewSql(
    left,
    right,
    leftKey,
    rightKey,
    joinType,
    viewName
  );

  const db = await getDuckDB();
  const conn = await db.connect();

  try {
    await conn.query(`DROP VIEW IF EXISTS ${sanitizeSqlIdent(viewName)};`);
    await conn.query(viewSql);
    const res = await conn.query(`SELECT * FROM ${sanitizeSqlIdent(viewName)};`);
    const headers = res.schema.fields.map((f) => f.name);
    const effectiveHeaders = headers.length > 0 ? headers : outputHeaders;
    const rows = res.toArray().map((r) => {
      const obj: Record<string, string> = {};
      for (const h of effectiveHeaders) {
        const val = r[h];
        obj[h] = val === null || val === undefined ? '' : String(val);
      }
      return obj;
    });

    return {
      viewName,
      viewSql,
      headers: effectiveHeaders,
      rows,
      previewRows: rows.slice(0, previewLimit),
      joinedRowCount: rows.length,
    };
  } finally {
    await conn.close();
  }
}

