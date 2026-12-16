// Only used for the offline fallback below — the live URL always comes from the
// API. Must match CDN_BASE_URL on the backend.
const VIETYAKU_RELEASE_BASE_URL = 'https://download.giaiphapsangtao.com/file/alpha-studio/vietyaku-app';
const VIETYAKU_FALLBACK_VERSION = '1.1.0';
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001/api';

const isGithubUrl = (url?: string): boolean =>
    typeof url === 'string' && /(?:^|\/\/)(?:[\w-]+\.)?github\.com(?:\/|$)/i.test(url);

export const sanitizePublicAssetUrl = (url?: string): string | undefined => {
    if (!url || typeof url !== 'string' || isGithubUrl(url)) return undefined;
    return url;
};

export interface VietYakuReleaseInfo {
    version: string;
    /** Backblaze B2 CDN link — what the web download button uses. */
    windowsZipUrl: string;
    windowsSize?: number;
    androidApkUrl?: string;
    androidSize?: number;
    releaseNotes?: string;
    publishedAt: string;
}

export const VIETYAKU_FALLBACK_RELEASE: VietYakuReleaseInfo = {
    version: VIETYAKU_FALLBACK_VERSION,
    windowsZipUrl: `${VIETYAKU_RELEASE_BASE_URL}/releases/VietYaku-windows-x64-v${VIETYAKU_FALLBACK_VERSION}.zip`,
    publishedAt: new Date().toISOString(),
};

export const getLatestVietYakuRelease = async (): Promise<VietYakuReleaseInfo> => {
    const response = await fetch(`${API_URL}/vietyaku/releases/latest`, { cache: 'no-store' });
    if (!response.ok) {
        throw new Error('Failed to fetch VietYaku release metadata');
    }

    const json = await response.json() as { data?: Partial<VietYakuReleaseInfo> };
    const release = json.data;
    const windowsZipUrl = sanitizePublicAssetUrl(release?.windowsZipUrl);
    if (!windowsZipUrl || !release) {
        throw new Error('VietYaku release metadata is missing a download URL');
    }

    return {
        version: release.version || VIETYAKU_FALLBACK_RELEASE.version,
        windowsZipUrl,
        windowsSize: release.windowsSize,
        androidApkUrl: sanitizePublicAssetUrl(release.androidApkUrl),
        androidSize: release.androidSize,
        releaseNotes: release.releaseNotes,
        publishedAt: release.publishedAt || new Date().toISOString(),
    };
};
