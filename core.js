/* MY STOCK - منطق البيانات (بدون أي اعتماد على الواجهة، قابل للاختبار) */
(function (root) {
  'use strict';

  var APP = 'MY_STOCK';
  var VERSION = 1;
  var MAX_QTY = 1000000;
  var MAX_NAME = 60;

  // المخزون الأولي كما حدده المستخدم - لا يُعدَّل.
  var INITIAL_ITEMS = [
    ['Marlboro blanc', 0], ['Marlboro red', 10], ['Philipp blanc', 3], ['LD', 4],
    ['Nesim', 10], ['Gauloises', 29], ['Winston red', 6], ['HP', 0],
    ['Winston Lite', 1], ['Retman switch', 7], ['Rym', 11], ['Lucky', 6],
    ['Lucky June', 1], ['BR', 6], ['LM', 8], ['Nafha', 38]
  ];

  var TYPE_LABELS = {
    create: 'إضافة سلعة', add: 'إضافة كمية', sub: 'إنقاص كمية',
    adjust: 'تعديل الكمية', rename: 'تعديل الاسم', 'delete': 'حذف سلعة'
  };

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
  }

  function fail(msg) { return { ok: false, error: msg }; }

  /* تحويل الأرقام العربية/الفارسية إلى لاتينية وحذف الفواصل والمسافات */
  function normalizeDigits(s) {
    return String(s == null ? '' : s)
      .replace(/[\u0660-\u0669]/g, function (d) { return d.charCodeAt(0) - 0x0660; })
      .replace(/[\u06F0-\u06F9]/g, function (d) { return d.charCodeAt(0) - 0x06F0; })
      .replace(/[\u066C,\s]/g, '');
  }

  /* عدد صحيح من 0 إلى MAX_QTY، أو null إذا كان غير صالح */
  function parseQty(raw) {
    var s = normalizeDigits(raw);
    if (!/^\d+$/.test(s)) return null;
    var n = parseInt(s, 10);
    return n <= MAX_QTY ? n : null;
  }

  function cleanName(s) {
    return String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  }

  /* توحيد النص للبحث: حروف صغيرة + إزالة التشكيل والتطويل + توحيد الألف */
  function fold(s) {
    return String(s == null ? '' : s).toLowerCase()
      .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
      .replace(/[\u0622\u0623\u0625]/g, '\u0627')
      .replace(/\u0649/g, '\u064A')
      .replace(/\s+/g, ' ').trim();
  }

  function getItem(state, id) {
    for (var i = 0; i < state.items.length; i++) if (state.items[i].id === id) return state.items[i];
    return null;
  }

  function findByName(state, name, exceptId) {
    var k = fold(name);
    for (var i = 0; i < state.items.length; i++) {
      var it = state.items[i];
      if (it.id !== exceptId && fold(it.name) === k) return it;
    }
    return null;
  }

  function pushLog(state, item, type, delta, before, after, now, note) {
    state.log.unshift({
      id: uid(), ts: now.toISOString(), itemId: item.id, name: item.name,
      type: type, delta: delta, before: before, after: after, note: note || ''
    });
  }

  function createInitialState(now) {
    var ts = now.toISOString();
    var state = { app: APP, version: VERSION, createdAt: ts, items: [], log: [] };
    INITIAL_ITEMS.forEach(function (p) {
      var it = { id: uid(), name: p[0], qty: p[1], createdAt: ts, updatedAt: ts };
      state.items.push(it);
      pushLog(state, it, 'create', p[1], 0, p[1], now, 'رصيد افتتاحي');
    });
    return state;
  }

  function addItem(state, rawName, rawQty, now) {
    var name = cleanName(rawName);
    if (!name) return fail('اكتب اسم السلعة.');
    if (name.length > MAX_NAME) return fail('اسم السلعة طويل جداً (الحد ' + MAX_NAME + ' حرفاً).');
    var qty = (rawQty == null || String(rawQty).trim() === '') ? 0 : parseQty(rawQty);
    if (qty === null) return fail('أدخل كمية صحيحة (عدد صحيح من 0 إلى 1,000,000).');
    if (findByName(state, name)) return fail('هذه السلعة موجودة مسبقاً.');
    var ts = now.toISOString();
    var it = { id: uid(), name: name, qty: qty, createdAt: ts, updatedAt: ts };
    state.items.push(it);
    pushLog(state, it, 'create', qty, 0, qty, now, qty ? 'رصيد افتتاحي' : '');
    return { ok: true, item: it };
  }

  function changeQty(state, id, kind, rawAmount, now) {
    var it = getItem(state, id);
    if (!it) return fail('لم يتم العثور على السلعة.');
    var amount = parseQty(rawAmount);
    if (amount === null || amount <= 0) return fail('أدخل عدداً صحيحاً أكبر من صفر.');
    var before = it.qty, after;
    if (kind === 'sub') {
      if (amount > before) return fail('الكمية المتوفرة ' + before + ' فقط.');
      after = before - amount;
    } else {
      after = before + amount;
      if (after > MAX_QTY) return fail('الحد الأقصى للكمية ' + MAX_QTY.toLocaleString('en-US') + '.');
    }
    it.qty = after;
    it.updatedAt = now.toISOString();
    pushLog(state, it, kind === 'sub' ? 'sub' : 'add', after - before, before, after, now);
    return { ok: true, item: it, before: before, after: after, becameEmpty: after === 0 && before > 0 };
  }

  function editItem(state, id, rawName, rawQty, now) {
    var it = getItem(state, id);
    if (!it) return fail('لم يتم العثور على السلعة.');
    var name = cleanName(rawName);
    if (!name) return fail('اكتب اسم السلعة.');
    if (name.length > MAX_NAME) return fail('اسم السلعة طويل جداً (الحد ' + MAX_NAME + ' حرفاً).');
    var qty = parseQty(rawQty);
    if (qty === null) return fail('أدخل كمية صحيحة (عدد صحيح من 0 إلى 1,000,000).');
    if (findByName(state, name, id)) return fail('يوجد سلعة أخرى بهذا الاسم.');
    var ts = now.toISOString(), oldName = it.name, before = it.qty;
    var renamed = name !== oldName;
    if (renamed) {
      it.name = name;
      pushLog(state, it, 'rename', 0, before, before, now, oldName + ' \u2190 ' + name);
    }
    if (qty !== before) {
      it.qty = qty;
      pushLog(state, it, 'adjust', qty - before, before, qty, now);
    }
    if (renamed || qty !== before) it.updatedAt = ts;
    return { ok: true, item: it, becameEmpty: qty === 0 && before > 0 };
  }

  function deleteItem(state, id, now) {
    var it = getItem(state, id);
    if (!it) return fail('لم يتم العثور على السلعة.');
    pushLog(state, it, 'delete', -it.qty, it.qty, 0, now);
    state.items = state.items.filter(function (x) { return x.id !== id; });
    return { ok: true, item: it };
  }

  function sortedItems(state) {
    return state.items.slice().sort(function (a, b) {
      return a.name.localeCompare(b.name, 'en', { sensitivity: 'base' });
    });
  }

  function filterItems(state, query, onlyEmpty) {
    var q = fold(query);
    return sortedItems(state).filter(function (it) {
      if (onlyEmpty && it.qty !== 0) return false;
      return !q || fold(it.name).indexOf(q) !== -1;
    });
  }

  function stats(state) {
    var total = 0, empty = 0;
    state.items.forEach(function (it) { total += it.qty; if (it.qty === 0) empty++; });
    return { count: state.items.length, total: total, empty: empty };
  }

  /* ---------- النسخ الاحتياطي ---------- */
  function makeBackup(state, now) {
    return {
      app: APP, version: VERSION, exportedAt: now.toISOString(),
      createdAt: state.createdAt, items: state.items, log: state.log
    };
  }

  function isInt(n) { return typeof n === 'number' && isFinite(n) && Math.floor(n) === n; }
  function validIso(s) { return typeof s === 'string' && !isNaN(new Date(s).getTime()); }

  /* يتحقق من ملف نسخة احتياطية ويعيد حالة نظيفة، دون تعديل البيانات الحالية */
  function validateBackup(obj) {
    if (!obj || typeof obj !== 'object' || obj.app !== APP) return fail('هذا الملف ليس نسخة احتياطية لتطبيق MY STOCK.');
    if (!isInt(obj.version) || obj.version > VERSION) return fail('إصدار النسخة غير مدعوم.');
    if (!Array.isArray(obj.items)) return fail('ملف النسخة تالف: قائمة السلع مفقودة.');
    var now = new Date().toISOString();
    var state = { app: APP, version: VERSION, createdAt: validIso(obj.createdAt) ? obj.createdAt : now, items: [], log: [] };
    var ids = {}, names = {};
    for (var i = 0; i < obj.items.length; i++) {
      var r = obj.items[i], name = r && cleanName(r.name);
      if (!name || !isInt(r.qty) || r.qty < 0 || r.qty > MAX_QTY) return fail('ملف النسخة تالف: بيانات سلعة غير صالحة (رقم ' + (i + 1) + ').');
      var key = fold(name);
      if (names[key]) return fail('ملف النسخة تالف: اسم مكرر «' + name + '».');
      names[key] = true;
      var id = (typeof r.id === 'string' && r.id && !ids[r.id]) ? r.id : uid();
      ids[id] = true;
      state.items.push({
        id: id, name: name, qty: r.qty,
        createdAt: validIso(r.createdAt) ? r.createdAt : now,
        updatedAt: validIso(r.updatedAt) ? r.updatedAt : now
      });
    }
    var skipped = 0;
    (Array.isArray(obj.log) ? obj.log : []).forEach(function (e) {
      if (e && validIso(e.ts) && typeof e.name === 'string' && TYPE_LABELS[e.type] &&
          isInt(e.delta) && isInt(e.before) && isInt(e.after)) {
        state.log.push({
          id: typeof e.id === 'string' ? e.id : uid(), ts: e.ts,
          itemId: typeof e.itemId === 'string' ? e.itemId : '', name: e.name, type: e.type,
          delta: e.delta, before: e.before, after: e.after,
          note: typeof e.note === 'string' ? e.note : ''
        });
      } else skipped++;
    });
    state.log.sort(function (a, b) { return a.ts < b.ts ? 1 : a.ts > b.ts ? -1 : 0; });
    return { ok: true, state: state, skippedLog: skipped };
  }

  /* ---------- التواريخ ---------- */
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function formatDate(iso) {
    var d = new Date(iso); if (isNaN(d.getTime())) return '';
    return d.getFullYear() + '/' + p2(d.getMonth() + 1) + '/' + p2(d.getDate());
  }
  function formatTime(iso) {
    var d = new Date(iso); if (isNaN(d.getTime())) return '';
    return p2(d.getHours()) + ':' + p2(d.getMinutes());
  }
  function formatDateTime(iso) { return formatDate(iso) + ' ' + formatTime(iso); }
  function fileStamp(now) {
    return now.getFullYear() + p2(now.getMonth() + 1) + p2(now.getDate()) + '_' + p2(now.getHours()) + p2(now.getMinutes());
  }

  var api = {
    APP: APP, VERSION: VERSION, MAX_QTY: MAX_QTY, INITIAL_ITEMS: INITIAL_ITEMS, TYPE_LABELS: TYPE_LABELS,
    normalizeDigits: normalizeDigits, parseQty: parseQty, cleanName: cleanName, fold: fold,
    getItem: getItem, findByName: findByName, createInitialState: createInitialState,
    addItem: addItem, changeQty: changeQty, editItem: editItem, deleteItem: deleteItem,
    sortedItems: sortedItems, filterItems: filterItems, stats: stats,
    makeBackup: makeBackup, validateBackup: validateBackup,
    formatDate: formatDate, formatTime: formatTime, formatDateTime: formatDateTime, fileStamp: fileStamp
  };
  root.Core = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
