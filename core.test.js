const test = require('node:test');
const assert = require('node:assert');
const C = require('../www/js/core.js');
const X = require('../www/js/export.js');
const now = () => new Date();

test('المخزون الأولي مطابق تماماً لما حدده المستخدم', () => {
  const s = C.createInitialState(now());
  const expected = { 'Marlboro blanc': 0, 'Marlboro red': 10, 'Philipp blanc': 3, 'LD': 4, 'Nesim': 10, 'Gauloises': 29,
    'Winston red': 6, 'HP': 0, 'Winston Lite': 1, 'Retman switch': 7, 'Rym': 11, 'Lucky': 6, 'Lucky June': 1, 'BR': 6, 'LM': 8, 'Nafha': 38 };
  assert.strictEqual(s.items.length, 16);
  s.items.forEach(i => assert.strictEqual(i.qty, expected[i.name], i.name));
  assert.deepStrictEqual(C.stats(s), { count: 16, total: 140, empty: 2 });
  assert.strictEqual(s.log.length, 16);
});

test('إضافة وإنقاص مع السجل ومنع السالب', () => {
  const s = C.createInitialState(now());
  const lucky = s.items.find(i => i.name === 'Lucky June');
  let r = C.changeQty(s, lucky.id, 'sub', '1', now());
  assert.ok(r.ok && r.becameEmpty && lucky.qty === 0);
  r = C.changeQty(s, lucky.id, 'sub', '1', now());
  assert.ok(!r.ok);
  r = C.changeQty(s, lucky.id, 'add', '٥', now());          // أرقام عربية
  assert.ok(r.ok && lucky.qty === 5);
  assert.ok(!C.changeQty(s, lucky.id, 'add', '0', now()).ok);
  assert.ok(!C.changeQty(s, lucky.id, 'add', '1.5', now()).ok);
  assert.ok(!C.changeQty(s, lucky.id, 'add', '-3', now()).ok);
  assert.strictEqual(s.log[0].type, 'add');
  assert.strictEqual(s.log[0].before, 0); assert.strictEqual(s.log[0].after, 5);
});

test('إضافة وتعديل وحذف السلع', () => {
  const s = C.createInitialState(now());
  assert.ok(!C.addItem(s, ' nafha ', '', now()).ok);        // مكرر بغض النظر عن الحالة
  assert.ok(!C.addItem(s, '   ', '', now()).ok);
  const r = C.addItem(s, 'سجائر  جديدة', '٧', now());
  assert.ok(r.ok && r.item.qty === 7 && r.item.name === 'سجائر جديدة');
  assert.ok(C.editItem(s, r.item.id, 'سجائر محدثة', '3', now()).ok);
  assert.strictEqual(r.item.qty, 3);
  assert.ok(!C.editItem(s, r.item.id, 'LD', '3', now()).ok);
  assert.ok(C.deleteItem(s, r.item.id, now()).ok);
  assert.strictEqual(s.items.length, 16);
  assert.strictEqual(s.log[0].type, 'delete');
});

test('البحث يتجاهل الحالة والتشكيل', () => {
  const s = C.createInitialState(now());
  assert.deepStrictEqual(C.filterItems(s, 'LUCKY', false).map(i => i.name), ['Lucky', 'Lucky June']);
  assert.strictEqual(C.filterItems(s, '', true).length, 2);
  C.addItem(s, 'أحمد', '1', now());
  assert.strictEqual(C.filterItems(s, 'احمد', false).length, 1);
});

test('نسخة احتياطية: تصدير ثم استرجاع ثم رفض الملفات التالفة', () => {
  const s = C.createInitialState(now());
  const json = JSON.parse(JSON.stringify(C.makeBackup(s, now())));
  const v = C.validateBackup(json);
  assert.ok(v.ok); assert.deepStrictEqual(C.stats(v.state), C.stats(s));
  assert.ok(!C.validateBackup({ app: 'X' }).ok);
  assert.ok(!C.validateBackup(null).ok);
  json.items[0].qty = -5; assert.ok(!C.validateBackup(json).ok);
  json.items[0].qty = 1; json.items[1].name = json.items[0].name; assert.ok(!C.validateBackup(json).ok);
});

test('xlsx: بنية ZIP صحيحة و CRC', () => {
  assert.strictEqual(X.crc32(new TextEncoder().encode('123456789')), 0xCBF43926);
  const bytes = X.buildXlsx(X.workbookForState(C.createInitialState(now()), now()));
  require('fs').writeFileSync('/tmp/test_out.xlsx', bytes);
  assert.strictEqual(bytes[0], 0x50);
});
