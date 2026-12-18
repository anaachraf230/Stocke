/* MY STOCK - التخزين الدائم + حفظ/مشاركة الملفات (Android عبر Capacitor، ومتصفح للتجربة) */
(function (root) {
  'use strict';

  function cap() { return root.Capacitor; }
  function isNative() {
    var c = cap();
    return !!(c && typeof c.isNativePlatform === 'function' && c.isNativePlatform());
  }
  function plugin(name) {
    var c = cap();
    return (c && c.Plugins && c.Plugins[name]) || null;
  }

  /* التخزين: SharedPreferences على أندرويد (يبقى بعد إغلاق التطبيق)، و localStorage احتياطاً */
  function get(key) {
    var P = isNative() && plugin('Preferences');
    if (P) return P.get({ key: key }).then(function (r) { return r && r.value != null ? r.value : null; });
    try { return Promise.resolve(root.localStorage.getItem(key)); } catch (e) { return Promise.reject(e); }
  }
  function set(key, value) {
    var P = isNative() && plugin('Preferences');
    if (P) return P.set({ key: key, value: value });
    try { root.localStorage.setItem(key, value); return Promise.resolve(); } catch (e) { return Promise.reject(e); }
  }

  function bytesToBase64(u8) {
    var s = '', CH = 0x8000;
    for (var i = 0; i < u8.length; i += CH) s += String.fromCharCode.apply(null, u8.subarray(i, i + CH));
    return btoa(s);
  }

  /* حفظ ملف ثم فتح قائمة المشاركة (حفظ في الملفات/Drive/واتساب...) */
  function shareFile(o) {
    var bytes = typeof o.bytes === 'string' ? new TextEncoder().encode(o.bytes) : o.bytes;
    var FS = isNative() && plugin('Filesystem'), SH = isNative() && plugin('Share');
    if (FS && SH) {
      return FS.writeFile({ path: o.filename, data: bytesToBase64(bytes), directory: 'CACHE', recursive: true })
        .then(function (res) {
          return SH.share({ title: o.title || o.filename, url: res.uri, dialogTitle: 'حفظ أو مشاركة الملف' });
        })
        .then(function () { return { shared: true }; })
        .catch(function (e) {
          var m = String(e && (e.message || e)).toLowerCase();
          if (m.indexOf('cancel') !== -1) return { canceled: true };
          throw e;
        });
    }
    // المتصفح: تنزيل مباشر
    var blob = new Blob([bytes], { type: o.mime || 'application/octet-stream' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = o.filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    return Promise.resolve({ downloaded: true });
  }

  /* زر الرجوع في أندرويد */
  function onBack(handler) {
    var A = isNative() && plugin('App');
    if (A && A.addListener) A.addListener('backButton', handler);
  }
  function minimize() {
    var A = isNative() && plugin('App');
    if (A) { if (A.minimizeApp) A.minimizeApp(); else if (A.exitApp) A.exitApp(); }
  }

  root.Store = { isNative: isNative, get: get, set: set, shareFile: shareFile, onBack: onBack, minimize: minimize };
})(window);
