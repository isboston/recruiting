const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
const browser=await chromium.launch()
const page=await browser.newPage({viewport:{width:1280,height:800}})
const base='http://127.0.0.1:8080/index.php'
const requests=[]
page.on('response',r=>{if(r.url().includes('/api/')){const line=r.request().method()+' '+r.url()+' '+r.status(); console.log(line);requests.push(line)}})
page.on('pageerror',e=>console.log(e.message))
page.setDefaultTimeout(15000)
const shot=title=>page.screenshot({path:'/tmp/results/'+title+'.png'})
const open=async()=>{await page.goto(base+'/apps/recruiting/#/triage');await page.locator('.triage-view').waitFor()}
try{
 await page.goto(base+'/login')
 await page.locator('input[name=user]').fill('tester')
 await page.locator('input[name=password]').fill('fixtureonly')
 await Promise.all([page.waitForURL(u=>!u.pathname.includes('/login')),page.locator('input[name=password]').press('Enter')])
 await open()
 const cards=page.locator('.triage-view .candidate-card')
 await cards.first().waitFor()
 if(process.env.BEFORE){
   assert.equal(await cards.count(),3)
   await shot('before')
   console.log('Original build rendered three placeholders')
   return
 }
 assert.equal(await cards.count(),100)
 assert.equal(await cards.first().locator('.candidate-card__name').innerText(),'Example 102')
 await shot('first-page')
 const more=page.getByRole('button',{name:'Show more',exact:true})
 await more.click()
 await cards.nth(101).waitFor()
 assert.equal(await cards.count(),102)
 assert.equal(new Set(await cards.locator('.candidate-card__name').allTextContents()).size,102)
 assert.equal(await more.count(),0)
 await cards.last().scrollIntoViewIfNeeded()
 await shot('last-page')
 await Promise.all([page.waitForResponse(r=>r.url().endsWith('/api/candidates/1')&&r.ok()),cards.last().click()])
 await page.reload()
 await cards.first().waitFor()
 if(process.env.BEFORE){
   assert.equal(await cards.count(),3)
   await shot('before')
   console.log('Original build rendered three placeholders')
   return
 }
 await cards.first().locator('.triage-view__actions button').first().click()
 await page.getByText('Delete "Example 102" permanently?', {exact:true}).waitFor()
 await Promise.all([page.waitForResponse(r=>r.request().method()==='DELETE'&&r.url().endsWith('/api/candidates/102')&&r.ok()),page.getByRole('button',{name:'Delete permanently'}).click()])
 await page.waitForLoadState('domcontentloaded')
 await page.waitForFunction(()=>document.querySelector('.candidate-card__name')?.textContent.trim()==='Example 101')
 await shot('after-delete')
 assert(!requests.some(s=>s.includes('undefined')))
 console.log('102 unique cards, correctly opened ID 1 and deleted fixture ID 102')
} catch(e){console.log(page.url(),(await page.locator('body').innerText()).slice(0,440));await shot('failure');throw e}
finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
