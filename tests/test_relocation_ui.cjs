// Controller checks only; engine/HTTP behavior is covered by the Python suite.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
function harness() {
  const elements = new Map();
  const document = {
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, {value: '', disabled: false, hidden: false,
        checked: false, textContent: '', classList: {toggle() {}}, replaceChildren() {}});
      return elements.get(id);
    },
    addEventListener() {},
  };
  const context = vm.createContext({document, window: {}, TextEncoder, TextDecoder, Uint8Array,
    console, btoa: s => Buffer.from(s, 'binary').toString('base64')});
  vm.runInContext(fs.readFileSync(require.resolve('../reclay/web/relocation.js'), 'utf8'), context);
  vm.runInContext(`setWorking({name:'working.bin',bytes:new Uint8Array([9,8,65,66,67,0,7]),start:2,end:6});
    documentInfo={payloadHex:'41424300'}; $('payload').disabled=false; $('restore-payload').disabled=false;
    $('encoding').value='text'; $('payload').value='unaccepted long draft'; $('terminator').checked=true;
    result={bytes:new Uint8Array([1])}; $('result').hidden=false; $('download').disabled=false;`,context);
  return {context, el: id => document.getElementById(id), run: s=>vm.runInContext(s,context)};
}
test('restore gets the exact marked bytes, clears stale output and reports the byte delta', () => {
  const h = harness();
  h.el('restore-payload').onclick();
  assert.equal(h.el('payload').value, '41424300');
  assert.equal(h.el('encoding').value, 'hex');
  assert.equal(h.el('terminator').checked, false);
  assert.equal(h.el('terminator').disabled, true);
  assert.equal(h.el('result').hidden, true);
  assert.equal(h.el('download').disabled, true);
  assert.equal(h.el('payload-size').textContent, '4 → 4 span bytes · 0 before alignment');
  assert.equal(h.run('result'), null);
  h.el('payload').value='4142'; h.el('payload').oninput();
  assert.equal(h.el('payload-size').textContent, '4 → 2 span bytes · -2 before alignment');
  h.el('payload').value='414243444500'; h.el('payload').oninput();
  assert.equal(h.el('payload-size').textContent, '4 → 6 span bytes · +2 before alignment');
});
test('changing the marked span disables recovery until a fresh inspection', () => {
  const h = harness();
  h.el('start').value='1'; h.el('start').oninput();
  assert.equal(h.el('restore-payload').disabled, true);
  h.el('restore-payload').onclick();
  assert.equal(h.el('payload').value, 'unaccepted long draft');
  assert.equal(h.run('documentInfo'), null);
});

test('refused imported model preserves the active model, draft and preview', async () => {
  const h = harness();
  const bytes = new TextEncoder().encode('{"id":"bad","fields":[]}');
  h.el('model-upload').files = [{size: bytes.length, async arrayBuffer() { return bytes.buffer; }}];
  h.run("model={id:'accepted-model'}; api=async()=>{throw Error('Unsupported model');}");
  await h.el('model-upload').onchange();
  assert.equal(h.run('model.id'), 'accepted-model');
  assert.equal(h.el('payload').value, 'unaccepted long draft');
  assert.equal(h.el('payload').disabled, false);
  assert.equal(h.el('download').disabled, false);
  assert.equal(h.run('result.bytes[0]'), 1);
  assert.equal(h.el('status').textContent, 'Unsupported model');
});

test('a completed import cannot replace a workspace changed while validation waits', async () => {
  const h = harness();
  const bytes = new TextEncoder().encode('{"id":"incoming-model","fields":[]}');
  h.el('model-upload').files = [{size: bytes.length, async arrayBuffer() { return bytes.buffer; }}];
  h.run("model={id:'accepted-model'}; api=()=>new Promise(resolve=>{globalThis.finishValidation=resolve});");
  const pending = h.el('model-upload').onchange();
  await new Promise(resolve => setImmediate(resolve));
  h.run('invalidatePreview()');
  h.context.finishValidation({source:'validated'});
  await pending;
  assert.equal(h.run('model.id'), 'accepted-model');
  assert.equal(h.el('payload').value, 'unaccepted long draft');
  assert.notEqual(h.run('documentInfo'), null);
});

function convert(h, mode) {
  h.el('encoding').value = mode;
  h.el('encoding').onchange();
}

test('views preserve BOM, Unicode, LF and an optional terminal zero', () => {
  const h = harness();
  for (const original of ['efbbbf414200', 'c3a90af09f939600', '00', '4142']) {
    h.el('payload').value = original;
    convert(h, 'text');
    assert.equal(h.el('encoding').value, 'text');
    assert.equal(h.run('hex(payload())'), original);
    convert(h, 'hex');
    assert.equal(h.el('payload').value, original);
  }
});

test('refuse a lossy text view without discarding bytes or a verified preview', () => {
  for (const original of ['610d6200', '610d0a6200', 'ff00', '41420000', '4']) {
    const h = harness();
    h.el('payload').value = original;
    convert(h, 'text');
    assert.equal(h.el('encoding').value, 'hex', original);
    assert.equal(h.el('payload').value, original);
    assert.equal(h.el('download').disabled, false);
    assert.match(h.el('status').textContent, /hex|byte/i);
  }
});

test('oversize and incomplete text cannot be encoded or silently replaced', () => {
  const h = harness();
  for (const text of ['a'.repeat(1048576), '\ud800', '\udfff']) {
    h.el('payload').value = text;
    h.el('payload').oninput();
    assert.throws(() => h.run('payload()'), /MiB|Unicode/);
    convert(h, 'hex');
    assert.equal(h.el('encoding').value, 'text');
    assert.equal(h.el('payload').value, text);
    assert.equal(h.el('download').disabled, true);
  }
});

test('a delayed working file read cannot overwrite a newer draft', async () => {
  const h = harness();
  let finish;
  h.el('working').files = [{name:'new.bin',size:1,
    arrayBuffer: () => new Promise(resolve => { finish = resolve; })}];
  const pending = h.el('working').onchange();
  await new Promise(resolve => setImmediate(resolve));
  h.el('payload').value = 'newer draft';
  h.el('payload').oninput();
  finish(Uint8Array.of(1).buffer);
  await pending;
  assert.equal(h.run('working.name'), 'working.bin');
  assert.equal(h.el('payload').value, 'newer draft');
  assert.equal(h.el('payload').disabled, false);
});

test('the newest file choice wins even if the first finishes earliest', async () => {
  const h = harness();
  const pending = {};
  const choose = async (name) => {
    h.el('working').files = [{name, size:1, arrayBuffer: () =>
      new Promise(resolve => { pending[name] = resolve; })}];
    const done = h.el('working').onchange();
    await new Promise(resolve => setImmediate(resolve));
    return {done};
  };
  const first = await choose('old.bin');
  const last = await choose('fresh.bin');
  pending['old.bin'](Uint8Array.of(0).buffer);
  await first.done;
  assert.equal(h.run('working.name'), 'working.bin');
  pending['fresh.bin'](Uint8Array.of(1).buffer);
  await last.done;
  assert.equal(h.run('working.name'), 'fresh.bin');
  assert.equal(h.el('encoding').disabled, true);
});

test('the downloadable rewrite receipt follows the checked bytes through conversions and edits', () => {
  const h = harness();
  h.run(`
    result.changes = {receiptVersion:1, originalEnd:6, start:2, end:3, changes:[]};
    $('receipt').disabled = false;
    download = (name, value, type) => { globalThis.captured = {name,value,type}; };
  `);
  h.el('encoding').value = 'hex';
  h.el('encoding').onchange();
  assert.equal(h.el('receipt').disabled, false);
  h.el('receipt').onclick();
  assert.equal(h.context.captured.name, 'relocation-receipt.json');
  assert.equal(h.context.captured.type, 'application/json');
  assert.equal(JSON.parse(h.context.captured.value).originalEnd, 6);
  h.context.captured = null;
  h.el('payload').oninput();
  h.el('receipt').onclick();
  assert.equal(h.context.captured, null);
  assert.equal(h.el('receipt').disabled, true);
  assert.equal(h.el('download').disabled, true);
});
