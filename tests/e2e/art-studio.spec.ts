import { test, expect } from '@playwright/test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { CallToolResultSchema } from '@modelcontextprotocol/sdk/types.js';
import { build } from 'esbuild';

test('compare, request, generate, apply, lock and upload through the artwork studio', async ({page}, info) => {
  const client = new Client({name:'studio-test',version:'1'});
  await client.connect(new StdioClientTransport({
    command:process.execPath, args:['build/server.mjs'], env:{WAYFARER_HOME:info.outputPath('projects')},
  }));
  try {
    const call = async (name: string, args: Record<string, unknown>) =>
      CallToolResultSchema.parse(await client.callTool({name,arguments:args}));
    const {tools} = await client.listTools();
    const {resourceUri:uri} = tools.find(t => t.name === 'preview_artwork')!._meta?.ui as {resourceUri:string};
    const [resource] = (await client.readResource({uri})).contents;
    if (!resource || !('text' in resource)) throw new Error('Missing artwork studio');
    const projectId = (await call('create_adventure',{templateId:'glasshouse',title:'Glass'})).structuredContent!.projectId;
    const result = await call('preview_artwork',{projectId,revision:1,
      paths:['art/noir-v1-background-garden.svg','art/fantasy-v1-background-garden.svg']});
    const errors: string[] = [];
    page.on('pageerror',e => errors.push(e.message));
    const chat = info.project.name === 'desktop';
    if (chat) await page.addInitScript(() => {
      let attempt = 0;
      Object.assign(window, {openai:{
        selectFiles: async () => [{fileId:'fake-id', fileName:'chat.png', mimeType:'image/png'}],
        getFileDownloadUrl: async ({fileId}:{fileId:string}) => {
          if (fileId !== 'fake-id') throw new Error('Unexpected ID');
          return {downloadUrl: ['https://untrusted.example/file','https://files.oaiusercontent.com/oversize',
            'https://files.oaiusercontent.com/chat.png'][attempt++]};
        },
      }});
    });
    await page.setContent('<meta name="viewport" content="width=device-width"><iframe sandbox="allow-scripts" style="width:100%;height:1100px;border:none"></iframe>');
    await page.exposeFunction('requestTool', (req: {name:string;arguments:Record<string,unknown>}) => call(req.name,req.arguments));
    const bundle = await build({bundle:true,write:false,stdin:{
      resolveDir:process.cwd(), contents:`
        import {AppBridge, PostMessageTransport} from '@modelcontextprotocol/ext-apps/app-bridge';
        const frame = document.querySelector('iframe');
        const bridge = new AppBridge(null,{name:'test',version:'1'},{serverTools:{},message:{text:{}}});
        bridge.oncalltool = window.requestTool;
        bridge.onmessage = async ({content}) => {frame.dataset.message = content[0].text; return {};};
        window.show = async ({html,result}) => {
          const ready = new Promise(resolve => {bridge.oninitialized = resolve;});
          await bridge.connect(new PostMessageTransport(frame.contentWindow,frame.contentWindow));
          frame.srcdoc = html;
          await ready;
          await bridge.sendToolResult(result);
        };`,
    }});
    await page.addScriptTag({content:bundle.outputFiles[0]!.text});
    await page.evaluate(input => (window as Window & {show?:(args:unknown) => Promise<void>}).show!(input),{html:resource.text,result});
    const frame = page.frameLocator('iframe');
    const click = (name:string) => frame.getByRole('button',{name,exact:true}).click();
    const status = frame.locator('#art-status');
    await expect(frame.locator('.art-grid img')).toHaveCount(2);
    await frame.locator('.art-card').last().click();
    await expect(frame.locator('#art-preview')).toBeVisible();
    expect(await frame.locator('body').evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
    await frame.locator('.art-studio').screenshot({path:info.outputPath('studio.png')});
    await click('Approve & apply');
    await expect(status).toContainText('revision 2');
    const game = await call('inspect_adventure',{projectId,revision:2,sceneId:'garden'});
    expect(game.structuredContent?.scene).toMatchObject({background:'art/fantasy-v1-background-garden.svg'});
    await click('Lock current character');
    await expect(status).toContainText('character locked');
    await frame.getByLabel('Artwork kind').selectOption('character');
    await frame.getByText('Create variations').click();
    await frame.getByLabel('Artwork prompt').fill('A lighthouse keeper');
    await click('Ask host AI');
    await expect(page.locator('iframe')).toHaveAttribute('data-message',/A lighthouse keeper/);
    await click('Make 2 local variants');
    await expect(status).toContainText('Two variations saved');
    await expect(frame.getByRole('button',{name:'Approve & apply'})).toBeDisabled();
    await click('Unlock character');
    await click('Approve & apply');
    await expect(status).toContainText('revision 3');
    await frame.getByLabel('Artwork kind').selectOption('icon');
    await frame.getByText('Import or drop an image').click();
    const png = await frame.locator('#art-preview').evaluate((canvas:HTMLCanvasElement) => canvas.toDataURL().split(',')[1]!);
    await frame.getByLabel('Image file').setInputFiles({name:'mirror.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
    await frame.getByLabel('Artist').fill('Wayfarer');
    await frame.getByLabel('License').fill('MIT');
    await click('Save to library');
    await expect(status).toContainText('Image saved');
    await frame.getByLabel('Search library').fill('mirror');
    await click('Find');
    await expect(status).toContainText('1 of 1');
    await click('Approve & apply');
    await expect(status).toContainText('revision 4');
    await frame.getByText('Import or drop an image').click();
    if (chat) {
      const requests: string[] = [];
      await page.route('https://files.oaiusercontent.com/**',async route => {
        const request = route.request();
        requests.push(request.url());
        expect(request.headers().referer).toBeUndefined();
        expect(request.headers().cookie).toBeUndefined();
        await route.fulfill({contentType:'image/png',headers:{'access-control-allow-origin':'*'},
          body:request.url().endsWith('oversize') ? Buffer.alloc(8 * 1024 * 1024 + 1) : Buffer.from(png,'base64')});
      });
      for (let i = 0; i < 2; i++) {
        await click('Choose from ChatGPT');
        await expect(status).toContainText('Could not open');
      }
      await click('Choose from ChatGPT');
      await expect(status).toContainText('Selected from ChatGPT');
      await click('Save to library');
      await expect(status).toContainText('Image saved');
      await expect(frame.locator('.art-card')).toContainText('chat.png');
      expect(requests).toEqual(['https://files.oaiusercontent.com/oversize','https://files.oaiusercontent.com/chat.png']);
    } else await expect(frame.getByRole('button',{name:'Choose from ChatGPT'})).toBeHidden();
    expect(errors).toEqual([]);
  } finally { await client.close(); }
});
