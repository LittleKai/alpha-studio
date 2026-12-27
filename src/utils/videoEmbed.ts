const YOUTUBE_HOSTS = new Set([
    'youtube.com',
    'www.youtube.com',
    'm.youtube.com',
    'youtu.be',
    'www.youtu.be',
    'youtube-nocookie.com',
    'www.youtube-nocookie.com',
]);

const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{11}$/;

/** Extract a validated 11-character YouTube video ID from an allowlisted YouTube URL. */
export function extractYouTubeVideoId(rawUrl: string): string | null {
    if (!rawUrl) return null;
    let parsed: URL;
    try {
        parsed = new URL(rawUrl.trim());
    } catch {
        return null;
    }

    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    const host = parsed.hostname.toLowerCase();
    if (!YOUTUBE_HOSTS.has(host)) return null;

    const segments = parsed.pathname.split('/').filter(Boolean);
    let candidate = '';
    if (host === 'youtu.be' || host === 'www.youtu.be') {
        candidate = segments[0] || '';
    } else if (parsed.pathname === '/watch') {
        candidate = parsed.searchParams.get('v') || '';
    } else if (segments.length >= 2 && (segments[0] === 'embed' || segments[0] === 'shorts' || segments[0] === 'live')) {
        candidate = segments[1];
    }

    return YOUTUBE_ID_RE.test(candidate) ? candidate : null;
}

/** Build a privacy-enhanced YouTube embed URL for valid YouTube links, or null otherwise. */
export function getYouTubeEmbedUrl(rawUrl: string): string | null {
    const id = extractYouTubeVideoId(rawUrl);
    return id ? `https://www.youtube-nocookie.com/embed/${id}?rel=0` : null;
}
