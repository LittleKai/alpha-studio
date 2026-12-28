import { describe, expect, it } from 'vitest';
import {
    formatDisplayUrl,
    normalizeEmailHref,
    normalizePhoneHref,
    normalizeWebsiteUrl,
    parsePartnerDescription,
} from './partnerDescription';

describe('parsePartnerDescription', () => {
    it('parses a sample partner description into paragraphs, heading, and bullet lists', () => {
        const raw = [
            'Cong ty Mau Partner (ten goi tat la Mau Partner) xin chao quy khach.',
            '',
            'Don vi hoat dong trong linh vuc dich vu va su kien.',
            'I/LICH SU HINH THANH VA PHAT TRIEN',
            '',
            'Tu nam 2010, cong ty cung cap nhieu nhom dich vu:',
            '',
            '    Dich vu lu hanh noi dia',
            '    Dich vu lu hanh quoc te',
            '    To chuc su kien doanh nghiep',
            '',
            'Gia tri cot loi cua doi tac:',
            '',
            '    Mo rong cac chuong trinh trai nghiem moi;',
            '    Cam ket chat luong phuc vu ben vung.',
        ].join('\n');

        expect(parsePartnerDescription(raw)).toEqual([
            {
                type: 'paragraph',
                text: 'Cong ty Mau Partner (ten goi tat la Mau Partner) xin chao quy khach.',
            },
            {
                type: 'paragraph',
                text: 'Don vi hoat dong trong linh vuc dich vu va su kien.',
            },
            {
                type: 'heading',
                text: 'I/LICH SU HINH THANH VA PHAT TRIEN',
            },
            {
                type: 'paragraph',
                text: 'Tu nam 2010, cong ty cung cap nhieu nhom dich vu:',
            },
            {
                type: 'list',
                items: [
                    'Dich vu lu hanh noi dia',
                    'Dich vu lu hanh quoc te',
                    'To chuc su kien doanh nghiep',
                ],
            },
            {
                type: 'paragraph',
                text: 'Gia tri cot loi cua doi tac:',
            },
            {
                type: 'list',
                items: [
                    'Mo rong cac chuong trinh trai nghiem moi;',
                    'Cam ket chat luong phuc vu ben vung.',
                ],
            },
        ]);
    });

    it('returns empty array for blank or whitespace input', () => {
        expect(parsePartnerDescription('')).toEqual([]);
        expect(parsePartnerDescription('   \n\r\n\t  ')).toEqual([]);
    });

    it('parses markdown-style and unicode bullets and strips markers', () => {
        const raw = '- Item one\n• Item two\n* Item three';
        expect(parsePartnerDescription(raw)).toEqual([
            { type: 'list', items: ['Item one', 'Item two', 'Item three'] },
        ]);
    });

    it('does not turn normal prose or uppercase sentences ending in punctuation into headings', () => {
        const raw = 'THÔNG BÁO QUAN TRỌNG.\nNormal introductory sentence\ncontinued on next line';
        expect(parsePartnerDescription(raw)).toEqual([
            {
                type: 'paragraph',
                text: 'THÔNG BÁO QUAN TRỌNG. Normal introductory sentence continued on next line',
            },
        ]);
    });

    it('does not misclassify Roman-letter prose words as headings (F2)', () => {
        const raw = [
            'Mid-size event agency specializing in galas.',
            'Civil-engineering solutions.',
            'i.e. full stage production.',
            'c/o Alpha Studio.',
            'I. Opening sentence ending in period.',
        ].join('\n\n');

        expect(parsePartnerDescription(raw)).toEqual([
            { type: 'paragraph', text: 'Mid-size event agency specializing in galas.' },
            { type: 'paragraph', text: 'Civil-engineering solutions.' },
            { type: 'paragraph', text: 'i.e. full stage production.' },
            { type: 'paragraph', text: 'c/o Alpha Studio.' },
            { type: 'paragraph', text: 'I. Opening sentence ending in period.' },
        ]);
    });

    it('accepts uppercase Roman headings with valid separators', () => {
        expect(parsePartnerDescription('II. DỊCH VỤ\n\nIII - LIÊN HỆ')).toEqual([
            { type: 'heading', text: 'II. DỊCH VỤ' },
            { type: 'heading', text: 'III - LIÊN HỆ' },
        ]);
    });
});

describe('normalizeWebsiteUrl', () => {
    it('accepts http and https URLs and prepends https when omitted', () => {
        expect(normalizeWebsiteUrl('https://example-partner.test')).toBe('https://example-partner.test/');
        expect(normalizeWebsiteUrl('http://example.com/path')).toBe('http://example.com/path');
        expect(normalizeWebsiteUrl('example-partner.test')).toBe('https://example-partner.test/');
        expect(normalizeWebsiteUrl('example.com:8080/about')).toBe('https://example.com:8080/about');
    });

    it('rejects unsafe, malformed, or placeholder non-domain URLs', () => {
        expect(normalizeWebsiteUrl('javascript:alert(1)')).toBeNull();
        expect(normalizeWebsiteUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
        expect(normalizeWebsiteUrl('mailto:test@example.com')).toBeNull();
        expect(normalizeWebsiteUrl('N/A')).toBeNull();
        expect(normalizeWebsiteUrl('none')).toBeNull();
        expect(normalizeWebsiteUrl('-')).toBeNull();
        expect(normalizeWebsiteUrl('')).toBeNull();
        expect(normalizeWebsiteUrl('   ')).toBeNull();
    });
});

describe('formatDisplayUrl', () => {
    it('formats clean host and path without protocol, www, or trailing slash', () => {
        expect(formatDisplayUrl('https://example-partner.test/')).toBe('example-partner.test');
        expect(formatDisplayUrl('https://www.acme-partner.test/about/')).toBe('acme-partner.test/about');
        expect(formatDisplayUrl('')).toBe('');
    });
});

describe('normalizePhoneHref', () => {
    it('keeps digits and optional leading plus sign including parenthesized country codes', () => {
        expect(normalizePhoneHref('(028) 73 081 888')).toBe('02873081888');
        expect(normalizePhoneHref('+84 28 7308 1888')).toBe('+842873081888');
        expect(normalizePhoneHref('(+84) 28 7308 1888')).toBe('+842873081888');
    });

    it('extracts the primary number from multi-number strings', () => {
        expect(normalizePhoneHref('028 7308 1888 / 0909 123 456')).toBe('02873081888');
        expect(normalizePhoneHref('+84 28 7308 1888, 0909 123 456')).toBe('+842873081888');
    });

    it('returns null for empty, too-short, or over-length values', () => {
        expect(normalizePhoneHref('')).toBeNull();
        expect(normalizePhoneHref('12345')).toBeNull();
        expect(normalizePhoneHref('1234567890123456')).toBeNull();
        expect(normalizePhoneHref(undefined)).toBeNull();
    });
});

describe('normalizeEmailHref', () => {
    it('returns trimmed email for valid single email addresses', () => {
        expect(normalizeEmailHref('  contact@partner.test  ')).toBe('contact@partner.test');
    });

    it('rejects placeholders and mailto query/header injection attempts', () => {
        expect(normalizeEmailHref('N/A')).toBeNull();
        expect(normalizeEmailHref('-')).toBeNull();
        expect(normalizeEmailHref('contact@partner.test?bcc=evil@example.com')).toBeNull();
        expect(normalizeEmailHref('contact@partner.test&subject=hi')).toBeNull();
        expect(normalizeEmailHref('contact@partner.test#frag')).toBeNull();
        expect(normalizeEmailHref('a@b.test b@c.test')).toBeNull();
        expect(normalizeEmailHref('')).toBeNull();
        expect(normalizeEmailHref(undefined)).toBeNull();
    });
});
