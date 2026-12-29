// 要注意母豚（空胎状態・育成含む）のGAS抽出ロジック・PWA画面・楽観的更新テスト
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const gasRoot = process.env.GAS_SOURCE_DIR || path.join(root, 'apps-script-project');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const readGas = f => fs.readFileSync(path.join(gasRoot, f), 'utf8');
const ds = d => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
const ago = n => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - n); return ds(d); };

function loadGas() {
  const ctx = vm.createContext({
    Date, Math, JSON, Number, String, Array, Object, Boolean, RegExp, parseInt, isFinite, isNaN, console,
    Utilities: {
      formatDate(d) { return ds(d); }
    },
    CacheService: { getScriptCache: () => ({ get: () => null, put() {}, remove() {} }) }
  });
  vm.runInContext(readGas('補助関数.js'), ctx);
  vm.runInContext(readGas('api_breeding.js'), ctx);
  return ctx;
}

function loadPages() {
  const els = {};
  const makeClassList = () => {
    const set = new Set();
    return {
      add: c => set.add(c),
      remove: c => set.delete(c),
      contains: c => set.has(c)
    };
  };
  const el = id => els[id] || (els[id] = {
    id, value: '', textContent: '', innerHTML: '', hidden: false, options: [], style: {},
    classList: makeClassList(),
    addEventListener() {},
    getAttribute() { return null; }, setAttribute() {}
  });
  const store = {};
  const localStorage = {
    getItem: k => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: k => { delete store[k]; }
  };
  const timers = [];
  const ctx = vm.createContext({
    document: { getElementById: el, addEventListener() {}, createElement: () => el('x'), body: { appendChild() {} }, querySelectorAll: () => [] },
    navigator: { onLine: true }, localStorage, Date, JSON, Math, console, __authToken: '',
    setTimeout(fn) { timers.push(fn); }, clearTimeout() {},
    addEventListener() {}, location: { href: 'https://example.github.io/hanshoku-kanri/', search: '' },
    OfflineSync: {
      queue: [], lastDuplicate: false,
      enqueue(type, args) { this.queue.push({ type, args: Array.from(args) }); return 'op' + this.queue.length; },
      updateStatus() {}, showStatus() {}, completeOperation() {},
      hasPending() { return this.queue.length > 0; }, pendingCount() { return this.queue.length; }, failedCount() { return 0; }
    },
    PenTask: { list: [] }
  });
  ctx.window = ctx;
  vm.runInContext(read('pwa-runtime.js'), ctx);
  for (const f of ['js_app.js', 'js_breeding.js', 'js_postmating.js', 'js_reheatcheck.js', 'js_pregcheck.js', 'js_farrowing.js', 'js_sow.js', 'pwa-hooks.js']) {
    vm.runInContext(read(f), ctx);
  }
  const toasts = [];
  Object.assign(ctx.App, {
    today: () => '2026-12-29',
    setDateDefault: id => { el(id).value = '2026-12-29'; },
    showModal: id => { ctx.modal = id; },
    hideModal: id => { if (ctx.modal === id) ctx.modal = null; },
    tryAction: () => true, tapShielded: () => false, armTapShield() {},
    confirmAction: () => true,
    toast: m => toasts.push(m),
    navigateTo() {},
    currentPage: 'breeding'
  });
  const flush = () => { while (timers.length) timers.shift()(); };
  return { c: ctx, el, store, toasts, flush };
}

test('GAS buildAttentionListFromCurrent_: 空胎・流産・離乳後・育成（測定終了中含む）・種付21日以上の妊鑑未済（再発確認終了済も含む）を経過日数降順で返す', () => {
  const g = loadGas();
  const rows = [
    // 空胎（ストール、30日前）
    { sowNo: '998', penNo: '31', area: 'ストール', latestMoveDate: ago(80), latestMatingDate: ago(55), latestFarrowingDate: ago(115), matingStatus: '空胎', emptyDate: ago(30), breedingDoneDate: '', reheatDoneDate: '', pregnancyDoneDate: '' },
    // 育成（ストール、47日前、昨日測定終了 → 朝チェックでは隠れるが要注意母豚には残る）
    { sowNo: '9996', penNo: '147', area: 'ストール', latestMoveDate: ago(47), latestMatingDate: '', latestFarrowingDate: '', matingStatus: '', emptyDate: '', breedingDoneDate: ago(1), reheatDoneDate: '', pregnancyDoneDate: '' },
    // 妊鑑未（種付後39日、再発情確認終了済みだが妊娠鑑定プラスでない → 対象）
    { sowNo: '4418', penNo: '1018', area: '分娩舎', latestMoveDate: ago(38), latestMatingDate: ago(39), latestFarrowingDate: '', matingStatus: '通常', emptyDate: '', breedingDoneDate: '', reheatDoneDate: ago(19), pregnancyDoneDate: '' },
    // 再発未確認（種付後23日、未確認）
    { sowNo: '5283', penNo: '61', area: 'ストール', latestMoveDate: ago(60), latestMatingDate: ago(23), latestFarrowingDate: ago(100), matingStatus: '通常', emptyDate: '', breedingDoneDate: '', reheatDoneDate: '', pregnancyDoneDate: '' },
    // 再発未確認（種付後21日ちょうど、未確認）
    { sowNo: '5106', penNo: '67', area: 'ストール', latestMoveDate: ago(60), latestMatingDate: ago(21), latestFarrowingDate: '', matingStatus: '通常', emptyDate: '', breedingDoneDate: '', reheatDoneDate: '', pregnancyDoneDate: '' },
    // 妊鑑未（種付後21日、再発情確認終了済み、妊娠鑑定未済 → 対象）
    { sowNo: '1577', penNo: '1045', area: '分娩舎', latestMoveDate: ago(60), latestMatingDate: ago(21), latestFarrowingDate: '', matingStatus: '通常', emptyDate: '', breedingDoneDate: '', reheatDoneDate: ago(0), pregnancyDoneDate: '' },
    // 除外: 種付後20日（21日未満）
    { sowNo: '7220', penNo: '16', area: 'ストール', latestMoveDate: ago(60), latestMatingDate: ago(20), latestFarrowingDate: '', matingStatus: '通常', emptyDate: '', breedingDoneDate: '', reheatDoneDate: '', pregnancyDoneDate: '' },
    // 流産（分娩舎でも対象、10日前）
    { sowNo: '501', penNo: '1012', area: '分娩舎', latestMoveDate: ago(20), latestMatingDate: ago(60), latestFarrowingDate: '', matingStatus: '流産', emptyDate: ago(10), breedingDoneDate: '', reheatDoneDate: '', pregnancyDoneDate: '' },
    // 離乳移動後未種付（ストール、5日前、測定終了を押していても残る）
    { sowNo: '602', penNo: '12', area: 'ストール', latestMoveDate: ago(5), latestMatingDate: ago(150), latestFarrowingDate: ago(26), matingStatus: '', emptyDate: '', breedingDoneDate: ago(2), reheatDoneDate: '', pregnancyDoneDate: '' },
    // 除外: 分娩舎で哺乳中（未移動）
    { sowNo: '736', penNo: '1040', area: '分娩舎', latestMoveDate: ago(38), latestMatingDate: ago(138), latestFarrowingDate: ago(23), matingStatus: '', emptyDate: '', breedingDoneDate: '', reheatDoneDate: '', pregnancyDoneDate: '' },
    // 除外: 妊娠鑑定済（プラス）
    { sowNo: '2355', penNo: '154', area: 'ストール', latestMoveDate: ago(47), latestMatingDate: ago(75), latestFarrowingDate: ago(106), matingStatus: '妊娠鑑定済', emptyDate: '', breedingDoneDate: '', reheatDoneDate: '', pregnancyDoneDate: ago(45) },
    // 除外: 種付済（通常、9日目）
    { sowNo: '9858', penNo: '29', area: 'ストール', latestMoveDate: ago(45), latestMatingDate: ago(9), latestFarrowingDate: ago(87), matingStatus: '通常', emptyDate: '', breedingDoneDate: '', reheatDoneDate: '', pregnancyDoneDate: '' },
    // 除外: 廃用
    { sowNo: '700', penNo: '50', area: 'ストール', latestMoveDate: ago(60), latestMatingDate: ago(80), latestFarrowingDate: '', matingStatus: '廃用', emptyDate: ago(40), breedingDoneDate: '', reheatDoneDate: '', pregnancyDoneDate: '' },
    // 除外: ペンも移動日もない空行（実データの No.4330 相当）
    { sowNo: '4330', penNo: '', area: '', latestMoveDate: '', latestMatingDate: '', latestFarrowingDate: '', matingStatus: '', emptyDate: '', breedingDoneDate: '', reheatDoneDate: '', pregnancyDoneDate: '' }
  ];

  const list = Array.from(g.buildAttentionListFromCurrent_(rows));
  assert.deepEqual(Array.from(list.map(x => x.sowNo)), ['9996', '4418', '998', '5283', '5106', '1577', '501', '602']);
  assert.deepEqual(Array.from(list.map(x => x.kind)), ['育成', '妊鑑未', '空胎', '再発未確認', '再発未確認', '妊鑑未', '流産', '離乳']);
  assert.deepEqual(Array.from(list.map(x => x.days)), [47, 39, 30, 23, 21, 21, 10, 5]);
  assert.deepEqual(Array.from(list.map(x => x.hiddenByDone)), [true, false, false, false, false, false, false, true]);

  // 朝リストでは 9996 と 602 は測定終了15日未満で隠れることも併せて確認
  const morning = Array.from(g.buildMorningListFromCurrent_(rows));
  assert.deepEqual(Array.from(morning.map(x => x.sowNo)).sort(), ['501', '998']);
});

test('HTML/SW/GAS整合性: 繁殖メニューの最上部に要注意母豚が置かれ、GASとPWAで同じ構造', () => {
  const pagesHtml = read('index.html');
  const gasHtml = readGas('index.html');
  for (const html of [pagesHtml, gasHtml]) {
    const idxAtt = html.indexOf('id="attention-section"');
    const idxMove = html.indexOf('id="move-section"');
    const idxPlan = html.indexOf('id="plan-section"');
    assert.ok(idxAtt > 0 && idxMove > 0 && idxPlan > 0);
    assert.ok(idxAtt < idxMove && idxMove < idxPlan, '要注意母豚は移動記録・今日の種付リストより上に配置');
    assert.match(html, /onclick="AttentionSows\.togglePanel\(\)"/);
  }
  const strip = s => s.replace(/^<(script|style)>\s*/, '').replace(/\s*<\/(script|style)>\s*$/, '').trim();
  assert.equal(strip(readGas('js_breeding.html')), read('js_breeding.js').trim());
  assert.equal(strip(readGas('js_pregcheck.html')), read('js_pregcheck.js').trim());
  assert.match(read('sw.js'), /CACHE_NAME = 'breeding-pwa-v169-attention-pregwait'/);
  assert.match(readGas('api_breeding.js'), /CACHE_KEY_INITIAL = 'init_v32_attention_pregwait'/);
  assert.match(readGas('webapp.js'), /c\.remove\('init_v32_attention_pregwait'\)/);
});

test('PWAフロント: 要注意母豚パネルの描画・開閉・楽観的更新（空胎追加/流産追加/測定終了保持/種付・廃用除去）', () => {
  const { c, el } = loadPages();
  c.AttentionSows.setList([
    { sowNo: '998', penNo: '31', kind: '空胎', days: 30, sinceDate: '2026-11-29', status: '空胎', hiddenByDone: false },
    { sowNo: '9996', penNo: '147', kind: '育成', days: 47, sinceDate: '2026-11-12', status: '', hiddenByDone: true }
  ]);
  c.Breeding.list = [
    { sowNo: '998', penNo: '31', reason: '空胎 30日目', group: 0, days: 30, status: '空胎', btHistory: [] }
  ];
  c.Breeding.render();

  assert.equal(el('attention-toggle-label').textContent, '＋ 要注意母豚（2頭）');
  assert.equal(el('attention-section').classList.contains('has-items'), true);
  assert.match(el('attention-summary-badges').innerHTML, /空胎 1/);
  assert.match(el('attention-summary-badges').innerHTML, /育成 1/);
  assert.equal(el('attention-body').style.display, 'none');

  // 展開
  c.AttentionSows.togglePanel();
  assert.equal(el('attention-toggle-label').textContent, '－ 要注意母豚（2頭）');
  assert.equal(el('attention-body').style.display, 'block');
  const bodyHtml = el('attention-body').innerHTML;
  assert.ok(bodyHtml.indexOf('No.9996') < bodyHtml.indexOf('No.998'), '経過日数の長い9996が先頭');
  assert.match(bodyHtml, /測定終了中/);
  assert.match(bodyHtml, /11\/12〜/);

  // 測定終了を押しても要注意母豚には残る（測定終了中タグが付く）
  c.Breeding.openStatusModal('998', '測定終了');
  c.Breeding.confirmStatus();
  assert.equal(c.Breeding.list.length, 0);
  assert.equal(c.AttentionSows.list.length, 2);
  assert.equal(c.AttentionSows.list.find(x => x.sowNo === '998').hiddenByDone, true);

  // 妊鑑で「空胎」を押すと即追加される
  c.PregCheck.list = [{ sowNo: '2246', penNo: '89', days: 27, mateDate: '2026-12-02' }];
  c.PregCheck.confirm('2246', '空胎');
  assert.equal(c.AttentionSows.list.length, 3);
  assert.equal(c.AttentionSows.list.find(x => x.sowNo === '2246').kind, '空胎');

  // 種付すると要注意母豚から外れる
  c.Breeding.openMatingModal('2246');
  c.Breeding.confirmStatus();
  assert.equal(c.AttentionSows.list.length, 2);
  assert.equal(c.AttentionSows.list.find(x => x.sowNo === '2246'), undefined);

  // 廃用すると要注意母豚から外れる
  c.SowLocation.list = [{ sowNo: '9996', penNo: '147', area: 'ストール', status: '', info: '移動47日目' }];
  c.SowLocation.actionSowNo = '9996';
  c.SowLocation.actionRetire();
  assert.equal(c.AttentionSows.list.length, 1);
  assert.equal(c.AttentionSows.list[0].sowNo, '998');

  // 行タップで操作シートが開く
  c.AttentionSows.openSow('998');
  assert.equal(c.modal, 'loc-action-sheet');
  assert.equal(el('loc-action-sow-label').textContent, 'No.998');

  // 再発情確認終了を押しても妊娠鑑定がプラスになるまでは「妊鑑未」として残る
  c.AttentionSows.upsertLocal({ sowNo: '5283', penNo: '61', kind: '再発未確認', days: 23, sinceDate: '2026-12-06', status: '通常', hiddenByDone: false });
  c.ReheatCheck.list = [{ sowNo: '5283', penNo: '61', days: 23, mateDate: '2026-12-06', btHistory: [] }];
  c.ReheatCheck.confirmDone('5283');
  assert.equal(c.AttentionSows.list.find(x => x.sowNo === '5283')?.kind, '妊鑑未');

  // 妊娠鑑定で「合格（妊娠鑑定済）」を押すと要注意母豚から外れる
  c.PregCheck.list = [{ sowNo: '5283', penNo: '61', days: 25, mateDate: '2026-12-04' }];
  c.PregCheck.confirm('5283', '妊娠鑑定済');
  assert.equal(c.AttentionSows.list.find(x => x.sowNo === '5283'), undefined);
});

test('PWAフロント: 古いスナップショット（attentionList未定義）でもBreeding/ReheatCheck/PregCheck(21日以上)からフォールバック表示', () => {
  const { c, el } = loadPages();
  c.Breeding.list = [
    { sowNo: '998', penNo: '31', reason: '空胎 30日目', group: 0, days: 30, status: '空胎', btHistory: [] },
    { sowNo: '9996', penNo: '147', reason: '育成/移動 47日目', group: 2, days: 47, status: '', btHistory: [] }
  ];
  c.ReheatCheck.list = [
    { sowNo: '5283', penNo: '61', days: 23, mateDate: '2026-12-06', status: '通常', btHistory: [] },
    { sowNo: '7220', penNo: '16', days: 19, mateDate: '2026-12-10', status: '通常', btHistory: [] }
  ];
  c.PregCheck.list = [
    { sowNo: '4418', penNo: '1018', days: 39, mateDate: '2026-11-20' }
  ];
  c.AttentionSows.setList(undefined);
  c.Breeding.render();
  assert.equal(el('attention-toggle-label').textContent, '＋ 要注意母豚（4頭）');
  c.AttentionSows.togglePanel();
  const html = el('attention-body').innerHTML;
  assert.ok(html.indexOf('No.9996') < html.indexOf('No.4418') && html.indexOf('No.4418') < html.indexOf('No.998') && html.indexOf('No.998') < html.indexOf('No.5283'));
  assert.ok(!html.includes('No.7220'));
});
