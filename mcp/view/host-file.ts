import { hostOrigins } from '../art/origins';

const maxImageBytes = 8 * 1024 * 1024;
const imageTypes = ['image/png', 'image/jpeg', 'image/webp'];

export function validateImage(type: string, size: number) {
  if (!imageTypes.includes(type) || size > maxImageBytes)
    throw new Error('Choose a PNG, JPEG or WebP image up to 8 MiB.');
}

interface FileLibrary {
  selectFiles(): Promise<{fileId: string; fileName: string; mimeType: string}[]>;
  getFileDownloadUrl(input: {fileId: string}): Promise<{downloadUrl: string}>;
}

export function hostLibrary() {
  const host = (window as Window & {openai?: FileLibrary}).openai;
  if (typeof host?.selectFiles === 'function' && typeof host.getFileDownloadUrl === 'function') return host;
}

// Keep temporary URLs, file IDs and any download errors inside the iframe.
// Only the user-approved, re-encoded pixels and credits go to the server.
export async function chooseHostFile(host: FileLibrary) {
  const files = await host.selectFiles();
  if (!files?.length) return;
  if (files.length !== 1) throw new Error('Choose one image at a time.');
  const {fileId, fileName, mimeType} = files[0]!;
  validateImage(mimeType, 0);
  const {downloadUrl} = await host.getFileDownloadUrl({fileId});
  const url = new URL(downloadUrl);
  if (!hostOrigins.includes(url.origin)
    || url.protocol !== 'https:' || url.username || url.password) throw new Error('Unsupported file origin.');
  const response = await fetch(url, {
    method: 'GET', credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store',
    redirect: 'error', signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok || !response.body) throw new Error('Download failed.');
  const reader = response.body.getReader();
  const chunks: BlobPart[] = [];
  let total = 0;
  try {
    validateImage(mimeType, Number(response.headers.get('Content-Length')));
    for (;;) {
      const {done, value} = await reader.read();
      if (done) break;
      total += value.byteLength;
      validateImage(mimeType, total);
      chunks.push(value);
    }
    return new File(chunks,fileName,{type:mimeType});
  } finally { await reader.cancel().catch(() => {}); }
}
