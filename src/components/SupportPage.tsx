import React, { useState } from 'react';
import { t } from '../i18n/translations';
import { Language, ThemeMode } from '../types/insight';

interface SupportPageProps {
  language: Language;
  onToggleLanguage: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onBack: () => void;
}

export const SupportPage: React.FC<SupportPageProps> = ({
  language,
  onToggleLanguage,
  theme,
  onToggleTheme,
  onBack,
}) => {
  const [selectedTier, setSelectedTier] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const isHi = language === 'hi';

  const handleCopy = (val: string, label: string) => {
    navigator.clipboard?.writeText(val).catch(() => {});
    setCopiedKey(label);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const donateTiers = [
    {
      id: 'chai',
      amount: '₹199 / $3',
      title: isHi ? 'चाय / कॉफ़ी सपोर्ट' : 'Buy a Chai / Coffee',
      desc: isHi
        ? 'एक छोटा योगदान जो डोमेन और ओपन-सोर्स रखरखाव लागत को कवर करने में मदद करता है।'
        : 'Covers static hosting & domain upkeep for a month of browser-only builds.',
    },
    {
      id: 'seller',
      amount: '₹499 / $7',
      title: isHi ? 'डीटीसी सेलर सपोर्टर' : 'D2C Seller Supporter',
      desc: isHi
        ? 'नए ईकॉमर्स और विज्ञापन प्लेटफ़ॉर्म टेम्पलेट्स (Shiprocket, Razorpay, Amazon Ads) के विकास में मदद।'
        : 'Helps fund new ecommerce & Indian ad-platform templates and cleaning rules.',
    },
    {
      id: 'agency',
      amount: '₹1,499 / $19',
      title: isHi ? 'एजेंसी और एनालिस्ट बैकर' : 'Agency & Analyst Backer',
      desc: isHi
        ? 'PowerPoint, Google Sheets सत्यापन और हिंदी स्थानीयकरण को मुफ़्त बनाए रखने का समर्थन।'
        : 'Supports ongoing PowerPoint, Google Sheets verification, and Hindi localization.',
    },
  ];

  const sponsorTiers = [
    {
      id: 'community_sponsor',
      badge: isHi ? 'समुदाय प्रायोजक' : 'Community Sponsor',
      price: isHi ? '$49 / माह (प्लेसहोल्डर)' : '$49 / month (Placeholder)',
      desc: isHi
        ? 'सपोर्ट पेज पर ब्रांड उल्लेख और ओपन-सोर्स एनालिटिक्स समुदाय को मुफ़्त टूल उपलब्ध कराने में साझेदारी।'
        : 'Brand recognition on the Keep This Free page while keeping core analytics 100% free for small sellers.',
    },
    {
      id: 'tooling_sponsor',
      badge: isHi ? 'टूलिंग और एजेंसी पार्टनर' : 'Tooling & Agency Partner',
      price: isHi ? '$199 / माह (प्लेसहोल्डर)' : '$199 / month (Placeholder)',
      desc: isHi
        ? 'कस्टम डैशबोर्ड टेम्पलेट प्राथमिकता और सभी के लिए मुफ्त DuckDB-WASM सुधार का प्रायोजन।'
        : 'Priority input on upcoming export formats & dashboard templates shared back to all users.',
    },
  ];

  return (
    <div className="min-h-screen bg-surface dark:bg-[#131826] text-on-surface dark:text-inverse-on-surface flex flex-col">
      {/* Header */}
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

          <span className="text-[14px] font-semibold text-on-surface dark:text-inverse-on-surface whitespace-nowrap">
            {t(language, 'keepThisFree')}
          </span>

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

      <main className="flex-1 w-full max-w-5xl mx-auto px-4 md:px-8 py-10 pb-20 space-y-10">
        {/* Hero Statement */}
        <section className="max-w-3xl space-y-3">
          <p className="text-[12px] font-semibold text-secondary dark:text-secondary-fixed">
            {isHi ? 'सामुदायिक समर्थन · कोई पेवॉल नहीं · कोई डेटा बिक्री नहीं' : 'Community-Supported · Zero Paywalls · Zero Data Monetization'}
          </p>
          <h1 className="text-[28px] md:text-[38px] font-bold tracking-tight text-on-surface dark:text-inverse-on-surface text-balance">
            {isHi
              ? 'InsightAI को हर विक्रेता और मार्केटर के लिए हमेशा 100% मुफ़्त रखने में मदद करें।'
              : 'Help keep InsightAI 100% free for every seller and marketer.'}
          </h1>
          <p className="text-[15px] text-on-surface-variant dark:text-surface-variant leading-relaxed">
            {isHi
              ? 'क्योंकि DuckDB SQL और डेटा क्लीनिंग सीधे आपके ब्राउज़र में चलती है और आप अपनी Gemini कुंजी उपयोग करते हैं, इसलिए हमारे सर्वर की लागत लगभग शून्य है। स्वैच्छिक दान और प्रायोजन केवल रखरखाव, नए टेम्पलेट्स और स्थानीयकरण को सहारा देते हैं।'
              : 'Because DuckDB-WASM runs directly on your device and you connect your own Gemini API key, InsightAI has no cloud data-warehouse bills. Voluntary donations and sponsorships fund maintenance, new dashboard templates, and Hindi support—keeping every feature unlocked without subscriptions.'}
          </p>
        </section>

        {/* Why It Stays Free Row */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="rounded-xl bg-surface-container-lowest dark:bg-inverse-surface border border-outline-variant dark:border-outline/50 p-5 space-y-2">
            <span className="material-symbols-outlined text-[22px] text-primary dark:text-inverse-primary">
              memory
            </span>
            <h2 className="text-[16px] font-semibold text-on-surface dark:text-inverse-on-surface">
              {isHi ? 'शून्य डेटाबेस बिल' : 'Zero Warehouse Bills'}
            </h2>
            <p className="text-[13px] text-on-surface-variant dark:text-surface-variant leading-relaxed">
              {isHi
                ? 'DuckDB-WASM आपके ब्राउज़र की शक्ति का उपयोग करता है—कोई क्लाउड सर्वर किराया नहीं।'
                : 'DuckDB-WASM crunches spreadsheets in your browser memory instead of paid cloud clusters.'}
            </p>
          </div>
          <div className="rounded-xl bg-surface-container-lowest dark:bg-inverse-surface border border-outline-variant dark:border-outline/50 p-5 space-y-2">
            <span className="material-symbols-outlined text-[22px] text-secondary dark:text-secondary-fixed">
              key
            </span>
            <h2 className="text-[16px] font-semibold text-on-surface dark:text-inverse-on-surface">
              {isHi ? 'अपनी Gemini कुंजी लाएं' : 'Bring Your Own Key'}
            </h2>
            <p className="text-[13px] text-on-surface-variant dark:text-surface-variant leading-relaxed">
              {isHi
                ? 'आप Google AI Studio की मुफ़्त API कुंजी सीधे जोड़ते हैं—कोई मध्यस्थ मार्कअप नहीं।'
                : 'You connect directly to Google’s free-tier Gemini API with zero middleman markup.'}
            </p>
          </div>
          <div className="rounded-xl bg-surface-container-lowest dark:bg-inverse-surface border border-outline-variant dark:border-outline/50 p-5 space-y-2">
            <span className="material-symbols-outlined text-[22px] text-tertiary dark:text-tertiary-fixed-dim">
              lock_open
            </span>
            <h2 className="text-[16px] font-semibold text-on-surface dark:text-inverse-on-surface">
              {isHi ? 'हमेशा खुला उपयोग' : 'No Feature Paywalls'}
            </h2>
            <p className="text-[13px] text-on-surface-variant dark:text-surface-variant leading-relaxed">
              {isHi
                ? 'PowerPoint, CSV, HTML और Google Sheets निर्यात बिना किसी Pro प्लान के उपलब्ध हैं।'
                : 'PowerPoint decks, CSV exports, HTML reports, and Google Sheets verification stay free for everyone.'}
            </p>
          </div>
        </section>

        {/* Donate Placeholders */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-[20px] font-semibold text-on-surface dark:text-inverse-on-surface">
              {isHi ? 'एक-बार सहायता (Donate Placeholders)' : 'One-Time Support (Donation Placeholders)'}
            </h2>
            <span className="text-[12px] text-on-surface-variant dark:text-surface-variant">
              {isHi ? 'चेकआउट लिंक जोड़ने के लिए तैयार प्लेसहोल्डर' : 'Placeholder tiers ready for UPI / BuyMeACoffee / GitHub Sponsors'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {donateTiers.map((tier) => {
              const active = selectedTier === tier.id;
              return (
                <div
                  key={tier.id}
                  className={`rounded-xl border p-5 flex flex-col justify-between gap-4 transition-colors ${
                    active
                      ? 'bg-primary-fixed/30 dark:bg-primary-container/20 border-primary dark:border-inverse-primary'
                      : 'bg-surface-container-lowest dark:bg-inverse-surface border-outline-variant dark:border-outline/50'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="text-[22px] font-bold text-primary dark:text-inverse-primary tabular-nums">
                      {tier.amount}
                    </div>
                    <h3 className="text-[16px] font-semibold text-on-surface dark:text-inverse-on-surface">
                      {tier.title}
                    </h3>
                    <p className="text-[13px] text-on-surface-variant dark:text-surface-variant leading-relaxed">
                      {tier.desc}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedTier(tier.id)}
                    className="w-full py-2 px-4 rounded-lg bg-primary-container text-on-primary hover:bg-primary text-[13px] font-semibold transition-colors"
                  >
                    {active
                      ? isHi
                        ? 'नीचे भुगतान विवरण देखें'
                        : 'Placeholder Details Below'
                      : isHi
                      ? 'योगदान चुनें'
                      : 'Select Support Tier'}
                  </button>
                </div>
              );
            })}
          </div>

          {/* Placeholder Payment & UPI Details Box */}
          <div className="rounded-xl bg-surface-container-low dark:bg-surface-container-high/10 border border-outline-variant dark:border-outline/40 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-[14px] font-semibold text-on-surface dark:text-inverse-on-surface">
                {selectedTier
                  ? isHi
                    ? `चयनित विकल्प (${selectedTier}) — भुगतान प्लेसहोल्डर`
                    : `Selected tier (${selectedTier}) — Payment Gateway Placeholder`
                  : isHi
                  ? 'दान और UPI प्लेसहोल्डर लिंक'
                  : 'Donation & UPI Integration Placeholders'}
              </div>
              <p className="text-[12px] text-on-surface-variant dark:text-surface-variant">
                {isHi
                  ? 'प्रोडक्शन में यहाँ अपना वास्तविक UPI ID, Razorpay लिंक या GitHub Sponsors URL लगाएं।'
                  : 'Replace these placeholders with your live UPI ID, Razorpay link, Buy Me a Coffee, or GitHub Sponsors URL before launch.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => handleCopy('insightai@upi-placeholder', 'upi')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-surface-container-lowest dark:bg-inverse-surface border border-outline-variant dark:border-outline/50 text-[12px] font-mono font-medium hover:bg-surface-container transition-colors"
              >
                <span className="material-symbols-outlined text-[16px] text-secondary dark:text-secondary-fixed">
                  content_copy
                </span>
                <span>
                  {copiedKey === 'upi'
                    ? isHi
                      ? 'UPI कॉपी हुआ!'
                      : 'UPI Copied!'
                    : 'insightai@upi-placeholder'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => handleCopy('https://github.com/sponsors/insightai-placeholder', 'gh')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-surface-container-lowest dark:bg-inverse-surface border border-outline-variant dark:border-outline/50 text-[12px] font-medium hover:bg-surface-container transition-colors"
              >
                <span className="material-symbols-outlined text-[16px] text-primary dark:text-inverse-primary">
                  volunteer_activism
                </span>
                <span>
                  {copiedKey === 'gh'
                    ? isHi
                      ? 'स्पॉन्सर URL कॉपी हुआ!'
                      : 'Sponsor URL Copied!'
                    : isHi
                    ? 'GitHub Sponsors प्लेसहोल्डर'
                    : 'GitHub Sponsors Placeholder'}
                </span>
              </button>
            </div>
          </div>
        </section>

        {/* Sponsor Tiers */}
        <section className="space-y-4">
          <h2 className="text-[20px] font-semibold text-on-surface dark:text-inverse-on-surface">
            {isHi ? 'प्रायोजक बनें (Sponsor Placeholders)' : 'Sponsor Tiers for Brands & Agencies'}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {sponsorTiers.map((sp) => (
              <div
                key={sp.id}
                className="rounded-xl bg-surface-container-lowest dark:bg-inverse-surface border border-outline-variant dark:border-outline/50 p-6 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-[12px] text-on-surface-variant dark:text-surface-variant">
                    <span className="font-semibold text-primary dark:text-inverse-primary">
                      {sp.badge}
                    </span>
                    <span className="font-mono tabular-nums">{sp.price}</span>
                  </div>
                  <p className="text-[13px] text-on-surface dark:text-inverse-on-surface leading-relaxed">
                    {sp.desc}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy('sponsors@insightai.example', sp.id)}
                  className="self-start inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-outline-variant dark:border-outline/50 bg-surface-container-low dark:bg-[#1b2234] text-[12px] font-medium hover:bg-surface-container transition-colors"
                >
                  <span className="material-symbols-outlined text-[16px]">mail</span>
                  <span>
                    {copiedKey === sp.id
                      ? isHi
                        ? 'ईमेल कॉपी हो गया: sponsors@insightai.example'
                        : 'Copied: sponsors@insightai.example'
                      : isHi
                      ? 'प्रायोजन पूछताछ (ईमेल कॉपी करें)'
                      : 'Sponsor Inquiry (Copy Email Placeholder)'}
                  </span>
                </button>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
};
