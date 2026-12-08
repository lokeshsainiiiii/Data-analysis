import React, { useRef, useState } from 'react';
import { t } from '../i18n/translations';
import { extractHeadersAndRows } from '../services/fileParser';
import { Language, SourceType, UploadedDatasetFile } from '../types/insight';

interface ConnectScreenProps {
  language: Language;
  files: UploadedDatasetFile[];
  activeFileIndex: number;
  onSelectFileIndex: (idx: number) => void;
  onUploadFiles: (fileList: FileList | File[]) => Promise<void>;
  onLoadDemo: () => void;
  onChangeSheet: (sheetIdx: number) => void;
  onChangeHeaderRow: (rowNum: number) => void;
  onChangeSourceType: (source: SourceType) => void;
  onAnalyzeData: () => void;
  uploadError: string | null;
  onClearError: () => void;
  primaryKey: string;
  backupKey: string;
  onSaveKeys: (primary: string, backup: string) => void;
  driveUserEmail: string | null;
  driveNeedsAuth: boolean;
  isDriveBusy: boolean;
  driveError: string | null;
  onClearDriveError: () => void;
  onDriveSignIn: () => Promise<void>;
  onDrivePickFiles: () => Promise<void>;
  onDriveSignOut: () => Promise<void>;
  tableCount: number;
  onRemoveFile: (idx: number) => void;
  onGoToCombine: () => void;
}

export const ConnectScreen: React.FC<ConnectScreenProps> = ({
  language,
  files,
  activeFileIndex,
  onSelectFileIndex,
  onUploadFiles,
  onLoadDemo,
  onChangeSheet,
  onChangeHeaderRow,
  onChangeSourceType,
  onAnalyzeData,
  uploadError,
  onClearError,
  primaryKey,
  backupKey,
  onSaveKeys,
  driveUserEmail,
  driveNeedsAuth,
  isDriveBusy,
  driveError,
  onClearDriveError,
  onDriveSignIn,
  onDrivePickFiles,
  onDriveSignOut,
  tableCount,
  onRemoveFile,
  onGoToCombine,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [showPrimaryKey, setShowPrimaryKey] = useState(false);
  const [localPrimary, setLocalPrimary] = useState(primaryKey);
  const [localBackup, setLocalBackup] = useState(backupKey);
  const [keysSavedToast, setKeysSavedToast] = useState(false);

  const activeFile = files[activeFileIndex] ?? null;
  const activeSheet = activeFile?.sheets[activeFile.activeSheetIndex] ?? null;
  const extracted =
    activeFile && activeSheet
      ? extractHeadersAndRows(activeSheet.rawGrid, activeFile.headerRowOverride)
      : { headers: [], rows: [] };

  const handleFilesSelected = async (list: FileList | null) => {
    if (!list || list.length === 0) return;
    await onUploadFiles(list);
  };

  const handleKeyBlurOrSave = () => {
    onSaveKeys(localPrimary, localBackup);
    setKeysSavedToast(true);
    setTimeout(() => setKeysSavedToast(false), 2000);
  };

  const formatBytes = (bytes: number) => {
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-8 py-8 pb-24 space-y-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-[24px] md:text-[32px] font-bold tracking-tight text-on-surface dark:text-inverse-on-surface">
            {t(language, 'connectTitle')}
          </h1>
          <p className="text-[14px] text-on-surface-variant dark:text-surface-variant">
            {t(language, 'connectSubtitle')}
          </p>
        </div>
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-surface-container-low dark:bg-surface-container-high/10 border border-outline-variant dark:border-outline/40 text-[12px] font-medium text-on-surface-variant dark:text-surface-variant self-start sm:self-auto whitespace-nowrap">
          <span className="material-symbols-outlined text-[16px] text-primary dark:text-inverse-primary">
            info
          </span>
          <span>{t(language, 'maxFileSizeNote')}</span>
        </div>
      </div>

      {/* Upload Error Alert */}
      {uploadError && (
        <div className="rounded-xl bg-error-container text-on-error-container border border-error/30 p-4 flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <span className="material-symbols-outlined text-[20px] mt-0.5">error</span>
            <div>
              <div className="text-[14px] font-semibold">{t(language, 'fileLoadErrorTitle')}</div>
              <p className="text-[13px] mt-0.5">{uploadError}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClearError}
            className="p-1 rounded hover:bg-black/10 transition-colors"
            aria-label="Dismiss error"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>
      )}

      {/* 3 Source Cards Side-by-Side */}
      <section
        aria-label="Data Sources"
        data-tour="tour-connect-sources"
        className="grid grid-cols-1 md:grid-cols-3 gap-5"
      >
        {/* Card 1: Google Drive Picker */}
        <div className="bg-surface-container-lowest dark:bg-inverse-surface border border-outline-variant dark:border-outline/50 rounded-xl p-6 flex flex-col justify-between gap-5">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="w-11 h-11 rounded-xl bg-surface-container-low dark:bg-surface-container-high/15 flex items-center justify-center text-primary dark:text-inverse-primary">
                <span className="material-symbols-outlined text-[24px]">add_to_drive</span>
              </div>
              {driveUserEmail && !driveNeedsAuth && (
                <button
                  type="button"
                  onClick={onDriveSignOut}
                  className="text-[11px] font-medium text-on-surface-variant dark:text-surface-variant hover:text-error transition-colors"
                >
                  {t(language, 'signOut')}
                </button>
              )}
            </div>
            <div>
              <h2 className="text-[17px] font-semibold text-on-surface dark:text-inverse-on-surface">
                {t(language, 'chooseFromDrive')}
              </h2>
              <p className="text-[13px] text-on-surface-variant dark:text-surface-variant mt-1">
                {t(language, 'chooseFromDriveDesc')}
              </p>
              {driveUserEmail && !driveNeedsAuth && (
                <p className="text-[11px] font-medium text-secondary dark:text-secondary-fixed mt-1.5 truncate">
                  {t(language, 'connectedAs')} {driveUserEmail}
                </p>
              )}
            </div>
          </div>

          <div className="space-y-2.5">
            {driveError && (
              <div className="rounded-lg bg-error-container text-on-error-container p-2.5 text-[12px] flex items-start justify-between gap-2">
                <span>{driveError}</span>
                <button
                  type="button"
                  onClick={onClearDriveError}
                  aria-label="Dismiss Drive error"
                  className="shrink-0 hover:opacity-75"
                >
                  <span className="material-symbols-outlined text-[16px]">close</span>
                </button>
              </div>
            )}

            {driveNeedsAuth ? (
              <button
                type="button"
                disabled={isDriveBusy}
                onClick={onDriveSignIn}
                className="w-full h-10 px-4 rounded-lg bg-white dark:bg-[#131314] border border-[#747775] dark:border-[#8e918f] text-[#1f1f1f] dark:text-[#e3e3e3] hover:shadow-xs font-medium text-[14px] flex items-center justify-center gap-2.5 transition-all disabled:opacity-60"
              >
                <svg
                  className="w-[18px] h-[18px] shrink-0"
                  viewBox="0 0 48 48"
                  xmlns="http://www.w3.org/2000/svg"
                  aria-hidden="true"
                >
                  <path
                    fill="#EA4335"
                    d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                  />
                  <path
                    fill="#4285F4"
                    d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                  />
                  <path
                    fill="#34A853"
                    d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                  />
                  <path fill="none" d="M0 0h48v48H0z" />
                </svg>
                <span>{isDriveBusy ? t(language, 'connecting') : t(language, 'signInWithGoogle')}</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={isDriveBusy}
                onClick={onDrivePickFiles}
                className="w-full py-2.5 px-4 rounded-lg bg-primary-container hover:bg-primary text-on-primary font-medium text-[13px] flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-[18px]">
                  {isDriveBusy ? 'hourglass_top' : 'folder_shared'}
                </span>
                <span>{isDriveBusy ? t(language, 'downloadingDrive') : t(language, 'selectFromDrive')}</span>
              </button>
            )}

            <p className="text-[11px] font-medium text-on-surface-variant dark:text-surface-variant flex items-center justify-center gap-1">
              <span className="material-symbols-outlined text-[14px] text-secondary dark:text-secondary-fixed">
                lock
              </span>
              <span>{t(language, 'onlySeePickedFiles')}</span>
            </p>
          </div>
        </div>

        {/* Card 2: Drag-and-Drop CSV/Excel Upload Zone */}
        <div
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            handleFilesSelected(e.dataTransfer.files);
          }}
          className={`bg-surface-container-lowest dark:bg-inverse-surface border-2 border-dashed rounded-xl p-6 flex flex-col justify-between gap-4 cursor-pointer transition-colors duration-150 ${
            isDragging
              ? 'border-primary bg-surface-container-low dark:bg-primary-container/15'
              : 'border-primary-fixed-dim dark:border-outline hover:bg-surface-container-low/50 dark:hover:bg-surface-container-high/10'
          }`}
        >
          <div className="flex flex-col items-center text-center space-y-3 my-auto py-2">
            <div className="w-12 h-12 rounded-full bg-primary-fixed dark:bg-primary-container/30 text-primary dark:text-inverse-primary flex items-center justify-center">
              <span className="material-symbols-outlined text-[26px]">upload_file</span>
            </div>
            <div>
              <h2 className="text-[17px] font-semibold text-on-surface dark:text-inverse-on-surface">
                {t(language, 'dragDropTitle')}
              </h2>
              <p className="text-[13px] text-on-surface-variant dark:text-surface-variant mt-1">
                {t(language, 'orWord')}{' '}
                <span className="text-primary dark:text-inverse-primary font-semibold underline underline-offset-2">
                  {t(language, 'browseComputer')}
                </span>
              </p>
            </div>
            <span className="text-[11px] font-medium text-on-surface-variant dark:text-surface-variant">
              {t(language, 'multiFileSupportNote')}
            </span>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.tsv,.xlsx,.xls"
            multiple
            className="hidden"
            onChange={(e) => {
              handleFilesSelected(e.target.files);
              e.target.value = '';
            }}
          />
        </div>

        {/* Card 3: Use Demo Data */}
        <div className="bg-surface-container-lowest dark:bg-inverse-surface border border-outline-variant dark:border-outline/50 rounded-xl p-6 flex flex-col justify-between gap-5">
          <div className="space-y-3">
            <div className="w-11 h-11 rounded-xl bg-secondary-container/50 dark:bg-secondary/20 flex items-center justify-center text-on-secondary-container dark:text-secondary-fixed">
              <span className="material-symbols-outlined text-[24px]">dataset</span>
            </div>
            <div>
              <h2 className="text-[17px] font-semibold text-on-surface dark:text-inverse-on-surface">
                {t(language, 'useDemoDataTitle')}
              </h2>
              <p className="text-[13px] text-on-surface-variant dark:text-surface-variant mt-1">
                {t(language, 'useDemoDataDesc')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onLoadDemo}
            className="w-full py-2.5 px-4 rounded-lg bg-surface-container-low dark:bg-surface-container-high/15 border border-outline-variant dark:border-outline/50 text-primary dark:text-inverse-primary font-medium text-[14px] hover:bg-surface-container dark:hover:bg-surface-container-high/25 transition-colors flex items-center justify-center gap-2"
          >
            <span className="material-symbols-outlined text-[18px]">play_arrow</span>
            <span>{t(language, 'loadDemoDataset')}</span>
          </button>
        </div>
      </section>

      {/* Gemini API Key Section (Browser localStorage only) */}
      <section
        aria-label="API Configuration"
        className="bg-surface-container-lowest dark:bg-inverse-surface border border-outline-variant dark:border-outline/50 rounded-xl p-6 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-primary dark:text-inverse-primary">
              key
            </span>
            <h2 className="text-[17px] font-semibold text-on-surface dark:text-inverse-on-surface">
              {t(language, 'geminiKeyCardTitle')}
            </h2>
            {keysSavedToast && (
              <span className="text-[12px] font-semibold text-secondary dark:text-secondary-fixed">
                {t(language, 'savedLocally')}
              </span>
            )}
          </div>
          <a
            href="https://aistudio.google.com/app/apikey"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[12px] font-medium text-primary dark:text-inverse-primary hover:underline whitespace-nowrap"
          >
            <span>{t(language, 'getFreeKey')}</span>
            <span className="material-symbols-outlined text-[15px]">open_in_new</span>
          </a>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label
              htmlFor="geminiKey"
              className="block text-[12px] font-medium text-on-surface dark:text-inverse-on-surface"
            >
              {t(language, 'primaryGeminiKey')}
            </label>
            <div className="relative">
              <input
                id="geminiKey"
                type={showPrimaryKey ? 'text' : 'password'}
                value={localPrimary}
                onChange={(e) => setLocalPrimary(e.target.value)}
                onBlur={handleKeyBlurOrSave}
                placeholder={t(language, 'primaryKeyPlaceholder')}
                className="w-full rounded-lg border border-outline-variant dark:border-outline/50 bg-surface-container-lowest dark:bg-[#1b2234] px-3.5 py-2.5 pr-10 font-mono text-[13px] text-on-surface dark:text-inverse-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
              />
              <button
                type="button"
                aria-label="Show or hide API key"
                onClick={() => setShowPrimaryKey((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant dark:text-surface-variant hover:text-on-surface"
              >
                <span className="material-symbols-outlined text-[18px]">
                  {showPrimaryKey ? 'visibility_off' : 'visibility'}
                </span>
              </button>
            </div>
          </div>
          <div className="space-y-1.5">
            <label
              htmlFor="backupKey"
              className="block text-[12px] font-medium text-on-surface-variant dark:text-surface-variant"
            >
              {t(language, 'backupKeyLabel')}{' '}
              <span className="text-[11px] text-outline">{t(language, 'backupKeyHint')}</span>
            </label>
            <div className="flex gap-2">
              <input
                id="backupKey"
                type="password"
                value={localBackup}
                onChange={(e) => setLocalBackup(e.target.value)}
                onBlur={handleKeyBlurOrSave}
                placeholder={t(language, 'backupKeyPlaceholder')}
                className="flex-1 rounded-lg border border-outline-variant dark:border-outline/50 bg-surface-container-lowest dark:bg-[#1b2234] px-3.5 py-2.5 font-mono text-[13px] text-on-surface dark:text-inverse-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
              />
              <button
                type="button"
                onClick={handleKeyBlurOrSave}
                className="px-4 py-2 rounded-lg bg-surface-container-low dark:bg-surface-container-high/15 border border-outline-variant dark:border-outline/50 text-[13px] font-medium text-on-surface dark:text-inverse-on-surface hover:bg-surface-container transition-colors whitespace-nowrap"
              >
                {t(language, 'saveKey')}
              </button>
            </div>
          </div>
        </div>
        <p className="text-[12px] text-on-surface-variant dark:text-surface-variant">
          {t(language, 'apiKeyPrivacyNote')}
        </p>
      </section>

      {/* Active Preparation Panel */}
      {activeFile && activeSheet ? (
        <section
          aria-label="Preparation Panel"
          className="bg-surface-container-lowest dark:bg-inverse-surface border border-outline-variant dark:border-outline/50 rounded-xl p-6 space-y-6 shadow-xs"
        >
          {/* Multi-file switcher if 1+ files uploaded */}
          {files.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-2 border-b border-outline-variant/60 dark:border-outline/40">
              <span className="text-[12px] font-medium text-on-surface-variant dark:text-surface-variant mr-1 shrink-0">
                {t(language, 'loadedFiles')} ({files.length}):
              </span>
              {files.map((f, idx) => (
                <div
                  key={f.id}
                  className={`inline-flex items-center gap-1 rounded-lg text-[12px] font-medium whitespace-nowrap transition-colors ${
                    idx === activeFileIndex
                      ? 'bg-primary-container text-on-primary'
                      : 'bg-surface-container-low dark:bg-surface-container-high/15 text-on-surface-variant dark:text-surface-variant hover:text-on-surface'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectFileIndex(idx)}
                    className="pl-3 py-1.5 pr-1"
                  >
                    {f.fileName}
                  </button>
                  {files.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onRemoveFile(idx)}
                      aria-label={`Remove ${f.fileName}`}
                      className="pr-2 py-1.5 opacity-80 hover:opacity-100"
                    >
                      <span className="material-symbols-outlined text-[14px]">close</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Panel Header */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-outline-variant dark:border-outline/40">
            <div className="flex items-start sm:items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-primary-fixed dark:bg-primary-container/30 text-primary dark:text-inverse-primary flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[22px]">table_chart</span>
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-[18px] font-semibold text-on-surface dark:text-inverse-on-surface">
                    {activeFile.fileName}
                  </h2>
                  <span className="text-[12px] text-on-surface-variant dark:text-surface-variant tabular-nums">
                    {formatBytes(activeFile.fileSize)} · {extracted.rows.length.toLocaleString()} {t(language, 'rowsWord')} · {extracted.headers.length} {t(language, 'colsWord')}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-3 mt-1.5 text-[12px]">
                  <span className="inline-flex items-center gap-1 font-semibold text-secondary dark:text-secondary-fixed">
                    <span className="material-symbols-outlined text-[15px]">auto_awesome</span>
                    <span>
                      {language === 'hi'
                        ? `स्रोत पहचान: ${activeFile.sourceType}`
                        : `Looks like a ${activeFile.sourceType} export`}
                    </span>
                  </span>
                  <span aria-hidden="true" className="text-outline-variant">·</span>
                  <span className="inline-flex items-center gap-1 font-medium text-tertiary dark:text-tertiary-fixed-dim">
                    <span className="material-symbols-outlined text-[15px]">vertical_align_top</span>
                    <span>
                      {language === 'hi'
                        ? `हेडर पंक्ति ${activeSheet.detectedHeaderRow} पर मिला`
                        : `Header detected on row ${activeSheet.detectedHeaderRow}`}
                    </span>
                  </span>
                  {activeSheet.mergedCellCount > 0 && (
                    <>
                      <span aria-hidden="true" className="text-outline-variant">·</span>
                      <span className="text-primary dark:text-inverse-primary font-medium">
                        {language === 'hi'
                          ? `${activeSheet.mergedCellCount} मर्ज सेल अलग किए गए`
                          : `${activeSheet.mergedCellCount} merged cells unmerged`}
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Controls: Source Type, Header Row Override, Excel Sheet */}
            <div className="flex flex-wrap items-center gap-3 self-start lg:self-auto">
              <label className="flex items-center gap-1.5 text-[12px]">
                <span className="text-on-surface-variant dark:text-surface-variant font-medium">
                  {t(language, 'sourceLabel')}
                </span>
                <select
                  value={activeFile.sourceType}
                  onChange={(e) => onChangeSourceType(e.target.value as SourceType)}
                  className="rounded-lg border border-outline-variant dark:border-outline/50 bg-surface-container-lowest dark:bg-[#1b2234] px-2.5 py-1.5 text-[12px] text-on-surface dark:text-inverse-on-surface outline-none"
                >
                  <option value="Google Ads">Google Ads</option>
                  <option value="Meta Ads">Meta Ads</option>
                  <option value="GA4">GA4</option>
                  <option value="Shopify">Shopify</option>
                  <option value="Generic">Generic</option>
                </select>
              </label>

              <label className="flex items-center gap-1.5 text-[12px]">
                <span className="text-on-surface-variant dark:text-surface-variant font-medium">
                  {t(language, 'headerRowLabel')}
                </span>
                <input
                  type="number"
                  min={1}
                  max={Math.min(activeSheet.rawGrid.length, 25)}
                  value={activeFile.headerRowOverride}
                  onChange={(e) => onChangeHeaderRow(Math.max(1, Number(e.target.value) || 1))}
                  className="w-16 rounded-lg border border-outline-variant dark:border-outline/50 bg-surface-container-lowest dark:bg-[#1b2234] px-2.5 py-1.5 text-[12px] font-mono tabular-nums text-on-surface dark:text-inverse-on-surface outline-none"
                />
              </label>

              {activeFile.sheets.length > 1 && (
                <label className="flex items-center gap-1.5 text-[12px]">
                  <span className="text-on-surface-variant dark:text-surface-variant font-medium">
                    {t(language, 'excelSheetLabel')}
                  </span>
                  <select
                    value={activeFile.activeSheetIndex}
                    onChange={(e) => onChangeSheet(Number(e.target.value))}
                    className="rounded-lg border border-outline-variant dark:border-outline/50 bg-surface-container-lowest dark:bg-[#1b2234] px-2.5 py-1.5 text-[12px] text-on-surface dark:text-inverse-on-surface outline-none"
                  >
                    {activeFile.sheets.map((s, idx) => (
                      <option key={s.name} value={idx}>
                        {s.name} ({Math.max(0, s.rawGrid.length - s.detectedHeaderRow)} {t(language, 'rowsWord')})
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
          </div>

          {/* Multi-sheet / Multi-file Combine Files Readiness Callout */}
          {tableCount >= 2 && (
            <div className="rounded-xl bg-surface-container-low dark:bg-surface-container-high/10 border border-outline-variant dark:border-outline/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg bg-primary-container text-on-primary flex items-center justify-center shrink-0 mt-0.5">
                  <span className="material-symbols-outlined text-[20px]">join_inner</span>
                </div>
                <div>
                  <div className="text-[12px] font-semibold text-primary dark:text-inverse-primary">
                    {language === 'hi'
                      ? `आपकी फ़ाइलों व शीट्स में ${tableCount} टेबल मिले`
                      : `${tableCount} tables detected across your files & sheets`}
                  </div>
                  <p className="text-[14px] text-on-surface dark:text-inverse-on-surface font-medium mt-0.5">
                    {language === 'hi'
                      ? 'DuckDB कॉलम नाम और वैल्यू ओवरलैप की तुलना करके इन्हें एक SQL व्यू में जोड़ सकता है।'
                      : 'DuckDB can compare column names and value overlap to combine these tables as a SQL view.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onGoToCombine}
                className="px-4 py-2 rounded-lg bg-primary-container text-on-primary text-[13px] font-semibold hover:bg-primary transition-colors flex items-center gap-1.5 shrink-0 whitespace-nowrap"
              >
                <span>{t(language, 'openCombineFiles')}</span>
                <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
              </button>
            </div>
          )}

          {/* Compact Schema / Row Preview Table */}
          <div className="overflow-x-auto rounded-lg border border-outline-variant dark:border-outline/40">
            <table className="w-full text-left border-collapse">
              <thead className="bg-surface-container-low dark:bg-surface-container-high/15 border-b border-outline-variant dark:border-outline/40">
                <tr>
                  <th className="py-2.5 px-3 text-[11px] font-semibold text-on-surface-variant dark:text-surface-variant">
                    #
                  </th>
                  {extracted.headers.slice(0, 7).map((h) => (
                    <th
                      key={h}
                      className="py-2.5 px-3 text-[11px] font-semibold text-on-surface dark:text-inverse-on-surface whitespace-nowrap"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/60 dark:divide-outline/30 text-[13px]">
                {extracted.rows.slice(0, 5).map((row, idx) => (
                  <tr
                    key={idx}
                    className="bg-surface-container-lowest dark:bg-inverse-surface hover:bg-surface-container-low/50 dark:hover:bg-surface-container-high/10"
                  >
                    <td className="py-2.5 px-3 font-mono text-[12px] text-on-surface-variant dark:text-surface-variant tabular-nums">
                      {activeFile.headerRowOverride + idx + 1}
                    </td>
                    {extracted.headers.slice(0, 7).map((h) => (
                      <td
                        key={h}
                        className="py-2.5 px-3 font-mono text-[12px] text-on-surface dark:text-inverse-on-surface whitespace-nowrap max-w-[180px] truncate tabular-nums"
                      >
                        {row[h] || <span className="text-error font-semibold">NULL</span>}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <div className="rounded-xl bg-surface-container-low/70 dark:bg-surface-container-high/10 border border-outline-variant dark:border-outline/40 p-8 text-center space-y-3">
          <p className="text-[14px] text-on-surface-variant dark:text-surface-variant">
            {t(language, 'noDatasetLoaded')}
          </p>
        </div>
      )}

      {/* Privacy Note Banner */}
      <div className="rounded-xl bg-surface-container-low dark:bg-surface-container-high/10 border border-outline-variant dark:border-outline/40 p-4 flex items-center gap-3">
        <span className="material-symbols-outlined text-[20px] text-secondary dark:text-secondary-fixed shrink-0">
          shield_lock
        </span>
        <p className="text-[14px] text-on-surface dark:text-inverse-on-surface">
          {t(language, 'privacyBanner')}
        </p>
      </div>

      {/* Large Primary Bottom CTA */}
      <div className="flex justify-end gap-3 pt-1 pb-4">
        {tableCount >= 2 ? (
          <>
            <button
              type="button"
              disabled={!activeFile}
              onClick={onAnalyzeData}
              className="px-5 py-4 rounded-xl border border-outline-variant dark:border-outline/50 bg-surface-container-lowest dark:bg-inverse-surface text-on-surface dark:text-inverse-on-surface hover:bg-surface-container-low font-medium text-[15px] transition-colors whitespace-nowrap"
            >
              {t(language, 'skipCombineClean')}
            </button>
            <button
              type="button"
              disabled={!activeFile}
              onClick={onGoToCombine}
              className="w-full sm:w-auto px-8 py-4 rounded-xl bg-primary-container text-on-primary hover:bg-primary disabled:opacity-50 disabled:cursor-not-allowed font-semibold text-[16px] shadow-md hover:shadow-lg transition-all duration-150 flex items-center justify-center gap-2.5 whitespace-nowrap"
            >
              <span>
                {t(language, 'combineFilesBtn')} ({tableCount})
              </span>
              <span className="material-symbols-outlined text-[22px]">arrow_forward</span>
            </button>
          </>
        ) : (
          <button
            type="button"
            disabled={!activeFile}
            onClick={onAnalyzeData}
            className="w-full sm:w-auto px-8 py-4 rounded-xl bg-primary-container text-on-primary hover:bg-primary disabled:opacity-50 disabled:cursor-not-allowed font-semibold text-[16px] shadow-md hover:shadow-lg transition-all duration-150 flex items-center justify-center gap-2.5 whitespace-nowrap"
          >
            <span>{t(language, 'analyzeMyData')}</span>
            <span className="material-symbols-outlined text-[22px]">arrow_forward</span>
          </button>
        )}
      </div>
    </main>
  );
};
