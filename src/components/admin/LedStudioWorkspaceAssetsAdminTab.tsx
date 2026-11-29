import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../auth/context';
import { useTranslation } from '../../i18n/context';
import { useConfirm } from '../ui/ConfirmDialog';
import {
  type LedStudioWorkspaceAssetItem,
  type LedStudioWorkspaceAssetsSummary,
  type LedStudioWorkspacePurgeResult,
  getLedStudioWorkspaceAssetsSummary,
  listLedStudioWorkspaceAssets,
  createLedStudioWorkspaceAssetDownload,
  createLedStudioWorkspaceAssetDownloadBatch,
  LED_STUDIO_ASSET_DOWNLOAD_BATCH_MAX,
  deleteLedStudioWorkspaceAsset,
  createLedStudioWorkspacePurgePreview,
  executeLedStudioWorkspacePurge,
  reconcileLedStudioWorkspaceUploads
} from '../../services/ledStudioService';

type AssetFilter = 'all' | 'referenced' | 'unreferenced' | 'notDownloaded';

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatDate(value: string | null): string {
  return value ? new Date(value).toLocaleString() : '—';
}

function displayName(item: LedStudioWorkspaceAssetItem): string {
  return item.fileName || `${item.assetId}.bin`;
}

// Presigned URL carries Content-Disposition: attachment, so this downloads without leaving the page.
function triggerDownload(url: string, fileName: string) {
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

// Browsers drop rapid back-to-back download clicks; space them out.
const BULK_DOWNLOAD_GAP_MS = 400;

export default function LedStudioWorkspaceAssetsAdminTab() {
  const { token } = useAuth();
  const { t } = useTranslation();
  const { confirm } = useConfirm();

  const [summary, setSummary] = useState<LedStudioWorkspaceAssetsSummary | null>(null);
  const [items, setItems] = useState<LedStudioWorkspaceAssetItem[]>([]);
  const [filter, setFilter] = useState<AssetFilter>('all');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [rowBusyId, setRowBusyId] = useState('');
  const [error, setError] = useState('');
  const [lastResult, setLastResult] = useState<LedStudioWorkspacePurgeResult | null>(null);
  const [statusMessage, setStatusMessage] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const anyBusy = loading || busy || Boolean(rowBusyId);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [summaryData, assetItems] = await Promise.all([
        getLedStudioWorkspaceAssetsSummary(token),
        listLedStudioWorkspaceAssets(token)
      ]);
      setSummary(summaryData);
      setItems(assetItems);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load assets');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const visibleItems = useMemo(() => {
    if (filter === 'referenced') return items.filter((i) => i.referenced);
    if (filter === 'unreferenced') return items.filter((i) => !i.referenced);
    if (filter === 'notDownloaded') return items.filter((i) => !i.downloadedAt);
    return items;
  }, [items, filter]);

  // Admin-owned files are never part of bulk selection.
  const selectableVisible = useMemo(() => visibleItems.filter((i) => !i.ownerIsAdmin), [visibleItems]);
  const selectedItems = useMemo(
    () => items.filter((i) => selectedIds.has(i.assetId) && !i.ownerIsAdmin),
    [items, selectedIds]
  );
  const allVisibleSelected = selectableVisible.length > 0 && selectableVisible.every((i) => selectedIds.has(i.assetId));

  const toggleSelected = (assetId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(assetId)) next.delete(assetId);
      else next.add(assetId);
      return next;
    });
  };

  const toggleAllVisible = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const i of selectableVisible) {
        if (allVisibleSelected) next.delete(i.assetId);
        else next.add(i.assetId);
      }
      return next;
    });
  };

  const handleBulkDownload = async () => {
    if (anyBusy || selectedItems.length === 0) return;
    setBusy(true);
    setError('');
    setStatusMessage('');
    let downloaded = 0;
    let skipped = 0;
    try {
      for (let start = 0; start < selectedItems.length; start += LED_STUDIO_ASSET_DOWNLOAD_BATCH_MAX) {
        const chunk = selectedItems.slice(start, start + LED_STUDIO_ASSET_DOWNLOAD_BATCH_MAX);
        const { links, skipped: skippedItems } = await createLedStudioWorkspaceAssetDownloadBatch(
          chunk.map((i) => ({ assetId: i.assetId, fileName: displayName(i) })),
          token
        );
        skipped += skippedItems.length;
        for (const link of links) {
          triggerDownload(link.url, link.fileName);
          downloaded += 1;
          await new Promise((resolve) => setTimeout(resolve, BULK_DOWNLOAD_GAP_MS));
        }
      }
      setSelectedIds(new Set());
      setStatusMessage(
        t('admin.studio.ledAssets.bulkDownloadDone')
          .replace('{count}', String(downloaded))
          .replace('{skipped}', String(skipped))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Download failed');
    } finally {
      setBusy(false);
      await loadAll();
    }
  };

  const handleDownload = async (item: LedStudioWorkspaceAssetItem) => {
    if (anyBusy) return;
    setRowBusyId(item.assetId);
    setError('');
    try {
      const { url, fileName } = await createLedStudioWorkspaceAssetDownload(item.assetId, displayName(item), token);
      triggerDownload(url, fileName);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Download failed');
    } finally {
      setRowBusyId('');
    }
  };

  const handleDelete = async (item: LedStudioWorkspaceAssetItem) => {
    if (anyBusy || !item.deletable) return;
    setBusy(true);
    setError('');
    setStatusMessage('');
    try {
      const confirmed = await confirm({
        title: t('admin.studio.ledAssets.deleteConfirmTitle'),
        message: t('admin.studio.ledAssets.deleteConfirmMessage')
          .replace('{name}', displayName(item))
          .replace('{size}', formatBytes(item.sizeBytes)),
        confirmText: t('admin.studio.ledAssets.confirmAction'),
        variant: 'danger'
      });
      if (!confirmed) return;
      setRowBusyId(item.assetId);
      await deleteLedStudioWorkspaceAsset(item.assetId, token);
      setStatusMessage(t('admin.studio.ledAssets.deleted').replace('{name}', displayName(item)));
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    } finally {
      setRowBusyId('');
      setBusy(false);
    }
  };

  const handlePurge = async () => {
    if (anyBusy || !summary || summary.purgeableCount === 0) return;
    setBusy(true);
    setError('');
    setStatusMessage('');
    try {
      const preview = await createLedStudioWorkspacePurgePreview(token);
      if (preview.totalFiles === 0) {
        setStatusMessage(t('admin.studio.ledAssets.nothingToPurge'));
        await loadAll();
        return;
      }

      const confirmed = await confirm({
        title: t('admin.studio.ledAssets.confirmTitle'),
        message: t('admin.studio.ledAssets.confirmMessage')
          .replace('{count}', String(preview.totalFiles))
          .replace('{size}', formatBytes(preview.totalBytes)),
        confirmText: t('admin.studio.ledAssets.confirmAction'),
        variant: 'danger'
      });

      if (!confirmed) return;

      const result = await executeLedStudioWorkspacePurge(preview.previewId, token);
      setLastResult(result);
      setStatusMessage(
        t('admin.studio.ledAssets.purgeDone')
          .replace('{deleted}', String(result.deletedCount))
          .replace('{skipped}', String(result.skippedCount))
          .replace('{failed}', String(result.failedCount))
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Purge failed');
    } finally {
      setBusy(false);
    }
  };

  const handleReconcile = async () => {
    if (anyBusy) return;
    setBusy(true);
    setError('');
    try {
      const res = await reconcileLedStudioWorkspaceUploads(token);
      setStatusMessage(
        t('admin.studio.ledAssets.reconciled').replace('{count}', String(res.expiredCount))
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reconcile failed');
    } finally {
      setBusy(false);
    }
  };

  const blockReasonText = (item: LedStudioWorkspaceAssetItem): string => {
    if (item.blockReason === 'referenced') return t('admin.studio.ledAssets.blockReferenced');
    if (item.blockReason === 'not-downloaded') return t('admin.studio.ledAssets.blockNotDownloaded');
    if (item.blockReason === 'grace') return t('admin.studio.ledAssets.blockGrace');
    return '';
  };

  const stat = (label: string, value: string | number, sub?: string) => (
    <div className="p-4 rounded-xl border border-[var(--border-primary)] bg-[var(--bg-secondary)]">
      <div className="text-xs text-[var(--text-secondary)]">{label}</div>
      <div className="mt-1 text-2xl font-bold text-[var(--text-primary)]">{value}</div>
      {sub !== undefined && <div className="mt-1 text-xs text-[var(--text-secondary)]">{sub}</div>}
    </div>
  );

  const btn = 'px-3 py-2 text-sm rounded-lg border border-[var(--border-primary)] text-[var(--text-primary)] hover:bg-[var(--bg-card)] disabled:opacity-50';
  const rowBtn = 'px-2.5 py-1 text-xs rounded-md border disabled:opacity-40 disabled:cursor-not-allowed';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-[var(--text-primary)]">
            {t('admin.studio.ledAssets.title')}
          </h2>
          <p className="text-sm text-[var(--text-secondary)]">
            {t('admin.studio.ledAssets.subtitle')}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={anyBusy} onClick={() => void loadAll()} className={btn}>
            {t('admin.studio.ledAssets.refresh')}
          </button>
          <button type="button" disabled={anyBusy} onClick={() => void handleReconcile()} className={btn}>
            {t('admin.studio.ledAssets.reconcileBtn')}
          </button>
          <button
            type="button"
            disabled={anyBusy || !summary || summary.purgeableCount === 0}
            onClick={() => void handlePurge()}
            className="px-4 py-2 text-sm font-semibold rounded-lg bg-red-600 text-white hover:bg-red-700 disabled:opacity-50"
          >
            {t('admin.studio.ledAssets.purgeBtn')}
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="p-3 rounded-lg border border-red-500/40 bg-red-500/10 text-sm text-red-500 dark:text-red-300">
          {error}
        </div>
      )}

      {statusMessage && (
        <div role="status" className="p-3 rounded-lg border border-[var(--border-primary)] bg-[var(--bg-secondary)] text-sm text-[var(--text-primary)]">
          {statusMessage}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {stat(t('admin.studio.ledAssets.referencedLabel'), summary ? summary.referencedCount : '—', summary ? formatBytes(summary.referencedBytes) : '—')}
        {stat(t('admin.studio.ledAssets.purgeableLabel'), summary ? summary.purgeableCount : '—', summary ? formatBytes(summary.purgeableBytes) : '—')}
        {stat(t('admin.studio.ledAssets.notDownloadedLabel'), summary ? summary.notDownloadedCount : '—')}
        {stat(t('admin.studio.ledAssets.expiredUploadsLabel'), summary ? summary.expiredPendingCount : '—')}
      </div>

      {lastResult && lastResult.failedItems.length > 0 && (
        <div className="p-4 rounded-xl border border-red-500/30 bg-[var(--bg-secondary)] space-y-2">
          <div className="text-sm font-semibold text-red-500 dark:text-red-300">
            {t('admin.studio.ledAssets.failedItemsTitle')}
          </div>
          <ul className="text-xs text-[var(--text-secondary)] space-y-1">
            {lastResult.failedItems.map((item) => (
              <li key={item.assetId}>
                <code>{item.assetId}</code>: {item.error}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="rounded-xl border border-[var(--border-primary)] bg-[var(--bg-card)]">
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 border-b border-[var(--border-primary)]">
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            {t('admin.studio.ledAssets.filesTitle')} ({visibleItems.length}/{items.length})
          </h3>
          <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={anyBusy || selectedItems.length === 0}
            onClick={() => void handleBulkDownload()}
            className={`${btn} py-1`}
          >
            {t('admin.studio.ledAssets.bulkDownloadBtn').replace('{count}', String(selectedItems.length))}
          </button>
          <label className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
            {t('admin.studio.ledAssets.filterLabel')}
            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value as AssetFilter)}
              className="px-2 py-1 rounded-md border border-[var(--border-primary)] bg-[var(--bg-secondary)] text-[var(--text-primary)]"
            >
              <option value="all">{t('admin.studio.ledAssets.filterAll')}</option>
              <option value="referenced">{t('admin.studio.ledAssets.filterReferenced')}</option>
              <option value="unreferenced">{t('admin.studio.ledAssets.filterUnreferenced')}</option>
              <option value="notDownloaded">{t('admin.studio.ledAssets.filterNotDownloaded')}</option>
            </select>
          </label>
          </div>
        </div>
        <p className="px-4 pt-3 text-xs text-[var(--text-secondary)]">{t('admin.studio.ledAssets.bulkHint')}</p>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-[var(--text-secondary)] border-b border-[var(--border-primary)]">
                <th className="pl-4 py-2 w-8">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    disabled={anyBusy || selectableVisible.length === 0}
                    onChange={toggleAllVisible}
                    aria-label={t('admin.studio.ledAssets.selectAll')}
                  />
                </th>
                <th className="px-4 py-2 font-medium">{t('admin.studio.ledAssets.colFile')}</th>
                <th className="px-4 py-2 font-medium">{t('admin.studio.ledAssets.colSize')}</th>
                <th className="px-4 py-2 font-medium">{t('admin.studio.ledAssets.colOwner')}</th>
                <th className="px-4 py-2 font-medium">{t('admin.studio.ledAssets.colUploadedAt')}</th>
                <th className="px-4 py-2 font-medium">{t('admin.studio.ledAssets.colStatus')}</th>
                <th className="px-4 py-2 font-medium">{t('admin.studio.ledAssets.colDownloaded')}</th>
                <th className="px-4 py-2 font-medium text-right">{t('admin.studio.ledAssets.colActions')}</th>
              </tr>
            </thead>
            <tbody>
              {loading && items.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-6 text-center text-[var(--text-secondary)]">
                    {t('admin.studio.ledAssets.loadingList')}
                  </td>
                </tr>
              )}
              {!loading && visibleItems.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-6 text-center text-[var(--text-secondary)]">
                    {t('admin.studio.ledAssets.empty')}
                  </td>
                </tr>
              )}
              {visibleItems.map((item) => {
                const rowBusy = rowBusyId === item.assetId;
                const reason = blockReasonText(item);
                return (
                  <tr key={item.assetId} className="border-b border-[var(--border-primary)] last:border-0 align-top">
                    <td className="pl-4 py-3">
                      <input
                        type="checkbox"
                        checked={!item.ownerIsAdmin && selectedIds.has(item.assetId)}
                        disabled={anyBusy || item.ownerIsAdmin}
                        onChange={() => toggleSelected(item.assetId)}
                        title={item.ownerIsAdmin ? t('admin.studio.ledAssets.adminSkipped') : undefined}
                        aria-label={`${t('admin.studio.ledAssets.selectRow')} ${displayName(item)}`}
                      />
                    </td>
                    <td className="px-4 py-3 max-w-[260px]">
                      <div className="font-medium text-[var(--text-primary)] break-all">{displayName(item)}</div>
                      <div className="text-xs text-[var(--text-secondary)]">{item.kind} · {item.mimeType}</div>
                      <code className="text-[11px] text-[var(--text-secondary)] break-all">{item.assetId}</code>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-[var(--text-primary)]">{formatBytes(item.sizeBytes)}</td>
                    <td className="px-4 py-3">
                      <div className="text-[var(--text-primary)]">
                        {item.owner?.name || '—'}
                        {item.ownerIsAdmin && (
                          <span className="ml-1.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[var(--bg-secondary)] text-[var(--text-secondary)] border border-[var(--border-primary)]">
                            Admin
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-[var(--text-secondary)] break-all">{item.owner?.email || ''}</div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-[var(--text-secondary)]">{formatDate(item.createdAt)}</td>
                    <td className="px-4 py-3">
                      {item.referenced ? (
                        <span
                          className="inline-block px-2 py-0.5 rounded-full text-xs bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"
                          title={item.projectTitles.join(', ')}
                        >
                          {t('admin.studio.ledAssets.statusReferenced').replace('{count}', String(item.projectTitles.length))}
                        </span>
                      ) : (
                        <span className="inline-block px-2 py-0.5 rounded-full text-xs bg-amber-500/15 text-amber-600 dark:text-amber-300">
                          {t('admin.studio.ledAssets.statusUnreferenced')}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {item.downloadedAt ? (
                        <>
                          <div className="text-xs text-emerald-600 dark:text-emerald-300">✓ {formatDate(item.downloadedAt)}</div>
                          <div className="text-xs text-[var(--text-secondary)]">{item.downloadedBy?.name || item.downloadedBy?.email || ''}</div>
                        </>
                      ) : (
                        <span className="text-xs text-[var(--text-secondary)]">{t('admin.studio.ledAssets.notDownloaded')}</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          disabled={anyBusy}
                          onClick={() => void handleDownload(item)}
                          className={`${rowBtn} border-[var(--border-primary)] text-[var(--text-primary)] hover:bg-[var(--bg-card)]`}
                        >
                          {rowBusy ? '…' : t('admin.studio.ledAssets.downloadBtn')}
                        </button>
                        <button
                          type="button"
                          disabled={anyBusy || !item.deletable}
                          onClick={() => void handleDelete(item)}
                          title={reason || undefined}
                          aria-label={reason ? `${t('admin.studio.ledAssets.deleteBtn')}: ${reason}` : undefined}
                          className={`${rowBtn} border-red-500/40 text-red-600 dark:text-red-300 hover:bg-red-600/10`}
                        >
                          {t('admin.studio.ledAssets.deleteBtn')}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
