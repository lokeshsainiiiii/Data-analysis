import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { ParsedSheet, SourceType, UploadedDatasetFile } from '../types/insight';

export const MAX_FILE_SIZE_BYTES = 100 * 1024 * 1024; // 100 MB

export function detectHeaderRow(grid: string[][]): number {
  const maxInspect = Math.min(grid.length, 15);
  let bestRowIdx = 0;
  let bestScore = -1;

  for (let r = 0; r < maxInspect; r++) {
    const row = grid[r] || [];
    const nonEmpty = row.filter((c) => String(c ?? '').trim() !== '');
    if (nonEmpty.length < 2) continue;

    // Headers usually have multiple distinct text cells, few pure numbers
    const stringCells = nonEmpty.filter((c) => Number.isNaN(Number(String(c).replace(/[,₹$%\s]/g, ''))));
    const uniqueRatio = new Set(nonEmpty.map((c) => c.toLowerCase().trim())).size / nonEmpty.length;
    const score = nonEmpty.length * 2 + stringCells.length * 1.5 + uniqueRatio * 3;

    // Look ahead: next row should also have data
    const nextRowNonEmpty = (grid[r + 1] || []).filter((c) => String(c ?? '').trim() !== '').length;
    const totalScore = score + (nextRowNonEmpty >= 2 ? 4 : 0);

    if (totalScore > bestScore) {
      bestScore = totalScore;
      bestRowIdx = r;
    }
  }

  return bestRowIdx + 1; // 1-indexed
}

export function detectSourceType(headers: string[]): SourceType {
  const lower = headers.map((h) => h.toLowerCase().trim());
  const joined = lower.join(' ');

  if (
    joined.includes('campaign') &&
    (joined.includes('impressions') || joined.includes('ctr') || joined.includes('cpc') || joined.includes('roas') || joined.includes('ad_group'))
  ) {
    if (joined.includes('ad set') || joined.includes('meta') || joined.includes('reach') || joined.includes('frequency')) {
      return 'Meta Ads';
    }
    return 'Google Ads';
  }
  if (joined.includes('ad_set') || joined.includes('ad set') || joined.includes('amount spent') || joined.includes('roas (purchase)')) {
    return 'Meta Ads';
  }
  if (joined.includes('sessions') || joined.includes('engaged_sessions') || joined.includes('event_name') || joined.includes('page_path') || joined.includes('source / medium')) {
    return 'GA4';
  }
  if (joined.includes('order_id') || joined.includes('lineitem') || joined.includes('financial status') || joined.includes('fulfillment') || joined.includes('total_price') || joined.includes('sku')) {
    return 'Shopify';
  }
  return 'Generic';
}

export function extractHeadersAndRows(
  grid: string[][],
  headerRow1Based: number
): { headers: string[]; rows: Record<string, string>[] } {
  const headerIdx = Math.max(0, Math.min(headerRow1Based - 1, grid.length - 1));
  const rawHeaderRow = grid[headerIdx] || [];

  const maxCols = Math.max(
    rawHeaderRow.length,
    ...grid.slice(headerIdx + 1, headerIdx + 30).map((r) => r.length)
  );

  const seen = new Map<string, number>();
  const headers: string[] = [];

  for (let c = 0; c < maxCols; c++) {
    let base = String(rawHeaderRow[c] ?? '').trim();
    if (!base) base = `column_${c + 1}`;
    // Normalize safe identifier while preserving Unicode letters
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    headers.push(count > 0 ? `${base}_${count + 1}` : base);
  }

  const rows: Record<string, string>[] = [];
  for (let r = headerIdx + 1; r < grid.length; r++) {
    const rawRow = grid[r] || [];
    const hasAnyValue = rawRow.some((cell) => String(cell ?? '').trim() !== '');
    if (!hasAnyValue) continue;

    const record: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      record[headers[c]] = rawRow[c] !== undefined && rawRow[c] !== null ? String(rawRow[c]) : '';
    }
    rows.push(record);
  }

  return { headers, rows };
}

function unmergeWorksheetToGrid(ws: XLSX.WorkSheet): { grid: string[][]; mergedCellCount: number } {
  const merges = ws['!merges'] || [];
  let mergedCellCount = merges.length;

  // Propagate top-left merged value into all cells of the merged range
  for (const merge of merges) {
    const startAddr = XLSX.utils.encode_cell({ r: merge.s.r, c: merge.s.c });
    const sourceCell = ws[startAddr];
    for (let r = merge.s.r; r <= merge.e.r; r++) {
      for (let c = merge.s.c; c <= merge.e.c; c++) {
        if (r === merge.s.r && c === merge.s.c) continue;
        const addr = XLSX.utils.encode_cell({ r, c });
        if (!ws[addr] && sourceCell) {
          ws[addr] = { ...sourceCell };
        }
      }
    }
  }

  const rawArray = XLSX.utils.sheet_to_json<unknown[]>(ws, {
    header: 1,
    defval: '',
    raw: false,
  });

  const grid = rawArray.map((row) =>
    Array.isArray(row) ? row.map((cell) => (cell === null || cell === undefined ? '' : String(cell))) : []
  );

  return { grid, mergedCellCount };
}

export async function parseUploadedFile(file: File): Promise<UploadedDatasetFile> {
  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new Error(
      `File "${file.name}" is ${(file.size / (1024 * 1024)).toFixed(1)} MB, which exceeds the 100 MB browser limit. Please split the file or filter rows before uploading.`
    );
  }

  if (file.size === 0) {
    throw new Error(`File "${file.name}" is empty (0 bytes).`);
  }

  const lowerName = file.name.toLowerCase();
  const isCsv = lowerName.endsWith('.csv') || lowerName.endsWith('.tsv') || lowerName.endsWith('.txt');
  const isExcel = lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls');

  if (!isCsv && !isExcel) {
    throw new Error(
      `Unsupported format for "${file.name}". Please upload a .csv, .tsv, .xlsx, or .xls file.`
    );
  }

  if (isCsv) {
    const text = await file.text();
    const parsed = Papa.parse<string[]>(text, {
      skipEmptyLines: false,
    });

    if (parsed.errors.length > 0 && parsed.data.length === 0) {
      throw new Error(`Could not parse CSV "${file.name}": ${parsed.errors[0].message}`);
    }

    const grid = parsed.data.map((row) => row.map((c) => (c == null ? '' : String(c))));
    const nonEmptyRows = grid.filter((r) => r.some((c) => c.trim() !== ''));
    if (nonEmptyRows.length < 2) {
      throw new Error(`"${file.name}" needs at least a header row and one data row.`);
    }

    const detectedHeaderRow = detectHeaderRow(grid);
    const { headers } = extractHeadersAndRows(grid, detectedHeaderRow);

    return {
      id: `file_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      fileName: file.name,
      fileSize: file.size,
      fileType: 'csv',
      sheets: [
        {
          name: 'CSV_Data',
          rawGrid: grid,
          detectedHeaderRow,
          mergedCellCount: 0,
        },
      ],
      activeSheetIndex: 0,
      headerRowOverride: detectedHeaderRow,
      sourceType: detectSourceType(headers),
    };
  }

  // Excel parsing via SheetJS
  let workbook: XLSX.WorkBook;
  try {
    const buffer = await file.arrayBuffer();
    workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
  } catch (err) {
    throw new Error(
      `Failed to read Excel file "${file.name}". It may be password-protected or corrupted. (${err instanceof Error ? err.message : 'Parse error'})`
    );
  }

  if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
    throw new Error(`Excel file "${file.name}" contains no readable sheets.`);
  }

  const sheets: ParsedSheet[] = workbook.SheetNames.map((sheetName) => {
    const ws = workbook.Sheets[sheetName];
    const { grid, mergedCellCount } = unmergeWorksheetToGrid(ws);
    const detectedHeaderRow = detectHeaderRow(grid);
    return {
      name: sheetName,
      rawGrid: grid,
      detectedHeaderRow,
      mergedCellCount,
    };
  }).filter((s) => s.rawGrid.some((r) => r.some((c) => c.trim() !== '')));

  if (sheets.length === 0) {
    throw new Error(`All sheets in "${file.name}" appear to be empty.`);
  }

  const firstSheet = sheets[0];
  const { headers } = extractHeadersAndRows(firstSheet.rawGrid, firstSheet.detectedHeaderRow);

  return {
    id: `file_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    fileName: file.name,
    fileSize: file.size,
    fileType: 'excel',
    sheets,
    activeSheetIndex: 0,
    headerRowOverride: firstSheet.detectedHeaderRow,
    sourceType: detectSourceType(headers),
  };
}
