import {afterEach, expect, test, vi} from 'vitest';
import { downloadPNG, hostFile } from '../mcp/art/host-file';
afterEach(() => vi.unstubAllGlobals());
const file = hostFile.parse({file_id:'file_1',download_url:'https://files.oaiusercontent.com/file?signature=secret'});
test('signed host attachment uses no credentials or redirects', async () => {
  const fetch = vi.fn(async () => new Response('fixture'));
  vi.stubGlobal('fetch',fetch);
  expect(await downloadPNG(file)).toBe(Buffer.from('fixture').toString('base64'));
  expect(fetch).toHaveBeenCalledWith(new URL(file.download_url),expect.objectContaining({credentials:'omit',redirect:'error'}));
});
test('reject arbitrary hosts, credentials and insecure transport before network access', async () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch',fetch);
  for (const url of ['http://files.openai.com','https://files.openai.com.bad.test','https://bad@files.openai.com',
      'http://127.0.0.1', 'https://files.openai.com:8080','blob:https://files.openai.com/id']) {
    await expect(downloadPNG({...file,download_url:url})).rejects.toThrow('Host PNG unavailable');
  }
  expect(fetch).not.toHaveBeenCalled();
});
test('limit response size and suppress signed URLs in errors',async () => {
  vi.stubGlobal('fetch',vi.fn().mockResolvedValueOnce(new Response('too big',{headers:{'content-length':'9000000'}}))
    .mockRejectedValueOnce(new Error(file.download_url)));
  await expect(downloadPNG(file)).rejects.toThrow('Host PNG unavailable');
  await expect(downloadPNG(file)).rejects.not.toThrow('secret');
});
