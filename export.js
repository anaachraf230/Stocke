/* MY STOCK - التصدير: Excel (xlsx) و PDF - بدون مكتبات خارجية */
(function (root) {
  'use strict';
  var C = root.Core || (typeof require !== 'undefined' ? require('./core.js') : null);
  var enc = new TextEncoder();

  /* ================= ZIP (بدون ضغط) ================= */
  var CRC_T = (function () {
    var t = new Uint32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[n] = c >>> 0;
    }
    return t;
  })();
  function crc32(u8) {
    var c = 0xFFFFFFFF;
    for (var i = 0; i < u8.length; i++) c = CRC_T[(c ^ u8[i]) & 255] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  function concat(chunks) {
    var len = 0; chunks.forEach(function (c) { len += c.length; });
    var out = new Uint8Array(len), o = 0;
    chunks.forEach(function (c) { out.set(c, o); o += c.length; });
    return out;
  }
  function zipStore(files, date) {
    var d = date || new Date();
    var dt = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    var dd = ((Math.max(d.getFullYear(), 1980) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    var parts = [], central = [], offset = 0;
    files.forEach(function (f) {
      var name = enc.encode(f.name), data = f.data, crc = crc32(data);
      var lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true);
      lh.setUint16(8, 0, true); lh.setUint16(10, dt, true); lh.setUint16(12, dd, true);
      lh.setUint32(14, crc, true); lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true);
      lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
      parts.push(new Uint8Array(lh.buffer), name, data);
      var ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true);
      ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true); ch.setUint16(12, dt, true); ch.setUint16(14, dd, true);
      ch.setUint32(16, crc, true); ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true);
      ch.setUint16(28, name.length, true); ch.setUint32(42, offset, true);
      central.push(new Uint8Array(ch.buffer), name);
      offset += 30 + name.length + data.length;
    });
    var cd = concat(central);
    var end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
    end.setUint32(12, cd.length, true); end.setUint32(16, offset, true);
    return concat(parts.concat([cd, new Uint8Array(end.buffer)]));
  }

  /* ================= XLSX ================= */
  var S = { HEADER: 1, TEXT: 2, NUM: 3, BAD: 4, GOOD: 5, TITLE: 6, TLABEL: 7, TNUM: 8, CENTER: 9 };

  function xesc(s) {
    return String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function colName(i) {
    var s = ''; i++;
    while (i > 0) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); }
    return s;
  }
  function cellXml(ref, c) {
    if (c.v === null || c.v === undefined || c.v === '') return '<c r="' + ref + '" s="' + c.s + '"/>';
    if (typeof c.v === 'number') return '<c r="' + ref + '" s="' + c.s + '"><v>' + c.v + '</v></c>';
    return '<c r="' + ref + '" s="' + c.s + '" t="inlineStr"><is><t xml:space="preserve">' + xesc(c.v) + '</t></is></c>';
  }
  function sheetXml(sh) {
    var rows = sh.rows, ncols = sh.widths.length;
    var x = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<dimension ref="A1:' + colName(Math.max(ncols - 1, 0)) + Math.max(rows.length, 1) + '"/>' +
      '<sheetViews><sheetView rightToLeft="1" workbookViewId="0"' + (sh.first ? ' tabSelected="1"' : '') + '>';
    if (sh.freezeRows) {
      x += '<pane ySplit="' + sh.freezeRows + '" topLeftCell="A' + (sh.freezeRows + 1) + '" activePane="bottomLeft" state="frozen"/>' +
        '<selection pane="bottomLeft"/>';
    }
    x += '</sheetView></sheetViews><sheetFormatPr defaultRowHeight="20" customHeight="1"/><cols>';
    sh.widths.forEach(function (w, i) { x += '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>'; });
    x += '</cols><sheetData>';
    rows.forEach(function (row, r) {
      x += '<row r="' + (r + 1) + '"' + (row.h ? ' ht="' + row.h + '" customHeight="1"' : '') + '>';
      row.cells.forEach(function (c, i) { x += cellXml(colName(i) + (r + 1), c); });
      x += '</row>';
    });
    x += '</sheetData>';
    if (sh.merges && sh.merges.length) {
      x += '<mergeCells count="' + sh.merges.length + '">' +
        sh.merges.map(function (m) { return '<mergeCell ref="' + m + '"/>'; }).join('') + '</mergeCells>';
    }
    x += '<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/>' +
      '<pageSetup orientation="portrait" paperSize="9" fitToHeight="0"/></worksheet>';
    return x;
  }
  var NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  function stylesXml() {
    var al = function (h, extra) { return '<alignment horizontal="' + h + '" vertical="center"' + (extra || '') + '/>'; };
    var xf = function (font, fill, border, align) {
      return '<xf numFmtId="0" fontId="' + font + '" fillId="' + fill + '" borderId="' + border +
        '" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">' + align + '</xf>';
    };
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="' + NS + '">' +
      '<fonts count="6">' +
      '<font><sz val="11"/><name val="Arial"/></font>' +
      '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Arial"/></font>' +
      '<font><b/><sz val="15"/><color rgb="FF0F2747"/><name val="Arial"/></font>' +
      '<font><b/><sz val="11"/><color rgb="FFD64545"/><name val="Arial"/></font>' +
      '<font><b/><sz val="11"/><color rgb="FF0F2747"/><name val="Arial"/></font>' +
      '<font><b/><sz val="11"/><color rgb="FF1E9E5A"/><name val="Arial"/></font></fonts>' +
      '<fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FF0F2747"/><bgColor indexed="64"/></patternFill></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FFE6F5ED"/><bgColor indexed="64"/></patternFill></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FFFDECEC"/><bgColor indexed="64"/></patternFill></fill></fills>' +
      '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>' +
      '<border><left style="thin"><color rgb="FFD0D7E2"/></left><right style="thin"><color rgb="FFD0D7E2"/></right>' +
      '<top style="thin"><color rgb="FFD0D7E2"/></top><bottom style="thin"><color rgb="FFD0D7E2"/></bottom><diagonal/></border></borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="10">' +
      xf(0, 0, 0, '') +
      xf(1, 2, 1, al('center', ' wrapText="1"')) +                // 1 HEADER
      xf(0, 0, 1, al('right', ' readingOrder="2" wrapText="1"')) + // 2 TEXT
      xf(0, 0, 1, al('center')) +                                  // 3 NUM
      xf(3, 4, 1, al('center')) +                                  // 4 BAD
      xf(5, 0, 1, al('center')) +                                  // 5 GOOD
      xf(2, 0, 0, al('right', ' readingOrder="2"')) +              // 6 TITLE
      xf(4, 3, 1, al('right', ' readingOrder="2"')) +              // 7 TLABEL
      xf(4, 3, 1, al('center')) +                                  // 8 TNUM
      xf(0, 0, 1, al('center', ' readingOrder="1"')) +             // 9 CENTER (تواريخ)
      '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
  }
  function buildXlsx(sheets, date) {
    var ct = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>';
    var wb = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="' + NS +
      '" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets>';
    var rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">';
    var files = [];
    sheets.forEach(function (sh, i) {
      var n = i + 1;
      sh.first = (i === 0);
      ct += '<Override PartName="/xl/worksheets/sheet' + n + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>';
      wb += '<sheet name="' + xesc(sh.name) + '" sheetId="' + n + '" r:id="rId' + n + '"/>';
      rels += '<Relationship Id="rId' + n + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + n + '.xml"/>';
      files.push({ name: 'xl/worksheets/sheet' + n + '.xml', data: enc.encode(sheetXml(sh)) });
    });
    var sid = sheets.length + 1;
    rels += '<Relationship Id="rId' + sid + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>';
    wb += '</sheets></workbook>';
    ct += '</Types>';
    var rootRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>';
    return zipStore([
      { name: '[Content_Types].xml', data: enc.encode(ct) },
      { name: '_rels/.rels', data: enc.encode(rootRels) },
      { name: 'xl/workbook.xml', data: enc.encode(wb) },
      { name: 'xl/_rels/workbook.xml.rels', data: enc.encode(rels) },
      { name: 'xl/styles.xml', data: enc.encode(stylesXml()) }
    ].concat(files), date);
  }

  /* ---------- بيانات التقارير (مشتركة بين Excel و PDF) ---------- */
  function stockTable(state) {
    return C.sortedItems(state).map(function (it, i) {
      return { n: i + 1, name: it.name, qty: it.qty, status: it.qty === 0 ? 'نفدت' : 'متوفرة', empty: it.qty === 0 };
    });
  }
  function signed(n) { return n > 0 ? '+' + n : n < 0 ? '\u2212' + Math.abs(n) : '0'; }
  function logTable(state, limit) {
    var rows = limit ? state.log.slice(0, limit) : state.log;
    return rows.map(function (e) {
      return {
        when: C.formatDateTime(e.ts), name: e.name, type: C.TYPE_LABELS[e.type] || e.type,
        delta: e.type === 'rename' ? '' : signed(e.delta), after: e.after, note: e.note || ''
      };
    });
  }

  function workbookForState(state, now) {
    var st = C.stats(state);
    var rows = [
      { h: 30, cells: [{ v: 'MY STOCK \u2014 تقرير المخزون', s: S.TITLE }, { s: S.TITLE }, { s: S.TITLE }, { s: S.TITLE }] },
      { cells: [{ v: 'تاريخ التقرير: ' + C.formatDateTime(now.toISOString()), s: S.TITLE }, { s: S.TITLE }, { s: S.TITLE }, { s: S.TITLE }] },
      { cells: [{ v: '', s: 0 }] },
      { h: 26, cells: [{ v: '#', s: S.HEADER }, { v: 'اسم السلعة', s: S.HEADER }, { v: 'الكمية', s: S.HEADER }, { v: 'الحالة', s: S.HEADER }] }
    ];
    stockTable(state).forEach(function (r) {
      rows.push({ cells: [{ v: r.n, s: S.NUM }, { v: r.name, s: S.TEXT }, { v: r.qty, s: r.empty ? S.BAD : S.NUM }, { v: r.status, s: r.empty ? S.BAD : S.GOOD }] });
    });
    rows.push({ cells: [{ v: '', s: S.TLABEL }, { v: 'إجمالي المخزون (' + st.count + ' سلعة)', s: S.TLABEL }, { v: st.total, s: S.TNUM }, { v: st.empty ? st.empty + ' نفدت' : '', s: S.TNUM }] });
    var s1 = { name: 'المخزون', widths: [6, 34, 14, 14], rows: rows, freezeRows: 4, merges: ['A1:D1', 'A2:D2'] };

    var lrows = [{ h: 26, cells: ['التاريخ والوقت', 'السلعة', 'نوع العملية', 'التغيير', 'الرصيد بعد العملية', 'ملاحظة'].map(function (t) { return { v: t, s: S.HEADER }; }) }];
    logTable(state).forEach(function (r) {
      lrows.push({ cells: [{ v: r.when, s: S.CENTER }, { v: r.name, s: S.TEXT }, { v: r.type, s: S.TEXT }, { v: r.delta, s: S.CENTER }, { v: r.after, s: S.NUM }, { v: r.note, s: S.TEXT }] });
    });
    var s2 = { name: 'سجل العمليات', widths: [20, 30, 18, 12, 18, 30], rows: lrows, freezeRows: 1 };
    return [s1, s2];
  }

  /* ================= PDF (صفحات مرسومة كصور JPEG) ================= */
  function buildPdf(pages) {
    var chunks = [], offsets = [], pos = 0;
    function push(u8) { chunks.push(u8); pos += u8.length; }
    function str(s) { push(enc.encode(s)); }
    function obj(n, body) { offsets[n] = pos; str(n + ' 0 obj\n' + body + '\nendobj\n'); }
    var W = 595.28, H = 841.89, total = pages.length;
    str('%PDF-1.4\n%\u00E2\u00E3\u00CF\u00D3\n');
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    var kids = pages.map(function (_, i) { return (3 + i * 3) + ' 0 R'; }).join(' ');
    obj(2, '<< /Type /Pages /Kids [' + kids + '] /Count ' + total + ' >>');
    pages.forEach(function (p, i) {
      var po = 3 + i * 3, co = po + 1, io = po + 2;
      obj(po, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + W + ' ' + H + '] /Resources << /XObject << /Im0 ' + io + ' 0 R >> >> /Contents ' + co + ' 0 R >>');
      var content = 'q ' + W + ' 0 0 ' + H + ' 0 0 cm /Im0 Do Q';
      obj(co, '<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream');
      offsets[io] = pos;
      str(io + ' 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + p.width + ' /Height ' + p.height +
        ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + p.jpeg.length + ' >>\nstream\n');
      push(p.jpeg);
      str('\nendstream\nendobj\n');
    });
    var count = 3 + total * 3, xref = pos;
    str('xref\n0 ' + count + '\n0000000000 65535 f \n');
    for (var n = 1; n < count; n++) str(('0000000000' + offsets[n]).slice(-10) + ' 00000 n \n');
    str('trailer\n<< /Size ' + count + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF');
    return concat(chunks);
  }

  var COL = { navy: '#0F2747', navy2: '#1B3A66', green: '#1E9E5A', red: '#D64545', redSoft: '#FDECEC', bg: '#F3F6FA', line: '#D9E0EA', text: '#0F1F36', muted: '#64748B' };
  var FONT = "'Noto Sans Arabic','Noto Naskh Arabic','Segoe UI',Tahoma,Roboto,Arial,sans-serif";

  function dataUrlToBytes(url) {
    var b = atob(url.split(',')[1]), u = new Uint8Array(b.length);
    for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
    return u;
  }

  /* spec: { title, subtitle, columns:[{label,w,align,dir}], rows:[{cells:[], tone}], summary:[{label,value}], note } */
  function renderReportPages(spec) {
    var SC = 2, PW = 595, PH = 842, M = 30, FIRST_TOP = 96, NEXT_TOP = 52, HEAD_H = 28, ROW_H = 25, BOTTOM = 44, SUM_H = 64;
    var tableW = PW - 2 * M, limit = PH - BOTTOM;
    var chunks = [], cur = [], y = FIRST_TOP + HEAD_H;
    spec.rows.forEach(function (r) {
      if (y + ROW_H > limit) { chunks.push(cur); cur = []; y = NEXT_TOP + HEAD_H; }
      cur.push(r); y += ROW_H;
    });
    var summaryFits = (!spec.summary || !spec.summary.length) || (y + 10 + SUM_H <= limit);
    chunks.push(cur);
    if (!summaryFits) chunks.push([]);
    var total = chunks.length, out = [];

    chunks.forEach(function (rows, pi) {
      var cv = document.createElement('canvas');
      cv.width = PW * SC; cv.height = PH * SC;
      var g = cv.getContext('2d');
      g.scale(SC, SC);
      g.fillStyle = '#fff'; g.fillRect(0, 0, PW, PH);
      g.textBaseline = 'middle';

      function text(t, x, yy, o) {
        o = o || {};
        g.font = (o.weight || '400') + ' ' + (o.size || 11) + 'px ' + FONT;
        g.fillStyle = o.color || COL.text;
        g.direction = o.dir || 'rtl';
        g.textAlign = o.align || 'right';
        var s = String(t), maxW = o.maxW;
        if (maxW && g.measureText(s).width > maxW) {
          while (s.length > 1 && g.measureText(s + '\u2026').width > maxW) s = s.slice(0, -1);
          s += '\u2026';
        }
        g.fillText(s, x, yy);
      }
      function rrect(x, yy, w, h, r, fill) {
        g.beginPath();
        g.moveTo(x + r, yy); g.arcTo(x + w, yy, x + w, yy + h, r); g.arcTo(x + w, yy + h, x, yy + h, r);
        g.arcTo(x, yy + h, x, yy, r); g.arcTo(x, yy, x + w, yy, r); g.closePath();
        g.fillStyle = fill; g.fill();
      }

      var top;
      if (pi === 0) {
        g.fillStyle = COL.navy; g.fillRect(0, 0, PW, 78);
        g.fillStyle = COL.green; g.fillRect(0, 78, PW, 4);
        text('MY STOCK', PW - M, 28, { size: 22, weight: '700', color: '#fff', dir: 'ltr', align: 'right' });
        text(spec.title, PW - M, 54, { size: 14, weight: '600', color: '#CFE0F5' });
        text(spec.subtitle || '', M, 54, { size: 10.5, color: '#CFE0F5', dir: 'ltr', align: 'left' });
        top = FIRST_TOP;
      } else {
        g.fillStyle = COL.navy; g.fillRect(0, 0, PW, 36);
        text('MY STOCK \u2014 ' + spec.title, PW - M, 18, { size: 12, weight: '700', color: '#fff' });
        top = NEXT_TOP;
      }

      // رأس الجدول (العمود الأول عند أقصى اليمين)
      var x = PW - M, yy = top;
      rrect(M, yy, tableW, HEAD_H, 6, COL.navy);
      spec.columns.forEach(function (c) {
        var w = c.w * tableW;
        text(c.label, x - w / 2, yy + HEAD_H / 2, { size: 10.5, weight: '700', color: '#fff', align: 'center', maxW: w - 8 });
        x -= w;
      });
      yy += HEAD_H;

      rows.forEach(function (r, ri) {
        if (r.tone === 'bad') { g.fillStyle = COL.redSoft; g.fillRect(M, yy, tableW, ROW_H); }
        else if (ri % 2 === 1) { g.fillStyle = COL.bg; g.fillRect(M, yy, tableW, ROW_H); }
        g.strokeStyle = COL.line; g.lineWidth = 0.6;
        g.beginPath(); g.moveTo(M, yy + ROW_H); g.lineTo(M + tableW, yy + ROW_H); g.stroke();
        var cx = PW - M;
        spec.columns.forEach(function (c, ci) {
          var w = c.w * tableW, v = r.cells[ci];
          var bad = r.tone === 'bad' && c.emph;
          var o = { size: 10.5, weight: bad || c.bold ? '700' : '400', color: bad ? COL.red : (c.good && !r.tone ? COL.green : COL.text), maxW: w - 12 };
          if (c.align === 'center') { o.align = 'center'; if (c.dir) o.dir = c.dir; text(v, cx - w / 2, yy + ROW_H / 2, o); }
          else { o.align = 'right'; text(v, cx - 8, yy + ROW_H / 2, o); }
          cx -= w;
        });
        yy += ROW_H;
      });

      if (pi === total - 1 && spec.summary && spec.summary.length) {
        var sy = yy + 12, bw = tableW / spec.summary.length;
        spec.summary.forEach(function (s, i) {
          var bx = PW - M - (i + 1) * bw + 3;
          rrect(bx, sy, bw - 6, SUM_H - 12, 8, s.bad ? COL.redSoft : '#E6F5ED');
          text(s.label, bx + (bw - 6) / 2, sy + 15, { size: 10, color: COL.muted, align: 'center' });
          text(s.value, bx + (bw - 6) / 2, sy + 36, { size: 17, weight: '700', color: s.bad ? COL.red : COL.navy, align: 'center', dir: 'ltr' });
        });
        if (spec.note) text(spec.note, PW - M, sy + SUM_H + 4, { size: 9.5, color: COL.muted });
      }

      g.strokeStyle = COL.line; g.lineWidth = 0.6;
      g.beginPath(); g.moveTo(M, PH - 30); g.lineTo(PW - M, PH - 30); g.stroke();
      text('صفحة ' + (pi + 1) + ' من ' + total, PW / 2, PH - 18, { size: 9.5, color: COL.muted, align: 'center' });
      text('MY STOCK', PW - M, PH - 18, { size: 9.5, color: COL.muted, dir: 'ltr' });
      text(spec.subtitle || '', M, PH - 18, { size: 9.5, color: COL.muted, dir: 'ltr', align: 'left' });

      out.push({ jpeg: dataUrlToBytes(cv.toDataURL('image/jpeg', 0.88)), width: cv.width, height: cv.height });
    });
    return out;
  }

  function stockPdf(state, now) {
    var st = C.stats(state);
    var rows = stockTable(state).map(function (r) {
      return { tone: r.empty ? 'bad' : null, cells: [String(r.n), r.name, String(r.qty), r.status] };
    });
    return buildPdf(renderReportPages({
      title: 'تقرير المخزون', subtitle: C.formatDateTime(now.toISOString()),
      columns: [
        { label: '#', w: 0.08, align: 'center' },
        { label: 'اسم السلعة', w: 0.50, align: 'right', bold: true },
        { label: 'الكمية', w: 0.21, align: 'center', emph: true, bold: true, dir: 'ltr' },
        { label: 'الحالة', w: 0.21, align: 'center', emph: true, good: true }
      ],
      rows: rows,
      summary: [
        { label: 'عدد الأنواع', value: String(st.count) },
        { label: 'إجمالي الكمية', value: st.total.toLocaleString('en-US') },
        { label: 'سلع نفدت', value: String(st.empty), bad: st.empty > 0 }
      ]
    }));
  }

  var LOG_PDF_LIMIT = 500;
  function logPdf(state, now) {
    var rows = logTable(state, LOG_PDF_LIMIT).map(function (r) { return { cells: [r.when, r.name, r.type, r.delta, String(r.after)] }; });
    return buildPdf(renderReportPages({
      title: 'سجل العمليات', subtitle: C.formatDateTime(now.toISOString()),
      columns: [
        { label: 'التاريخ والوقت', w: 0.25, align: 'center', dir: 'ltr' },
        { label: 'السلعة', w: 0.31, align: 'right', bold: true },
        { label: 'العملية', w: 0.19, align: 'right' },
        { label: 'التغيير', w: 0.11, align: 'center', dir: 'ltr' },
        { label: 'الرصيد بعد', w: 0.14, align: 'center', dir: 'ltr' }
      ],
      rows: rows,
      summary: [{ label: 'عدد العمليات في التقرير', value: String(rows.length) }],
      note: state.log.length > LOG_PDF_LIMIT ? 'يعرض التقرير أحدث ' + LOG_PDF_LIMIT + ' عملية من أصل ' + state.log.length + '. السجل الكامل في ملف Excel.' : ''
    }));
  }

  var api = {
    crc32: crc32, zipStore: zipStore, buildXlsx: buildXlsx, buildPdf: buildPdf,
    workbookForState: workbookForState, stockTable: stockTable, logTable: logTable,
    stockPdf: stockPdf, logPdf: logPdf, LOG_PDF_LIMIT: LOG_PDF_LIMIT
  };
  root.Exporter = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
