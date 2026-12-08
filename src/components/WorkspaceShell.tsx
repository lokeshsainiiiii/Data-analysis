import React, { useState } from 'react';
import { t } from '../i18n/translations';
import { Language, ScreenId, ThemeMode } from '../types/insight';

interface WorkspaceShellProps {
  activeScreen: ScreenId;
  onNavigate: (screen: ScreenId) => void;
  onRunFullAnalysis: () => void;
  isRunningFullAnalysis: boolean;
  hasDataset: boolean;
  language: Language;
  onToggleLanguage: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenProjects: () => void;
  onOpenSettings: () => void;
  onOpenTour: () => void;
  activeProjectName: string;
  hasMultipleTables?: boolean;
  children: React.ReactNode;
}

export const WorkspaceShell: React.FC<WorkspaceShellProps> = ({
  activeScreen,
  onNavigate,
  onRunFullAnalysis,
  isRunningFullAnalysis,
  hasDataset,
  language,
  onToggleLanguage,
  theme,
  onToggleTheme,
  onOpenProjects,
  onOpenSettings,
  onOpenTour,
  activeProjectName,
  hasMultipleTables = false,
  children,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems: { id: ScreenId; label: string; icon: string; disabled?: boolean }[] = [
    { id: 'connect', label: t(language, 'connect'), icon: 'cable' },
    { id: 'combine', label: t(language, 'combine'), icon: 'join_inner', disabled: !hasMultipleTables },
    { id: 'clean', label: t(language, 'clean'), icon: 'cleaning_services', disabled: !hasDataset },
    { id: 'dashboard', label: t(language, 'dashboard'), icon: 'dashboard', disabled: !hasDataset },
    { id: 'report', label: t(language, 'report'), icon: 'summarize', disabled: !hasDataset },
  ];

  const pipelineSteps: { id: ScreenId; stepNum: number; label: string }[] = [
    { id: 'connect', stepNum: 1, label: t(language, 'connect') },
    { id: 'combine', stepNum: 2, label: t(language, 'combine') },
    { id: 'clean', stepNum: 3, label: t(language, 'clean') },
    { id: 'dashboard', stepNum: 4, label: t(language, 'discover') },
    { id: 'report', stepNum: 5, label: t(language, 'report') },
  ];

  const screenOrder: Record<ScreenId, number> = {
    landing: 0,
    connect: 1,
    combine: 2,
    clean: 3,
    dashboard: 4,
    report: 5,
    privacy: 0,
    terms: 0,
    support: 0,
  };
  const currentStepOrder = screenOrder[activeScreen] || 1;

  return (
    <div className="min-h-screen flex w-full bg-surface dark:bg-[#131826] text-on-surface dark:text-inverse-on-surface">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-black/40 z-40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Left Sidebar (SideNavBar) */}
      <aside
        className={`${
          mobileMenuOpen ? 'fixed inset-y-0 left-0 flex z-50' : 'hidden lg:flex sticky top-0'
        } flex-col justify-between h-screen w-60 bg-surface-container-lowest dark:bg-inverse-surface border-r border-outline-variant dark:border-outline/40 px-4 py-6 shrink-0 transition-transform duration-150`}
      >
        <div className="space-y-6">
          {/* Header / Brand */}
          <button
            type="button"
            onClick={() => {
              onNavigate('landing');
              setMobileMenuOpen(false);
            }}
            className="w-full text-left px-2 flex items-center gap-2.5 group"
          >
            <div className="w-9 h-9 rounded-lg bg-primary-container text-on-primary flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[20px]">insights</span>
            </div>
            <div className="min-w-0">
              <div className="text-[18px] font-bold text-on-surface dark:text-inverse-on-surface tracking-tight truncate">
                {t(language, 'brand')}
              </div>
              <div className="text-[11px] font-medium text-on-surface-variant dark:text-surface-variant/80 truncate">
                {t(language, 'savedOnDevice')}
              </div>
            </div>
          </button>

          {/* Primary CTA */}
          <button
            type="button"
            data-tour="tour-run-analysis"
            disabled={!hasDataset || isRunningFullAnalysis}
            onClick={() => {
              onRunFullAnalysis();
              setMobileMenuOpen(false);
            }}
            className="w-full flex items-center justify-center gap-2 bg-primary-container text-on-primary hover:bg-primary disabled:opacity-50 disabled:cursor-not-allowed font-medium text-[14px] py-2.5 px-4 rounded-lg transition-colors duration-150 shadow-sm whitespace-nowrap shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]">
              {isRunningFullAnalysis ? 'hourglass_top' : 'bolt'}
            </span>
            <span className="truncate">
              {isRunningFullAnalysis ? t(language, 'running') : t(language, 'runFullAnalysis')}
            </span>
          </button>

          {/* Main Navigation Tabs */}
          <nav aria-label="Workspace Navigation" className="space-y-1">
            {navItems.map((item) => {
              const isActive = activeScreen === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={item.disabled}
                  onClick={() => {
                    onNavigate(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 py-2.5 px-3 rounded-lg text-[13px] transition-colors duration-150 whitespace-nowrap ${
                    isActive
                      ? 'bg-surface-container-low dark:bg-primary-container/25 text-primary dark:text-inverse-primary font-semibold'
                      : 'text-on-surface-variant dark:text-surface-variant hover:bg-surface-container-low dark:hover:bg-surface-container-high/10 hover:text-on-surface dark:hover:text-inverse-on-surface'
                  } disabled:opacity-40 disabled:cursor-not-allowed`}
                >
                  <span
                    className={`material-symbols-outlined text-[20px] ${
                      isActive ? 'material-symbols-filled' : ''
                    }`}
                  >
                    {item.icon}
                  </span>
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Current Project Indicator */}
          {hasDataset && (
            <div className="px-3 py-2.5 rounded-lg bg-surface-container-low/70 dark:bg-surface-container-high/10 border border-outline-variant/60 dark:border-outline/30">
              <div className="text-[11px] font-semibold text-on-surface-variant dark:text-surface-variant/70">
                {t(language, 'activeWorkspace')}
              </div>
              <div className="text-[12px] font-medium text-on-surface dark:text-inverse-on-surface truncate mt-0.5">
                {activeProjectName}
              </div>
            </div>
          )}
        </div>

        {/* Footer Tabs */}
        <div className="space-y-1 pt-4 border-t border-outline-variant dark:border-outline/40">
          <button
            type="button"
            onClick={() => {
              onOpenProjects();
              setMobileMenuOpen(false);
            }}
            className="w-full flex items-center gap-3 py-2 px-3 rounded-lg text-[13px] text-on-surface-variant dark:text-surface-variant hover:bg-surface-container-low dark:hover:bg-surface-container-high/10 hover:text-on-surface dark:hover:text-inverse-on-surface transition-colors duration-150"
          >
            <span className="material-symbols-outlined text-[20px]">folder_open</span>
            <span>{t(language, 'projects')}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onOpenSettings();
              setMobileMenuOpen(false);
            }}
            className="w-full flex items-center gap-3 py-2 px-3 rounded-lg text-[13px] text-on-surface-variant dark:text-surface-variant hover:bg-surface-container-low dark:hover:bg-surface-container-high/10 hover:text-on-surface dark:hover:text-inverse-on-surface transition-colors duration-150"
          >
            <span className="material-symbols-outlined text-[20px]">settings</span>
            <span>{t(language, 'settings')}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onNavigate('support');
              setMobileMenuOpen(false);
            }}
            className="w-full flex items-center gap-3 py-2 px-3 rounded-lg text-[13px] text-on-surface-variant dark:text-surface-variant hover:bg-surface-container-low dark:hover:bg-surface-container-high/10 hover:text-on-surface dark:hover:text-inverse-on-surface transition-colors duration-150"
          >
            <span className="material-symbols-outlined text-[20px]">volunteer_activism</span>
            <span>{t(language, 'keepThisFree')}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onNavigate('privacy');
              setMobileMenuOpen(false);
            }}
            className="w-full flex items-center gap-3 py-2 px-3 rounded-lg text-[13px] text-on-surface-variant dark:text-surface-variant hover:bg-surface-container-low dark:hover:bg-surface-container-high/10 hover:text-on-surface dark:hover:text-inverse-on-surface transition-colors duration-150"
          >
            <span className="material-symbols-outlined text-[20px]">policy</span>
            <span>{t(language, 'privacyAndTerms')}</span>
          </button>
        </div>
      </aside>

      {/* Main Content Wrapper */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* TopNavBar */}
        <header className="sticky top-0 z-30 bg-surface-container-lowest/95 dark:bg-inverse-surface/95 backdrop-blur-md border-b border-outline-variant/60 dark:border-outline/30 shadow-xs no-print">
          <div className="flex justify-between items-center w-full px-4 md:px-8 max-w-7xl mx-auto h-16 gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                aria-label="Toggle Menu"
                onClick={() => setMobileMenuOpen((v) => !v)}
                className="lg:hidden p-2 rounded-lg text-on-surface-variant dark:text-surface-variant hover:bg-surface-container-low dark:hover:bg-surface-container-high/10"
              >
                <span className="material-symbols-outlined text-[22px]">menu</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('landing')}
                className="lg:hidden text-[18px] font-bold text-on-surface dark:text-inverse-on-surface tracking-tight whitespace-nowrap shrink-0"
              >
                InsightAI
              </button>

              {/* 5-Step Pipeline Progress Bar */}
              <nav
                aria-label="Pipeline Steps"
                data-tour="tour-pipeline"
                className="hidden md:flex items-center gap-2 lg:gap-4"
              >
                {pipelineSteps.map((step, idx) => {
                  const isCurrent =
                    (activeScreen === 'connect' && step.stepNum === 1) ||
                    (activeScreen === 'combine' && step.stepNum === 2) ||
                    (activeScreen === 'clean' && step.stepNum === 3) ||
                    (activeScreen === 'dashboard' && step.stepNum === 4) ||
                    (activeScreen === 'report' && step.stepNum === 5);
                  const isDone = currentStepOrder > step.stepNum && hasDataset;
                  const disabled =
                    (step.id === 'combine' && !hasMultipleTables) ||
                    (step.stepNum > 2 && !hasDataset);

                  return (
                    <React.Fragment key={step.stepNum}>
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => onNavigate(step.id)}
                        className={`flex items-center gap-2 text-[12px] pb-1 transition-colors duration-150 whitespace-nowrap shrink-0 ${
                          isCurrent
                            ? 'text-primary dark:text-inverse-primary font-semibold border-b-2 border-primary dark:border-inverse-primary'
                            : 'text-on-surface-variant dark:text-surface-variant hover:text-on-surface dark:hover:text-inverse-on-surface'
                        } disabled:opacity-40 disabled:cursor-not-allowed`}
                      >
                        <span
                          className={`w-5 h-5 rounded-full text-[11px] font-semibold flex items-center justify-center ${
                            isCurrent
                              ? 'bg-primary-container text-on-primary'
                              : isDone
                              ? 'bg-secondary-container text-on-secondary-container'
                              : 'bg-surface-container dark:bg-surface-container-high/20 text-on-surface-variant dark:text-surface-variant'
                          }`}
                        >
                          {isDone ? '✓' : step.stepNum}
                        </span>
                        <span>{step.label}</span>
                      </button>
                      {idx < pipelineSteps.length - 1 && (
                        <span className="material-symbols-outlined text-[16px] text-outline-variant dark:text-outline">
                          chevron_right
                        </span>
                      )}
                    </React.Fragment>
                  );
                })}
              </nav>
            </div>

            {/* Trailing Actions */}
            <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
              {/* Code-calculated badge with tooltip */}
              <div className="relative group hidden sm:block" data-tour="tour-code-calculated">
                <button
                  type="button"
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-secondary-container/80 dark:bg-secondary/25 text-on-secondary-container dark:text-secondary-fixed text-[12px] font-medium whitespace-nowrap shrink-0"
                >
                  <span className="material-symbols-outlined text-[15px] material-symbols-filled">
                    verified
                  </span>
                  <span>{t(language, 'codeCalculated')}</span>
                </button>
                <div className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 absolute right-0 top-full mt-2 w-64 p-3 rounded-xl bg-inverse-surface text-inverse-on-surface text-[12px] shadow-lg z-50 border border-outline/40">
                  {t(language, 'codeCalculatedTooltip')}
                </div>
              </div>

              <button
                type="button"
                onClick={onOpenTour}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-outline-variant dark:border-outline/50 text-[12px] font-medium text-on-surface-variant dark:text-surface-variant hover:bg-surface-container-low dark:hover:bg-surface-container-high/10 transition-colors whitespace-nowrap shrink-0"
              >
                <span className="material-symbols-outlined text-[16px]">help</span>
                <span>{t(language, 'takeTour')}</span>
              </button>

              <div data-tour="tour-controls" className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  aria-label="Toggle language"
                  onClick={onToggleLanguage}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-outline-variant dark:border-outline/50 text-[12px] font-medium text-on-surface-variant dark:text-surface-variant hover:bg-surface-container-low dark:hover:bg-surface-container-high/10 transition-colors whitespace-nowrap shrink-0"
                >
                  <span className="material-symbols-outlined text-[16px]">translate</span>
                  <span>{language.toUpperCase()}</span>
                </button>

                <button
                  type="button"
                  aria-label="Toggle dark mode"
                  onClick={onToggleTheme}
                  className="p-2 rounded-lg text-on-surface-variant dark:text-surface-variant hover:bg-surface-container-low dark:hover:bg-surface-container-high/10 transition-colors"
                >
                  <span className="material-symbols-outlined text-[20px]">
                    {theme === 'dark' ? 'light_mode' : 'dark_mode'}
                  </span>
                </button>

                <button
                  type="button"
                  aria-label="Settings"
                  onClick={onOpenSettings}
                  className="p-2 rounded-lg text-on-surface-variant dark:text-surface-variant hover:bg-surface-container-low dark:hover:bg-surface-container-high/10 transition-colors"
                >
                  <span className="material-symbols-outlined text-[20px]">settings</span>
                </button>
              </div>
            </div>
          </div>
        </header>

        {/* Main Analytical Canvas */}
        <div className="flex-1 flex flex-col min-w-0">{children}</div>

        {/* Floating 1-Click Run Full Analysis Button */}
        {hasDataset && activeScreen !== 'dashboard' && (
          <button
            type="button"
            disabled={isRunningFullAnalysis}
            onClick={onRunFullAnalysis}
            className="no-print fixed bottom-6 right-6 z-40 inline-flex items-center gap-2 px-5 py-3 rounded-full bg-primary-container text-on-primary hover:bg-primary text-[14px] font-medium shadow-lg hover:shadow-xl transition-all duration-150 disabled:opacity-60 whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[20px]">bolt</span>
            <span>
              {isRunningFullAnalysis ? t(language, 'runningPipeline') : t(language, 'runFullAnalysis1Click')}
            </span>
          </button>
        )}
      </div>
    </div>
  );
};
