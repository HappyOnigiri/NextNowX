export const supportedLanguages = ["en", "ja"] as const;
export type SupportedLanguage = (typeof supportedLanguages)[number];

// 言語の設定はサーバーの設定ファイルが持ち、auto は環境のロケールから決めること
// を表す。表示言語そのものはサーバーが解決した実効言語である。
export const languagePreferences = ["auto", "en", "ja"] as const;
export type LanguagePreference = (typeof languagePreferences)[number];

export const themePreferences = ["system", "light", "dark"] as const;
export type ThemePreference = (typeof themePreferences)[number];
export type ResolvedTheme = Exclude<ThemePreference, "system">;

export const webUISettingsKey = "nnx.webui.settings";
const defaultGraphZoom = 1;
export const minGraphZoom = 0.08;
export const maxGraphZoom = 1.7;

// 下限は入れ子になった feature 名が省略記号だけにならない幅、上限はこれ以上広げ
// ても main-stage を圧迫するだけの幅である。
const defaultRailWidth = 248;
export const minRailWidth = 200;
export const maxRailWidth = 480;

interface WebUISettings {
  language?: SupportedLanguage;
  graphZoom?: number;
  theme?: ThemePreference;
  collapsedProjects?: string[];
  sidebarOrder?: Record<string, string[]>;
  hideCompletedTasks?: boolean;
  showTaskGroups?: boolean;
  railWidth?: number;
  railCollapsed?: boolean;
}

export function isSupportedLanguage(
  value: unknown,
): value is SupportedLanguage {
  return supportedLanguages.includes(value as SupportedLanguage);
}

function isThemePreference(value: unknown): value is ThemePreference {
  return themePreferences.includes(value as ThemePreference);
}

function isIDList(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.every((entry) => typeof entry === "string" && entry !== "")
  );
}

export function readWebUISettings(): WebUISettings {
  try {
    const value = localStorage.getItem(webUISettingsKey);
    if (!value) return {};
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== "object") return {};
    const candidate = parsed as {
      language?: unknown;
      graphZoom?: unknown;
      theme?: unknown;
      collapsedProjects?: unknown;
      sidebarOrder?: unknown;
      hideCompletedTasks?: unknown;
      showTaskGroups?: unknown;
      railWidth?: unknown;
      railCollapsed?: unknown;
    };
    const settings: WebUISettings = {};
    if (typeof candidate.hideCompletedTasks === "boolean")
      settings.hideCompletedTasks = candidate.hideCompletedTasks;
    if (typeof candidate.showTaskGroups === "boolean")
      settings.showTaskGroups = candidate.showTaskGroups;
    if (typeof candidate.railCollapsed === "boolean")
      settings.railCollapsed = candidate.railCollapsed;
    if (
      typeof candidate.railWidth === "number" &&
      Number.isFinite(candidate.railWidth) &&
      candidate.railWidth >= minRailWidth &&
      candidate.railWidth <= maxRailWidth
    )
      settings.railWidth = candidate.railWidth;
    if (isSupportedLanguage(candidate.language))
      settings.language = candidate.language;
    if (isThemePreference(candidate.theme)) settings.theme = candidate.theme;
    if (isIDList(candidate.collapsedProjects))
      settings.collapsedProjects = candidate.collapsedProjects;
    if (candidate.sidebarOrder && typeof candidate.sidebarOrder === "object")
      settings.sidebarOrder = Object.fromEntries(
        Object.entries(candidate.sidebarOrder).filter(([, ids]) =>
          isIDList(ids),
        ),
      );
    if (
      typeof candidate.graphZoom === "number" &&
      Number.isFinite(candidate.graphZoom) &&
      candidate.graphZoom >= minGraphZoom &&
      candidate.graphZoom <= maxGraphZoom
    )
      settings.graphZoom = candidate.graphZoom;
    return settings;
  } catch {
    return {};
  }
}

export function readGraphZoom() {
  return readWebUISettings().graphZoom ?? defaultGraphZoom;
}

export function writeGraphZoom(graphZoom: number) {
  if (
    !Number.isFinite(graphZoom) ||
    graphZoom < minGraphZoom ||
    graphZoom > maxGraphZoom
  )
    return;
  try {
    const settings = readWebUISettings();
    localStorage.setItem(
      webUISettingsKey,
      JSON.stringify({ ...settings, graphZoom }),
    );
  } catch {
    // ストレージが使えなくても、このセッション中はズームが変わる。
  }
}

// サイドバーの project の折りたたみは設定ダイアログではなく作業中に切り替えるの
// で、グラフのズームと同じ方法で保存する。折りたたみ中の ID だけを持つため、未知
// の project は既定で展開される。
export function readCollapsedProjects(): string[] {
  return readWebUISettings().collapsedProjects ?? [];
}

export function writeCollapsedProjects(collapsedProjects: string[]) {
  try {
    const settings = readWebUISettings();
    localStorage.setItem(
      webUISettingsKey,
      JSON.stringify({ ...settings, collapsedProjects }),
    );
  } catch {
    // ストレージが使えなくても、このセッション中は行が折りたたまれる。
  }
}

export function readSidebarOrder(): Record<string, string[]> {
  return readWebUISettings().sidebarOrder ?? {};
}

export function writeSidebarOrder(scope: string, ids: string[]) {
  try {
    const settings = readWebUISettings();
    const sidebarOrder = { ...settings.sidebarOrder, [scope]: ids };
    localStorage.setItem(
      webUISettingsKey,
      JSON.stringify({ ...settings, sidebarOrder }),
    );
  } catch {
    // ストレージが使えなくても、このセッション中は並び順が変わる。
  }
}

// 完了 task の非表示は設定ダイアログではなくグラフを見ながら切り替えるので、
// グラフのズームと同じ方法で保存する。未保存ならグラフは全 task を表示する。
export function readHideCompletedTasks(): boolean {
  return readWebUISettings().hideCompletedTasks ?? false;
}

export function writeHideCompletedTasks(hideCompletedTasks: boolean) {
  try {
    const settings = readWebUISettings();
    localStorage.setItem(
      webUISettingsKey,
      JSON.stringify({ ...settings, hideCompletedTasks }),
    );
  } catch {
    // ストレージが使えなくても、このセッション中は絞り込みが効く。
  }
}

export function readShowTaskGroups(): boolean {
  return readWebUISettings().showTaskGroups ?? true;
}

export function writeShowTaskGroups(showTaskGroups: boolean) {
  try {
    const settings = readWebUISettings();
    localStorage.setItem(
      webUISettingsKey,
      JSON.stringify({ ...settings, showTaskGroups }),
    );
  } catch {
    // ストレージが使えなくても、このセッション中は表示を切り替えられる。
  }
}

// サイドバーの幅と最小化は画面を見ながら調整するので、グラフのズームと同じ方法
// で保存する。幅 0 を最小化の印にはせず、復元先の幅を残すため別に持つ。
export function clampRailWidth(width: number): number {
  if (!Number.isFinite(width)) return defaultRailWidth;
  return Math.min(maxRailWidth, Math.max(minRailWidth, Math.round(width)));
}

export function readRailWidth(): number {
  return readWebUISettings().railWidth ?? defaultRailWidth;
}

export function writeRailWidth(railWidth: number) {
  if (
    !Number.isFinite(railWidth) ||
    railWidth < minRailWidth ||
    railWidth > maxRailWidth
  )
    return;
  try {
    const settings = readWebUISettings();
    localStorage.setItem(
      webUISettingsKey,
      JSON.stringify({ ...settings, railWidth }),
    );
  } catch {
    // ストレージが使えなくても、このセッション中は幅が変わる。
  }
}

export function readRailCollapsed(): boolean {
  return readWebUISettings().railCollapsed ?? false;
}

export function writeRailCollapsed(railCollapsed: boolean) {
  try {
    const settings = readWebUISettings();
    localStorage.setItem(
      webUISettingsKey,
      JSON.stringify({ ...settings, railCollapsed }),
    );
  } catch {
    // ストレージが使えなくても、このセッション中はサイドバーが隠れる。
  }
}

// 表示言語の正はサーバーの設定である。ここへの書き込みは初回描画で英語の画面が
// 一瞬見えるのを防ぐキャッシュで、設定を取得した時点で実効言語に上書きされる。
export function writeDisplayLanguage(language: SupportedLanguage) {
  try {
    const settings = readWebUISettings();
    localStorage.setItem(
      webUISettingsKey,
      JSON.stringify({ ...settings, language }),
    );
  } catch {
    // ストレージが使えなくても、このセッション中は言語が変わる。
  }
}

export function readThemePreference(): ThemePreference {
  return readWebUISettings().theme ?? "system";
}

export function resolveThemePreference(
  theme: ThemePreference,
  prefersDark: boolean,
): ResolvedTheme {
  return theme === "system" ? (prefersDark ? "dark" : "light") : theme;
}

export function writeThemePreference(theme: ThemePreference) {
  try {
    const settings = readWebUISettings();
    localStorage.setItem(
      webUISettingsKey,
      JSON.stringify({ ...settings, theme }),
    );
  } catch {
    // ストレージが使えなくても、このセッション中はテーマが変わる。
  }
}

// detectDisplayLanguage は設定が届くまでの初回描画に使う言語を返す。サーバーの
// 実効言語が届いたら i18n はそちらへ切り替わる。
export function detectDisplayLanguage(): SupportedLanguage {
  const saved = readWebUISettings().language;
  if (saved) return saved;
  const candidates = navigator.languages.length
    ? navigator.languages
    : [navigator.language];
  for (const candidate of candidates) {
    const base = candidate.toLowerCase().split("-")[0];
    if (isSupportedLanguage(base)) return base;
  }
  return "en";
}
