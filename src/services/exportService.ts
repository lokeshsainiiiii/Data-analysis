import Papa from 'papaparse';
import PptxGenJS from 'pptxgenjs';
import {
  ActiveJoinConfig,
  ChartExportPayload,
  DashboardComputation,
  Language,
  ReportData,
} from '../types/insight';

function triggerDownload(blob: Blob, downloadName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = downloadName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function sanitizeFilename(base: string): string {
  return (
    base
      .replace(/\.[^/.]+$/, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .toLowerCase() || 'insightai_export'
  );
}

export function exportCleanedCsv(
  headers: string[],
  workingRows: Record<string, string>[],
  fileName: string
): void {
  const orderedHeaders =
    headers.length > 0
      ? headers
      : workingRows.length > 0
      ? Object.keys(workingRows[0])
      : [];
  const data = workingRows.map((row) => orderedHeaders.map((h) => row[h] ?? ''));
  const csv = Papa.unparse({ fields: orderedHeaders, data });
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, `${sanitizeFilename(fileName)}_cleaned.csv`);
}

export function exportChartCsv(payload: ChartExportPayload): void {
  const csv = Papa.unparse({
    fields: payload.headers,
    data: payload.rows,
  });
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, `${sanitizeFilename(payload.title)}_verified_data.csv`);
}

export async function exportPowerPointReport(params: {
  fileName: string;
  report: ReportData;
  computation: DashboardComputation | null;
  currencySymbol: string;
  activeJoin?: ActiveJoinConfig | null;
}): Promise<void> {
  const { fileName, report, computation, currencySymbol, activeJoin } = params;
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_16x9';
  pptx.title = report.title;
  pptx.subject = 'InsightAI Verified Performance Report';

  const C_PRIMARY = '4F46E5';
  const C_DARK = '131B2E';
  const C_MUTED = '464555';
  const C_GREEN = '006C49';
  const C_BG = 'FAF8FF';
  const C_BORDER = 'C7C4D8';

  // Slide 1: Cover
  const slide1 = pptx.addSlide();
  slide1.background = { color: C_DARK };
  slide1.addShape(pptx.ShapeType.rect, {
    x: 0,
    y: 0,
    w: 0.18,
    h: 5.625,
    fill: { color: C_PRIMARY },
  });
  slide1.addText('INSIGHTAI · DETERMINISTIC DATA REPORT', {
    x: 0.7,
    y: 1.0,
    w: 8.6,
    h: 0.35,
    fontSize: 11,
    bold: true,
    color: 'A5B4FC',
    charSpacing: 2,
  });
  slide1.addText(report.title || `${fileName} — Performance Report`, {
    x: 0.7,
    y: 1.55,
    w: 8.6,
    h: 1.2,
    fontSize: 30,
    bold: true,
    color: 'FFFFFF',
    valign: 'top',
  });
  slide1.addText(
    `Source: ${fileName}  ·  ${report.rowCount.toLocaleString()} verified rows\nGenerated: ${new Date(
      report.lastGenerated || Date.now()
    ).toLocaleDateString()}`,
    {
      x: 0.7,
      y: 3.1,
      w: 8.6,
      h: 0.8,
      fontSize: 13,
      color: 'CBD5E1',
    }
  );
  slide1.addText(
    'Trust Policy: 100% of metrics, trends, and SQL queries were executed deterministically by DuckDB-WASM in your browser.',
    {
      x: 0.7,
      y: 4.65,
      w: 8.6,
      h: 0.45,
      fontSize: 10,
      color: '94A3B8',
    }
  );

  // Slide 2: Verified KPIs & Executive Overview
  const slide2 = pptx.addSlide();
  slide2.background = { color: C_BG };
  slide2.addText('Verified KPIs & Overview', {
    x: 0.5,
    y: 0.35,
    w: 9.0,
    h: 0.45,
    fontSize: 20,
    bold: true,
    color: C_DARK,
  });

  if (computation && computation.kpis.length > 0) {
    computation.kpis.slice(0, 4).forEach((kpi, idx) => {
      const cardX = 0.5 + idx * 2.3;
      slide2.addShape(pptx.ShapeType.roundRect, {
        x: cardX,
        y: 0.95,
        w: 2.15,
        h: 1.25,
        fill: { color: 'FFFFFF' },
        line: { color: C_BORDER, width: 1 },
        rectRadius: 0.08,
      });
      slide2.addText(kpi.label, {
        x: cardX + 0.12,
        y: 1.05,
        w: 1.9,
        h: 0.25,
        fontSize: 9.5,
        color: C_MUTED,
        bold: true,
      });
      slide2.addText(kpi.value, {
        x: cardX + 0.12,
        y: 1.35,
        w: 1.9,
        h: 0.42,
        fontSize: 18,
        bold: true,
        color: C_PRIMARY,
      });
      slide2.addText(kpi.subtext, {
        x: cardX + 0.12,
        y: 1.85,
        w: 1.9,
        h: 0.25,
        fontSize: 8.5,
        color: C_MUTED,
      });
    });
  }

  slide2.addShape(pptx.ShapeType.roundRect, {
    x: 0.5,
    y: 2.45,
    w: 9.0,
    h: 2.7,
    fill: { color: 'FFFFFF' },
    line: { color: C_BORDER, width: 1 },
    rectRadius: 0.08,
  });
  slide2.addText('Executive Overview', {
    x: 0.7,
    y: 2.6,
    w: 8.6,
    h: 0.3,
    fontSize: 13,
    bold: true,
    color: C_DARK,
  });
  slide2.addText(report.overview || 'No overview available.', {
    x: 0.7,
    y: 2.98,
    w: 8.6,
    h: 2.0,
    fontSize: 11.5,
    color: C_DARK,
    valign: 'top',
  });

  // Slide 3: Charts (Native PPTX Line + Bar Charts)
  if (computation) {
    const slide3 = pptx.addSlide();
    slide3.background = { color: C_BG };
    slide3.addText('Performance Trends & Segment Breakdown', {
      x: 0.5,
      y: 0.35,
      w: 9.0,
      h: 0.45,
      fontSize: 20,
      bold: true,
      color: C_DARK,
    });

    const linePts = computation.lineSeries.points.slice(-14);
    if (linePts.length > 0) {
      slide3.addText(computation.lineSeries.title, {
        x: 0.5,
        y: 0.9,
        w: 4.35,
        h: 0.28,
        fontSize: 11,
        bold: true,
        color: C_DARK,
      });
      slide3.addChart(
        pptx.ChartType.line,
        [
          {
            name: computation.lineSeries.primaryLabel,
            labels: linePts.map((p) => p.label),
            values: linePts.map((p) => p.value),
          },
          {
            name: computation.lineSeries.secondaryLabel,
            labels: linePts.map((p) => p.label),
            values: linePts.map((p) => p.secondaryValue ?? 0),
          },
        ],
        {
          x: 0.5,
          y: 1.22,
          w: 4.35,
          h: 3.85,
          chartColors: [C_PRIMARY, C_GREEN],
          showLegend: true,
          legendPos: 'b',
          catAxisLabelFontSize: 8,
          valAxisLabelFontSize: 8,
        }
      );
    }

    const barPts = computation.barSeries.points.slice(0, 6);
    if (barPts.length > 0) {
      slide3.addText(computation.barSeries.title, {
        x: 5.1,
        y: 0.9,
        w: 4.4,
        h: 0.28,
        fontSize: 11,
        bold: true,
        color: C_DARK,
      });
      slide3.addChart(
        pptx.ChartType.bar,
        [
          {
            name: computation.barSeries.title,
            labels: barPts.map((p) => p.label),
            values: barPts.map((p) => p.value),
          },
        ],
        {
          x: 5.1,
          y: 1.22,
          w: 4.4,
          h: 3.85,
          barDir: 'col',
          chartColors: [C_PRIMARY],
          showLegend: false,
          showValue: true,
          dataLabelFontSize: 8,
          catAxisLabelFontSize: 8,
          valAxisLabelFontSize: 8,
        }
      );
    }

    // Slide 4: Breakdown Table & Code-Verified Insights
    const slide4 = pptx.addSlide();
    slide4.background = { color: C_BG };
    slide4.addText(computation.tableData.title || 'Verified Breakdown', {
      x: 0.5,
      y: 0.35,
      w: 9.0,
      h: 0.45,
      fontSize: 20,
      bold: true,
      color: C_DARK,
    });

    const tableRows: PptxGenJS.TableRow[] = [
      [
        { text: 'Segment', options: { bold: true, fill: { color: C_PRIMARY }, color: 'FFFFFF' } },
        { text: 'Channel', options: { bold: true, fill: { color: C_PRIMARY }, color: 'FFFFFF' } },
        {
          text: 'Spend',
          options: { bold: true, fill: { color: C_PRIMARY }, color: 'FFFFFF', align: 'right' },
        },
        {
          text: 'Revenue',
          options: { bold: true, fill: { color: C_PRIMARY }, color: 'FFFFFF', align: 'right' },
        },
        {
          text: 'ROAS',
          options: { bold: true, fill: { color: C_PRIMARY }, color: 'FFFFFF', align: 'right' },
        },
        {
          text: 'CTR',
          options: { bold: true, fill: { color: C_PRIMARY }, color: 'FFFFFF', align: 'right' },
        },
      ],
      ...computation.tableData.rows.slice(0, 7).map((r) => [
        { text: r.name },
        { text: r.channel || '-' },
        { text: `${currencySymbol}${Math.round(r.spend).toLocaleString()}`, options: { align: 'right' as const } },
        { text: `${currencySymbol}${Math.round(r.revenue).toLocaleString()}`, options: { align: 'right' as const } },
        { text: `${r.roas.toFixed(2)}x`, options: { align: 'right' as const } },
        { text: `${r.ctr.toFixed(2)}%`, options: { align: 'right' as const } },
      ]),
    ];

    slide4.addTable(tableRows, {
      x: 0.5,
      y: 0.95,
      w: 9.0,
      fontSize: 10,
      color: C_DARK,
      border: { pt: 0.75, color: C_BORDER },
      fill: { color: 'FFFFFF' },
      colW: [2.6, 1.5, 1.35, 1.45, 1.05, 1.05],
    });
  }

  // Slide 5: Findings, Recommendations & Audit Notes
  const slide5 = pptx.addSlide();
  slide5.background = { color: C_BG };
  slide5.addText('Key Findings & Recommendations', {
    x: 0.5,
    y: 0.35,
    w: 9.0,
    h: 0.45,
    fontSize: 20,
    bold: true,
    color: C_DARK,
  });

  slide5.addShape(pptx.ShapeType.roundRect, {
    x: 0.5,
    y: 0.92,
    w: 4.35,
    h: 3.35,
    fill: { color: 'FFFFFF' },
    line: { color: C_BORDER, width: 1 },
    rectRadius: 0.08,
  });
  slide5.addText('Key Findings', {
    x: 0.68,
    y: 1.04,
    w: 4.0,
    h: 0.28,
    fontSize: 12,
    bold: true,
    color: C_PRIMARY,
  });
  slide5.addText(report.keyFindings || 'No findings recorded.', {
    x: 0.68,
    y: 1.38,
    w: 4.0,
    h: 2.75,
    fontSize: 10,
    color: C_DARK,
    valign: 'top',
  });

  slide5.addShape(pptx.ShapeType.roundRect, {
    x: 5.15,
    y: 0.92,
    w: 4.35,
    h: 3.35,
    fill: { color: 'FFFFFF' },
    line: { color: C_BORDER, width: 1 },
    rectRadius: 0.08,
  });
  slide5.addText('Recommendations', {
    x: 5.33,
    y: 1.04,
    w: 4.0,
    h: 0.28,
    fontSize: 12,
    bold: true,
    color: C_GREEN,
  });
  slide5.addText(report.recommendations || 'No recommendations recorded.', {
    x: 5.33,
    y: 1.38,
    w: 4.0,
    h: 2.75,
    fontSize: 10,
    color: C_DARK,
    valign: 'top',
  });

  const footerText =
    activeJoin?.status === 'accepted'
      ? `${report.dataNotes} | Active Join View: ${activeJoin.viewName} (${activeJoin.matchPercentage}% match)`
      : report.dataNotes;
  slide5.addText(footerText, {
    x: 0.5,
    y: 4.5,
    w: 9.0,
    h: 0.75,
    fontSize: 9,
    color: C_MUTED,
    valign: 'top',
  });

  await pptx.writeFile({ fileName: `${sanitizeFilename(report.title || fileName)}.pptx` });
}

function escapeHtml(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildInlineLineSvg(computation: DashboardComputation): string {
  const pts = computation.lineSeries.points.slice(-20);
  if (pts.length === 0) return '<p style="color:#64748b;font-size:12px;">No time-series points.</p>';
  const w = 520;
  const h = 190;
  const padL = 48;
  const padR = 16;
  const padT = 18;
  const padB = 34;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;
  const maxVal = Math.max(
    1,
    ...pts.map((p) => Math.max(p.value, p.secondaryValue ?? 0))
  );

  const mapX = (i: number) =>
    pts.length === 1 ? padL + plotW / 2 : padL + (i / (pts.length - 1)) * plotW;
  const mapY = (v: number) => padT + plotH - (v / maxVal) * plotH;

  const primaryPath = pts
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${mapX(i).toFixed(1)},${mapY(p.value).toFixed(1)}`)
    .join(' ');
  const secondaryPath = pts
    .map(
      (p, i) =>
        `${i === 0 ? 'M' : 'L'}${mapX(i).toFixed(1)},${mapY(p.secondaryValue ?? 0).toFixed(1)}`
    )
    .join(' ');

  const firstLabel = escapeHtml(pts[0]?.label || '');
  const lastLabel = escapeHtml(pts[pts.length - 1]?.label || '');

  return `<svg viewBox="0 0 ${w} ${h}" width="100%" height="190" role="img" aria-label="${escapeHtml(
    computation.lineSeries.title
  )}">
    <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + plotH}" stroke="#cbd5e1" stroke-width="1"/>
    <line x1="${padL}" y1="${padT + plotH}" x2="${w - padR}" y2="${padT + plotH}" stroke="#cbd5e1" stroke-width="1"/>
    <path d="${secondaryPath}" fill="none" stroke="#006c49" stroke-width="2" stroke-dasharray="4 3"/>
    <path d="${primaryPath}" fill="none" stroke="#4f46e5" stroke-width="2.5"/>
    ${pts
      .map(
        (p, i) =>
          `<circle cx="${mapX(i).toFixed(1)}" cy="${mapY(p.value).toFixed(1)}" r="${
            p.isAnomaly ? 4.5 : 3
          }" fill="${p.isAnomaly ? '#ba1a1a' : '#4f46e5'}"/>`
      )
      .join('')}
    <text x="${padL - 6}" y="${padT + 8}" text-anchor="end" font-size="10" fill="#64748b">${Math.round(
      maxVal
    ).toLocaleString()}</text>
    <text x="${padL - 6}" y="${padT + plotH}" text-anchor="end" font-size="10" fill="#64748b">0</text>
    <text x="${padL}" y="${h - 10}" text-anchor="start" font-size="10" fill="#64748b">${firstLabel}</text>
    <text x="${w - padR}" y="${h - 10}" text-anchor="end" font-size="10" fill="#64748b">${lastLabel}</text>
  </svg>`;
}

function buildInlineBarSvg(computation: DashboardComputation): string {
  const pts = computation.barSeries.points.slice(0, 6);
  if (pts.length === 0) return '<p style="color:#64748b;font-size:12px;">No segment bars.</p>';
  const w = 520;
  const h = 190;
  const padL = 44;
  const padR = 16;
  const padT = 22;
  const padB = 38;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;
  const maxVal = Math.max(1, ...pts.map((p) => p.value));
  const barStep = plotW / pts.length;
  const barW = Math.min(44, barStep * 0.58);

  return `<svg viewBox="0 0 ${w} ${h}" width="100%" height="190" role="img" aria-label="${escapeHtml(
    computation.barSeries.title
  )}">
    <line x1="${padL}" y1="${padT + plotH}" x2="${w - padR}" y2="${padT + plotH}" stroke="#cbd5e1" stroke-width="1"/>
    ${pts
      .map((p, i) => {
        const bh = Math.max(2, (p.value / maxVal) * plotH);
        const x = padL + i * barStep + (barStep - barW) / 2;
        const y = padT + plotH - bh;
        const shortLbl = p.label.length > 11 ? `${p.label.slice(0, 10)}…` : p.label;
        return `
          <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${bh.toFixed(
            1
          )}" rx="4" fill="#4f46e5"/>
          <text x="${(x + barW / 2).toFixed(1)}" y="${(y - 5).toFixed(
            1
          )}" text-anchor="middle" font-size="10" font-weight="600" fill="#131b2e">${p.value}${escapeHtml(
            computation.barSeries.valueSuffix
          )}</text>
          <text x="${(x + barW / 2).toFixed(1)}" y="${h - 12}" text-anchor="middle" font-size="10" fill="#475569">${escapeHtml(
            shortLbl
          )}</text>`;
      })
      .join('')}
  </svg>`;
}

export function downloadStandaloneHtmlReport(params: {
  fileName: string;
  language: Language;
  report: ReportData;
  computation: DashboardComputation | null;
  currencySymbol: string;
  activeJoin?: ActiveJoinConfig | null;
}): void {
  const { fileName, language, report, computation, currencySymbol, activeJoin } = params;

  const kpiCardsHtml = computation
    ? `<div class="kpi-grid">${computation.kpis
        .map(
          (k) => `
      <div class="kpi-card">
        <div class="kpi-label">${escapeHtml(k.label)}</div>
        <div class="kpi-val">${escapeHtml(k.value)}</div>
        <div class="kpi-sub">${escapeHtml(k.subtext)}</div>
      </div>`
        )
        .join('')}</div>`
    : '';

  const chartsHtml = computation
    ? `<div class="chart-grid">
        <div class="card">
          <div class="card-head">
            <h3>${escapeHtml(computation.lineSeries.title)}</h3>
            <span class="badge">${escapeHtml(computation.lineSeries.primaryLabel)} vs ${escapeHtml(
              computation.lineSeries.secondaryLabel
            )}</span>
          </div>
          ${buildInlineLineSvg(computation)}
        </div>
        <div class="card">
          <div class="card-head">
            <h3>${escapeHtml(computation.barSeries.title)}</h3>
            <span class="badge">${escapeHtml(computation.barSeries.subtitle)}</span>
          </div>
          ${buildInlineBarSvg(computation)}
        </div>
      </div>`
    : '';

  const tableHtml =
    computation && computation.tableData.rows.length > 0
      ? `<section>
          <h2>${escapeHtml(computation.tableData.title)}</h2>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Segment</th>
                  <th>Channel</th>
                  <th class="num">Spend</th>
                  <th class="num">Revenue</th>
                  <th class="num">ROAS</th>
                  <th class="num">CTR</th>
                </tr>
              </thead>
              <tbody>
                ${computation.tableData.rows
                  .map(
                    (r) => `
                  <tr>
                    <td>${escapeHtml(r.name)}</td>
                    <td>${escapeHtml(r.channel || '-')}</td>
                    <td class="num">${escapeHtml(currencySymbol)}${Math.round(r.spend).toLocaleString()}</td>
                    <td class="num">${escapeHtml(currencySymbol)}${Math.round(r.revenue).toLocaleString()}</td>
                    <td class="num">${r.roas.toFixed(2)}x</td>
                    <td class="num">${r.ctr.toFixed(2)}%</td>
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </section>`
      : '';

  const insightsHtml =
    computation && computation.insights.length > 0
      ? `<section>
          <h2>Code-Verified Insights</h2>
          <div class="insight-grid">
            ${computation.insights
              .map(
                (ins) => `
              <div class="card">
                <div class="card-head">
                  <strong>${escapeHtml(ins.title)}</strong>
                  <span class="conf conf-${ins.confidence.toLowerCase()}">${escapeHtml(
                    ins.confidence
                  )} Confidence</span>
                </div>
                <p style="margin:8px 0;font-size:14px;">${escapeHtml(ins.explanation)}</p>
                <div style="font-size:11px;color:#475569;">${escapeHtml(
                  ins.confidenceNote
                )} · Numbers calculated by DuckDB SQL.</div>
              </div>`
              )
              .join('')}
          </div>
        </section>`
      : '';

  const sqlAppendixHtml = computation
    ? `<section>
        <h2>SQL Verification Appendix</h2>
        ${
          activeJoin?.status === 'accepted'
            ? `<div class="sql-box"><strong>Saved Combine SQL View (${escapeHtml(
                activeJoin.viewName
              )} — ${activeJoin.matchPercentage}% match)</strong><pre>${escapeHtml(
                activeJoin.viewSql
              )}</pre></div>`
            : ''
        }
        <div class="sql-box"><strong>${escapeHtml(
          computation.lineSeries.title
        )}</strong><pre>${escapeHtml(computation.lineSeries.verification.sql)}</pre></div>
        <div class="sql-box"><strong>${escapeHtml(
          computation.barSeries.title
        )}</strong><pre>${escapeHtml(computation.barSeries.verification.sql)}</pre></div>
      </section>`
    : '';

  const html = `<!doctype html>
<html lang="${escapeHtml(language)}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtml(report.title)}</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; background:#f8fafc; color:#131b2e; margin:0; padding:32px 16px; line-height:1.55; }
  .wrap { max-width: 960px; margin: 0 auto; background:#ffffff; border:1px solid #e2e8f0; border-radius:16px; padding:32px; box-shadow:0 4px 20px rgba(15,23,42,0.04); }
  h1 { margin:0 0 6px 0; font-size:26px; }
  .meta { color:#475569; font-size:13px; margin-bottom:18px; }
  .banner { background:#ffedd5; color:#7c2d12; padding:10px 14px; border-radius:8px; font-size:13px; margin-bottom:24px; border:1px solid #fed7aa; }
  h2 { font-size:18px; margin:28px 0 12px 0; padding-bottom:6px; border-bottom:1px solid #e2e8f0; }
  h3 { font-size:14px; margin:0; }
  .kpi-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(190px,1fr)); gap:14px; margin-bottom:22px; }
  .kpi-card { border:1px solid #e2e8f0; border-radius:12px; padding:14px 16px; background:#faf8ff; }
  .kpi-label { font-size:12px; color:#475569; font-weight:600; }
  .kpi-val { font-size:24px; font-weight:700; color:#4f46e5; margin:4px 0; font-variant-numeric:tabular-nums; }
  .kpi-sub { font-size:11px; color:#64748b; }
  .chart-grid, .insight-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(320px,1fr)); gap:16px; }
  .card { border:1px solid #e2e8f0; border-radius:12px; padding:16px; background:#ffffff; }
  .card-head { display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:10px; }
  .badge { font-size:11px; color:#4f46e5; background:#eef2ff; padding:2px 8px; border-radius:6px; font-weight:600; }
  .conf { font-size:11px; padding:2px 8px; border-radius:6px; font-weight:600; }
  .conf-high { background:#dcfce7; color:#166534; }
  .conf-medium { background:#fef3c7; color:#92400e; }
  .conf-low { background:#fee2e2; color:#991b1b; }
  .table-wrap { overflow-x:auto; border:1px solid #e2e8f0; border-radius:10px; }
  table { width:100%; border-collapse:collapse; font-size:13px; }
  th, td { padding:10px 12px; border-bottom:1px solid #e2e8f0; text-align:left; }
  th { background:#f8fafc; font-size:11px; text-transform:uppercase; color:#475569; }
  .num { text-align:right; font-variant-numeric:tabular-nums; }
  .notes, .sql-box { background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:12px 14px; font-size:12px; margin-bottom:10px; }
  pre { margin:8px 0 0 0; white-space:pre-wrap; font-family:ui-monospace,SFMono-Regular,Menlo,monospace; font-size:11.5px; color:#1e293b; }
  .footer { margin-top:28px; padding-top:14px; border-top:1px solid #e2e8f0; font-size:11px; color:#64748b; display:flex; justify-content:space-between; flex-wrap:wrap; gap:8px; }
</style>
</head>
<body>
  <div class="wrap">
    <h1>${escapeHtml(report.title)}</h1>
    <div class="meta">Source: ${escapeHtml(fileName)} · ${report.rowCount.toLocaleString()} rows verified via DuckDB-WASM · Generated ${escapeHtml(
      new Date(report.lastGenerated || Date.now()).toLocaleString()
    )}</div>
    <div class="banner">Standalone offline HTML report. All numbers and charts were computed deterministically by code; narrative text should be reviewed before sharing.</div>

    ${kpiCardsHtml}

    <section>
      <h2>Overview</h2>
      <p>${escapeHtml(report.overview).replace(/\n/g, '<br/>')}</p>
    </section>

    ${chartsHtml}

    <section>
      <h2>Key Findings</h2>
      <p>${escapeHtml(report.keyFindings).replace(/\n/g, '<br/>')}</p>
    </section>

    ${insightsHtml}
    ${tableHtml}

    <section>
      <h2>Recommendations</h2>
      <p>${escapeHtml(report.recommendations).replace(/\n/g, '<br/>')}</p>
    </section>

    <section>
      <h2>Data Notes</h2>
      <div class="notes">${escapeHtml(report.dataNotes).replace(/\n/g, '<br/>')}</div>
    </section>

    ${sqlAppendixHtml}

    <div class="footer">
      <span>Generated by InsightAI — 100% Client-Side Analytics</span>
      <span>Zero server uploads · Original data never modified</span>
    </div>
  </div>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  triggerDownload(blob, `${sanitizeFilename(report.title || fileName)}_shareable_report.html`);
}
