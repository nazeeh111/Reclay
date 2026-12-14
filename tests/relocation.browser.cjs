// The local wheel's HTTP service, real example generator results and actual downloads.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const { chromium } = require('playwright-core');
const axe = require('axe-core');
const fixture = 'reclay/examples/relocation/';

async function download(page, id) {
  const [item] = await Promise.all([page.waitForEvent('download'), page.locator(id).press('Enter')]);
  return item.path();
}

async function check(browser, width) {
  const page = await browser.newPage({viewport: {width, height: width===320 ? 720 : 960}, reducedMotion:'reduce'});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const first = await page.goto('http://127.0.0.1:4479/relocation.html');
  assert.equal(first.status(), 200);
  assert.equal(await first.text(), fs.readFileSync('reclay/web/relocation.html', 'utf8'));
  const el = id => page.locator('#' + id);
  await el('example').press('Enter');
  await page.locator('#infer:enabled').waitFor();
  await el('infer').press('Enter');
  await page.locator('#preview:enabled').waitFor();
  const expected = fs.readFileSync(fixture + 'replacement-0.bin').toString('hex');
  assert.equal(await el('payload').inputValue(), expected);
  await el('preview').press('Enter');
  await page.locator('#rewrite-title:focus').waitFor();
  assert.equal(await el('delta').textContent(), '1008 → 976 bytes');
  assert(await el('status').evaluate(node=>node.scrollHeight<=node.clientHeight+1));
  assert(await el('rewrite-title').evaluate(node=>{
    const box=node.getBoundingClientRect(), main=node.closest('main').getBoundingClientRect();
    return box.top>=main.top && box.bottom<=main.bottom;
  }));
  assert.equal(await page.locator('.rewrite').count(), 3);
  await el('encoding').selectOption('text');
  assert.equal(await el('payload').inputValue(), 'Afterlife short');
  assert.equal(await el('terminator').isChecked(), true);
  await el('inspect').press('Enter');
  await page.getByText(/Same model, file and span checked/).waitFor();
  assert.equal(await el('encoding').inputValue(), 'text');
  assert.equal(await el('terminator').isChecked(), true);
  assert.equal(await el('payload').inputValue(), 'Afterlife short');
  assert.equal(await el('download').isEnabled(), true);
  await el('encoding').selectOption('hex');
  assert.equal(await el('payload').inputValue(), expected);
  assert.equal(await el('receipt').isEnabled(), true);
  await el('receipt').focus();
  await page.screenshot({path:`work/screens/${width}-receipt.png`});
  await el('result').screenshot({path:`work/screens/${width}-details.png`});
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
  assert.equal(await page.locator('main').evaluate(m => m.scrollWidth <= m.clientWidth + 1), true);
  await page.evaluate(axe.source);
  const issues = await page.evaluate(async () => {
    const report = await window.axe.run({runOnly: {
      type:'tag', values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa'],
    }});
    return report.violations.map(v => [v.id, v.nodes.map(n => n.target)]);
  });
  assert.deepEqual(issues, []);
  if (width === 1440) {
    const edited = await download(page, '#download');
    const receipt = await download(page, '#receipt');
    const model = await download(page, '#save-model');
    assert.deepEqual(fs.readFileSync(edited), fs.readFileSync(fixture + 'oracle-0.tif'));
    const record = JSON.parse(fs.readFileSync(receipt));
    assert.deepEqual(record.changes.map(row => row.site).sort((a,b) => a-b), [74,90,138]);
    const args = ['replay-relocation', fixture+'working.tif', edited, receipt, '--schema', model];
    const replay = JSON.parse(execFileSync(process.env.RECLAY_CLI || 'reclay', args));
    assert.equal(replay.status, 'verified-replay');
    assert.equal(replay.sha256, record.sha256);
  }
  await el('payload').fill('410d0a4200');
  await el('inspect').press('Enter');
  await page.getByText(/Same model, file and span checked/).waitFor();
  assert.equal(await el('payload').inputValue(), '410d0a4200');
  await el('encoding').selectOption('text');
  assert.equal(await el('encoding').inputValue(), 'hex');
  assert.equal(await el('payload').inputValue(), '410d0a4200');
  for (const key of ['download','receipt']) assert.equal(await el(key).isDisabled(), true);
  await el('payload').fill('efbbbf414200');
  await el('encoding').selectOption('text');
  await el('encoding').selectOption('hex');
  assert.equal(await el('payload').inputValue(), 'efbbbf414200');
  assert.deepEqual(errors, []);
  await page.close();
  console.log(`Checked ${width}px sample, receipt, lossless conversion and stale downloads`);
}

(async () => {
  fs.mkdirSync('work/screens', {recursive:true});
  const browser = await chromium.launch({channel:'chrome'});
  try {
    for (const width of [320,390,768,1440]) await check(browser, width);
  } finally { await browser.close(); }
})().catch(error => {console.error(error); process.exitCode = 1;});
