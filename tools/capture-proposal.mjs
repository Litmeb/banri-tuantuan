import {chromium} from './playwright-runtime.mjs';
import{fileURLToPath}from'node:url';import fs from'node:fs/promises';
const out=new URL('../.build/slides/',import.meta.url);await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'msedge',headless:true});const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2});const page=await context.newPage();await page.goto('http://127.0.0.1:8930');
await page.click('#settings');await page.click('#demo');await page.waitForTimeout(3000);
await page.screenshot({path:fileURLToPath(new URL('pet.png',out))});
await page.click('[data-tab="2"]');await page.click('#add-plan');await page.fill('#task','读完《小王子》的下一章');await page.fill('#deadline','2030-10-08T19:30');await page.click('#save-plan');await page.waitForTimeout(3000);await page.screenshot({path:fileURLToPath(new URL('plans.png',out))});
await page.click('[data-tab="3"]');await page.screenshot({path:fileURLToPath(new URL('timer.png',out))});
await page.click('[data-tab="1"]');await page.click('#host');await page.screenshot({path:fileURLToPath(new URL('room.png',out))});await browser.close();
