import React, { useEffect, useLayoutEffect, useState } from 'react';
import { t } from '../i18n/translations';
import { Language } from '../types/insight';

export interface TourStep {
  id: string;
  selector: string;
  titleEn: string;
  titleHi: string;
  bodyEn: string;
  bodyHi: string;
}

const TOUR_STEPS: TourStep[] = [
  {
    id: 'connect',
    selector: '[data-tour="tour-pipeline"]',
    titleEn: '5-Step Transparent Pipeline',
    titleHi: '5-चरणीय पारदर्शी पाइपलाइन',
    bodyEn:
      'Move step by step from Connect → Combine → Clean → Discover → Report. Your original spreadsheet is never altered.',
    bodyHi:
      'कनेक्ट → कंबाइन → क्लीन → खोजें → रिपोर्ट तक चरण-दर-चरण आगे बढ़ें। आपकी मूल फ़ाइल कभी नहीं बदलती।',
  },
  {
    id: 'sources',
    selector: '[data-tour="tour-connect-sources"]',
    titleEn: 'Local Files, Google Drive, or Demo Data',
    titleHi: 'लोकल फ़ाइलें, Google Drive या डेमो डेटा',
    bodyEn:
      'Drop CSV/Excel files (up to 100 MB), pick sheets from Google Drive, or try our messy ecommerce + ad demo dataset right away.',
    bodyHi:
      'CSV/Excel फ़ाइलें अपलोड करें, Google Drive से केवल चुनी गई फ़ाइलें लाएं, या तुरंत डेमो डेटासेट आज़माएं।',
  },
  {
    id: 'run-all',
    selector: '[data-tour="tour-run-analysis"]',
    titleEn: '1-Click Full Analysis',
    titleHi: '1-क्लिक पूरा विश्लेषण',
    bodyEn:
      'Once data is loaded, click Run Full Analysis to apply cleaning rules, compute DuckDB SQL metrics, and generate your report.',
    bodyHi:
      'डेटा लोड होने के बाद, क्लीनिंग नियम लागू करने, DuckDB SQL मेट्रिक्स गिनने और रिपोर्ट बनाने के लिए यहाँ क्लिक करें।',
  },
  {
    id: 'trust',
    selector: '[data-tour="tour-code-calculated"]',
    titleEn: 'Math Done by Code, Not AI',
    titleHi: 'गणित कोड से, AI से नहीं',
    bodyEn:
      'Every KPI, join match rate, and chart uses DuckDB SQL in your browser. Look for "How was this calculated?" or "Verify in Sheets" to audit the exact SQL.',
    bodyHi:
      'हर KPI, जॉइन और चार्ट आपके ब्राउज़र में DuckDB SQL से गिना जाता है। सटीक SQL देखने के लिए "इसकी गणना कैसे हुई?" या "Sheets में सत्यापित करें" उपयोग करें।',
  },
  {
    id: 'controls',
    selector: '[data-tour="tour-controls"]',
    titleEn: 'Hindi / English, Dark Mode & DPDP Controls',
    titleHi: 'हिंदी / अंग्रेजी, डार्क मोड और डेटा नियंत्रण',
    bodyEn:
      'Switch between English and Hindi anytime, toggle Dark mode, or manage your API keys and erase all browser data in Settings.',
    bodyHi:
      'किसी भी समय हिंदी और अंग्रेजी में बदलें, डार्क मोड चुनें, या सेटिंग्स में अपनी API कुंजियाँ व ब्राउज़र डेटा प्रबंधित करें।',
  },
];

interface OnboardingTourProps {
  open: boolean;
  language: Language;
  onClose: (completed: boolean) => void;
}

export const OnboardingTour: React.FC<OnboardingTourProps> = ({
  open,
  language,
  onClose,
}) => {
  const [stepIdx, setStepIdx] = useState(0);
  const [targetRect, setTargetRect] = useState<DOMRect | null>(null);

  const step = TOUR_STEPS[stepIdx];
  const isHi = language === 'hi';

  useEffect(() => {
    if (open) setStepIdx(0);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useLayoutEffect(() => {
    if (!open || !step) return;

    const measure = () => {
      const el = document.querySelector(step.selector);
      if (el) {
        const rect = el.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          setTargetRect(rect);
          return;
        }
      }
      setTargetRect(null);
    };

    const el = document.querySelector(step.selector);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
    }
    const raf = requestAnimationFrame(measure);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [open, step]);

  if (!open || !step) return null;

  const isLast = stepIdx === TOUR_STEPS.length - 1;

  // Compute safe tooltip card placement within viewport
  const cardWidth = 340;
  let cardStyle: React.CSSProperties = {
    top: '50%',
    left: '50%',
    transform: 'translate(-50%, -50%)',
  };

  if (targetRect && typeof window !== 'undefined') {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const pad = 14;
    const placeBelow = targetRect.bottom + 220 < vh;
    const placeAbove = !placeBelow && targetRect.top > 220;

    let top = placeBelow
      ? targetRect.bottom + pad
      : placeAbove
      ? Math.max(16, targetRect.top - 210)
      : Math.min(vh - 230, Math.max(16, targetRect.top));

    let left = targetRect.left + targetRect.width / 2 - cardWidth / 2;
    if (targetRect.right + cardWidth + 24 < vw && !placeBelow && !placeAbove) {
      left = targetRect.right + pad;
      top = Math.min(vh - 230, Math.max(16, targetRect.top));
    }
    left = Math.max(12, Math.min(vw - cardWidth - 12, left));
    cardStyle = {
      top: `${Math.round(top)}px`,
      left: `${Math.round(left)}px`,
    };
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isHi ? step.titleHi : step.titleEn}
      className="fixed inset-0 z-50 pointer-events-auto"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/45 transition-opacity"
        onClick={() => onClose(false)}
      />

      {/* Spotlight Ring around Target Element */}
      {targetRect && (
        <div
          aria-hidden="true"
          className="fixed rounded-xl ring-2 ring-primary-container bg-transparent pointer-events-none transition-all duration-150"
          style={{
            top: `${Math.max(0, targetRect.top - 4)}px`,
            left: `${Math.max(0, targetRect.left - 4)}px`,
            width: `${targetRect.width + 8}px`,
            height: `${targetRect.height + 8}px`,
            boxShadow: '0 0 0 9999px rgba(15, 23, 42, 0.35)',
          }}
        />
      )}

      {/* Tooltip Popover Card */}
      <div
        style={{ ...cardStyle, width: `min(${cardWidth}px, calc(100vw - 24px))` }}
        className="fixed z-10 rounded-2xl bg-surface-container-lowest dark:bg-inverse-surface border border-outline-variant dark:border-outline/60 p-5 shadow-2xl space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-primary dark:text-inverse-primary tabular-nums">
            {t(language, 'tourStepWord')} {stepIdx + 1} {t(language, 'tourOfWord')}{' '}
            {TOUR_STEPS.length}
          </span>
          <button
            type="button"
            onClick={() => onClose(false)}
            className="text-[11px] font-medium text-on-surface-variant dark:text-surface-variant hover:text-on-surface"
          >
            {t(language, 'tourSkip')}
          </button>
        </div>

        <div className="space-y-1.5">
          <h3 className="text-[16px] font-bold text-on-surface dark:text-inverse-on-surface">
            {isHi ? step.titleHi : step.titleEn}
          </h3>
          <p className="text-[13px] text-on-surface-variant dark:text-surface-variant leading-relaxed">
            {isHi ? step.bodyHi : step.bodyEn}
          </p>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-outline-variant/60 dark:border-outline/30">
          <div className="flex items-center gap-1.5">
            {TOUR_STEPS.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                aria-label={`${t(language, 'tourStepWord')} ${idx + 1}`}
                onClick={() => setStepIdx(idx)}
                className={`h-1.5 rounded-full transition-all ${
                  idx === stepIdx
                    ? 'w-5 bg-primary-container'
                    : 'w-1.5 bg-outline-variant dark:bg-outline'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            {stepIdx > 0 && (
              <button
                type="button"
                onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                className="px-3 py-1.5 rounded-lg border border-outline-variant dark:border-outline/50 text-[12px] font-medium text-on-surface dark:text-inverse-on-surface hover:bg-surface-container-low whitespace-nowrap"
              >
                {t(language, 'tourPrev')}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (isLast) onClose(true);
                else setStepIdx((i) => Math.min(TOUR_STEPS.length - 1, i + 1));
              }}
              className="px-3.5 py-1.5 rounded-lg bg-primary-container text-on-primary text-[12px] font-semibold hover:bg-primary whitespace-nowrap"
            >
              {isLast ? t(language, 'tourFinish') : t(language, 'tourNext')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
