import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {chromium} from './playwright-runtime.mjs';

const source = new URL('./assets/app_icon.svg', import.meta.url);
const svg = await readFile(source,'utf8');
const background = '<rect width="256" height="256" fill="#e8ecd9"/>';
const variants = [
  ['app_icon_1024', svg],
  ['app_icon_foreground', svg.replace(background, '')],
  ['app_icon_background', svg.slice(0, svg.indexOf('>') + 1) + background + '</svg>']
];
const browser = await chromium.launch({channel:'msedge', headless:true});
try {
  const page = await browser.newPage({viewport:{width:1024,height:1024},deviceScaleFactor:1});
  for (const [name, markup] of variants) {
    await page.setContent(`<style>body{margin:0}</style>${markup}`);
    await page.locator('svg').screenshot({path:fileURLToPath(new URL(`./assets/${name}.png`, import.meta.url)),omitBackground:true});
  }
} finally {
  await browser.close();
}
