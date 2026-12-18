/* MY STOCK - واجهة التطبيق */
(function () {
  'use strict';
  var C = window.Core, X = window.Exporter, ST = window.Store;
  var KEY = 'mystock_state_v1', KEY_PREV = 'mystock_prev_v1', KEY_META = 'mystock_meta_v1';

  var state = null, meta = {}, view = 'stock', busy = false, sheetOpen = false;
  var q = '', filter = 'all', logQ = '', logType = 'all', logLimit = 100;

  var $ = function (s, r) { return (r || document).querySelector(s); };
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function nf(n) { return Number(n).toLocaleString('en-US'); }

  var ICON = {
    plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
    minus: '<svg viewBox="0 0 24 24"><path d="M5 12h14"/></svg>',
    search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
    warn: '<svg viewBox="0 0 24 24"><path d="M12 3l10 18H2L12 3z"/><path d="M12 10v4M12 17.5v.01"/></svg>',
    box: '<svg viewBox="0 0 24 24"><path d="M21 8l-9-5-9 5v8l9 5 9-5V8z"/><path d="M3 8l9 5 9-5M12 13v8"/></svg>',
    sheet: '<svg viewBox="0 0 24 24"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M4 9h16M4 15h16M10 3v18"/></svg>',
    pdf: '<svg viewBox="0 0 24 24"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 14h6M9 17h4"/></svg>',
    save: '<svg viewBox="0 0 24 24"><path d="M12 3v12m0 0l-4-4m4 4l4-4M4 17v3h16v-3"/></svg>',
    restore: '<svg viewBox="0 0 24 24"><path d="M12 21V9m0 0l-4 4m4-4l4 4M4 7V4h16v3"/></svg>',
    clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>'
  };

  /* ---------- حفظ ---------- */
  var saveChain = Promise.resolve();
  function commit() {
    var json = JSON.stringify(C.makeBackup(state, new Date()));
    saveChain = saveChain.then(function () { return ST.set(KEY, json); })
      .catch(function () { toast('تعذّر حفظ البيانات على الجهاز!', 'bad'); });
    return saveChain;
  }
  function saveMeta() { return ST.set(KEY_META, JSON.stringify(meta)).catch(function () {}); }

  /* ---------- تنبيه عائم ---------- */
  var toastTimer;
  function toast(msg, kind) {
    var t = $('#toast');
    t.textContent = msg; t.className = 'show ' + (kind || '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.className = ''; }, 3200);
  }

  /* ---------- النوافذ ---------- */
  function openSheet(html, center) {
    var r = $('#sheet-root');
    r.innerHTML = '<div class="backdrop" data-act="close"></div><div class="sheet" role="dialog" aria-modal="true">' + (center ? '' : '<div class="handle"></div>') + html + '</div>';
    r.className = 'open' + (center ? ' mid' : '');
    sheetOpen = true;
    var f = r.querySelector('input'); if (f) setTimeout(function () { f.focus(); }, 120);
  }
  function closeSheet() { var r = $('#sheet-root'); r.className = ''; r.innerHTML = ''; sheetOpen = false; }

  function confirmDialog(o) {
    openSheet('<div class="dlg-ic ' + (o.danger ? 'bad' : 'warn') + '">' + ICON.warn + '</div>' +
      '<h2 class="center-t">' + esc(o.title) + '</h2><p class="sub center-t">' + o.html + '</p>' +
      '<div class="actions" style="margin-top:16px"><button class="btn ghost" data-act="close">إلغاء</button>' +
      '<button class="btn ' + (o.danger ? 'red' : 'navy') + '" id="dlg-ok">' + esc(o.ok) + '</button></div>', true);
    $('#dlg-ok').onclick = function () { closeSheet(); o.onOk(); };
  }

  function emptyAlert(item) {
    openSheet('<div class="dlg-ic bad">' + ICON.warn + '</div><h2 class="center-t">نفدت السلعة</h2>' +
      '<p class="sub center-t" style="font-size:18px;font-weight:700;color:var(--danger)"><bdi>' + esc(item.name) + '</bdi></p>' +
      '<p class="sub center-t">أصبحت الكمية المتوفرة 0. يلزم إعادة التزويد.</p>' +
      '<div class="actions" style="margin-top:16px"><button class="btn ghost" data-act="close">حسناً</button>' +
      '<button class="btn green" data-act="add" data-id="' + item.id + '">إضافة كمية</button></div>', true);
  }

  function qtySheet(id, kind) {
    var it = C.getItem(state, id); if (!it) return;
    var add = kind === 'add';
    openSheet('<h2>' + (add ? 'إضافة كمية' : 'إنقاص كمية') + '</h2>' +
      '<div class="sheet-item" dir="auto">' + esc(it.name) + '</div>' +
      '<div class="kv"><span>الكمية الحالية</span><b>' + nf(it.qty) + '</b></div>' +
      '<label class="field"><span>' + (add ? 'الكمية المراد إضافتها' : 'الكمية المراد إنقاصها') + '</span>' +
      '<input id="amt" class="num" type="text" inputmode="numeric" autocomplete="off" placeholder="0"></label>' +
      '<div class="quick">' + [1, 5, 10, 20].map(function (n) { return '<button dir="ltr" data-q="' + n + '">' + (add ? '+' : '\u2212') + n + '</button>'; }).join('') +
      (add ? '' : '<button data-q="all">الكل</button>') + '</div>' +
      '<div class="preview" id="pv"></div>' +
      '<div class="actions"><button class="btn ghost" data-act="close">إلغاء</button>' +
      '<button class="btn ' + (add ? 'green' : 'navy') + '" id="ok" disabled>تأكيد</button></div>');
    var inp = $('#amt'), ok = $('#ok'), pv = $('#pv');
    function upd() {
      var a = C.parseQty(inp.value);
      pv.className = 'preview'; pv.textContent = ''; ok.disabled = true;
      if (!a) return;
      if (!add && a > it.qty) { pv.className = 'preview bad'; pv.textContent = 'الكمية المتوفرة ' + nf(it.qty) + ' فقط'; return; }
      var after = add ? it.qty + a : it.qty - a;
      if (after > C.MAX_QTY) { pv.className = 'preview bad'; pv.textContent = 'تجاوز الحد الأقصى للكمية'; return; }
      pv.className = 'preview ' + (after === 0 ? 'bad' : 'ok');
      pv.textContent = 'الكمية بعد العملية: ' + nf(after) + (after === 0 ? ' — ستنفد السلعة' : '');
      ok.disabled = false;
    }
    function submit() {
      if (ok.disabled) return;
      var r = C.changeQty(state, id, kind, inp.value, new Date());
      if (!r.ok) { pv.className = 'preview bad'; pv.textContent = r.error; return; }
      commit(); closeSheet(); refresh();
      toast((add ? 'تمت إضافة ' : 'تم إنقاص ') + nf(C.parseQty(inp.value)) + ' — ' + it.name + ' = ' + nf(r.after), 'good');
      if (r.becameEmpty) setTimeout(function () { emptyAlert(it); }, 250);
    }
    inp.addEventListener('input', upd);
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') submit(); });
    $('.quick').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      var cur = C.parseQty(inp.value) || 0;
      inp.value = b.dataset.q === 'all' ? it.qty : cur + Number(b.dataset.q);
      upd();
    });
    ok.onclick = submit;
  }

  function formSheet(id) {
    var it = id ? C.getItem(state, id) : null;
    if (id && !it) return;
    openSheet('<h2>' + (it ? 'تعديل السلعة' : 'سلعة جديدة') + '</h2>' +
      '<label class="field"><span>اسم السلعة</span><input id="f-name" type="text" dir="auto" maxlength="60" autocomplete="off" value="' + (it ? esc(it.name) : '') + '"></label>' +
      '<label class="field"><span>' + (it ? 'الكمية الحالية (تعديل مباشر)' : 'الكمية الابتدائية (اختياري)') + '</span>' +
      '<input id="f-qty" class="num" type="text" inputmode="numeric" autocomplete="off" placeholder="0" value="' + (it ? it.qty : '') + '"></label>' +
      '<div class="err" id="f-err"></div>' +
      '<div class="actions"><button class="btn ghost" data-act="close">إلغاء</button><button class="btn green" id="f-ok">حفظ</button></div>');
    function submit() {
      var n = $('#f-name').value, qv = $('#f-qty').value;
      var r = it ? C.editItem(state, id, n, qv === '' ? '0' : qv, new Date()) : C.addItem(state, n, qv, new Date());
      if (!r.ok) { $('#f-err').textContent = r.error; return; }
      commit(); closeSheet(); refresh();
      toast(it ? 'تم حفظ التعديلات' : 'تمت إضافة «' + r.item.name + '»', 'good');
      if (r.becameEmpty) setTimeout(function () { emptyAlert(r.item); }, 250);
    }
    $('#f-ok').onclick = submit;
    sheetKeys(submit);
  }
  function sheetKeys(fn) {
    document.querySelectorAll('#sheet-root input').forEach(function (i) {
      i.addEventListener('keydown', function (e) { if (e.key === 'Enter') fn(); });
    });
  }

  function itemSheet(id) {
    var it = C.getItem(state, id); if (!it) return;
    var hist = state.log.filter(function (e) { return e.itemId === id; }).slice(0, 4).map(function (e) {
      return '<div><span>' + esc(C.TYPE_LABELS[e.type]) + (e.type === 'rename' ? '' : ' (' + signed(e.delta) + ')') + '</span><span>' + C.formatDateTime(e.ts) + '</span></div>';
    }).join('');
    openSheet('<h2>' + (it.qty === 0 ? 'سلعة نفدت' : 'السلعة') + '</h2><div class="sheet-item" dir="auto">' + esc(it.name) + '</div>' +
      '<div class="kv"><span>الكمية الحالية</span><b style="color:' + (it.qty === 0 ? 'var(--danger)' : 'var(--green)') + '">' + nf(it.qty) + '</b></div>' +
      '<div class="grid2"><button class="btn green" data-act="add" data-id="' + id + '">+ إضافة كمية</button>' +
      '<button class="btn navy" data-act="sub" data-id="' + id + '"' + (it.qty === 0 ? ' disabled' : '') + '>\u2212 إنقاص كمية</button>' +
      '<button class="btn line" data-act="edit" data-id="' + id + '">تعديل</button>' +
      '<button class="btn dangerline" data-act="del" data-id="' + id + '">حذف</button></div>' +
      (hist ? '<div class="hist"><h4>آخر العمليات</h4>' + hist + '</div>' : ''));
  }
  function signed(n) { return n > 0 ? '+' + n : n < 0 ? '\u2212' + Math.abs(n) : '0'; }

  /* ---------- شاشة المخزون ---------- */
  function stockShell() {
    return '<section class="stats" id="stats"></section><div id="alert"></div>' +
      '<div class="search">' + ICON.search + '<input id="q" type="search" dir="auto" placeholder="ابحث عن سلعة..." autocomplete="off" value="' + esc(q) + '"></div>' +
      '<div class="chips" id="chips"></div><div class="list" id="list"></div>' +
      '<button class="fab" data-act="new">' + ICON.plus + 'سلعة جديدة</button>';
  }
  function renderStock() {
    var s = C.stats(state);
    $('#stats').innerHTML =
      '<div class="stat navy"><small>عدد الأنواع</small><b>' + nf(s.count) + '</b></div>' +
      '<div class="stat green"><small>إجمالي الكمية</small><b>' + nf(s.total) + '</b></div>' +
      '<div class="stat red"><small>سلع نفدت</small><b>' + nf(s.empty) + '</b></div>';
    var empties = C.sortedItems(state).filter(function (i) { return i.qty === 0; });
    $('#alert').innerHTML = empties.length
      ? '<button class="alert" data-act="showempty">' + ICON.warn + '<span><b>تنبيه: نفدت ' + empties.length + (empties.length === 1 ? ' سلعة' : ' سلع') + '</b> — ' +
        empties.slice(0, 4).map(function (i) { return '<bdi>' + esc(i.name) + '</bdi>'; }).join('، ') + (empties.length > 4 ? '…' : '') + '</span></button>'
      : '';
    $('#chips').innerHTML =
      '<button class="chip' + (filter === 'all' ? ' on' : '') + '" data-filter="all">الكل (' + s.count + ')</button>' +
      '<button class="chip' + (filter === 'empty' ? ' on' : '') + '" data-filter="empty">نفدت (' + s.empty + ')</button>';
    var items = C.filterItems(state, q, filter === 'empty');
    $('#list').innerHTML = items.length ? items.map(function (it) {
      var out = it.qty === 0;
      return '<div class="item' + (out ? ' out' : '') + '" data-id="' + it.id + '">' +
        '<button class="item-main" data-act="open" data-id="' + it.id + '"><div class="item-name" dir="auto">' + esc(it.name) + '</div>' +
        '<div class="item-sub">' + (out ? 'نفدت' : 'متوفرة') + '</div></button>' +
        '<div class="qty">' + nf(it.qty) + '</div>' +
        '<button class="rbtn minus" aria-label="إنقاص" data-act="sub" data-id="' + it.id + '"' + (out ? ' disabled' : '') + '>' + ICON.minus + '</button>' +
        '<button class="rbtn plus" aria-label="إضافة" data-act="add" data-id="' + it.id + '">' + ICON.plus + '</button></div>';
    }).join('') : '<div class="empty">' + ICON.box + '<div>' +
      (state.items.length ? 'لا توجد نتائج مطابقة.' : 'لا توجد سلع بعد.<br>اضغط «سلعة جديدة» لإضافة أول سلعة.') + '</div></div>';
  }

  /* ---------- شاشة السجل ---------- */
  function logShell() {
    return '<div class="search">' + ICON.search + '<input id="lq" type="search" dir="auto" placeholder="ابحث في السجل باسم السلعة..." autocomplete="off" value="' + esc(logQ) + '"></div>' +
      '<div class="chips" id="lchips"></div><div id="loglist"></div>';
  }
  function renderLog() {
    var types = [['all', 'الكل'], ['add', 'إضافة'], ['sub', 'إنقاص'], ['other', 'تعديلات']];
    $('#lchips').innerHTML = types.map(function (t) { return '<button class="chip' + (logType === t[0] ? ' on' : '') + '" data-ltype="' + t[0] + '">' + t[1] + '</button>'; }).join('');
    var fq = C.fold(logQ);
    var rows = state.log.filter(function (e) {
      if (logType === 'add' && e.type !== 'add') return false;
      if (logType === 'sub' && e.type !== 'sub') return false;
      if (logType === 'other' && (e.type === 'add' || e.type === 'sub')) return false;
      return !fq || C.fold(e.name).indexOf(fq) !== -1;
    });
    if (!rows.length) { $('#loglist').innerHTML = '<div class="empty">' + ICON.clock + '<div>لا توجد عمليات مسجلة.</div></div>'; return; }
    var html = '', lastDay = '', shown = rows.slice(0, logLimit);
    shown.forEach(function (e) {
      var day = C.formatDate(e.ts);
      if (day !== lastDay) { html += '<div class="day">' + day + '</div>'; lastDay = day; }
      var cls = e.delta > 0 ? 'p' : e.delta < 0 ? 'n' : 'z';
      html += '<div class="log"><div class="log-time">' + C.formatTime(e.ts) + '</div><div class="log-main"><div class="log-name" dir="auto">' + esc(e.name) + '</div>' +
        '<div class="log-meta"><span class="tag ' + e.type + '">' + esc(C.TYPE_LABELS[e.type]) + '</span>' +
        (e.type === 'rename' ? esc(e.note) : 'الرصيد: ' + nf(e.before) + ' ← ' + nf(e.after)) + '</div></div>' +
        (e.type === 'rename' ? '' : '<div class="delta ' + cls + '">' + signed(e.delta) + '</div>') + '</div>';
    });
    if (rows.length > shown.length) html += '<button class="more-btn" data-act="morelog">عرض المزيد (' + nf(rows.length - shown.length) + ' متبقية)</button>';
    $('#loglist').innerHTML = html;
  }

  /* ---------- شاشة التقارير والنسخ ---------- */
  function moreView() {
    var last = meta.lastBackupAt ? 'آخر نسخة احتياطية: ' + C.formatDateTime(meta.lastBackupAt) : 'لم تُنشأ أي نسخة احتياطية بعد';
    function row(cls, ic, act, title, sub) {
      return '<button class="rowbtn" data-act="' + act + '"><span class="ic ' + cls + '">' + ICON[ic] + '</span><span>' + title + '<small>' + sub + '</small></span></button>';
    }
    return '<div class="card"><h3>تصدير التقارير</h3><p>أنشئ ملفاً ثم احفظه أو شاركه من القائمة التي تظهر.</p>' +
      row('x', 'sheet', 'xlsx', 'تقرير Excel', 'المخزون الحالي + سجل العمليات الكامل') +
      row('p', 'pdf', 'pdf-stock', 'تقرير المخزون PDF', 'قائمة السلع والكميات والإجماليات') +
      row('p', 'pdf', 'pdf-log', 'تقرير العمليات PDF', 'أحدث ' + X.LOG_PDF_LIMIT + ' عملية بالتاريخ والوقت') + '</div>' +
      '<div class="card"><h3>النسخ الاحتياطي</h3><p>' + last + '.<br>احتفظ بنسخة خارج الهاتف (Drive أو واتساب) لتحمي بياناتك عند فقدان الجهاز أو حذف التطبيق.</p>' +
      row('b', 'save', 'backup', 'أخذ نسخة احتياطية', 'ملف بصيغة JSON يحوي كل السلع والسجل') +
      row('r', 'restore', 'restore', 'استرجاع نسخة احتياطية', 'اختر ملف نسخة سابقة (يستبدل البيانات الحالية)') + '</div>' +
      '<div class="note">MY STOCK — الإصدار 1.0.0<br>تُحفظ البيانات على هذا الجهاز وتبقى بعد إغلاق التطبيق.</div>';
  }

  /* ---------- العرض العام ---------- */
  function render() {
    var v = $('#view');
    v.innerHTML = view === 'stock' ? stockShell() : view === 'log' ? logShell() : moreView();
    document.querySelectorAll('#tabbar button').forEach(function (b) { b.classList.toggle('on', b.dataset.tab === view); });
    v.scrollTop = 0;
    refresh();
  }
  function refresh() {
    if (view === 'stock') renderStock(); else if (view === 'log') renderLog();
    else if (view === 'more') $('#view').innerHTML = moreView();
  }
  function go(tab) { if (sheetOpen) closeSheet(); view = tab; render(); }

  /* ---------- العمليات الطويلة (تصدير / نسخ) ---------- */
  function run(label, fn) {
    if (busy) return;
    busy = true; toast(label + '…');
    Promise.resolve().then(function () { return new Promise(function (r) { setTimeout(r, 60); }); })
      .then(fn)
      .then(function (r) {
        if (r && r.canceled) toast('تم الإلغاء');
        else toast(r && r.downloaded ? 'تم تنزيل الملف' : 'تم تجهيز الملف', 'good');
      })
      .catch(function (e) { toast('تعذّر إكمال العملية: ' + (e && e.message ? e.message : e), 'bad'); })
      .then(function () { busy = false; });
  }
  var MIME = {
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    pdf: 'application/pdf', json: 'application/json'
  };
  function exportFile(ext, base, title, makeBytes) {
    var now = new Date();
    return ST.shareFile({ filename: base + '_' + C.fileStamp(now) + '.' + ext, mime: MIME[ext], title: title, bytes: makeBytes(now) });
  }

  function doBackup() {
    return exportFile('json', 'MY_STOCK_backup', 'نسخة احتياطية MY STOCK', function (now) {
      return JSON.stringify(C.makeBackup(state, now), null, 1);
    }).then(function (r) {
      if (!r.canceled) { meta.lastBackupAt = new Date().toISOString(); saveMeta(); if (view === 'more') refresh(); }
      return r;
    });
  }

  function onFilePicked(file) {
    if (!file) return;
    var rd = new FileReader();
    rd.onerror = function () { toast('تعذّرت قراءة الملف', 'bad'); };
    rd.onload = function () {
      var obj;
      try { obj = JSON.parse(String(rd.result).replace(/^\uFEFF/, '')); } catch (e) { toast('الملف ليس بصيغة JSON صالحة', 'bad'); return; }
      var v = C.validateBackup(obj);
      if (!v.ok) { toast(v.error, 'bad'); return; }
      var ns = C.stats(v.state), cs = C.stats(state);
      confirmDialog({
        title: 'استرجاع النسخة الاحتياطية؟', danger: true, ok: 'استرجاع',
        html: 'ستُستبدل البيانات الحالية (' + cs.count + ' سلعة، ' + nf(state.log.length) + ' عملية) ' +
          'بمحتوى النسخة (' + ns.count + ' سلعة، إجمالي ' + nf(ns.total) + '، ' + nf(v.state.log.length) + ' عملية).' +
          '<br>نحتفظ بنسخة أمان من بياناتك الحالية داخل التطبيق.',
        onOk: function () {
          var prev = JSON.stringify(C.makeBackup(state, new Date()));
          ST.set(KEY_PREV, prev).catch(function () {}).then(function () {
            state = v.state; return commit();
          }).then(function () { go('stock'); toast('تم استرجاع النسخة الاحتياطية بنجاح', 'good'); });
        }
      });
    };
    rd.readAsText(file);
  }

  /* ---------- الأحداث ---------- */
  function onClick(e) {
    var tab = e.target.closest('[data-tab]'); if (tab) return go(tab.dataset.tab);
    var f = e.target.closest('[data-filter]'); if (f) { filter = f.dataset.filter; return renderStock(); }
    var lt = e.target.closest('[data-ltype]'); if (lt) { logType = lt.dataset.ltype; logLimit = 100; return renderLog(); }
    var el = e.target.closest('[data-act]'); if (!el || el.disabled) return;
    var act = el.dataset.act, id = el.dataset.id;
    switch (act) {
      case 'close': closeSheet(); break;
      case 'new': formSheet(null); break;
      case 'open': itemSheet(id); break;
      case 'add': case 'sub': qtySheet(id, act); break;
      case 'edit': formSheet(id); break;
      case 'del':
        var it = C.getItem(state, id); if (!it) break;
        confirmDialog({
          title: 'حذف السلعة؟', danger: true, ok: 'حذف',
          html: 'سيتم حذف <b><bdi>' + esc(it.name) + '</bdi></b> (الكمية ' + nf(it.qty) + ') من المخزون. تبقى عملياتها السابقة في السجل.',
          onOk: function () { C.deleteItem(state, id, new Date()); commit(); refresh(); toast('تم حذف السلعة'); }
        });
        break;
      case 'showempty': filter = 'empty'; renderStock(); break;
      case 'morelog': logLimit += 100; renderLog(); break;
      case 'xlsx': run('جارٍ تجهيز ملف Excel', function () {
        return exportFile('xlsx', 'MY_STOCK_report', 'تقرير MY STOCK', function (now) { return X.buildXlsx(X.workbookForState(state, now)); }); }); break;
      case 'pdf-stock': run('جارٍ تجهيز تقرير المخزون', function () {
        return exportFile('pdf', 'MY_STOCK_stock', 'تقرير المخزون', function (now) { return X.stockPdf(state, now); }); }); break;
      case 'pdf-log': run('جارٍ تجهيز تقرير العمليات', function () {
        return exportFile('pdf', 'MY_STOCK_log', 'سجل العمليات', function (now) { return X.logPdf(state, now); }); }); break;
      case 'backup': run('جارٍ إنشاء النسخة الاحتياطية', doBackup); break;
      case 'restore': $('#file').click(); break;
    }
  }
  document.addEventListener('click', onClick);
  document.addEventListener('input', function (e) {
    if (e.target.id === 'q') { q = e.target.value; renderStock(); }
    else if (e.target.id === 'lq') { logQ = e.target.value; logLimit = 100; renderLog(); }
  });
  $('#file').addEventListener('change', function (e) { var f = e.target.files && e.target.files[0]; e.target.value = ''; onFilePicked(f); });

  ST.onBack(function () {
    if (sheetOpen) closeSheet();
    else if (view !== 'stock') go('stock');
    else ST.minimize();
  });

  /* ---------- البدء ---------- */
  function init() {
    Promise.all([ST.get(KEY), ST.get(KEY_META)]).then(function (res) {
      var raw = res[0], warn = null;
      try { meta = res[1] ? JSON.parse(res[1]) : {}; } catch (e) { meta = {}; }
      if (raw) {
        var ok = false;
        try { var v = C.validateBackup(JSON.parse(raw)); if (v.ok) { state = v.state; ok = true; } } catch (e) {}
        if (!ok) { warn = 'تعذّرت قراءة البيانات المحفوظة. حُفظت نسخة منها باسم مختلف وبدأ التطبيق ببيانات أولية.'; ST.set('mystock_corrupt_' + Date.now(), raw).catch(function () {}); }
      }
      if (!state) { state = C.createInitialState(new Date()); commit(); }
      render();
      if (warn) toast(warn, 'bad');
    }).catch(function (e) {
      state = C.createInitialState(new Date());
      render();
      toast('تعذّر الوصول إلى التخزين: ' + (e && e.message ? e.message : e), 'bad');
    });
  }
  window.__MYSTOCK_DEBUG = function () { return state; };
  init();
})();
