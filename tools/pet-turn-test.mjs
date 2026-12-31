import {chromium} from './playwright-runtime.mjs';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
const browser=await chromium.launch({headless:true,channel:'msedge'});
const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,deviceScaleFactor:2});
const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.goto('http://127.0.0.1:8930/');await page.locator('#pet').waitFor();
const box=await page.locator('#pet').boundingBox(),x=box.x+box.width*.27,y=box.y+box.height*.52;
const angle=async()=>Number(await page.locator('#pet').getAttribute('data-angle'));
const cdp=await context.newCDPSession(page);
async function swipe(distance){
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
 for(let i=1;i<=12;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+distance*i/12,y}]});await page.waitForTimeout(16);}
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await page.waitForTimeout(600);
}
await swipe(box.width/4);assert.ok(Math.abs(await angle()-Math.PI/2)<.02);
assert.equal(await page.locator('#pet').getAttribute('data-action'),'');
await page.screenshot({path:fileURLToPath(new URL('../.build/browser/07-pet-side.png',import.meta.url))});
await swipe(box.width/4);assert.ok(Math.abs(Math.abs(await angle())-Math.PI)<.02);
await page.screenshot({path:fileURLToPath(new URL('../.build/browser/08-pet-back.png',import.meta.url))});
await swipe(-box.width/2);assert.ok(Math.abs(await angle())<.02);
await page.touchscreen.tap(x,y);await page.waitForTimeout(40);assert.equal(await page.locator('#pet').getAttribute('data-action'),'pet');
await page.click('#settings');await page.uncheck('[data-setting="animation"]');await page.locator('#dialog .close').click();
await swipe(box.width/4);assert.ok(Math.abs(await angle()-Math.PI/2)<.02);
await page.click('[data-tab="1"]');await page.click('[data-tab="0"]');assert.equal(await page.locator('#pet.turning').count(),0);
assert.deepEqual(errors,[]);await browser.close();console.log('Touch turn, tap, settling, animation-off and page switch passed.');
