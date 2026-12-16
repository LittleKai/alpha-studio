import { afterEach, describe, expect, it, vi } from 'vitest';
import {
    FALLBACK_MESH_OPTIMIZER_RELEASE,
    fetchLatestMeshOptimizerRelease,
    formatFileSize,
    parseMeshOptimizerManifest,
} from './meshOptimizerReleaseService';

describe('meshOptimizerReleaseService', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('parses full manifest with Windows ZIP and optional setup installer', () => {
        const parsed = parseMeshOptimizerManifest({
            tag_name: 'v1.2.0',
            body: 'Release notes',
            published_at: '2026-11-28T10:00:00Z',
            assets: [
                {
                    name: 'alpha-mesh-optimizer-windows-v1.2.0.zip',
                    browser_download_url:
                        'https://f004.backblazeb2.com/file/alpha-studio/mesh-optimizer-app/releases/alpha-mesh-optimizer-windows-v1.2.0.zip',
                    size: 19_500_000,
                },
                {
                    name: 'alpha-mesh-optimizer-setup-v1.2.0.exe',
                    browser_download_url:
                        'https://download.giaiphapsangtao.com/file/alpha-studio/mesh-optimizer-app/releases/alpha-mesh-optimizer-setup-v1.2.0.exe',
                    size: 15_000_000,
                },
            ],
        });

        expect(parsed.version).toBe('1.2.0');
        expect(parsed.windowsZipUrl).toBe(
            'https://download.giaiphapsangtao.com/file/alpha-studio/mesh-optimizer-app/releases/alpha-mesh-optimizer-windows-v1.2.0.zip',
        );
        expect(parsed.windowsSize).toBe(19_500_000);
        expect(parsed.windowsInstallerUrl).toContain('alpha-mesh-optimizer-setup-v1.2.0.exe');
        expect(parsed.installerSize).toBe(15_000_000);
        expect(parsed.macosDmgUrl).toBeUndefined();
        expect(parsed.macosSize).toBeUndefined();
        expect(parsed.macosCliUrl).toBeUndefined();
        expect(parsed.macosCliSize).toBeUndefined();
    });

    it('parses macOS Universal DMG and CLI tarball alongside Windows ZIP and normalizes CDN URLs', () => {
        const parsed = parseMeshOptimizerManifest({
            tag_name: 'v1.3.0',
            assets: [
                {
                    name: 'alpha-mesh-optimizer-windows-v1.3.0.zip',
                    browser_download_url:
                        'https://f004.backblazeb2.com/file/alpha-studio/mesh-optimizer-app/releases/alpha-mesh-optimizer-windows-v1.3.0.zip',
                    size: 6_500_000,
                },
                {
                    name: 'alpha-mesh-optimizer-macos-v1.3.0.dmg',
                    browser_download_url:
                        'https://f004.backblazeb2.com/file/alpha-studio/mesh-optimizer-app/releases/alpha-mesh-optimizer-macos-v1.3.0.dmg',
                    size: 11_200_000,
                },
                {
                    name: 'alpha-mesh-optimizer-macos-cli-v1.3.0.tar.gz',
                    browser_download_url:
                        'https://f004.backblazeb2.com/file/alpha-studio/mesh-optimizer-app/releases/alpha-mesh-optimizer-macos-cli-v1.3.0.tar.gz',
                    size: 4_800_000,
                },
            ],
        });

        expect(parsed.version).toBe('1.3.0');
        expect(parsed.windowsZipUrl).toBe(
            'https://download.giaiphapsangtao.com/file/alpha-studio/mesh-optimizer-app/releases/alpha-mesh-optimizer-windows-v1.3.0.zip',
        );
        expect(parsed.macosDmgUrl).toBe(
            'https://download.giaiphapsangtao.com/file/alpha-studio/mesh-optimizer-app/releases/alpha-mesh-optimizer-macos-v1.3.0.dmg',
        );
        expect(parsed.macosSize).toBe(11_200_000);
        expect(parsed.macosCliUrl).toBe(
            'https://download.giaiphapsangtao.com/file/alpha-studio/mesh-optimizer-app/releases/alpha-mesh-optimizer-macos-cli-v1.3.0.tar.gz',
        );
        expect(parsed.macosCliSize).toBe(4_800_000);
    });

    it('forwards installer, macOS DMG and CLI fields from backend /api/mesh-optimizer/releases/latest', async () => {
        const fetchMock = vi.fn().mockResolvedValueOnce(
            new Response(
                JSON.stringify({
                    success: true,
                    data: {
                        version: '1.7.0',
                        windowsZipUrl: 'https://download.giaiphapsangtao.com/file/alpha-studio/mesh-optimizer-app/releases/alpha-mesh-optimizer-windows-v1.7.0.zip',
                        windowsSize: 79_800_000,
                        windowsInstallerUrl: 'https://f004.backblazeb2.com/file/alpha-studio/mesh-optimizer-app/releases/alpha-mesh-optimizer-setup-v1.7.0.exe',
                        installerSize: 59_100_000,
                        macosDmgUrl: 'https://f004.backblazeb2.com/file/alpha-studio/mesh-optimizer-app/releases/alpha-mesh-optimizer-macos-v1.7.0.dmg',
                        macosSize: 55_900_000,
                        macosCliUrl: 'https://download.giaiphapsangtao.com/file/alpha-studio/mesh-optimizer-app/releases/alpha-mesh-optimizer-macos-cli-v1.7.0.tar.gz',
                        macosCliSize: 49_200_000,
                        publishedAt: '2026-12-16T10:00:00Z',
                    },
                }),
                { status: 200 },
            ),
        );
        vi.stubGlobal('fetch', fetchMock);

        const result = await fetchLatestMeshOptimizerRelease();
        expect(result.isFallback).toBe(false);
        expect(result.release.windowsInstallerUrl).toBe(
            'https://download.giaiphapsangtao.com/file/alpha-studio/mesh-optimizer-app/releases/alpha-mesh-optimizer-setup-v1.7.0.exe',
        );
        expect(result.release.installerSize).toBe(59_100_000);
        expect(result.release.macosDmgUrl).toBe(
            'https://download.giaiphapsangtao.com/file/alpha-studio/mesh-optimizer-app/releases/alpha-mesh-optimizer-macos-v1.7.0.dmg',
        );
        expect(result.release.macosSize).toBe(55_900_000);
        expect(result.release.macosCliUrl).toBe(
            'https://download.giaiphapsangtao.com/file/alpha-studio/mesh-optimizer-app/releases/alpha-mesh-optimizer-macos-cli-v1.7.0.tar.gz',
        );
        expect(result.release.macosCliSize).toBe(49_200_000);
    });

    it('formats byte sizes in MB and GB cleanly', () => {
        expect(formatFileSize(undefined)).toBe('');
        expect(formatFileSize(0)).toBe('');
        expect(formatFileSize(18 * 1024 * 1024)).toBe('18.0 MB');
        expect(formatFileSize(1.5 * 1024 * 1024 * 1024)).toBe('1.50 GB');
    });

    it('prefers backend /api/mesh-optimizer/releases/latest when available', async () => {
        const fetchMock = vi.fn().mockResolvedValueOnce(
            new Response(
                JSON.stringify({
                    success: true,
                    data: {
                        version: '1.0.1',
                        windowsZipUrl: 'https://download.giaiphapsangtao.com/file/alpha-studio/mesh-optimizer-app/releases/v1.0.1.zip',
                        windowsSize: 12_345_678,
                        publishedAt: '2026-11-28T12:00:00Z',
                    },
                }),
                { status: 200 },
            ),
        );
        vi.stubGlobal('fetch', fetchMock);

        const result = await fetchLatestMeshOptimizerRelease();
        expect(result.isFallback).toBe(false);
        expect(result.release.version).toBe('1.0.1');
        expect(result.release.windowsSize).toBe(12_345_678);
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('falls back directly to B2 CDN version.json when backend endpoint returns 404', async () => {
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce(new Response('Not found', { status: 404 }))
            .mockResolvedValueOnce(
                new Response(
                    JSON.stringify({
                        tag_name: 'v1.0.0',
                        assets: [
                            {
                                name: 'alpha-mesh-optimizer-windows-v1.0.0.zip',
                                browser_download_url:
                                    'https://download.giaiphapsangtao.com/file/alpha-studio/mesh-optimizer-app/releases/alpha-mesh-optimizer-windows-v1.0.0.zip',
                                size: 22_000_000,
                            },
                        ],
                    }),
                    { status: 200 },
                ),
            );
        vi.stubGlobal('fetch', fetchMock);

        const result = await fetchLatestMeshOptimizerRelease();
        expect(result.isFallback).toBe(false);
        expect(result.release.version).toBe('1.0.0');
        expect(result.release.windowsSize).toBe(22_000_000);
        expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('returns static fallback metadata when both backend and B2 fail', async () => {
        vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));

        const result = await fetchLatestMeshOptimizerRelease();
        expect(result.isFallback).toBe(true);
        expect(result.release.version).toBe(FALLBACK_MESH_OPTIMIZER_RELEASE.version);
        expect(result.release.windowsZipUrl).toBe(FALLBACK_MESH_OPTIMIZER_RELEASE.windowsZipUrl);
    });
});
