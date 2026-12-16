import { describe, expect, it } from 'vitest';
import { sanitizePublicAssetUrl } from './vietyakuReleaseService';

describe('sanitizePublicAssetUrl', () => {
    it('strips GitHub URLs so personal GitHub links are never exposed on the web', () => {
        expect(
            sanitizePublicAssetUrl('https://github.com/example/VietYaku/releases/download/v1.3.3/VietYaku-android-v1.3.3.apk'),
        ).toBeUndefined();
    });

    it('keeps CDN asset URLs intact', () => {
        const cdnUrl = 'https://download.giaiphapsangtao.com/file/alpha-studio/vietyaku-app/releases/VietYaku-android-v1.3.3.apk';
        expect(sanitizePublicAssetUrl(cdnUrl)).toBe(cdnUrl);
    });
});
