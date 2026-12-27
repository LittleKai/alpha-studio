import { describe, it, expect } from 'vitest';
import { localizedText, fillLocalized, localizedSection } from './localized';

// Quy tắc nghiệp vụ (CLAUDE.md): nội dung do người dùng/admin đăng CHỈ bắt buộc
// tiếng Việt. Thiếu bản EN thì phải hiện bản VI, tuyệt đối không hiện ô trống.
describe('localizedText', () => {
    it('trả đúng ngôn ngữ đang xem khi có đủ cả hai', () => {
        const text = { vi: 'Xin chào', en: 'Hello' };
        expect(localizedText(text, 'vi')).toBe('Xin chào');
        expect(localizedText(text, 'en')).toBe('Hello');
    });

    it('thiếu EN thì rơi về VI thay vì trả chuỗi rỗng', () => {
        expect(localizedText({ vi: 'Chỉ có tiếng Việt' }, 'en')).toBe('Chỉ có tiếng Việt');
        expect(localizedText({ vi: 'Chỉ có tiếng Việt', en: '' }, 'en')).toBe('Chỉ có tiếng Việt');
    });

    it('thiếu VI thì rơi về EN (fallback hai chiều)', () => {
        expect(localizedText({ en: 'English only' }, 'vi')).toBe('English only');
        expect(localizedText({ vi: '', en: 'English only' }, 'vi')).toBe('English only');
    });

    it('không ném lỗi với null/undefined/rỗng', () => {
        expect(localizedText(undefined, 'vi')).toBe('');
        expect(localizedText(null, 'en')).toBe('');
        expect(localizedText({}, 'vi')).toBe('');
        expect(localizedText({ vi: '', en: '' }, 'en')).toBe('');
    });

    it('ngôn ngữ lạ được coi như không phải "en" nên ưu tiên VI', () => {
        expect(localizedText({ vi: 'Tiếng Việt', en: 'English' }, 'ja')).toBe('Tiếng Việt');
    });
});

describe('fillLocalized', () => {
    it('giữ nguyên khi cả hai đều có', () => {
        expect(fillLocalized('Tiêu đề', 'Title')).toEqual({ vi: 'Tiêu đề', en: 'Title' });
    });

    it('điền EN bằng VI khi bỏ trống EN — để dữ liệu luôn hiển thị được', () => {
        expect(fillLocalized('Tiêu đề', '')).toEqual({ vi: 'Tiêu đề', en: 'Tiêu đề' });
    });

    it('điền VI bằng EN khi bỏ trống VI', () => {
        expect(fillLocalized('', 'Title')).toEqual({ vi: 'Title', en: 'Title' });
    });

    it('coi chuỗi chỉ có khoảng trắng là trống', () => {
        expect(fillLocalized('Tiêu đề', '   ')).toEqual({ vi: 'Tiêu đề', en: 'Tiêu đề' });
        expect(fillLocalized('  \n\t ', 'Title')).toEqual({ vi: 'Title', en: 'Title' });
    });

    it('cắt khoảng trắng thừa ở hai đầu', () => {
        expect(fillLocalized('  Tiêu đề  ', '  Title  ')).toEqual({ vi: 'Tiêu đề', en: 'Title' });
    });

    it('cả hai trống thì trả về hai chuỗi rỗng, không ném lỗi', () => {
        expect(fillLocalized('', '')).toEqual({ vi: '', en: '' });
    });
});

describe('localizedSection', () => {
    it('uses English section fields and falls back to Vietnamese when absent', () => {
        const section = {
            kind: 'steps' as const,
            title: 'Quy trình',
            titleEn: 'Workflow',
            steps: [{ title: 'Đọc hồ sơ', desc: 'Đối chiếu bản vẽ.' }],
            stepsEn: [{ title: 'Read the documents', desc: 'Cross-check the drawings.' }]
        };
        expect(localizedSection(section, 'en').title).toBe('Workflow');
        expect(localizedSection(section, 'en').steps?.[0].title).toBe('Read the documents');
        expect(localizedSection({ ...section, stepsEn: [] }, 'en').steps?.[0].title).toBe('Đọc hồ sơ');
    });

    it('localizes video section titles and captions with Vietnamese fallback', () => {
        const section = {
            kind: 'videos' as const,
            title: 'Video xem trước',
            titleEn: 'Preview videos',
            videos: [
                {
                    url: 'https://cdn.example/demo.mp4',
                    fileKey: 'services/demo/demo.mp4',
                    poster: 'https://res.cloudinary.com/demo/image/upload/v1/p.webp',
                    title: 'Bản gốc',
                    titleEn: 'English title',
                    caption: 'Mô tả VI',
                    captionEn: 'English caption',
                    duration: '0:41'
                },
                {
                    url: 'https://cdn.example/demo2.mp4',
                    title: 'Chỉ có VI',
                    caption: 'Chú thích VI'
                }
            ]
        };
        const en = localizedSection(section, 'en');
        expect(en.title).toBe('Preview videos');
        expect(en.videos?.[0].title).toBe('English title');
        expect(en.videos?.[0].caption).toBe('English caption');
        expect(en.videos?.[0].duration).toBe('0:41');
        expect(en.videos?.[1].title).toBe('Chỉ có VI');
        expect(en.videos?.[1].caption).toBe('Chú thích VI');
    });

    it('switches video urlEn and posterEn in English mode with Vietnamese fallback', () => {
        const section = {
            kind: 'videos' as const,
            title: 'Video',
            titleEn: 'Videos',
            videos: [
                {
                    url: 'https://www.youtube.com/watch?v=a5oTG8c6wcM',
                    urlEn: 'https://www.youtube.com/watch?v=1HNp7ANZpnM',
                    poster: 'https://res.cloudinary.com/demo/image/upload/v1/vi.webp',
                    posterEn: 'https://res.cloudinary.com/demo/image/upload/v1/en.webp',
                    title: 'Tập 5 VI',
                    titleEn: 'Ep 5 EN'
                },
                {
                    url: 'https://www.youtube.com/watch?v=sp0NEXgOPns',
                    poster: 'https://res.cloudinary.com/demo/image/upload/v1/vi1.webp',
                    title: 'Tập 1 VI',
                    titleEn: 'Ep 1 EN'
                }
            ]
        };
        const vi = localizedSection(section, 'vi');
        expect(vi.videos?.[0].url).toBe('https://www.youtube.com/watch?v=a5oTG8c6wcM');
        expect(vi.videos?.[0].poster).toBe('https://res.cloudinary.com/demo/image/upload/v1/vi.webp');

        const en = localizedSection(section, 'en');
        expect(en.videos?.[0].url).toBe('https://www.youtube.com/watch?v=1HNp7ANZpnM');
        expect(en.videos?.[0].poster).toBe('https://res.cloudinary.com/demo/image/upload/v1/en.webp');
        expect(en.videos?.[1].url).toBe('https://www.youtube.com/watch?v=sp0NEXgOPns');
        expect(en.videos?.[1].poster).toBe('https://res.cloudinary.com/demo/image/upload/v1/vi1.webp');
    });

    it('falls back to Vietnamese video fields when English overrides are whitespace-only', () => {
        const section = {
            kind: 'videos' as const,
            title: 'Video',
            videos: [
                {
                    url: 'https://www.youtube.com/watch?v=a5oTG8c6wcM',
                    urlEn: '   ',
                    poster: 'https://res.cloudinary.com/demo/image/upload/v1/vi.webp',
                    posterEn: '   ',
                    title: 'Tập 5 VI',
                    titleEn: '  ',
                    caption: 'Mô tả VI',
                    captionEn: '  '
                }
            ]
        };
        const en = localizedSection(section, 'en');
        expect(en.videos?.[0].url).toBe('https://www.youtube.com/watch?v=a5oTG8c6wcM');
        expect(en.videos?.[0].poster).toBe('https://res.cloudinary.com/demo/image/upload/v1/vi.webp');
        expect(en.videos?.[0].title).toBe('Tập 5 VI');
        expect(en.videos?.[0].caption).toBe('Mô tả VI');
    });
});
