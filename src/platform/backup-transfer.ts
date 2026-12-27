import { Capacitor } from '@capacitor/core';
import { bytesToArrayBuffer, bytesToBase64 } from '@/domain/blob';

export type TransferMode = 'save' | 'share';
export type TransferResult = 'downloaded' | 'shared' | 'saved' | 'cancelled';

export interface TransferFile {
  bytes: Uint8Array;
  fileName: string;
  mimeType: string;
  title?: string;
  text?: string;
}

export interface TransferOutcome {
  platform: 'web' | 'native';
  mode: TransferMode;
  result: TransferResult;
  path?: string;
}

export interface ImportedFile {
  fileName: string;
  bytes: Uint8Array;
}

export interface BackupTransferAdapter {
  transfer(file: TransferFile, mode: TransferMode): Promise<TransferOutcome>;
  readFile(file: File): Promise<ImportedFile>;
}

export function safeFileName(name: string): string {
  const cleaned = name.replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, ' ').trim();
  return cleaned || 'raiz-digital-backup.zip';
}

function download(file: TransferFile): void {
  const url = URL.createObjectURL(new Blob([bytesToArrayBuffer(file.bytes)], { type: file.mimeType }));
  const link = document.createElement('a');
  link.href = url;
  link.download = safeFileName(file.fileName);
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

class BrowserBackupTransfer implements BackupTransferAdapter {
  async transfer(file: TransferFile, mode: TransferMode): Promise<TransferOutcome> {
    if (mode === 'share' && typeof File !== 'undefined' && navigator.share) {
      const shareFile = new File([bytesToArrayBuffer(file.bytes)], safeFileName(file.fileName), { type: file.mimeType });
      if (!navigator.canShare || navigator.canShare({ files: [shareFile] })) {
        try {
          await navigator.share({ files: [shareFile], title: file.title ?? 'Backup Raiz Digital', text: file.text });
          return { platform: 'web', mode, result: 'shared' };
        } catch (error) {
          if (error instanceof DOMException && error.name === 'AbortError') return { platform: 'web', mode, result: 'cancelled' };
        }
      }
    }
    download(file);
    return { platform: 'web', mode, result: 'downloaded' };
  }

  async readFile(file: File): Promise<ImportedFile> {
    return { fileName: file.name, bytes: new Uint8Array(await file.arrayBuffer()) };
  }
}

class NativeBackupTransfer implements BackupTransferAdapter {
  async transfer(file: TransferFile, mode: TransferMode): Promise<TransferOutcome> {
    const { Directory, Filesystem } = await import('@capacitor/filesystem');
    const directory = mode === 'share' ? Directory.Cache : Directory.Documents;
    const path = `RaizDigital/backups/${safeFileName(file.fileName)}`;
    await Filesystem.writeFile({ path, data: bytesToBase64(file.bytes), directory, recursive: true });
    const { uri } = await Filesystem.getUri({ path, directory });
    if (mode === 'save') return { platform: 'native', mode, result: 'saved', path: uri };

    const { Share } = await import('@capacitor/share');
    try {
      await Share.share({ title: file.title ?? 'Backup Raiz Digital', text: file.text, url: uri, dialogTitle: 'Partilhar backup' });
      return { platform: 'native', mode, result: 'shared', path: uri };
    } catch (error) {
      if (error instanceof Error && /cancel/i.test(error.message)) return { platform: 'native', mode, result: 'cancelled', path: uri };
      throw error;
    }
  }

  async readFile(file: File): Promise<ImportedFile> {
    return { fileName: file.name, bytes: new Uint8Array(await file.arrayBuffer()) };
  }
}

export function createBackupTransferAdapter(): BackupTransferAdapter {
  return Capacitor.isNativePlatform() ? new NativeBackupTransfer() : new BrowserBackupTransfer();
}
