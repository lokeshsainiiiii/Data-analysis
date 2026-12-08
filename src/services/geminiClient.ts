import {
  CleaningStep,
  DatasetProfile,
  InsightCardData,
  Language,
  ReportData,
} from '../types/insight';
import {
  getActiveApiKey,
  getCachedAIResponse,
  getStoredKeys,
  hashRequestPayload,
  setActiveKeySlot,
  setCachedAIResponse,
} from './storage';

export class RateLimitError extends Error {
  constructor(message = 'AI rate limit reached (HTTP 429).') {
    super(message);
    this.name = 'RateLimitError';
  }
}

export class MissingApiKeyError extends Error {
  constructor(message = 'No Gemini API key configured in browser localStorage.') {
    super(message);
    this.name = 'MissingApiKeyError';
  }
}

const GEMINI_MODEL = 'gemini-4-hydrogen';

/**
 * Privacy Rule #2:
 * NEVER send the full dataset to the AI.
 * Strictly send ONLY column names, data types, summary statistics, and at most 20 sample rows.
 */
export function buildSafePrivacyPayload(
  profile: DatasetProfile,
  workingRows: Record<string, string>[]
) {
  const sampleRows = workingRows.slice(0, 20);
  return {
    totalRows: profile.rowCount,
    totalColumns: profile.colCount,
    missingTotal: profile.missingTotal,
    duplicateCount: profile.duplicateCount,
    outlierCount: profile.outlierCount,
    columns: profile.columns.map((c) => ({
      name: c.name,
      type: c.inferredType,
      role: c.role,
      missingCount: c.missingCount,
      uniqueCount: c.uniqueCount,
    })),
    sampleRows, // Strictly <= 20 rows
  };
}

async function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function callGeminiWithRetry(
  taskName: string,
  systemInstruction: string,
  userPrompt: string,
  expectJson = false,
  responseSchema?: Record<string, unknown>
): Promise<string> {
  const apiKey = getActiveApiKey();
  if (!apiKey) {
    throw new MissingApiKeyError();
  }

  const cacheKey = await hashRequestPayload({
    model: GEMINI_MODEL,
    taskName,
    systemInstruction,
    userPrompt,
    expectJson,
    responseSchema: responseSchema ?? null,
  });

  const cached = await getCachedAIResponse(cacheKey);
  if (cached) {
    return cached;
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;
  const body = {
    system_instruction: { parts: [{ text: systemInstruction }] },
    contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
    generationConfig: expectJson
      ? {
          responseMimeType: 'application/json',
          ...(responseSchema ? { responseSchema } : {}),
        }
      : undefined,
  };

  const maxTries = 3;
  let lastErr: Error | null = null;

  for (let attempt = 0; attempt < maxTries; attempt++) {
    const activeKey = getActiveApiKey();
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': activeKey,
      },
      body: JSON.stringify(body),
    });

    if (res.status === 429) {
      lastErr = new RateLimitError('Gemini API returned 429 Too Many Requests.');
      // Exponential backoff + jitter
      if (attempt < maxTries - 1) {
        const baseDelay = Math.pow(2, attempt) * 1000;
        const jitter = Math.random() * 600;
        await sleep(baseDelay + jitter);
        continue;
      }
      // Check if backup key exists and wasn't tried yet
      const { backupKey, activeSlot } = getStoredKeys();
      if (activeSlot === 'primary' && backupKey) {
        setActiveKeySlot('backup');
      }
      throw lastErr;
    }

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Gemini API error (${res.status}): ${errText.slice(0, 200) || res.statusText}`);
    }

    const data = await res.json();
    const text =
      data?.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
    if (!text) {
      throw new Error('Gemini returned an empty response.');
    }

    await setCachedAIResponse(cacheKey, taskName, text);
    return text;
  }

  throw lastErr ?? new RateLimitError();
}

export async function generateDatasetOverviewAI(
  profile: DatasetProfile,
  workingRows: Record<string, string>[],
  lang: Language
): Promise<string> {
  const safePayload = buildSafePrivacyPayload(profile, workingRows);
  const langInstruction =
    lang === 'hi'
      ? 'Write the explanation in clear, natural Hindi (Devanagari script).'
      : 'Write the explanation in plain, concise English.';

  const sys = `You are InsightAI, an analytics explainer. ${langInstruction}
Rules:
- Describe what the dataset tracks, its columns, date span if visible, and main data quality issues to fix before charting.
- NEVER invent or calculate new numbers; only reference numbers present in the provided metadata/sample.
- Keep it to 2–3 crisp sentences.`;

  return callGeminiWithRetry(
    `overview_${lang}`,
    sys,
    JSON.stringify(safePayload),
    false
  );
}

export async function generateCleaningAdviceAI(
  profile: DatasetProfile,
  workingRows: Record<string, string>[],
  steps: CleaningStep[],
  lang: Language
): Promise<{ prioritizedStepIds: string[]; rationale: string }> {
  const safePayload = buildSafePrivacyPayload(profile, workingRows);
  const sys = `You are a data preparation planner. Return valid JSON matching:
{ "prioritizedStepIds": string[], "rationale": string }
Only pick step IDs from the provided steps list. Write rationale in ${lang === 'hi' ? 'Hindi' : 'English'} (1 sentence).`;

  const raw = await callGeminiWithRetry(
    `clean_plan_${lang}`,
    sys,
    JSON.stringify({
      dataset: safePayload,
      availableSteps: steps.map((s) => ({ id: s.id, label: s.label, affectedRows: s.affectedRows })),
    }),
    true
  );

  try {
    return JSON.parse(raw);
  } catch {
    return {
      prioritizedStepIds: steps.map((s) => s.id),
      rationale: 'Recommended standard cleaning sequence.',
    };
  }
}

export async function generateInsightExplanationsAI(
  insights: InsightCardData[],
  lang: Language
): Promise<Record<string, string>> {
  if (insights.length === 0) return {};

  const langNote = lang === 'hi' ? 'Hindi (Devanagari)' : 'plain English';
  const sys = `You are InsightAI. Rewrite ALL provided code-computed insights in ${langNote} in ONE response so a busy ecommerce founder understands them immediately.
CRITICAL: Keep EVERY number, percentage, ROAS, correlation coefficient, and date EXACTLY as computed by code. Never alter or invent numbers.
Return ONLY a JSON array of objects, one for each insight, with this exact shape:
[{ "id": "<insight id>", "explanation": "<1-2 crisp sentences>" }]`;

  const input = insights.map((i) => ({
    id: i.id,
    type: i.type,
    title: i.title,
    computedMetric: i.verification.metricValue,
    computedSummary: i.explanation,
    confidence: i.confidence,
    confidenceNote: i.confidenceNote,
  }));

  const arraySchema = {
    type: 'ARRAY',
    items: {
      type: 'OBJECT',
      properties: {
        id: { type: 'STRING' },
        explanation: { type: 'STRING' },
      },
      required: ['id', 'explanation'],
    },
  };

  const raw = await callGeminiWithRetry(
    `insights_batch_array_${lang}`,
    sys,
    JSON.stringify(input),
    true,
    arraySchema
  );

  try {
    const cleaned = raw
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '');
    const parsed = JSON.parse(cleaned);
    const result: Record<string, string> = {};

    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        if (item && typeof item === 'object' && typeof item.id === 'string' && typeof item.explanation === 'string') {
          result[item.id] = item.explanation.trim();
        }
      }
      return result;
    }

    if (parsed && typeof parsed === 'object') {
      const obj = parsed as Record<string, unknown>;
      if (Array.isArray(obj.insights)) {
        for (const item of obj.insights) {
          if (item && typeof item === 'object' && typeof item.id === 'string' && typeof item.explanation === 'string') {
            result[item.id] = item.explanation.trim();
          }
        }
        return result;
      }
      for (const [k, v] of Object.entries(obj)) {
        if (typeof v === 'string') {
          result[k] = v.trim();
        }
      }
    }
    return result;
  } catch {
    return {};
  }
}

export async function generateSqlForQuestionAI(
  question: string,
  profile: DatasetProfile,
  workingRows: Record<string, string>[]
): Promise<{ sql: string; intentSummary: string }> {
  const safePayload = buildSafePrivacyPayload(profile, workingRows);
  const sys = `You are a DuckDB SQL generator for table "working_data".
Rules:
1. Return ONLY valid JSON: { "sql": "SELECT ...", "intentSummary": "..." }
2. The SQL MUST be a single read-only DuckDB SELECT (or WITH ... SELECT) query on table working_data.
3. Quote column names with double quotes if they contain spaces or special characters.
4. Numeric metric columns are already DOUBLE. Date columns can be parsed with TRY_CAST(col AS DATE) or grouped directly as VARCHAR if already YYYY-MM-DD.
5. Limit results to at most 20 rows.`;

  const raw = await callGeminiWithRetry(
    'ask_sql',
    sys,
    JSON.stringify({ question, schemaAndSample: safePayload }),
    true
  );

  const parsed = JSON.parse(raw);
  return {
    sql: String(parsed.sql || '').trim(),
    intentSummary: String(parsed.intentSummary || ''),
  };
}

export async function explainSqlResultAI(
  question: string,
  sql: string,
  resultRows: Record<string, unknown>[],
  lang: Language
): Promise<string> {
  const sys = `You are InsightAI. Answer the user's question in ${lang === 'hi' ? 'Hindi' : 'plain English'} in 1–2 concise sentences based STRICTLY on the SQL query results below.
Do not invent numbers not present in resultRows.`;

  return callGeminiWithRetry(
    `ask_explain_${lang}`,
    sys,
    JSON.stringify({
      question,
      sql,
      resultRows: resultRows.slice(0, 20),
    }),
    false
  );
}

export async function generateReportNarrativeAI(
  reportInput: {
    fileName: string;
    rowCount: number;
    kpis: { label: string; value: string }[];
    insights: { title: string; explanation: string; confidence: string }[];
    topRows: { name: string; roas: number; spend: number; revenue: number }[];
  },
  lang: Language
): Promise<Pick<ReportData, 'overview' | 'keyFindings' | 'recommendations' | 'dataNotes'>> {
  const sys = `You are InsightAI writing an executive marketing & ecommerce report in ${lang === 'hi' ? 'Hindi' : 'English'}.
Return valid JSON: { "overview": string, "keyFindings": string, "recommendations": string, "dataNotes": string }.
CRITICAL: Use ONLY the exact code-calculated numbers provided. Never invent metrics. Format keyFindings and recommendations as concise bullet/numbered lines separated by newlines.`;

  const raw = await callGeminiWithRetry(
    `report_full_${lang}`,
    sys,
    JSON.stringify(reportInput),
    true
  );

  const parsed = JSON.parse(raw);
  return {
    overview: String(parsed.overview || ''),
    keyFindings: String(parsed.keyFindings || ''),
    recommendations: String(parsed.recommendations || ''),
    dataNotes: String(parsed.dataNotes || ''),
  };
}

export async function regenerateSingleReportSectionAI(
  sectionName: 'overview' | 'keyFindings' | 'recommendations' | 'dataNotes',
  currentData: {
    fileName: string;
    rowCount: number;
    kpis: { label: string; value: string }[];
    insights: { title: string; explanation: string }[];
  },
  lang: Language
): Promise<string> {
  const sys = `You are InsightAI. Rewrite ONLY the "${sectionName}" section of an executive ecommerce report in ${lang === 'hi' ? 'Hindi' : 'English'}.
Use ONLY the verified numbers provided. Return plain text (no markdown code fences).`;

  return callGeminiWithRetry(
    `report_section_${sectionName}_${lang}_${Date.now()}`,
    sys,
    JSON.stringify(currentData),
    false
  );
}
