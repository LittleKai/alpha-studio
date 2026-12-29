import { fetchWithRetry, parseErrorMessage } from './apiRetry';
import type { LibrarySection } from './eventLibraryService';
import type { ServiceCategory } from './serviceCategoryService';

/**
 * Kind khối cho phép trong bài dịch vụ — khớp `SERVICE_SECTION_KINDS` ở backend
 * (server/utils/contentSections.js).
 */
export const SERVICE_SECTION_KINDS = ['richText', 'bulletGroups', 'steps', 'gallery', 'videos'] as const;

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001/api';

const getAuthToken = (): string | null => {
    return localStorage.getItem('alpha_studio_token');
};

const getHeaders = (): HeadersInit => {
    const headers: HeadersInit = {
        'Content-Type': 'application/json',
    };
    const token = getAuthToken();
    if (token) {
        headers['Authorization'] = `Bearer ${token}`;
    }
    return headers;
};

/** Tệp tham khảo tải về của bài dịch vụ (.skp, .html…) — lưu trên B2. */
export interface ArticleAttachment {
    name: string;
    url: string;
    fileKey?: string;
    size?: string;
    mime?: string;
}

export interface Article {
    _id: string;
    title: { vi: string; en: string };
    slug: string;
    excerpt: { vi: string; en: string };
    content: { vi: string; en: string };
    thumbnail: string;
    category: 'about' | 'services' | 'news';
    status: 'draft' | 'published' | 'archived';
    author: { _id: string; name: string; avatar: string | null } | null;
    order: number;
    isFeatured: boolean;
    tags: string[];
    // Chỉ có ở bài category 'services'
    serviceCategory: ServiceCategory | null;
    sections: LibrarySection[];
    attachments: ArticleAttachment[];
    viewCount?: number;
    createdAt: string;
    updatedAt: string;
}

export interface ArticleFormData {
    title: { vi: string; en: string };
    excerpt: { vi: string; en: string };
    content: { vi: string; en: string };
    thumbnail: string;
    category: 'about' | 'services' | 'news';
    tags: string[];
    order: number;
    isFeatured: boolean;
    serviceCategory?: string | null;
    sections?: LibrarySection[];
    attachments?: ArticleAttachment[];
}

// Public: Get published articles by category
export const getArticles = async (
    category?: string,
    page = 1,
    limit = 20,
    search?: string,
    serviceCategory?: string
) => {
    const params = new URLSearchParams();
    if (category) params.append('category', category);
    if (serviceCategory) params.append('serviceCategory', serviceCategory);
    params.append('page', String(page));
    params.append('limit', String(limit));
    if (search) params.append('search', search);

    const res = await fetchWithRetry(`${API_URL}/articles?${params}`, {
        headers: getHeaders(),
    });
    if (!res.ok) throw new Error(await parseErrorMessage(res, 'Failed to fetch articles'));
    return res.json();
};

export const normalizeArticleViewCount = (viewCount?: number): number => {
    const n = Number(viewCount);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
};

export type ServiceArticleSort = 'newest' | 'oldest' | 'views' | 'featured';

export const DEFAULT_SERVICE_ARTICLE_SORT: ServiceArticleSort = 'newest';

const SERVICE_ARTICLE_SORTS: ReadonlySet<ServiceArticleSort> = new Set([
    'newest',
    'oldest',
    'views',
    'featured',
]);

export const normalizeServiceArticleSort = (value?: string | null): ServiceArticleSort => {
    return value && SERVICE_ARTICLE_SORTS.has(value as ServiceArticleSort)
        ? (value as ServiceArticleSort)
        : DEFAULT_SERVICE_ARTICLE_SORT;
};

const timestampOf = (value?: string): number => {
    if (!value) return 0;
    const ms = Date.parse(value);
    return Number.isFinite(ms) ? ms : 0;
};

const orderOf = (value?: number): number => {
    const n = Number(value);
    return Number.isFinite(n) ? n : Number.MAX_SAFE_INTEGER;
};

export const sortServiceArticles = <
    T extends Pick<Article, 'createdAt' | 'viewCount' | 'order' | 'isFeatured'>
>(
    articles: ReadonlyArray<T>,
    sortBy: ServiceArticleSort = DEFAULT_SERVICE_ARTICLE_SORT
): T[] => {
    return [...articles].sort((a, b) => {
        const timeDiffDesc = timestampOf(b.createdAt) - timestampOf(a.createdAt);
        const orderDiffAsc = orderOf(a.order) - orderOf(b.order);

        switch (sortBy) {
            case 'oldest':
                return (timestampOf(a.createdAt) - timestampOf(b.createdAt)) || orderDiffAsc;
            case 'views':
                return (normalizeArticleViewCount(b.viewCount) - normalizeArticleViewCount(a.viewCount)) || timeDiffDesc;
            case 'featured':
                return ((b.isFeatured ? 1 : 0) - (a.isFeatured ? 1 : 0)) || orderDiffAsc || timeDiffDesc;
            case 'newest':
            default:
                return timeDiffDesc || orderDiffAsc;
        }
    });
};

export const sumArticleViews = (articles: ReadonlyArray<Pick<Article, 'viewCount'>>): number => {
    return articles.reduce((sum, article) => sum + normalizeArticleViewCount(article.viewCount), 0);
};

export const buildArticleSlugUrl = (apiUrl: string, slug: string, trackView = false): string => {
    const base = `${apiUrl}/articles/${encodeURIComponent(slug)}`;
    return trackView ? `${base}?trackView=1` : base;
};

// Public: Get single article by slug
export const getArticleBySlug = async (slug: string, options?: { trackView?: boolean }) => {
    const res = await fetchWithRetry(buildArticleSlugUrl(API_URL, slug, options?.trackView), {
        headers: getHeaders(),
    });
    if (!res.ok) throw new Error(await parseErrorMessage(res, 'Article not found'));
    return res.json();
};

// Admin: Get all articles (including drafts)
export const getAdminArticles = async (
    category?: string,
    status?: string,
    page = 1,
    limit = 20,
    search?: string
) => {
    const params = new URLSearchParams();
    if (category) params.append('category', category);
    if (status) params.append('status', status);
    params.append('page', String(page));
    params.append('limit', String(limit));
    if (search) params.append('search', search);

    const res = await fetch(`${API_URL}/articles/admin/list?${params}`, {
        headers: getHeaders(),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to fetch articles');
    return json;
};

// Admin: Create article
export const createArticle = async (data: ArticleFormData) => {
    const res = await fetch(`${API_URL}/articles`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(data),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to create article');
    return json;
};

// Admin: Update article
export const updateArticle = async (id: string, data: Partial<ArticleFormData>) => {
    const res = await fetch(`${API_URL}/articles/${id}`, {
        method: 'PUT',
        headers: getHeaders(),
        body: JSON.stringify(data),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to update article');
    return json;
};

// Admin: Delete article
export const deleteArticle = async (id: string) => {
    const res = await fetch(`${API_URL}/articles/${id}`, {
        method: 'DELETE',
        headers: getHeaders(),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to delete article');
    return json;
};

// Admin: Publish article
export const publishArticle = async (id: string) => {
    const res = await fetch(`${API_URL}/articles/${id}/publish`, {
        method: 'PATCH',
        headers: getHeaders(),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to publish article');
    return json;
};

// Admin: Unpublish article
export const unpublishArticle = async (id: string) => {
    const res = await fetch(`${API_URL}/articles/${id}/unpublish`, {
        method: 'PATCH',
        headers: getHeaders(),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to unpublish article');
    return json;
};

/**
 * URL tải tệp đính kèm kèm Content-Disposition: attachment,
 * đảm bảo browser tải về máy thay vì mở tab mới (kể cả file .html, .pdf, .txt...).
 */
export const getArticleAttachmentDownloadUrl = (articleId: string, index: number): string => {
    return `${API_URL}/articles/${encodeURIComponent(articleId)}/attachments/${index}/download`;
};
