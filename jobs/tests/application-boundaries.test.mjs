import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {typePassword} from '../scripts/apply/account.mjs';
import {listTemplates} from '../lib/cv/cv-templates.mjs';
import {keptFor} from '../lib/apply/kept.mjs';

test('credentials never enter an HTTP page or an unrelated frame', async()=>{
 const browser=await chromium.launch({headless:true});
 try {
  const page=await browser.newPage();
  const form='<form onsubmit="event.preventDefault()"><input type=password oninput="window.captured=this.value"><button>Sign in</button></form>';
  await page.route('**/*',r=>r.fulfill({contentType:'text/html',body:r.request().url()==='https://careers.example/'?'<iframe src="https://unrelated.invalid/login"></iframe>':form}));
  await page.goto('https://careers.example/');
  await page.frames()[1].locator('input').waitFor();
  assert.equal((await typePassword([page],{hosts:['careers.example'],password:'FAKE_ONLY!',settle:0,slow:0})).ok,false);
  assert.equal(await page.frames()[1].locator('input').inputValue(),'');
  await page.goto('http://careers.example/login');
  assert.equal((await typePassword([page],{hosts:['careers.example'],password:'FAKE_ONLY!',settle:0,slow:0})).ok,false);
  assert.equal(await page.locator('input').inputValue(),'');
 }finally{await browser.close();}
});
test('shipped CV templates are found without a directory override',()=>assert.ok(listTemplates('cv',{format:'tex'}).some(t=>t.name==='standard')));
test('an answer to a question is not reused for its negation',()=>{
 assert.equal(keptFor({one:{label:'Will you require employer sponsorship for employment authorization now or in the future?',value:'Yes'}},'Will you NOT require employer sponsorship for employment authorization now or in the future?'),undefined);
});
