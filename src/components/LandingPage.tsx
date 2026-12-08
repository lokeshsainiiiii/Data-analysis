import React, { useState } from 'react';
import { t } from '../i18n/translations';
import { Language, ThemeMode } from '../types/insight';

interface LandingPageProps {
  language: Language;
  onToggleLanguage: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onTryDemo: () => void;
  onConnectData: () => void;
  onOpenLegalModal: (type: 'privacy' | 'terms') => void;
  onOpenSupport: () => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  language,
  onToggleLanguage,
  theme,
  onToggleTheme,
  onTryDemo,
  onConnectData,
  onOpenLegalModal,
  onOpenSupport,
}) => {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const isHi = language === 'hi';

  const steps = isHi
    ? [
        {
          num: 'चरण 01',
          title: 'कनेक्ट',
          icon: 'cable',
          desc: 'CSV/Excel अपलोड करें या स्टोर व विज्ञापन एक्सपोर्ट लोकल में लोड करें।',
        },
        {
          num: 'चरण 02',
          title: 'क्लीन',
          icon: 'cleaning_services',
          desc: 'डुप्लीकेट, मिश्रित तिथियाँ और मुद्रा चिह्न त्रुटियाँ स्वतः पहचानें।',
        },
        {
          num: 'चरण 03',
          title: 'समझें',
          icon: 'psychology',
          desc: 'सरल हिंदी या अंग्रेजी में पूछें; DuckDB SQL सटीक गणित करता है।',
        },
        {
          num: 'चरण 04',
          title: 'खोजें',
          icon: 'insights',
          desc: 'शीर्ष कैंपेन, व्यर्थ विज्ञापन खर्च और SKU विसंगतियाँ पकड़ें।',
        },
        {
          num: 'चरण 05',
          title: 'रिपोर्ट',
          icon: 'summarize',
          desc: 'कोड-सत्यापित आंकड़ों के साथ PowerPoint, HTML या PDF एक्सपोर्ट करें।',
        },
      ]
    : [
        {
          num: 'STEP 01',
          title: 'Connect',
          icon: 'cable',
          desc: 'Upload CSV/Excel or load your store & ad exports locally.',
        },
        {
          num: 'STEP 02',
          title: 'Clean',
          icon: 'cleaning_services',
          desc: 'Auto-detect duplicates, mixed dates, and currency mismatches.',
        },
        {
          num: 'STEP 03',
          title: 'Understand',
          icon: 'psychology',
          desc: 'Ask questions in plain English or Hindi; DuckDB SQL computes the math.',
        },
        {
          num: 'STEP 04',
          title: 'Discover',
          icon: 'insights',
          desc: 'Spot winning campaigns, wasted ad spend, and SKU anomalies.',
        },
        {
          num: 'STEP 05',
          title: 'Report',
          icon: 'summarize',
          desc: 'Export clean PDF, PowerPoint, and HTML reports with code-verified numbers.',
        },
      ];

  const sources = [
    { name: 'Google Ads', icon: 'ads_click', color: 'text-primary dark:text-inverse-primary' },
    { name: 'Meta Ads', icon: 'campaign', color: 'text-primary dark:text-inverse-primary' },
    { name: 'GA4', icon: 'bar_chart', color: 'text-tertiary dark:text-tertiary-fixed-dim' },
    { name: 'Shopify', icon: 'storefront', color: 'text-secondary dark:text-secondary-fixed' },
    { name: 'Google Sheets', icon: 'table_chart', color: 'text-secondary dark:text-secondary-fixed' },
    { name: 'CSV / Excel', icon: 'description', color: 'text-on-surface-variant dark:text-surface-variant' },
  ];

  const faqs = isHi
    ? [
        {
          q: 'InsightAI 100% मुफ़्त कैसे है?',
          a: 'क्योंकि सारा डेटा प्रोसेसिंग, क्लीनिंग और SQL गणना सीधे आपके ब्राउज़र में DuckDB-WASM से होती है—हम क्लाउड डेटा वेयरहाउस नहीं चलाते। सरल व्याख्या के लिए आप अपनी मुफ़्त Gemini API कुंजी जोड़ते हैं।',
        },
        {
          q: 'आप "गणित कोड से, AI से नहीं" क्यों कहते हैं?',
          a: 'लार्ज लैंग्वेज मॉडल जोड़-घटाव में गलती कर सकते हैं। InsightAI ROAS, CPA, सहसंबंध और IQR आउटलायर निकालने के लिए आपके ब्राउज़र में सटीक DuckDB SQL क्वेरी चलाता है, और AI केवल उन सत्यापित संख्याओं को समझाता है।',
        },
        {
          q: 'क्या मेरा स्टोर या विज्ञापन डेटा मेरे डिवाइस से बाहर जाता है?',
          a: 'नहीं। आपकी CSV, Excel शीट्स और साफ टेबल आपके ब्राउज़र की मेमोरी और IndexedDB में रहते हैं। AI व्याख्या मांगने पर केवल कॉलम के नाम, सारांश आंकड़े और अधिकतम 20 सैंपल पंक्तियाँ Gemini को भेजी जाती हैं।',
        },
      ]
    : [
        {
          q: 'How is InsightAI 100% free?',
          a: "Because all data processing, cleaning, and SQL calculations run directly inside your browser using DuckDB-WASM—we don't run cloud data warehouses to store or crunch your files. You simply connect your own free Gemini API key for plain-language explanations.",
        },
        {
          q: 'Why do you say "Math done by code, not AI"?',
          a: 'Large language models can hallucinate when doing arithmetic. InsightAI runs deterministic DuckDB SQL queries and statistical formulas in your browser to calculate ROAS, CPA, correlations, and IQR outliers, and only uses AI to explain those verified numbers.',
        },
        {
          q: 'Does my store or ad data leave my device?',
          a: 'No. Your CSVs, Excel sheets, and cleaned tables stay inside your browser memory and IndexedDB. Only column names, summary statistics, and at most 20 sample rows go to Gemini when you request AI explanations.',
        },
      ];

  return (
    <div className="min-h-screen bg-surface dark:bg-[#131826] text-on-surface dark:text-inverse-on-surface flex flex-col">
      {/* Top Navigation Bar (Strict 3-zone contract) */}
      <header className="sticky top-0 z-50 w-full bg-surface-container-lowest/95 dark:bg-inverse-surface/95 backdrop-blur-md border-b border-outline-variant/60 dark:border-outline/30">
        <div className="flex justify-between items-center gap-8 w-full px-4 md:px-8 max-w-7xl mx-auto h-16">
          {/* Zone 1: Single-element Brand Wordmark */}
          <a
            href="#top"
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0"
          >
            <div className="w-8 h-8 rounded-lg bg-primary-container flex items-center justify-center text-on-primary shadow-xs">
              <span className="material-symbols-outlined text-[20px]">analytics</span>
            </div>
            <span className="text-[18px] font-bold text-on-surface dark:text-inverse-on-surface tracking-tight">
              InsightAI
            </span>
          </a>

          {/* Zone 2: Clean single-line text links */}
          <nav className="hidden md:flex items-center gap-8">
            <a
              href="#how-it-works"
              className="text-[14px] font-medium text-on-surface-variant dark:text-surface-variant hover:text-primary dark:hover:text-inverse-primary transition-colors whitespace-nowrap shrink-0"
            >
              {t(language, 'navHowItWorks')}
            </a>
            <a
              href="#sources"
              className="text-[14px] font-medium text-on-surface-variant dark:text-surface-variant hover:text-primary dark:hover:text-inverse-primary transition-colors whitespace-nowrap shrink-0"
            >
              {t(language, 'navSources')}
            </a>
            <a
              href="#preview"
              className="text-[14px] font-medium text-on-surface-variant dark:text-surface-variant hover:text-primary dark:hover:text-inverse-primary transition-colors whitespace-nowrap shrink-0"
            >
              {t(language, 'navLiveDemo')}
            </a>
            <a
              href="#faq"
              className="text-[14px] font-medium text-on-surface-variant dark:text-surface-variant hover:text-primary dark:hover:text-inverse-primary transition-colors whitespace-nowrap shrink-0"
            >
              {t(language, 'navFaq')}
            </a>
            <button
              type="button"
              onClick={onOpenSupport}
              className="text-[14px] font-medium text-on-surface-variant dark:text-surface-variant hover:text-primary dark:hover:text-inverse-primary transition-colors whitespace-nowrap shrink-0"
            >
              {t(language, 'navKeepFree')}
            </button>
          </nav>

          {/* Zone 3: Trailing Actions */}
          <div className="flex items-center gap-2 md:gap-3 shrink-0">
            <button
              type="button"
              aria-label="Toggle language"
              onClick={onToggleLanguage}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-outline-variant dark:border-outline/50 bg-surface-container-low dark:bg-surface-container-high/10 text-[12px] font-medium text-on-surface dark:text-inverse-on-surface hover:bg-surface-container dark:hover:bg-surface-container-high/20 transition-colors whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[16px]">translate</span>
              <span>{language.toUpperCase()}</span>
            </button>
            <button
              type="button"
              aria-label="Toggle dark mode"
              onClick={onToggleTheme}
              className="p-2 rounded-lg text-on-surface-variant dark:text-surface-variant hover:bg-surface-container-low dark:hover:bg-surface-container-high/20 transition-colors"
            >
              <span className="material-symbols-outlined text-[20px]">
                {theme === 'dark' ? 'light_mode' : 'dark_mode'}
              </span>
            </button>
            <button
              type="button"
              onClick={onConnectData}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary-container hover:bg-primary text-on-primary font-medium text-[14px] shadow-xs transition-all duration-150 whitespace-nowrap shrink-0"
            >
              <span>{t(language, 'connectMyData')}</span>
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Section */}
        <section className="relative overflow-hidden pt-12 pb-16 md:pt-20 md:pb-20 px-4 md:px-8 max-w-7xl mx-auto">
          <div className="max-w-4xl mx-auto text-center">
            <p className="text-[12px] font-semibold tracking-wide text-secondary dark:text-secondary-fixed mb-4">
              {t(language, 'heroBadge')}
            </p>

            <h1 className="text-[32px] md:text-[44px] leading-tight font-bold tracking-tight text-on-surface dark:text-inverse-on-surface mb-5 text-balance">
              {t(language, 'heroTitle')}
            </h1>

            <p className="text-[16px] leading-relaxed text-on-surface-variant dark:text-surface-variant max-w-2xl mx-auto mb-8">
              {t(language, 'heroSubtitle')}
            </p>

            {/* Primary Buttons */}
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3.5 mb-10">
              <button
                type="button"
                onClick={onTryDemo}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-primary-container hover:bg-primary text-on-primary font-medium text-[15px] shadow-sm transition-all duration-150 whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[20px]">play_circle</span>
                <span>{t(language, 'tryDemoData')}</span>
              </button>
              <button
                type="button"
                onClick={onConnectData}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-surface-container-lowest dark:bg-inverse-surface border border-outline-variant dark:border-outline/60 text-on-surface dark:text-inverse-on-surface hover:bg-surface-container-low dark:hover:bg-surface-container-high/10 font-medium text-[15px] transition-all duration-150 whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[20px]">cable</span>
                <span>{t(language, 'connectMyData')}</span>
              </button>
            </div>

            {/* Trust Signals Row (Clean unboxed metadata with typographic separators) */}
            <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[13px] font-medium text-on-surface-variant dark:text-surface-variant">
              <span className="inline-flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[16px] text-secondary dark:text-secondary-fixed">verified</span>
                <span>{t(language, 'badgeMathCode')}</span>
              </span>
              <span aria-hidden="true" className="text-outline-variant">·</span>
              <span className="inline-flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[16px] text-primary dark:text-inverse-primary">lock</span>
                <span>{t(language, 'badgeBrowser')}</span>
              </span>
              <span aria-hidden="true" className="text-outline-variant">·</span>
              <span className="inline-flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[16px] text-primary dark:text-inverse-primary">shield</span>
                <span>{t(language, 'badgeOriginal')}</span>
              </span>
              <span aria-hidden="true" className="text-outline-variant">·</span>
              <span className="inline-flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[16px] text-secondary dark:text-secondary-fixed">payments</span>
                <span>{t(language, 'badgeFree')}</span>
              </span>
            </div>
          </div>
        </section>

        {/* Sample Dashboard Preview Card */}
        <section id="preview" className="px-4 md:px-8 max-w-7xl mx-auto pb-20">
          <div className="rounded-xl bg-surface-container-lowest dark:bg-inverse-surface border border-outline-variant dark:border-outline/50 shadow-sm overflow-hidden">
            {/* Preview Window Topbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 bg-surface-container-low dark:bg-surface-container-high/10 border-b border-outline-variant dark:border-outline/40">
              <div className="flex items-center gap-3">
                <span className="font-medium text-[13px] text-on-surface-variant dark:text-surface-variant">
                  {t(language, 'previewWindowTitle')}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-secondary dark:text-secondary-fixed">
                  <span className="material-symbols-outlined text-[15px] material-symbols-filled">check_circle</span>
                  <span>{t(language, 'previewCodeCalculated')}</span>
                </span>
                <button
                  type="button"
                  onClick={onTryDemo}
                  className="text-[12px] font-semibold text-primary dark:text-inverse-primary hover:underline whitespace-nowrap"
                >
                  {t(language, 'previewOpenDemo')}
                </button>
              </div>
            </div>

            {/* Preview Body */}
            <div className="p-5 md:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left 7 cols: KPI Row + Chart */}
              <div className="lg:col-span-7 space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="p-4 rounded-xl bg-surface-bright dark:bg-surface-container-high/5 border border-outline-variant/80 dark:border-outline/40">
                    <div className="flex items-center justify-between mb-1 text-[12px]">
                      <span className="text-on-surface-variant dark:text-surface-variant">{t(language, 'previewBlendedRoas')}</span>
                      <span className="font-semibold text-secondary dark:text-secondary-fixed tabular-nums">+14.2%</span>
                    </div>
                    <div className="text-[24px] font-bold text-on-surface dark:text-inverse-on-surface tabular-nums">
                      4.28x
                    </div>
                    <div className="text-[12px] text-on-surface-variant dark:text-surface-variant mt-1">
                      {t(language, 'previewRevPerSpend')}
                    </div>
                  </div>
                  <div className="p-4 rounded-xl bg-surface-bright dark:bg-surface-container-high/5 border border-outline-variant/80 dark:border-outline/40">
                    <div className="flex items-center justify-between mb-1 text-[12px]">
                      <span className="text-on-surface-variant dark:text-surface-variant">{t(language, 'previewTotalSpend')}</span>
                      <span className="text-on-surface-variant dark:text-surface-variant">Meta + Google</span>
                    </div>
                    <div className="text-[24px] font-bold text-on-surface dark:text-inverse-on-surface tabular-nums">
                      ₹4,82,500
                    </div>
                    <div className="text-[12px] text-on-surface-variant dark:text-surface-variant mt-1">
                      {t(language, 'previewLast30Days')}
                    </div>
                  </div>
                  <div className="p-4 rounded-xl bg-surface-bright dark:bg-surface-container-high/5 border border-outline-variant/80 dark:border-outline/40">
                    <div className="flex items-center justify-between mb-1 text-[12px]">
                      <span className="text-on-surface-variant dark:text-surface-variant">{t(language, 'previewNetOrders')}</span>
                      <span className="font-semibold text-secondary dark:text-secondary-fixed tabular-nums">+8.6%</span>
                    </div>
                    <div className="text-[24px] font-bold text-on-surface dark:text-inverse-on-surface tabular-nums">
                      1,492
                    </div>
                    <div className="text-[12px] text-on-surface-variant dark:text-surface-variant mt-1">
                      {t(language, 'previewShopifyVerified')}
                    </div>
                  </div>
                </div>

                {/* Looker-style Bar Chart Card */}
                <div className="p-5 rounded-xl bg-surface-bright dark:bg-surface-container-high/5 border border-outline-variant/80 dark:border-outline/40">
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <div>
                      <h3 className="text-[16px] font-semibold text-on-surface dark:text-inverse-on-surface">
                        {t(language, 'previewChannelRoasTitle')}
                      </h3>
                      <p className="text-[13px] text-on-surface-variant dark:text-surface-variant">
                        {t(language, 'previewChannelRoasSub')}
                      </p>
                    </div>
                    <code className="font-mono text-[11px] px-2 py-1 rounded bg-surface-container dark:bg-surface-container-high/20 text-on-surface-variant dark:text-surface-variant">
                      GROUP BY channel
                    </code>
                  </div>
                  <div className="space-y-3.5">
                    <div>
                      <div className="flex justify-between text-[12px] font-medium mb-1">
                        <span>Google Search Ads</span>
                        <span className="font-mono font-semibold text-primary dark:text-inverse-primary tabular-nums">
                          5.12x
                        </span>
                      </div>
                      <div className="w-full h-2.5 rounded-full bg-surface-container dark:bg-surface-container-high/20 overflow-hidden">
                        <div className="h-full rounded-full bg-primary-container" style={{ width: '85%' }} />
                      </div>
                    </div>
                    <div>
                      <div className="flex justify-between text-[12px] font-medium mb-1">
                        <span>Meta Advantage+</span>
                        <span className="font-mono font-semibold text-primary dark:text-inverse-primary tabular-nums">
                          3.94x
                        </span>
                      </div>
                      <div className="w-full h-2.5 rounded-full bg-surface-container dark:bg-surface-container-high/20 overflow-hidden">
                        <div className="h-full rounded-full bg-primary-container/75" style={{ width: '66%' }} />
                      </div>
                    </div>
                    <div>
                      <div className="flex justify-between text-[12px] font-medium mb-1">
                        <span>Meta Retargeting</span>
                        <span className="font-mono font-semibold text-secondary dark:text-secondary-fixed tabular-nums">
                          6.40x
                        </span>
                      </div>
                      <div className="w-full h-2.5 rounded-full bg-surface-container dark:bg-surface-container-high/20 overflow-hidden">
                        <div className="h-full rounded-full bg-secondary" style={{ width: '94%' }} />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right 5 cols: AI Explanation + Code Drawer */}
              <div className="lg:col-span-5 flex flex-col justify-between p-5 rounded-xl bg-surface-container-low dark:bg-surface-container-high/10 border border-outline-variant/80 dark:border-outline/40">
                <div>
                  <div className="flex items-center gap-2 mb-3">
                    <span className="material-symbols-outlined text-[20px] text-primary dark:text-inverse-primary">
                      auto_awesome
                    </span>
                    <h3 className="text-[16px] font-semibold text-on-surface dark:text-inverse-on-surface">
                      {t(language, 'previewAiExplanation')}
                    </h3>
                  </div>
                  <p className="text-[14px] text-on-surface dark:text-inverse-on-surface mb-4 leading-relaxed">
                    {isHi ? (
                      <>
                        इस महीने आपका <strong>ब्लेंडेड ROAS 14.2%</strong> बढ़ा है। Meta Advantage+ से सर्वाधिक ऑर्डर (62%) आए, जबकि <strong>Google Search Ads</strong> ने <strong>5.12x</strong> का उच्च रिटर्न दिया।
                      </>
                    ) : (
                      <>
                        Your <strong>Blended ROAS</strong> improved by <strong>14.2%</strong> this month. While Meta Advantage+ drove the highest volume (62% of orders), <strong>Google Search Ads</strong> delivered a higher return at <strong>5.12x</strong>.
                      </>
                    )}
                  </p>
                  <div className="p-3 rounded-lg bg-tertiary-fixed/50 dark:bg-tertiary/20 border border-tertiary-fixed-dim/60 mb-4">
                    <div className="flex items-start gap-2">
                      <span className="material-symbols-outlined text-[18px] text-tertiary dark:text-tertiary-fixed-dim mt-0.5">
                        warning
                      </span>
                      <p className="text-[13px] text-on-tertiary-fixed-variant dark:text-tertiary-fixed">
                        {isHi ? (
                          <>
                            <strong>विसंगति मिली:</strong> क्लीन चरण के दौरान डुप्लीकेट ऑर्डर ID और खाली खर्च मान स्वतः चिह्नित किए गए।
                          </>
                        ) : (
                          <>
                            <strong>Anomaly detected:</strong> Duplicate order IDs and missing spend values were flagged automatically during the Clean step.
                          </>
                        )}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Code Verification Block */}
                <div className="rounded-lg bg-surface-container-lowest dark:bg-inverse-surface border border-outline-variant dark:border-outline/50 p-3.5">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-semibold text-on-surface-variant dark:text-surface-variant">
                      {t(language, 'previewVerifiedCalc')}
                    </span>
                    <span className="material-symbols-outlined text-[16px] text-secondary">terminal</span>
                  </div>
                  <pre className="font-mono text-[12px] text-on-surface dark:text-inverse-on-surface overflow-x-auto">
                    <code>{`SELECT ROUND(SUM(revenue) / SUM(spend), 2) AS roas\nFROM working_data;\n-- Output: 4.28x`}</code>
                  </pre>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 5-Step "How it works" Horizontal Flow */}
        <section id="how-it-works" className="py-14 px-4 md:px-8 max-w-7xl mx-auto">
          <div className="text-center max-w-2xl mx-auto mb-10">
            <h2 className="text-[24px] font-semibold text-on-surface dark:text-inverse-on-surface mb-2">
              {t(language, 'howItWorks')}
            </h2>
            <p className="text-[14px] text-on-surface-variant dark:text-surface-variant">
              {t(language, 'howItWorksSub')}
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
            {steps.map((s) => (
              <div
                key={s.num}
                className="p-5 rounded-xl bg-surface-container-lowest dark:bg-inverse-surface border border-outline-variant dark:border-outline/50 shadow-xs"
              >
                <div className="w-10 h-10 rounded-lg bg-surface-container dark:bg-surface-container-high/20 text-primary dark:text-inverse-primary flex items-center justify-center mb-4">
                  <span className="material-symbols-outlined text-[22px]">{s.icon}</span>
                </div>
                <div className="text-[11px] font-semibold text-primary dark:text-inverse-primary mb-1">
                  {s.num}
                </div>
                <h3 className="text-[16px] font-semibold text-on-surface dark:text-inverse-on-surface mb-1.5">
                  {s.title}
                </h3>
                <p className="text-[13px] text-on-surface-variant dark:text-surface-variant leading-relaxed">
                  {s.desc}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Supported Sources Row */}
        <section id="sources" className="py-10 px-4 md:px-8 max-w-7xl mx-auto">
          <div className="p-8 rounded-xl bg-surface-container-low dark:bg-surface-container-high/10 border border-outline-variant/70 dark:border-outline/40 text-center">
            <h2 className="text-[20px] font-semibold text-on-surface dark:text-inverse-on-surface mb-1.5">
              {t(language, 'supportedSources')}
            </h2>
            <p className="text-[13px] text-on-surface-variant dark:text-surface-variant mb-7">
              {t(language, 'supportedSourcesSub')}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
              {sources.map((src) => (
                <button
                  key={src.name}
                  type="button"
                  onClick={onConnectData}
                  className="flex flex-col items-center justify-center gap-2 p-4 rounded-xl bg-surface-container-lowest dark:bg-inverse-surface border border-outline-variant/80 dark:border-outline/40 hover:border-primary transition-colors"
                >
                  <span className={`material-symbols-outlined text-[26px] ${src.color}`}>
                    {src.icon}
                  </span>
                  <span className="text-[13px] font-medium text-on-surface dark:text-inverse-on-surface">
                    {src.name}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Short FAQ Accordion Section */}
        <section id="faq" className="py-14 px-4 md:px-8 max-w-3xl mx-auto">
          <div className="text-center mb-8">
            <h2 className="text-[24px] font-semibold text-on-surface dark:text-inverse-on-surface mb-2">
              {t(language, 'faqTitle')}
            </h2>
            <p className="text-[14px] text-on-surface-variant dark:text-surface-variant">
              {t(language, 'faqSub')}
            </p>
          </div>
          <div className="space-y-3">
            {faqs.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={item.q}
                  className="rounded-xl bg-surface-container-lowest dark:bg-inverse-surface border border-outline-variant dark:border-outline/50 overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full flex items-center justify-between p-5 text-left text-[14px] font-medium text-on-surface dark:text-inverse-on-surface hover:bg-surface-container-low dark:hover:bg-surface-container-high/10 transition-colors"
                  >
                    <span>{item.q}</span>
                    <span
                      className={`material-symbols-outlined text-[20px] text-on-surface-variant transition-transform duration-200 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    >
                      expand_more
                    </span>
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-5 text-[14px] text-on-surface-variant dark:text-surface-variant leading-relaxed">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-surface dark:bg-inverse-surface border-t border-outline-variant dark:border-outline/40">
        <div className="flex flex-col md:flex-row justify-between items-center gap-4 w-full px-8 py-6 max-w-7xl mx-auto">
          <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-4 text-center sm:text-left">
            <span className="text-[13px] text-on-surface-variant dark:text-surface-variant">
              {t(language, 'footerNotice')}
            </span>
            <span className="hidden sm:inline text-outline-variant">·</span>
            <span className="text-[12px] font-medium text-tertiary dark:text-tertiary-fixed-dim">
              {t(language, 'footerVerify')}
            </span>
          </div>
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={onOpenSupport}
              className="text-[12px] font-medium text-on-surface-variant dark:text-surface-variant hover:text-on-surface dark:hover:text-inverse-on-surface transition-colors"
            >
              {t(language, 'keepThisFree')}
            </button>
            <button
              type="button"
              onClick={() => onOpenLegalModal('privacy')}
              className="text-[12px] font-medium text-on-surface-variant dark:text-surface-variant hover:text-on-surface dark:hover:text-inverse-on-surface transition-colors"
            >
              {t(language, 'privacy')}
            </button>
            <button
              type="button"
              onClick={() => onOpenLegalModal('terms')}
              className="text-[12px] font-medium text-on-surface-variant dark:text-surface-variant hover:text-on-surface dark:hover:text-inverse-on-surface transition-colors"
            >
              {t(language, 'terms')}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
