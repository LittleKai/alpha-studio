export const MESH_OPTIMIZER_RELEASE_BASE_URL =
    'https://download.giaiphapsangtao.com/file/alpha-studio/mesh-optimizer-app';
// ponytail: keep synced when B2 retention (KeepVersions=3) prunes older versions
const MESH_OPTIMIZER_FALLBACK_VERSION = '1.5.1';
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001/api';

interface ReleaseAsset {
    name?: string;
    browser_download_url?: string;
    size?: number;
}

interface RawManifest {
    tag_name?: string;
    version?: string;
    body?: string;
    html_url?: string;
    published_at?: string;
    assets?: ReleaseAsset[];
}

interface BackendReleaseResponse {
    success?: boolean;
    data?: Partial<MeshOptimizerReleaseInfo>;
}

export interface MeshOptimizerReleaseInfo {
    version: string;
    windowsZipUrl: string;
    windowsSize?: number;
    windowsInstallerUrl?: string;
    installerSize?: number;
    macosDmgUrl?: string;
    macosSize?: number;
    releaseNotes?: string;
    publishedAt: string;
}

export interface MeshOptimizerReleaseResult {
    release: MeshOptimizerReleaseInfo;
    isFallback: boolean;
}

export const MESH_OPTIMIZER_RELEASE_METADATA_URL = `${MESH_OPTIMIZER_RELEASE_BASE_URL}/version.json`;

export const FALLBACK_MESH_OPTIMIZER_RELEASE: MeshOptimizerReleaseInfo = {
    version: MESH_OPTIMIZER_FALLBACK_VERSION,
    windowsZipUrl: `${MESH_OPTIMIZER_RELEASE_BASE_URL}/releases/alpha-mesh-optimizer-windows-v${MESH_OPTIMIZER_FALLBACK_VERSION}.zip`,
    windowsSize: 78508481,
    macosDmgUrl: `${MESH_OPTIMIZER_RELEASE_BASE_URL}/releases/alpha-mesh-optimizer-macos-v${MESH_OPTIMIZER_FALLBACK_VERSION}.dmg`,
    macosSize: 55925084,
    releaseNotes: 'ALPHA Mesh Optimizer release build.',
    publishedAt: '2026-12-14T21:10:34Z',
};

const normalizeVersion = (value?: string): string => {
    if (!value) return MESH_OPTIMIZER_FALLBACK_VERSION;
    const trimmed = String(value).trim();
    return trimmed.startsWith('v') ? trimmed.slice(1) : trimmed;
};

const findAsset = (assets: ReleaseAsset[], predicate: (name: string) => boolean): ReleaseAsset | undefined =>
    assets.find((asset) => predicate((asset.name || '').toLowerCase()));

const isGithubUrl = (url?: string): boolean =>
    typeof url === 'string' && /(?:^|\/\/)(?:[\w-]+\.)?github\.com(?:\/|$)/i.test(url);

const stripGithubLinks = (text?: string): string | undefined => {
    if (!text || typeof text !== 'string') return undefined;
    const cleaned = text.replace(/https?:\/\/(?:[\w-]+\.)?github\.com\/\S+/gi, '').trim();
    return cleaned || undefined;
};

export function toCdnUrl(url?: string): string | undefined {
    if (!url || typeof url !== 'string' || isGithubUrl(url)) return undefined;
    return url.replace(
        'https://f004.backblazeb2.com/file/alpha-studio',
        'https://download.giaiphapsangtao.com/file/alpha-studio',
    );
}

export function parseMeshOptimizerManifest(manifest: RawManifest | null | undefined): MeshOptimizerReleaseInfo {
    const version = normalizeVersion(manifest?.tag_name || manifest?.version);
    const assets = Array.isArray(manifest?.assets) ? manifest.assets : [];

    const windowsZipAsset =
        findAsset(assets, (name) => name.includes('windows') && name.endsWith('.zip'))
        || findAsset(assets, (name) => name.endsWith('.zip'));

    const installerAsset =
        findAsset(
            assets,
            (name) => (name.includes('setup') || name.includes('installer'))
                && (name.endsWith('.exe') || name.endsWith('.msi')),
        )
        || findAsset(assets, (name) => name.endsWith('.exe') || name.endsWith('.msi'));

    const macosDmgAsset =
        findAsset(
            assets,
            (name) => (name.includes('macos') || name.includes('darwin')) && name.endsWith('.dmg'),
        )
        || findAsset(assets, (name) => name.endsWith('.dmg'));

    return {
        version,
        windowsZipUrl:
            toCdnUrl(windowsZipAsset?.browser_download_url)
            || `${MESH_OPTIMIZER_RELEASE_BASE_URL}/releases/alpha-mesh-optimizer-windows-v${version}.zip`,
        windowsSize: windowsZipAsset?.size,
        windowsInstallerUrl: installerAsset ? toCdnUrl(installerAsset.browser_download_url) : undefined,
        installerSize: installerAsset?.size,
        macosDmgUrl: macosDmgAsset ? toCdnUrl(macosDmgAsset.browser_download_url) : undefined,
        macosSize: macosDmgAsset?.size,
        releaseNotes: stripGithubLinks(manifest?.body) || FALLBACK_MESH_OPTIMIZER_RELEASE.releaseNotes,
        publishedAt: manifest?.published_at || new Date().toISOString(),
    };
}

export function formatFileSize(bytes?: number): string {
    if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) return '';
    const mb = bytes / (1024 * 1024);
    if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB`;
    return `${mb.toFixed(1)} MB`;
}

export async function fetchLatestMeshOptimizerRelease(): Promise<MeshOptimizerReleaseResult> {
    // 1. Try backend release endpoint (cached in Mongo + B2 proxy)
    try {
        const res = await fetch(`${API_URL}/mesh-optimizer/releases/latest`, { cache: 'no-store' });
        if (res.ok) {
            const json = (await res.json()) as BackendReleaseResponse;
            const windowsZipUrl = toCdnUrl(json?.data?.windowsZipUrl);
            if (windowsZipUrl && json?.data) {
                return {
                    release: {
                        version: normalizeVersion(json.data.version),
                        windowsZipUrl,
                        windowsSize: json.data.windowsSize,
                        windowsInstallerUrl: toCdnUrl(json.data.windowsInstallerUrl),
                        installerSize: json.data.installerSize,
                        macosDmgUrl: toCdnUrl(json.data.macosDmgUrl),
                        macosSize: json.data.macosSize,
                        releaseNotes: stripGithubLinks(json.data.releaseNotes) || FALLBACK_MESH_OPTIMIZER_RELEASE.releaseNotes,
                        publishedAt: json.data.publishedAt || FALLBACK_MESH_OPTIMIZER_RELEASE.publishedAt,
                    },
                    isFallback: false,
                };
            }
        }
    } catch {
        // Fall through to direct B2 manifest
    }

    // 2. Fallback directly to B2 CDN version.json (e.g. before backend redeploy)
    try {
        const res = await fetch(`${MESH_OPTIMIZER_RELEASE_METADATA_URL}?t=${Date.now()}`, { cache: 'no-store' });
        if (res.ok) {
            const manifest = (await res.json()) as RawManifest;
            return {
                release: parseMeshOptimizerManifest(manifest),
                isFallback: false,
            };
        }
    } catch {
        // Fall through to static fallback
    }

    return {
        release: FALLBACK_MESH_OPTIMIZER_RELEASE,
        isFallback: true,
    };
}
