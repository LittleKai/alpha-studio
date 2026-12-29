import { describe, expect, it } from 'vitest';
import {
    buildArticleSlugUrl,
    DEFAULT_SERVICE_ARTICLE_SORT,
    normalizeArticleViewCount,
    normalizeServiceArticleSort,
    sortServiceArticles,
    sumArticleViews,
} from './articleService';

describe('articleService view helpers', () => {
    it('builds detail endpoint URL with optional trackView query param', () => {
        expect(buildArticleSlugUrl('https://api.example.com/api', 'duong hoa')).toBe(
            'https://api.example.com/api/articles/duong%20hoa'
        );
        expect(buildArticleSlugUrl('https://api.example.com/api', 'duong-hoa', true)).toBe(
            'https://api.example.com/api/articles/duong-hoa?trackView=1'
        );
    });

    it('normalizes missing, negative, or fractional view counts to non-negative integers', () => {
        expect(normalizeArticleViewCount(undefined)).toBe(0);
        expect(normalizeArticleViewCount(-5)).toBe(0);
        expect(normalizeArticleViewCount(Number.NaN)).toBe(0);
        expect(normalizeArticleViewCount(12.9)).toBe(12);
    });

    it('sums article view counts safely across a list', () => {
        expect(sumArticleViews([{ viewCount: 10 }, {}, { viewCount: -3 }, { viewCount: 25 }])).toBe(35);
    });
});

describe('articleService sort helpers', () => {
    const sample = [
        { id: 'old-featured', createdAt: '2026-01-10T00:00:00.000Z', viewCount: 50, order: 1, isFeatured: true },
        { id: 'mid-popular', createdAt: '2026-06-15T00:00:00.000Z', viewCount: 320, order: 5, isFeatured: false },
        { id: 'new-normal', createdAt: '2026-12-20T00:00:00.000Z', viewCount: 10, order: 9, isFeatured: false },
        { id: 'same-new-order-2', createdAt: '2026-12-20T00:00:00.000Z', viewCount: 10, order: 2, isFeatured: false },
        { id: 'invalid-date', createdAt: 'not-a-date', viewCount: 100, order: 3, isFeatured: true },
    ];

    it('normalizes sort values and defaults unknown inputs to newest', () => {
        expect(DEFAULT_SERVICE_ARTICLE_SORT).toBe('newest');
        expect(normalizeServiceArticleSort('oldest')).toBe('oldest');
        expect(normalizeServiceArticleSort('views')).toBe('views');
        expect(normalizeServiceArticleSort('featured')).toBe('featured');
        expect(normalizeServiceArticleSort('newest')).toBe('newest');
        expect(normalizeServiceArticleSort('unknown')).toBe('newest');
        expect(normalizeServiceArticleSort('')).toBe('newest');
        expect(normalizeServiceArticleSort(null)).toBe('newest');
        expect(normalizeServiceArticleSort(undefined)).toBe('newest');
    });

    it('sorts newest first by default with order tie-breaker and without mutating input', () => {
        const snapshot = sample.map(x => x.id);
        const result = sortServiceArticles(sample);
        expect(result.map(x => x.id)).toEqual([
            'same-new-order-2',
            'new-normal',
            'mid-popular',
            'old-featured',
            'invalid-date',
        ]);
        expect(sample.map(x => x.id)).toEqual(snapshot);
    });

    it('sorts oldest first with invalid/missing dates placed first (timestamp 0)', () => {
        const result = sortServiceArticles(sample, 'oldest');
        expect(result.map(x => x.id)).toEqual([
            'invalid-date',
            'old-featured',
            'mid-popular',
            'same-new-order-2',
            'new-normal',
        ]);
    });

    it('sorts by most viewed descending then newest descending', () => {
        const result = sortServiceArticles(sample, 'views');
        expect(result.map(x => x.id)).toEqual([
            'mid-popular',
            'invalid-date',
            'old-featured',
            'new-normal',
            'same-new-order-2',
        ]);
    });

    it('sorts featured first then order ascending then newest descending', () => {
        const result = sortServiceArticles(sample, 'featured');
        expect(result.map(x => x.id)).toEqual([
            'old-featured',
            'invalid-date',
            'same-new-order-2',
            'mid-popular',
            'new-normal',
        ]);
    });
});
