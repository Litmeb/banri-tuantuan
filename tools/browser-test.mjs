import {chromium}from'./playwright-runtime.mjs';
import {ROOM_VERSION}from'../preview/domain/Room.js';
import {fileURLToPath}from'node:url';
import fs from'node:fs/promises';import assert from'node:assert/strict';
const output=new URL('../.build/browser/',import.meta.url);await fs.mkdir(output,{recursive:true});
const browser=await chromium.launch({headless:true,channel:'msedge'});const context=await browser.newContext({viewport:{width:1280,height:1000},deviceScaleFactor:1});const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.goto('http://127.0.0.1:8930');await page.locator('#pet').waitFor();await page.screenshot({path:fileURLToPath(new URL('01-pet.png',output))});
await page.click('#settings');await page.click('#demo');await page.getByText('课堂演示数据',{exact:true}).first().waitFor();
await page.click('[data-tab="2"]');await page.click('#add-plan');await page.fill('#task','读完今天的二十页');await page.fill('#deadline','2030-10-08T18:00');await page.click('#save-plan');assert.equal(await page.locator('.plan').count(),1);await page.screenshot({path:fileURLToPath(new URL('02-plans.png',output))});
await page.reload();await page.click('[data-tab="2"]');assert.equal(await page.locator('.plan').count(),1);await page.click('.check');await page.waitForTimeout(450);assert.equal(await page.locator('.plan').count(),0);
await page.click('[data-tab="3"]');
for(const [seconds,shown] of [[300,'00:05:00'],[1500,'00:25:00'],[3600,'01:00:00']]){
 const preset=page.locator(`[data-seconds="${seconds}"]`);await preset.click();
 assert.equal(await page.locator('#timer-text').innerText(),shown);assert.equal(await preset.getAttribute('aria-pressed'),'true');
}
await page.click('#timer-start');await page.click('#timer-toggle');assert.equal(await page.locator('#timer-toggle').innerText(),'继续计时');await page.click('#timer-toggle');await page.click('#timer-cancel');assert.equal(await page.locator('#timer-text').innerText(),'01:00:00');
await page.fill('#seconds','36001');assert.ok(await page.locator('#timer-start').isDisabled());
await page.fill('#seconds','1');assert.equal(await page.locator('#timer-text').innerText(),'00:00:01');await page.click('#timer-start');await page.waitForTimeout(1400);assert.equal(await page.locator('#pet').count(),1);assert.match(await page.locator('#speech').innerText(),/时间到/);
await page.click('[data-tab="3"]');await page.screenshot({path:fileURLToPath(new URL('03-timer.png',output))});
await page.click('[data-tab="1"]');await page.click('#host');const code=await page.locator('.banner').innerText();const match=code.match(/小屋 (\d+)/)[1];
const client=await context.newPage();client.on('pageerror',e=>errors.push(e.message));await client.goto('http://127.0.0.1:8930');await client.click('[data-tab="1"]');await client.click('#join');await client.fill('#room-code',match);await client.click('#join-now');await client.locator('.joystick').waitFor();await page.waitForTimeout(300);assert.equal(await page.locator('#member-count').innerText(),'2 位朋友');
assert.equal(await client.locator('#message, #send, .chat-log').count(),0);
await client.evaluate(version=>{
 window.roomObserver=new BroadcastChannel(`banri-room-preview-v${version}`);
 window.roomObserver.onmessage=({data})=>{if(data.type==='snapshot')window.latestGuest=data.members.find(m=>m.id===2);};
},ROOM_VERSION);
await client.waitForFunction(()=>window.latestGuest?.x===265);
const stick=await client.locator('.joystick').boundingBox();
await client.mouse.move(stick.x+55,stick.y+55);await client.mouse.down();
await client.mouse.move(stick.x+95,stick.y+55,{steps:45});
await client.waitForFunction(()=>window.latestGuest?.x>285);
await client.mouse.up();assert.equal(await client.locator('.joystick span').evaluate(e=>e.style.transform),'');
await client.waitForFunction(()=>window.latestGuest?.vx===0);
const stopped=await client.evaluate(()=>window.latestGuest.x);
await client.waitForTimeout(400);assert.equal(await client.evaluate(()=>window.latestGuest.x),stopped);
assert.equal(await client.locator('#member-count').innerText(),'2 位朋友');
await page.screenshot({path:fileURLToPath(new URL('04-room.png',output))});
await page.click('#leave');await client.waitForTimeout(200);assert.equal(await client.locator('#host').count(),1);
await page.setViewportSize({width:360,height:740});await page.click('[data-tab="0"]');await page.screenshot({path:fileURLToPath(new URL('05-mobile.png',output))});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
assert.deepEqual(errors,[]);await fs.writeFile(new URL('report.json',output),JSON.stringify({passed:true,checks:['four pages','explicit demo records','plan add/persist/complete','countdown presets and lifecycle','two-tab authoritative room','no text chat','guest movement and joystick release','host departure','360px layout'],errors},null,2));await browser.close();console.log('Browser interaction checks passed.');

