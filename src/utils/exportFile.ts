import { isTauri } from '@tauri-apps/api/core';
import { downloadDir } from '@tauri-apps/api/path';
import { save } from '@tauri-apps/plugin-dialog';
import { writeFile } from '@tauri-apps/plugin-fs';

export interface ExportResult {
  saved: boolean;
  cancelled?: boolean;
  path?: string;
}

/**
 * Saves text content (CSV / JSON) reliably in both Tauri Desktop (native Save As dialog + fs write)
 * and standard Web browsers (Blob download with delayed object URL cleanup).
 * Prepends a UTF-8 BOM for CSV files so Microsoft Excel renders INR (₹) symbols properly.
 */
export async function exportTextFile(
  content: string,
  filename: string,
  mimeType: string = 'text/csv;charset=utf-8;'
): Promise<ExportResult> {
  const isCsv = filename.toLowerCase().endsWith('.csv') || mimeType.includes('csv');
  const normalizedContent = isCsv ? content.replace(/\r?\n/g, '\r\n') : content;
  const finalText = isCsv && !normalizedContent.startsWith('\uFEFF')
    ? `\uFEFF${normalizedContent}`
    : normalizedContent;

  if (isTauri()) {
    let defaultPath = filename;
    try {
      const downloads = await downloadDir();
      if (downloads) {
        const sep = downloads.endsWith('\\') || downloads.endsWith('/') ? '' : '\\';
        defaultPath = `${downloads}${sep}${filename}`;
      }
    } catch {
      // fallback to filename
    }

    const ext = filename.split('.').pop()?.toLowerCase() || 'csv';
    const filterName = ext === 'json' ? 'JSON Files' : 'Excel CSV Files';

    const selectedPath = await save({
      title: `Save ${filename}`,
      defaultPath,
      filters: [{ name: filterName, extensions: [ext] }],
    });

    if (!selectedPath) {
      return { saved: false, cancelled: true };
    }

    const bytes = new TextEncoder().encode(finalText);
    await writeFile(selectedPath, bytes);
    return { saved: true, path: selectedPath };
  }

  // Standard browser fallback
  const blob = new Blob([finalText], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return { saved: true, path: filename };
}
