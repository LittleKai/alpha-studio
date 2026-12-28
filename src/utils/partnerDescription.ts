export type DescriptionBlock =
    | { type: 'heading'; text: string }
    | { type: 'list'; items: string[] }
    | { type: 'paragraph'; text: string };

const ROMAN_HEADING_RE = /^(?:I{1,3}|IV|V|VI{1,3}|IX|X)(?:\s*[/.:]|\s+-)\s*\S/;
const BULLET_LINE_RE = /^\s*[-•*]\s+/;
const INDENTED_LINE_RE = /^\s{2,}\S/;
const EMAIL_RE = /^[^\s@/?&#]+@[^\s@/?&#]+\.[^\s@/?&#]+$/;

function isHeadingLine(trimmed: string): boolean {
    if (trimmed.length < 4 || trimmed.length > 120) return false;
    if (/[.,;:]$/.test(trimmed)) return false;
    if (ROMAN_HEADING_RE.test(trimmed)) return true;

    const letters = trimmed.match(/\p{L}/gu);
    if (!letters || letters.length < 2) return false;

    return trimmed === trimmed.toUpperCase() && trimmed !== trimmed.toLowerCase();
}

export function parsePartnerDescription(raw: string): DescriptionBlock[] {
    if (!raw || !raw.trim()) return [];

    const lines = raw.replace(/\r\n?/g, '\n').split('\n');
    const blocks: DescriptionBlock[] = [];
    let paragraphLines: string[] = [];
    let listItems: string[] = [];

    const flushParagraph = () => {
        if (paragraphLines.length > 0) {
            blocks.push({ type: 'paragraph', text: paragraphLines.join(' ') });
            paragraphLines = [];
        }
    };

    const flushList = () => {
        if (listItems.length > 0) {
            blocks.push({ type: 'list', items: listItems });
            listItems = [];
        }
    };

    for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) {
            flushParagraph();
            flushList();
            continue;
        }

        const isBullet = BULLET_LINE_RE.test(line);
        const isIndented = INDENTED_LINE_RE.test(line);

        if (isBullet || isIndented) {
            flushParagraph();
            const itemText = isBullet ? line.replace(BULLET_LINE_RE, '').trim() : trimmed;
            if (itemText) listItems.push(itemText);
            continue;
        }

        if (isHeadingLine(trimmed)) {
            flushParagraph();
            flushList();
            blocks.push({ type: 'heading', text: trimmed });
            continue;
        }

        flushList();
        paragraphLines.push(trimmed);
    }

    flushParagraph();
    flushList();
    return blocks;
}

export function normalizeWebsiteUrl(raw?: string): string | null {
    if (!raw) return null;
    const trimmed = raw.trim();
    if (!trimmed) return null;

    const hasExplicitScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmed);
    const hasNonHttpScheme = /^[a-zA-Z][a-zA-Z0-9+-]*:(?!\d+(?:\/|$))/.test(trimmed);
    if (!hasExplicitScheme && hasNonHttpScheme) return null;

    const candidate = hasExplicitScheme ? trimmed : `https://${trimmed}`;
    try {
        const parsed = new URL(candidate);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
        if (!parsed.hostname.includes('.') || parsed.hostname.startsWith('.') || parsed.hostname.endsWith('.')) {
            return null;
        }
        return parsed.href;
    } catch {
        return null;
    }
}

export function formatDisplayUrl(raw?: string): string {
    const normalized = normalizeWebsiteUrl(raw);
    if (!normalized) return raw?.trim() || '';

    try {
        const parsed = new URL(normalized);
        const host = parsed.hostname.replace(/^www\./i, '');
        const path = parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/+$/, '');
        return `${host}${path}`;
    } catch {
        return raw?.trim() || '';
    }
}

export function normalizePhoneHref(raw?: string): string | null {
    if (!raw) return null;
    const trimmed = raw.trim();
    if (!trimmed) return null;

    const primary = trimmed.split(/[/,;|]/)[0].trim();
    if (!primary) return null;

    const hasPlus = /^\(?\s*\+/.test(primary);
    const digits = primary.replace(/\D/g, '');
    if (digits.length < 6 || digits.length > 15) return null;

    return hasPlus ? `+${digits}` : digits;
}

export function normalizeEmailHref(raw?: string): string | null {
    if (!raw) return null;
    const trimmed = raw.trim();
    if (!trimmed || !EMAIL_RE.test(trimmed)) return null;
    return trimmed;
}
