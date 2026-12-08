import React, { useEffect, useState } from 'react';
import { t } from '../i18n/translations';
import { Language, SavedProject, ThemeMode } from '../types/insight';

interface ProjectsModalProps {
  open: boolean;
  language: Language;
  onClose: () => void;
  projects: SavedProject[];
  activeProjectId: string | null;
  onSelectProject: (project: SavedProject) => void;
  onDeleteProject: (id: string) => void;
  onCreateNew: () => void;
}

export const ProjectsModal: React.FC<ProjectsModalProps> = ({
  open,
  language,
  onClose,
  projects,
  activeProjectId,
  onSelectProject,
  onDeleteProject,
  onCreateNew,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="bg-surface-container-lowest dark:bg-inverse-surface border border-outline-variant dark:border-outline/50 rounded-xl max-w-lg w-full p-6 space-y-5 shadow-xl">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-[18px] font-semibold text-on-surface dark:text-inverse-on-surface">
              {t(language, 'savedProjectsTitle')}
            </h2>
            <p className="text-[12px] text-on-surface-variant dark:text-surface-variant">
              {t(language, 'savedProjectsSub')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-on-surface-variant hover:bg-surface-container-low"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        <div className="space-y-2.5 max-h-80 overflow-y-auto">
          {projects.length === 0 ? (
            <p className="text-[13px] text-on-surface-variant dark:text-surface-variant py-6 text-center">
              {t(language, 'noSavedProjects')}
            </p>
          ) : (
            projects.map((p) => (
              <div
                key={p.id}
                className={`flex items-center justify-between gap-3 p-3.5 rounded-xl border ${
                  p.id === activeProjectId
                    ? 'border-primary bg-surface-container-low dark:bg-primary-container/20'
                    : 'border-outline-variant dark:border-outline/40 bg-surface dark:bg-[#1b2234]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    onSelectProject(p);
                    onClose();
                  }}
                  className="text-left flex-1 min-w-0"
                >
                  <div className="text-[14px] font-semibold text-on-surface dark:text-inverse-on-surface truncate">
                    {p.name}
                  </div>
                  <div className="text-[11px] text-on-surface-variant dark:text-surface-variant mt-0.5 tabular-nums">
                    {p.sourceType} · {p.originalRows.length} {t(language, 'rowsWord')} ·{' '}
                    {new Date(p.updatedAt).toLocaleDateString()}
                  </div>
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${p.name}`}
                  onClick={() => onDeleteProject(p.id)}
                  className="p-1.5 rounded-lg text-error hover:bg-error-container/40 transition-colors"
                >
                  <span className="material-symbols-outlined text-[18px]">delete</span>
                </button>
              </div>
            ))
          )}
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-outline-variant dark:border-outline/40">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-outline-variant dark:border-outline/50 text-[13px] font-medium"
          >
            {t(language, 'closeBtn')}
          </button>
          <button
            type="button"
            onClick={() => {
              onCreateNew();
              onClose();
            }}
            className="px-4 py-2 rounded-lg bg-primary-container text-on-primary text-[13px] font-medium hover:bg-primary"
          >
            {t(language, 'newProjectBtn')}
          </button>
        </div>
      </div>
    </div>
  );
};

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  primaryKey: string;
  backupKey: string;
  onSaveKeys: (p: string, b: string) => void;
  language: Language;
  onChangeLanguage: (l: Language) => void;
  theme: ThemeMode;
  onChangeTheme: (t: ThemeMode) => void;
  currencySymbol: string;
  onChangeCurrency: (sym: string) => void;
  onDeleteAllBrowserData: () => Promise<void>;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  onClose,
  primaryKey,
  backupKey,
  onSaveKeys,
  language,
  onChangeLanguage,
  theme,
  onChangeTheme,
  currencySymbol,
  onChangeCurrency,
  onDeleteAllBrowserData,
}) => {
  const [pKey, setPKey] = useState(primaryKey);
  const [bKey, setBKey] = useState(backupKey);
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    setPKey(primaryKey);
    setBKey(backupKey);
  }, [primaryKey, backupKey, open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="bg-surface-container-lowest dark:bg-inverse-surface border border-outline-variant dark:border-outline/50 rounded-xl max-w-lg w-full p-6 space-y-5 shadow-xl">
        <div className="flex items-center justify-between">
          <h2 className="text-[18px] font-semibold text-on-surface dark:text-inverse-on-surface">
            {t(language, 'settingsTitle')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-on-surface-variant hover:bg-surface-container-low"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-[12px] font-semibold">{t(language, 'primaryGeminiKey')}</label>
              <a
                href="https://aistudio.google.com/app/apikey"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] text-primary dark:text-inverse-primary hover:underline"
              >
                {t(language, 'getFreeKey')} →
              </a>
            </div>
            <input
              type="password"
              value={pKey}
              onChange={(e) => setPKey(e.target.value)}
              placeholder="AIza..."
              className="w-full rounded-lg border border-outline-variant dark:border-outline/50 bg-surface dark:bg-[#1b2234] px-3 py-2 font-mono text-[13px]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-[12px] font-semibold block">{t(language, 'backupKeyLabel')}</label>
            <input
              type="password"
              value={bKey}
              onChange={(e) => setBKey(e.target.value)}
              placeholder={t(language, 'backupKeyPlaceholder')}
              className="w-full rounded-lg border border-outline-variant dark:border-outline/50 bg-surface dark:bg-[#1b2234] px-3 py-2 font-mono text-[13px]"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <label className="space-y-1">
              <span className="text-[11px] font-semibold block">{t(language, 'languageLabel')}</span>
              <select
                value={language}
                onChange={(e) => onChangeLanguage(e.target.value as Language)}
                className="w-full rounded-lg border border-outline-variant dark:border-outline/50 bg-surface dark:bg-[#1b2234] px-2.5 py-2 text-[13px]"
              >
                <option value="en">English</option>
                <option value="hi">हिन्दी (Hindi)</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-[11px] font-semibold block">{t(language, 'themeLabel')}</span>
              <select
                value={theme}
                onChange={(e) => onChangeTheme(e.target.value as ThemeMode)}
                className="w-full rounded-lg border border-outline-variant dark:border-outline/50 bg-surface dark:bg-[#1b2234] px-2.5 py-2 text-[13px]"
              >
                <option value="light">{t(language, 'lightMode')}</option>
                <option value="dark">{t(language, 'darkMode')}</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-[11px] font-semibold block">{t(language, 'currencyLabel')}</span>
              <select
                value={currencySymbol}
                onChange={(e) => onChangeCurrency(e.target.value)}
                className="w-full rounded-lg border border-outline-variant dark:border-outline/50 bg-surface dark:bg-[#1b2234] px-2.5 py-2 text-[13px]"
              >
                <option value="₹">INR (₹)</option>
                <option value="$">USD ($)</option>
                <option value="€">EUR (€)</option>
              </select>
            </label>
          </div>

          <div className="pt-3 border-t border-outline-variant dark:border-outline/40">
            {!confirmClear ? (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="text-[12px] font-semibold text-error hover:underline flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px]">delete_forever</span>
                <span>{t(language, 'deleteAllBrowserData')}</span>
              </button>
            ) : (
              <div className="p-3 rounded-lg bg-error-container text-on-error-container space-y-2">
                <p className="text-[12px] font-medium">
                  {t(language, 'deleteAllConfirmText')}
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await onDeleteAllBrowserData();
                      setConfirmClear(false);
                      onClose();
                    }}
                    className="px-3 py-1.5 rounded bg-error text-on-error text-[12px] font-semibold"
                  >
                    {t(language, 'confirmDeleteEverything')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="px-3 py-1.5 rounded bg-white/80 text-on-surface text-[12px]"
                  >
                    {t(language, 'cancelBtn')}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-outline-variant dark:border-outline/40">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-outline-variant dark:border-outline/50 text-[13px] font-medium"
          >
            {t(language, 'cancelBtn')}
          </button>
          <button
            type="button"
            onClick={() => {
              onSaveKeys(pKey, bKey);
              onClose();
            }}
            className="px-4 py-2 rounded-lg bg-primary-container text-on-primary text-[13px] font-semibold hover:bg-primary"
          >
            {t(language, 'saveSettingsBtn')}
          </button>
        </div>
      </div>
    </div>
  );
};

interface RateLimitModalProps {
  open: boolean;
  language: Language;
  onClose: () => void;
  hasBackupKey: boolean;
  onSwitchToBackup: () => void;
  onOpenSettings: () => void;
}

export const RateLimitModal: React.FC<RateLimitModalProps> = ({
  open,
  language,
  onClose,
  hasBackupKey,
  onSwitchToBackup,
  onOpenSettings,
}) => {
  const [secondsLeft, setSecondsLeft] = useState(60);

  useEffect(() => {
    if (!open) return;
    setSecondsLeft(60);
    const timer = setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="bg-surface-container-lowest dark:bg-inverse-surface border border-outline-variant dark:border-outline/50 rounded-xl max-w-md w-full p-6 space-y-4 shadow-xl">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-tertiary-fixed text-on-tertiary-fixed-variant flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[22px]">hourglass_top</span>
          </div>
          <div>
            <h2 className="text-[17px] font-semibold text-on-surface dark:text-inverse-on-surface">
              {t(language, 'rateLimitTitle')}
            </h2>
            <p className="text-[13px] text-on-surface-variant dark:text-surface-variant mt-1">
              {language === 'hi'
                ? `एक मिनट (${secondsLeft}s) में पुनः प्रयास करें, या अपनी बैकअप कुंजी पर स्विच करें। AI के बिना भी DuckDB SQL प्रोफ़ाइलिंग, क्लीनिंग और चार्ट सामान्य रूप से काम करते हैं।`
                : `Try again in a minute (${secondsLeft}s), or switch to your backup key. All DuckDB SQL profiling, cleaning, and charts continue working normally without AI.`}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg border border-outline-variant dark:border-outline/50 text-[12px] font-medium"
          >
            {t(language, 'continueWithoutAi')}
          </button>
          <button
            type="button"
            onClick={() => {
              if (hasBackupKey) {
                onSwitchToBackup();
                onClose();
              } else {
                onClose();
                onOpenSettings();
              }
            }}
            className="px-4 py-2 rounded-lg bg-primary-container text-on-primary text-[12px] font-semibold hover:bg-primary"
          >
            {hasBackupKey ? t(language, 'switchToBackupKey') : t(language, 'switchKeyInSettings')}
          </button>
        </div>
      </div>
    </div>
  );
};

interface LegalModalProps {
  type: 'privacy' | 'terms' | null;
  onClose: () => void;
}

export const LegalModal: React.FC<LegalModalProps> = ({ type, onClose }) => {
  if (!type) return null;
  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="bg-surface-container-lowest dark:bg-inverse-surface border border-outline-variant dark:border-outline/50 rounded-xl max-w-lg w-full p-6 space-y-4 shadow-xl">
        <div className="flex items-center justify-between">
          <h2 className="text-[18px] font-semibold text-on-surface dark:text-inverse-on-surface">
            {type === 'privacy' ? 'Browser-First Privacy Policy' : 'Terms of Use'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-on-surface-variant hover:bg-surface-container-low"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>
        <div className="text-[13px] text-on-surface-variant dark:text-surface-variant space-y-3 leading-relaxed">
          {type === 'privacy' ? (
            <>
              <p>
                InsightAI runs 100% locally in your browser using DuckDB-WASM and IndexedDB. Your uploaded CSV/Excel files are never uploaded to any InsightAI backend server.
              </p>
              <p>
                When you enter your own Gemini API key, it is stored solely in your browser&apos;s <code className="font-mono">localStorage</code>. Only column names, data types, summary statistics, and at most 20 sample rows are sent to Google Gemini for plain-language explanations.
              </p>
            </>
          ) : (
            <>
              <p>
                InsightAI is provided free of charge. All numerical calculations are executed deterministically in-browser via DuckDB SQL and JavaScript formulas.
              </p>
              <p>
                AI-generated narrative explanations and SQL drafts can occasionally contain errors. Always verify numbers using the &ldquo;How was this calculated?&rdquo; drawer before sharing reports externally.
              </p>
            </>
          )}
        </div>
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-primary-container text-on-primary text-[13px] font-medium"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
};
