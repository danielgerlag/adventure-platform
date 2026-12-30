import { z } from 'zod';
import { maxPNG, readBounded } from './generate.js';
import { hostOrigins } from './origins.js';

// The Apps SDK needs all four fields declared, with only the first two required.
export const hostFile = z.strictObject({
  download_url: z.string().min(1).max(16384), file_id: z.string().min(1).max(512),
  mime_type: z.string().optional(), file_name: z.string().optional(),
});

export async function downloadPNG(file: z.infer<typeof hostFile>) {
  try {
    const url = new URL(file.download_url);
    if (!hostOrigins.includes(url.origin) || url.protocol !== 'https:' || url.username || url.password ||
        (file.mime_type && file.mime_type !== 'image/png')) throw new Error();
    const response = await fetch(url, {
      redirect: 'error', credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(15000),
    });
    return (await readBounded(response, maxPNG)).toString('base64');
  } catch {
    // A signed URL must never appear in errors, credits, exports or project data.
    throw new Error('Host PNG unavailable. Choose the image in Artwork Studio or supply PNG bytes.');
  }
}
