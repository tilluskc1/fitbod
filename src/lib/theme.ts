/**
 * (#484) Appearance: System / Light / Dark. A device preference like the rest-over cue: stored under
 * `fitbod-clone-v1:theme`, never part of the profile or the backup, and swept by Start over (which
 * returns it to System). Absent or unknown means "system".
 */
export type ThemePref = 'system' | 'light' | 'dark';
export const THEME_KEY = 'fitbod-clone-v1:theme';
export const THEME_COLORS = { light: '#e6f2f1', dark: '#13181a' } as const;

type ReadStore = Pick<Storage, 'getItem'>;
type WriteStore = Pick<Storage, 'setItem'>;

function store(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function readThemePref(from: ReadStore | null = store()): ThemePref {
  try {
    const value = from?.getItem(THEME_KEY);
    return value === 'light' || value === 'dark' ? value : 'system';
  } catch {
    return 'system';
  }
}

export function writeThemePref(pref: ThemePref, to: WriteStore | null = store()): void {
  try {
    to?.setItem(THEME_KEY, pref);
  } catch {
    // Storage refused: the choice lasts for this visit only.
  }
}

export const resolveTheme = (pref: ThemePref, systemDark: boolean): 'light' | 'dark' =>
  pref === 'system' ? (systemDark ? 'dark' : 'light') : pref;

interface RootLike {
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
}
interface MetaLike {
  media: string;
  content: string;
}

/**
 * Sets `data-theme` (CSS reads it) and the paired `theme-color` metas. System removes the attribute so
 * the `prefers-color-scheme` rules decide, and restores each meta to its own media colour.
 */
export function applyTheme(pref: ThemePref, root: RootLike, metas: MetaLike[]): void {
  if (pref === 'system') {
    root.removeAttribute('data-theme');
    for (const meta of metas) meta.content = /dark/.test(meta.media) ? THEME_COLORS.dark : THEME_COLORS.light;
  } else {
    root.setAttribute('data-theme', pref);
    for (const meta of metas) meta.content = THEME_COLORS[pref];
  }
}

/** Browser wiring: apply the stored preference to the page. */
export function applyStoredTheme(pref: ThemePref = readThemePref()): void {
  if (typeof document === 'undefined') return;
  const metas = Array.from(document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]'));
  applyTheme(pref, document.documentElement, metas);
}
