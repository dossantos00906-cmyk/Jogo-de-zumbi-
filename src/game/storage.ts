import type { SavedStats } from './types';

const STORAGE_KEY = 'zona_morta_3d_stats_v1';

const DEFAULT_STATS: SavedStats = {
  bestScore: 0,
  bestWave: 0,
  totalKills: 0,
  muted: false,
  cameraMode: 'tactical',
};

export function loadSavedStats(): SavedStats {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_STATS };
    const parsed = JSON.parse(raw) as Partial<SavedStats>;
    return {
      bestScore: typeof parsed.bestScore === 'number' && Number.isFinite(parsed.bestScore) ? parsed.bestScore : 0,
      bestWave: typeof parsed.bestWave === 'number' && Number.isFinite(parsed.bestWave) ? parsed.bestWave : 0,
      totalKills: typeof parsed.totalKills === 'number' && Number.isFinite(parsed.totalKills) ? parsed.totalKills : 0,
      muted: Boolean(parsed.muted),
      cameraMode: parsed.cameraMode === 'shoulder' ? 'shoulder' : 'tactical',
    };
  } catch {
    return { ...DEFAULT_STATS };
  }
}

export function saveStats(stats: SavedStats): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}
