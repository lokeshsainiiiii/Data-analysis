import { openDB, DBSchema, IDBPDatabase } from 'idb';
import { Language, SavedProject, ThemeMode } from '../types/insight';

interface AICacheRecord {
  hash: string;
  task: string;
  responseText: string;
  createdAt: number;
}

interface InsightDB extends DBSchema {
  projects: {
    key: string;
    value: SavedProject;
    indexes: { 'by-updated': number };
  };
  ai_cache: {
    key: string;
    value: AICacheRecord;
  };
}

const DB_NAME = 'insightai_browser_db';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<InsightDB>> | null = null;

function getDB(): Promise<IDBPDatabase<InsightDB>> {
  if (!dbPromise) {
    dbPromise = openDB<InsightDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('projects')) {
          const store = db.createObjectStore('projects', { keyPath: 'id' });
          store.createIndex('by-updated', 'updatedAt');
        }
        if (!db.objectStoreNames.contains('ai_cache')) {
          db.createObjectStore('ai_cache', { keyPath: 'hash' });
        }
      },
    });
  }
  return dbPromise;
}

// LocalStorage Keys (User's own keys & UI preferences only)
const LS_PRIMARY_KEY = 'insightai_gemini_primary_key';
const LS_BACKUP_KEY = 'insightai_gemini_backup_key';
const LS_ACTIVE_KEY_SLOT = 'insightai_gemini_active_slot';
const LS_LANGUAGE = 'insightai_language';
const LS_THEME = 'insightai_theme';
const LS_ACTIVE_PROJECT = 'insightai_active_project_id';
const LS_TOUR_COMPLETED = 'insightai_tour_completed';

export function getStoredKeys(): {
  primaryKey: string;
  backupKey: string;
  activeSlot: 'primary' | 'backup';
} {
  return {
    primaryKey: localStorage.getItem(LS_PRIMARY_KEY) ?? '',
    backupKey: localStorage.getItem(LS_BACKUP_KEY) ?? '',
    activeSlot: (localStorage.getItem(LS_ACTIVE_KEY_SLOT) as 'primary' | 'backup') || 'primary',
  };
}

export function saveStoredKeys(primaryKey: string, backupKey: string): void {
  localStorage.setItem(LS_PRIMARY_KEY, primaryKey.trim());
  localStorage.setItem(LS_BACKUP_KEY, backupKey.trim());
}

export function setActiveKeySlot(slot: 'primary' | 'backup'): void {
  localStorage.setItem(LS_ACTIVE_KEY_SLOT, slot);
}

export function getActiveApiKey(): string {
  const { primaryKey, backupKey, activeSlot } = getStoredKeys();
  if (activeSlot === 'backup' && backupKey) return backupKey;
  return primaryKey || backupKey;
}

export function getStoredLanguage(): Language {
  const val = localStorage.getItem(LS_LANGUAGE);
  return val === 'hi' ? 'hi' : 'en';
}

export function setStoredLanguage(lang: Language): void {
  localStorage.setItem(LS_LANGUAGE, lang);
}

export function getStoredTheme(): ThemeMode {
  const val = localStorage.getItem(LS_THEME);
  return val === 'dark' ? 'dark' : 'light';
}

export function setStoredTheme(theme: ThemeMode): void {
  localStorage.setItem(LS_THEME, theme);
}

export function getActiveProjectId(): string | null {
  return localStorage.getItem(LS_ACTIVE_PROJECT);
}

export function setActiveProjectId(id: string | null): void {
  if (id) localStorage.setItem(LS_ACTIVE_PROJECT, id);
  else localStorage.removeItem(LS_ACTIVE_PROJECT);
}

export function getTourCompleted(): boolean {
  return localStorage.getItem(LS_TOUR_COMPLETED) === 'true';
}

export function setTourCompleted(done: boolean): void {
  if (done) localStorage.setItem(LS_TOUR_COMPLETED, 'true');
  else localStorage.removeItem(LS_TOUR_COMPLETED);
}

// IndexedDB Project CRUD
export async function saveProjectToIDB(project: SavedProject): Promise<void> {
  const db = await getDB();
  await db.put('projects', { ...project, updatedAt: Date.now() });
}

export async function listProjectsFromIDB(): Promise<SavedProject[]> {
  const db = await getDB();
  const all = await db.getAllFromIndex('projects', 'by-updated');
  return all.reverse();
}

export async function getProjectFromIDB(id: string): Promise<SavedProject | undefined> {
  const db = await getDB();
  return db.get('projects', id);
}

export async function deleteProjectFromIDB(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('projects', id);
}

// AI Cache in IndexedDB
export async function hashRequestPayload(payload: unknown): Promise<string> {
  const text = JSON.stringify(payload);
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoder = new TextEncoder();
    const data = encoder.encode(text);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Deterministic fallback hash
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fnv_${(h >>> 0).toString(16)}`;
}

export async function getCachedAIResponse(hash: string): Promise<string | null> {
  const db = await getDB();
  const record = await db.get('ai_cache', hash);
  return record ? record.responseText : null;
}

export async function setCachedAIResponse(
  hash: string,
  task: string,
  responseText: string
): Promise<void> {
  const db = await getDB();
  await db.put('ai_cache', {
    hash,
    task,
    responseText,
    createdAt: Date.now(),
  });
}

export async function clearAllBrowserData(): Promise<void> {
  localStorage.removeItem(LS_PRIMARY_KEY);
  localStorage.removeItem(LS_BACKUP_KEY);
  localStorage.removeItem(LS_ACTIVE_KEY_SLOT);
  localStorage.removeItem(LS_ACTIVE_PROJECT);
  localStorage.removeItem(LS_TOUR_COMPLETED);
  const db = await getDB();
  await db.clear('projects');
  await db.clear('ai_cache');
}
