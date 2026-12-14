// Run the actual generated browser lab. The first inference downloads pinned Pyodide.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {chromium} = require('playwright-core');
const axe = require('axe-core');

async function inspect(page,width,height) {
  await page.setViewportSize({width,height});
  const download=page.locator('#download');
  await download.focus();
  const bounds=await page.evaluate(()=>{
    const size=id=>document.querySelector(id).getBoundingClientRect();
    const status=document.querySelector('#status');
    const button=size('#download'),main=size('main');
    return {
      top:main.top,height:main.height,
      focused:document.activeElement?.id,
      visible:button.top>=main.top && button.bottom<=main.bottom,
      clipped:status.scrollHeight-status.clientHeight,
      overflow:document.documentElement.scrollWidth-innerWidth,
      text:status.textContent,
    };
  });
  console.log(width,JSON.stringify(bounds));
  assert.equal(bounds.focused,'download');
  assert(bounds.visible);
  assert.equal(bounds.overflow,0);
  assert(bounds.clipped<=1);
  assert.match(bounds.text,/Preview ready.*independent reader/);
  if(width===320){assert(bounds.top<=140);assert(bounds.height>=440);}
  await page.screenshot({path:'work/screens/'+width+'-browser-layout.png'});
  await page.evaluate(axe.source);
  const faults=await page.evaluate(async()=>{
    const report=await axe.run({runOnly:{
      type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa'],
    }});
    return report.violations.map(v=>[v.id,v.nodes.map(n=>[n.target,n.failureSummary])]);
  });
  assert.deepEqual(faults,[]);
}

(async()=>{
  fs.mkdirSync('work/screens',{recursive:true});
  const browser=await chromium.launch({channel:'chrome'});
  try{
    const page=await browser.newPage({viewport:{width:320,height:720},reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    const first=await page.goto('http://127.0.0.1:4486/relocation.html');
    assert.equal(first.status(),200);
    assert.match(await page.locator('main .browser-note').textContent(),/jsDelivr/);
    await page.locator('#example').press('Enter');
    await page.locator('#infer:enabled').waitFor();
    await page.locator('#infer').press('Enter');
    await page.locator('#browser-cancel:enabled').waitFor();
    assert(await page.locator('#browser-cancel').isVisible());
    await page.locator('#preview:enabled').waitFor({timeout:150000});
    assert.equal(await page.locator('#browser-runtime-status').getAttribute('data-source-verified'),'true');
    await page.locator('#preview').press('Enter');
    await page.locator('#rewrite-title:focus').waitFor();
    assert.equal(await page.locator('#delta').textContent(),'1008 → 976 bytes');
    for(const [width,height] of [[320,720],[390,844],[768,960],[1440,960]])await inspect(page,width,height);

    // Stress overflow with a long diagnostic independently of engine wording.
    await page.setViewportSize({width:320,height:720});
    const feedback=page.locator('#status');
    await feedback.evaluate(node=>{
      node.textContent='Unrecognized field in this interpretation. '.repeat(60);
      node.classList.add('error');
    });
    await feedback.focus();
    assert(await feedback.evaluate(node=>node.scrollHeight>node.clientHeight));
    await feedback.press('End');
    await page.waitForFunction(()=>document.querySelector('#status').scrollTop>0);
    await page.locator('#inspect').press('Enter');
    await page.getByText(/Same model, file and span checked/).waitFor();
    assert.equal(await feedback.evaluate(node=>node.scrollTop),0);
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
