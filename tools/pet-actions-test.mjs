import {chromium} from './playwright-runtime.mjs';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
const browser=await chromium.launch({headless:true,channel:'msedge'});
const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.goto('http://127.0.0.1:8930');await page.locator('#pet').waitFor();
async function shot(name){await page.locator('.scene').screenshot({path:fileURLToPath(new URL(`../.build/browser/${name}.png`,import.meta.url))});}
const state=()=>page.locator('#pet').getAttribute('data-action');
async function swipe(delta){const b=await page.locator('#pet').boundingBox();await page.mouse.move(b.x+b.width*.25,b.y+b.height*.5);await page.mouse.down();await page.mouse.move(b.x+b.width*.25+delta,b.y+b.height*.5,{steps:10});await page.mouse.up();await page.waitForTimeout(450);}
await page.locator('#pet').click();await page.waitForTimeout(650);assert.equal(await state(),'pet');await shot('09-pet-cuddle');
await page.click('#shake');await page.waitForTimeout(1550);assert.equal(await state(),'dizzy');await shot('10-pet-dizzy');
const angle=await page.locator('#pet').getAttribute('data-angle');await swipe(80);assert.equal(await page.locator('#pet').getAttribute('data-angle'),angle);
await page.waitForTimeout(2900);assert.equal(await state(),'');
const width=await page.locator('#pet').evaluate(c=>c.clientWidth);await swipe(width/2);
const rear=Number(await page.locator('#pet').getAttribute('data-angle'));
await page.click('#feed');await page.waitForTimeout(1400);assert.equal(await state(),'feed');await shot('11-pet-feed');
const saved=await page.evaluate(()=>localStorage.getItem('banri-preview-v1'));
await page.click('#feed');await page.click('#shake');assert.equal(await state(),'feed');
assert.equal(await page.evaluate(()=>localStorage.getItem('banri-preview-v1')),saved);
await page.waitForTimeout(3100);assert.equal(await state(),'');assert.ok(Math.abs(Number(await page.locator('#pet').getAttribute('data-angle'))-rear)<.01);
await page.click('#settings');await page.uncheck('[data-setting="animation"]');await page.locator('#dialog .close').click();await page.click('#feed');await page.waitForTimeout(150);
const staticA=await page.locator('#pet').evaluate(c=>c.toDataURL());await page.waitForTimeout(350);assert.equal(await page.locator('#pet').evaluate(c=>c.toDataURL()),staticA);
assert.deepEqual(errors,[]);await browser.close();console.log('Cuddle, fall/recover, hand+bowl, rear-angle restore, duplicate feed prevention and reduced animation passed.');
