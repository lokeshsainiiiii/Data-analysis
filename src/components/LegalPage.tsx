import React, { useState } from 'react';
import { t } from '../i18n/translations';
import { Language, ThemeMode } from '../types/insight';

interface LegalPageProps {
  activeTab: 'privacy' | 'terms';
  onChangeTab: (tab: 'privacy' | 'terms') => void;
  language: Language;
  onToggleLanguage: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onBack: () => void;
  onDeleteAllBrowserData: () => Promise<void>;
}

export const LegalPage: React.FC<LegalPageProps> = ({
  activeTab,
  onChangeTab,
  language,
  onToggleLanguage,
  theme,
  onToggleTheme,
  onBack,
  onDeleteAllBrowserData,
}) => {
  const [confirmErase, setConfirmErase] = useState(false);
  const [erasedNotice, setErasedNotice] = useState(false);

  const isHi = language === 'hi';

  return (
    <div className="min-h-screen bg-surface dark:bg-[#131826] text-on-surface dark:text-inverse-on-surface flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-40 w-full bg-surface-container-lowest/95 dark:bg-inverse-surface/95 backdrop-blur-md border-b border-outline-variant/60 dark:border-outline/30">
        <div className="flex justify-between items-center gap-8 w-full px-4 md:px-8 max-w-5xl mx-auto h-16">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-[14px] font-semibold text-primary dark:text-inverse-primary hover:underline whitespace-nowrap shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]">arrow_back</span>
            <span>{t(language, 'backToApp')}</span>
          </button>

          <div className="flex items-center p-1 rounded-lg bg-surface-container-low dark:bg-[#1b2234] border border-outline-variant/70 dark:border-outline/40">
            <button
              type="button"
              onClick={() => onChangeTab('privacy')}
              className={`px-3 py-1.5 rounded-md text-[12px] font-medium transition-colors whitespace-nowrap ${
                activeTab === 'privacy'
                  ? 'bg-surface-container-lowest dark:bg-inverse-surface text-primary dark:text-inverse-primary font-semibold shadow-xs'
                  : 'text-on-surface-variant dark:text-surface-variant'
              }`}
            >
              {t(language, 'privacy')}
            </button>
            <button
              type="button"
              onClick={() => onChangeTab('terms')}
              className={`px-3 py-1.5 rounded-md text-[12px] font-medium transition-colors whitespace-nowrap ${
                activeTab === 'terms'
                  ? 'bg-surface-container-lowest dark:bg-inverse-surface text-primary dark:text-inverse-primary font-semibold shadow-xs'
                  : 'text-on-surface-variant dark:text-surface-variant'
              }`}
            >
              {t(language, 'terms')}
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              aria-label="Toggle language"
              onClick={onToggleLanguage}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-outline-variant dark:border-outline/50 text-[12px] font-medium text-on-surface dark:text-inverse-on-surface hover:bg-surface-container-low whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[16px]">translate</span>
              <span>{language.toUpperCase()}</span>
            </button>
            <button
              type="button"
              aria-label="Toggle dark mode"
              onClick={onToggleTheme}
              className="p-2 rounded-lg text-on-surface-variant dark:text-surface-variant hover:bg-surface-container-low"
            >
              <span className="material-symbols-outlined text-[20px]">
                {theme === 'dark' ? 'light_mode' : 'dark_mode'}
              </span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-4xl mx-auto px-4 md:px-8 py-10 pb-20 space-y-8">
        {activeTab === 'privacy' ? (
          <>
            {/* Header */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-[12px] text-on-surface-variant dark:text-surface-variant">
                <span>{isHi ? 'अंतिम अद्यतन: दिसंबर 2025' : 'Last updated: December 2025'}</span>
                <span aria-hidden="true">·</span>
                <span>{isHi ? 'भारत DPDP अधिनियम 2023 के अनुरूप' : 'Aligned with India DPDP Act, 2023'}</span>
              </div>
              <h1 className="text-[28px] md:text-[36px] font-bold tracking-tight text-on-surface dark:text-inverse-on-surface text-balance">
                {isHi ? 'गोपनीयता नीति (Privacy Policy)' : 'Privacy Policy'}
              </h1>
            </div>

            {/* Plain-Language Summary First */}
            <section className="rounded-xl bg-surface-container-lowest dark:bg-inverse-surface border border-outline-variant dark:border-outline/50 p-6 space-y-4">
              <div className="flex items-center gap-2 text-secondary dark:text-secondary-fixed text-[13px] font-semibold">
                <span className="material-symbols-outlined text-[18px]">shield_lock</span>
                <span>{isHi ? 'सरल शब्दों में सारांश (पहले पढ़ें)' : 'Plain-Language Summary (Read This First)'}</span>
              </div>
              <ul className="space-y-2.5 text-[14px] text-on-surface dark:text-inverse-on-surface leading-relaxed list-disc pl-5">
                <li>
                  {isHi
                    ? 'आपका पूरा डेटा आपके अपने ब्राउज़र के भीतर (DuckDB-WASM और IndexedDB) प्रोसेस होता है। आपकी CSV या Excel फ़ाइलें कभी किसी InsightAI सर्वर पर अपलोड नहीं होतीं।'
                    : 'All of your data is processed locally inside your web browser using DuckDB-WASM and IndexedDB. Your CSV, Excel, or Google Sheets files are never uploaded to any InsightAI server.'}
                </li>
                <li>
                  {isHi
                    ? 'जब आप वैकल्पिक रूप से अपनी Gemini API कुंजी दर्ज करते हैं, तो AI को केवल कॉलम के नाम, डेटा प्रकार, सारांश आंकड़े और अधिकतम 20 सैंपल पंक्तियाँ भेजी जाती हैं—पूरा डेटासेट कभी नहीं।'
                    : 'If you optionally add your own Gemini API key, only column names, data types, summary statistics, and at most 20 sample rows are sent directly from your browser to Google Gemini—never your full dataset.'}
                </li>
                <li>
                  {isHi
                    ? 'आपकी API कुंजियाँ और सेव किए गए प्रोजेक्ट केवल आपके डिवाइस पर रहते हैं। आप एक क्लिक से सारा ब्राउज़र डेटा स्थायी रूप से हटा सकते हैं।'
                    : 'Your API keys and saved projects live solely on your device. You can permanently erase everything in one click at any time.'}
                </li>
                <li>
                  {isHi
                    ? 'AI द्वारा लिखे गए निष्कर्षों में त्रुटि हो सकती है—निर्णय लेने से पहले हमेशा "इसकी गणना कैसे हुई?" ड्रॉअर से संख्याओं और SQL की जांच करें।'
                    : 'AI explanations can make mistakes—always verify figures in the "How was this calculated?" SQL drawer before relying on them.'}
                </li>
              </ul>
            </section>

            {/* Detailed Sections */}
            <div className="space-y-6 text-[14px] text-on-surface-variant dark:text-surface-variant leading-relaxed">
              <section className="space-y-2 border-b border-outline-variant/60 dark:border-outline/30 pb-6">
                <h2 className="text-[18px] font-semibold text-on-surface dark:text-inverse-on-surface">
                  {isHi ? '1. ब्राउज़र-आधारित प्रोसेसिंग और मूल डेटा सुरक्षा' : '1. Browser-Only Processing & Immutable Original Data'}
                </h2>
                <p>
                  {isHi
                    ? 'InsightAI एक क्लाइंट-साइड एप्लिकेशन है। फ़ाइल पार्सिंग (Papaparse / SheetJS), डेटा प्रोफ़ाइलिंग, क्लीनिंग, टेबल जॉइन और सभी डैशबोर्ड गणनाएं आपके ब्राउज़र की मेमोरी में DuckDB-WASM द्वारा चलती हैं। आपका मूल डेटा "original_data" के रूप में अपरिवर्तित रहता है और सभी सुधार "working_data" कॉपी पर होते हैं।'
                    : 'InsightAI operates client-side. File parsing (Papaparse / SheetJS), profiling, cleaning, table joins, and every KPI or chart calculation run inside your browser via DuckDB-WASM. Your uploaded rows remain immutable in original_data while cleaning rules operate strictly on a working_data copy.'}
                </p>
              </section>

              <section className="space-y-2 border-b border-outline-variant/60 dark:border-outline/30 pb-6">
                <h2 className="text-[18px] font-semibold text-on-surface dark:text-inverse-on-surface">
                  {isHi ? '2. Google Drive और Google Sheets अनुमतियाँ (केवल drive.file)' : '2. Google Drive & Sheets Permissions (Strict drive.file Scope)'}
                </h2>
                <p>
                  {isHi
                    ? 'यदि आप Google Drive से फ़ाइल चुनते हैं या किसी चार्ट का डेटा Google Sheets में सत्यापित करते हैं, तो हम केवल संकीर्ण "https://www.googleapis.com/auth/drive.file" अनुमति का अनुरोध करते हैं। हम केवल उन्हीं फ़ाइलों तक पहुँच सकते हैं जिन्हें आप स्पष्ट रूप से चुनते हैं या बनाते हैं। OAuth टोकन केवल ब्राउज़र मेमोरी में रहता है और पेज रिफ्रेश करने पर हट जाता है।'
                    : 'If you import files from Google Drive or export a chart using "Verify in Sheets", InsightAI requests only the narrow https://www.googleapis.com/auth/drive.file scope. InsightAI can only access files you explicitly pick or create—never your broader Drive. Your OAuth token is kept strictly in memory and is never saved to localStorage or sent to any third-party backend.'}
                </p>
              </section>

              <section className="space-y-3 border-b border-outline-variant/60 dark:border-outline/30 pb-6">
                <h2 className="text-[18px] font-semibold text-on-surface dark:text-inverse-on-surface">
                  {isHi
                    ? '3. भारत के डिजिटल पर्सनल डेटा प्रोटेक्शन (DPDP) अधिनियम, 2023 का अनुपालन'
                    : "3. Compliance with India's Digital Personal Data Protection (DPDP) Act, 2023"}
                </h2>
                <p>
                  {isHi
                    ? 'InsightAI को भारत के DPDP अधिनियम, 2023 के सिद्धांतों (डेटा मिनिमाइज़ेशन, उद्देश्य सीमा, और डेटा प्रिंसिपल अधिकार) को ध्यान में रखकर डिज़ाइन किया गया है:'
                    : 'InsightAI is engineered from the ground up around the core principles of India’s Digital Personal Data Protection (DPDP) Act, 2023:'}
                </p>
                <ul className="list-disc pl-5 space-y-1.5">
                  <li>
                    <strong className="text-on-surface dark:text-inverse-on-surface">
                      {isHi ? 'डेटा मिनिमाइज़ेशन और कोई बैकएंड संग्रहण नहीं:' : 'Data Minimization & Zero Server Storage:'}
                    </strong>{' '}
                    {isHi
                      ? 'हम आपके नाम, ग्राहक ID, फ़ोन, ईमेल या ऑर्डर विवरण जैसे व्यक्तिगत डेटा को अपने सर्वर पर एकत्र, संग्रहीत या संसाधित नहीं करते। यदि आपके डेटासेट में ग्राहक व्यक्तिगत डेटा (PII) है, तो वह पूरी तरह आपके अपने डिवाइस पर रहता है।'
                      : 'We do not collect, store, or host user datasets on InsightAI servers. Any customer names, emails, or order records inside your spreadsheets remain strictly on your local machine.'}
                  </li>
                  <li>
                    <strong className="text-on-surface dark:text-inverse-on-surface">
                      {isHi ? 'स्पष्ट सहमति और उद्देश्य सीमा:' : 'Explicit Consent & Purpose Limitation:'}
                    </strong>{' '}
                    {isHi
                      ? 'AI व्याख्या और Google Drive कनेक्शन वैकल्पिक हैं और केवल तभी चलते हैं जब आप अपनी API कुंजी जोड़ते हैं या स्पष्ट रूप से अनुमति देते हैं। आप डेटा भेजने से पहले हमेशा केवल स्कीमा + 20 पंक्तियों तक का दायरा देख सकते हैं।'
                      : 'Optional AI commentary and Google Drive access activate only upon explicit action (providing your own API key or signing in via Google OAuth). You are advised not to include sensitive personal identifiers in the 20-row sample if sharing with an external LLM API.'}
                  </li>
                  <li>
                    <strong className="text-on-surface dark:text-inverse-on-surface">
                      {isHi ? 'डेटा हटाने और सुधार का अधिकार (Right to Erasure):' : 'Right to Access, Correction & Erasure:'}
                    </strong>{' '}
                    {isHi
                      ? 'DPDP अधिनियम के अंतर्गत आप किसी भी समय अपना सारा स्थानीय डेटा मिटा सकते हैं।'
                      : 'Under DPDP Data Principal rights, you retain full ownership and can erase all locally stored projects, cached AI responses, and API keys instantly below or in Settings.'}
                  </li>
                  <li>
                    <strong className="text-on-surface dark:text-inverse-on-surface">
                      {isHi ? 'शिकायत निवारण संपर्क (Grievance Officer):' : 'Grievance Contact:'}
                    </strong>{' '}
                    {isHi
                      ? 'गोपनीयता से जुड़े प्रश्नों के लिए संपर्क करें: privacy@insightai.example'
                      : 'For privacy inquiries or DPDP grievance requests, contact: privacy@insightai.example'}
                  </li>
                </ul>

                {/* Instant DPDP Erasure Control */}
                <div className="pt-2">
                  {erasedNotice && (
                    <div className="p-3 rounded-lg bg-secondary-container/60 text-on-secondary-container text-[13px] font-medium mb-3">
                      {isHi
                        ? 'इस ब्राउज़र से सभी प्रोजेक्ट, कैश और API कुंजियाँ सफलतापूर्वक हटा दी गई हैं।'
                        : 'All saved projects, cached AI responses, and API keys have been erased from this browser.'}
                    </div>
                  )}
                  {!confirmErase ? (
                    <button
                      type="button"
                      onClick={() => setConfirmErase(true)}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-error/40 text-error dark:text-error-container hover:bg-error-container/30 text-[13px] font-medium transition-colors"
                    >
                      <span className="material-symbols-outlined text-[18px]">delete_forever</span>
                      <span>{t(language, 'deleteAllBrowserData')}</span>
                    </button>
                  ) : (
                    <div className="p-4 rounded-xl bg-error-container text-on-error-container space-y-3">
                      <p className="text-[13px] font-medium">{t(language, 'deleteAllConfirmText')}</p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            await onDeleteAllBrowserData();
                            setConfirmErase(false);
                            setErasedNotice(true);
                          }}
                          className="px-3.5 py-1.5 rounded-lg bg-error text-on-error text-[12px] font-semibold"
                        >
                          {t(language, 'confirmDeleteEverything')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmErase(false)}
                          className="px-3.5 py-1.5 rounded-lg bg-white/85 text-on-surface text-[12px] font-medium"
                        >
                          {t(language, 'cancelBtn')}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </section>
            </div>
          </>
        ) : (
          <>
            {/* Terms Header */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-[12px] text-on-surface-variant dark:text-surface-variant">
                <span>{isHi ? 'अंतिम अद्यतन: दिसंबर 2025' : 'Last updated: December 2025'}</span>
                <span aria-hidden="true">·</span>
                <span>{isHi ? '100% मुफ़्त ब्राउज़र टूल' : '100% Free Browser-Based Tool'}</span>
              </div>
              <h1 className="text-[28px] md:text-[36px] font-bold tracking-tight text-on-surface dark:text-inverse-on-surface text-balance">
                {isHi ? 'उपयोग की शर्तें (Terms of Use)' : 'Terms of Use'}
              </h1>
            </div>

            {/* Plain-Language Summary First */}
            <section className="rounded-xl bg-surface-container-lowest dark:bg-inverse-surface border border-outline-variant dark:border-outline/50 p-6 space-y-4">
              <div className="flex items-center gap-2 text-tertiary dark:text-tertiary-fixed-dim text-[13px] font-semibold">
                <span className="material-symbols-outlined text-[18px]">fact_check</span>
                <span>{isHi ? 'सरल शब्दों में सारांश (पहले पढ़ें)' : 'Plain-Language Summary (Read This First)'}</span>
              </div>
              <ul className="space-y-2.5 text-[14px] text-on-surface dark:text-inverse-on-surface leading-relaxed list-disc pl-5">
                <li>
                  {isHi
                    ? 'InsightAI व्यावसायिक, व्यक्तिगत और शैक्षिक विश्लेषण के लिए बिना किसी शुल्क के उपलब्ध है।'
                    : 'InsightAI is free to use for personal, commercial, and agency analytics without subscriptions.'}
                </li>
                <li>
                  {isHi
                    ? 'सभी गणितीय गणनाएं आपके ब्राउज़र में कोड (DuckDB SQL) द्वारा होती हैं, लेकिन AI द्वारा लिखी गई टिप्पणियाँ या सुझाई गई SQL क्वेरी गलत हो सकती हैं। किसी भी निर्णय या रिपोर्ट से पहले हमेशा डेटा सत्यापित करें।'
                    : 'All math is calculated by deterministic code in your browser, but AI-written summaries and draft SQL queries can still be wrong. Always verify figures before making budget or business decisions.'}
                </li>
                <li>
                  {isHi
                    ? 'आप अपने डेटा और उपयोग की जाने वाली API कुंजियों के लिए पूरी तरह स्वयं जिम्मेदार हैं।'
                    : 'You retain 100% ownership and responsibility for the datasets you load and the API keys you supply.'}
                </li>
              </ul>
            </section>

            {/* Detailed Terms */}
            <div className="space-y-6 text-[14px] text-on-surface-variant dark:text-surface-variant leading-relaxed">
              <section className="space-y-2 border-b border-outline-variant/60 dark:border-outline/30 pb-6">
                <h2 className="text-[18px] font-semibold text-on-surface dark:text-inverse-on-surface">
                  {isHi ? '1. सेवा की प्रकृति और AI सत्यापन' : '1. Service Nature & Mandatory Verification of AI Output'}
                </h2>
                <p>
                  {isHi
                    ? 'InsightAI को "जैसा है" (as-is) आधार पर प्रदान किया जाता है। जबकि डैशबोर्ड के KPI, ROAS, CAC, LTV और सहसंबंध DuckDB-WASM द्वारा गिने जाते हैं, AI द्वारा उत्पन्न टेक्स्ट, डेटा अवलोकन और "अपने डेटा से पूछें" (Ask your data) क्वेरी अनुमान पर आधारित हो सकती हैं। प्रत्येक चार्ट और इनसाइट पर उपलब्ध "इसकी गणना कैसे हुई?" बटन के माध्यम से अंतर्निहित SQL और पंक्तियों को सत्यापित करना उपयोगकर्ता की जिम्मेदारी है।'
                    : 'InsightAI is provided on an "as-is" basis. While dashboard KPIs, ROAS, CAC, LTV, and statistical correlations are executed deterministically in DuckDB-WASM, AI-generated narratives and natural-language SQL suggestions may misinterpret ambiguous column names or business context. You must verify all findings via the "How was this calculated?" drawer or "Verify in Sheets" before acting on or publishing reports.'}
                </p>
              </section>

              <section className="space-y-2 border-b border-outline-variant/60 dark:border-outline/30 pb-6">
                <h2 className="text-[18px] font-semibold text-on-surface dark:text-inverse-on-surface">
                  {isHi ? '2. अपनी API कुंजी और तृतीय-पक्ष सेवाएं' : '2. User-Supplied API Keys & Third-Party Services'}
                </h2>
                <p>
                  {isHi
                    ? 'जब आप Google Gemini API कुंजी या Google Drive का उपयोग करते हैं, तो आपका ब्राउज़र सीधे Google सेवाओं से जुड़ता है और Google की संबंधित सेवा शर्तें लागू होती हैं। किसी भी API उपयोग सीमा (rate limits) या कोटा का प्रबंधन आपकी अपनी कुंजी पर निर्भर करता है।'
                    : 'When using a Gemini API key or Google Drive integration, your browser communicates directly with Google APIs under your own account and Google’s applicable terms of service. API rate limits and quota usage apply directly to your key.'}
                </p>
              </section>

              <section className="space-y-2 pb-6">
                <h2 className="text-[18px] font-semibold text-on-surface dark:text-inverse-on-surface">
                  {isHi ? '3. दायित्व की सीमा और लागू कानून' : '3. Limitation of Liability & Governing Law'}
                </h2>
                <p>
                  {isHi
                    ? 'ब्राउज़र-आधारित विश्लेषण उपकरण के रूप में InsightAI वित्तीय, कर, कानूनी या विज्ञापन व्यय से जुड़े किसी भी नुकसान के लिए उत्तरदायी नहीं है। भारत के लागू कानूनों और DPDP अधिनियम 2023 के सिद्धांतों का सम्मान किया जाता है।'
                    : 'To the maximum extent permitted by applicable law, InsightAI and its contributors shall not be liable for any indirect, incidental, or consequential damages resulting from data exports, third-party API errors, or unverified AI summaries.'}
                </p>
              </section>
            </div>
          </>
        )}
      </main>
    </div>
  );
};
