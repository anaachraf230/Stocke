"""اختبار شامل للواجهة عبر Chromium (مقاس هاتف). التشغيل: python3 tests/e2e.py"""
import json, os, subprocess, sys
from playwright.sync_api import sync_playwright

URL = os.environ.get("URL", "http://localhost:8765/index.html")
OUT = "/tmp/e2e"; os.makedirs(OUT, exist_ok=True)
fails = []
def check(name, cond, extra=""):
    print(("PASS " if cond else "FAIL ") + name + (" -> " + str(extra) if (extra and not cond) else ""))
    if not cond: fails.append(name)

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, locale="ar", accept_downloads=True)
    pg = ctx.new_page()
    errors = []
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    pg.goto(URL); pg.wait_for_selector(".item")

    check("اتجاه الصفحة RTL", pg.evaluate("document.documentElement.dir") == "rtl")
    stats = pg.eval_on_selector_all(".stat b", "els=>els.map(e=>e.textContent)")
    check("الإحصاءات 16 / 140 / 2", stats == ["16", "140", "2"], stats)
    check("16 سلعة في القائمة", pg.locator(".item").count() == 16)
    check("تنبيه النفاد ظاهر", "نفدت 2 سلع" in pg.inner_text(".alert"), pg.inner_text(".alert"))
    pg.screenshot(path=f"{OUT}/1_home.png")

    # بحث
    pg.fill("#q", "lucky"); check("البحث lucky = 2", pg.locator(".item").count() == 2)
    pg.fill("#q", ""); 

    # إضافة كمية (الأرقام العربية)
    pg.locator('.item:has-text("Nafha") .plus').click()
    pg.fill("#amt", "٥"); check("المعاينة بعد الإضافة", "43" in pg.inner_text("#pv"), pg.inner_text("#pv"))
    pg.screenshot(path=f"{OUT}/2_add_sheet.png")
    pg.click("#ok")
    check("Nafha = 43", "43" in pg.inner_text('.item:has-text("Nafha") .qty'))

    # إنقاص حتى النفاد => نافذة تنبيه
    pg.locator('.item:has-text("Lucky June") .minus').click()
    pg.fill("#amt", "1"); pg.click("#ok")
    pg.wait_for_selector("text=نفدت السلعة")
    check("نافذة تنبيه النفاد", "Lucky June" in pg.inner_text("#sheet-root"))
    pg.screenshot(path=f"{OUT}/3_empty_alert.png")
    pg.click('#sheet-root >> text=حسناً')
    check("العداد: 3 نفدت", pg.eval_on_selector_all(".stat b", "e=>e.map(x=>x.textContent)")[2] == "3")

    # منع الإنقاص الزائد
    pg.locator('.item:has-text("Marlboro red") .minus').click()
    pg.fill("#amt", "11"); check("منع إنقاص أكثر من المتوفر", pg.is_disabled("#ok") and "10 فقط" in pg.inner_text("#pv"), pg.inner_text("#pv"))
    pg.click('#sheet-root >> text=إلغاء')
    check("زر الإنقاص معطل عند الصفر", pg.locator('.item:has-text("HP") .minus').is_disabled())

    # سلعة جديدة عربية + مكررة + تعديل + حذف
    pg.click(".fab"); pg.fill("#f-name", "سجائر عربية"); pg.fill("#f-qty", "٧"); pg.click("#f-ok")
    check("إضافة سلعة عربية", pg.locator('.item:has-text("سجائر عربية")').count() == 1)
    pg.click(".fab"); pg.fill("#f-name", "nafha"); pg.click("#f-ok")
    check("رفض الاسم المكرر", "موجودة مسبقاً" in pg.inner_text("#f-err"))
    pg.click('#sheet-root >> text=إلغاء')
    pg.locator('.item:has-text("سجائر عربية") .item-main').click()
    pg.click('#sheet-root >> text=تعديل'); pg.fill("#f-name", "سجائر محدثة"); pg.fill("#f-qty", "9"); pg.click("#f-ok")
    check("تعديل الاسم والكمية", "9" in pg.inner_text('.item:has-text("سجائر محدثة") .qty'))
    pg.screenshot(path=f"{OUT}/4_after_edit.png")
    pg.locator('.item:has-text("سجائر محدثة") .item-main').click()
    pg.click('#sheet-root >> text=حذف'); pg.click("#dlg-ok")
    check("حذف السلعة", pg.locator('.item:has-text("سجائر محدثة")').count() == 0)

    # استمرارية البيانات بعد إعادة التحميل (محاكاة إغلاق التطبيق)
    pg.reload(); pg.wait_for_selector(".item")
    nafha = pg.inner_text('.item:has-text("Nafha") .qty'); st2 = pg.eval_on_selector_all(".stat b", "e=>e.map(x=>x.textContent)")
    check("البيانات تبقى بعد إعادة التحميل", nafha == "43" and st2 == ["16", "144", "3"], (nafha, st2))

    # السجل
    pg.click('[data-tab="log"]'); pg.wait_for_selector(".log")
    logs = pg.inner_text("#loglist")
    check("السجل يحوي تاريخاً ووقتاً", __import__("re").search(r"\d{4}/\d{2}/\d{2}", logs) and __import__("re").search(r"\d{2}:\d{2}", logs))
    check("السجل يحوي العمليات", "إنقاص كمية" in logs and "إضافة كمية" in logs and "حذف سلعة" in logs)
    pg.fill("#lq", "nafha"); check("بحث السجل", pg.locator(".log").count() == 2, pg.locator(".log").count())
    pg.fill("#lq", ""); pg.screenshot(path=f"{OUT}/5_log.png")

    # التقارير
    pg.click('[data-tab="more"]'); pg.screenshot(path=f"{OUT}/6_more.png")
    with pg.expect_download() as d: pg.click('[data-act="xlsx"]')
    xl = f"{OUT}/report.xlsx"; d.value.save_as(xl); check("تنزيل Excel", os.path.getsize(xl) > 2000)
    pg.wait_for_timeout(500)
    with pg.expect_download(timeout=20000) as d: pg.click('[data-act="pdf-stock"]')
    pdf1 = f"{OUT}/stock.pdf"; d.value.save_as(pdf1)
    pg.wait_for_timeout(500)
    with pg.expect_download(timeout=20000) as d: pg.click('[data-act="pdf-log"]')
    pdf2 = f"{OUT}/log.pdf"; d.value.save_as(pdf2)
    pg.wait_for_timeout(500)
    with pg.expect_download() as d: pg.click('[data-act="backup"]')
    bk = f"{OUT}/backup.json"; d.value.save_as(bk)
    data = json.load(open(bk, encoding="utf-8"))
    check("نسخة احتياطية: 16 سلعة", data["app"] == "MY_STOCK" and len(data["items"]) == 16)

    # تغيير البيانات ثم الاسترجاع
    pg.click('[data-tab="stock"]')
    pg.locator('.item:has-text("Rym") .plus').click(); pg.fill("#amt", "100"); pg.click("#ok")
    check("Rym = 111", pg.inner_text('.item:has-text("Rym") .qty') == "111")
    pg.click('[data-tab="more"]')
    pg.set_input_files("#file", bk)
    pg.wait_for_selector("text=استرجاع النسخة الاحتياطية؟"); pg.screenshot(path=f"{OUT}/7_restore.png")
    pg.click("#dlg-ok"); pg.wait_for_selector(".item")
    check("الاسترجاع أعاد Rym = 11", pg.inner_text('.item:has-text("Rym") .qty') == "11")
    # ملف تالف
    open(f"{OUT}/bad.json", "w").write('{"app":"other"}')
    pg.click('[data-tab="more"]'); pg.set_input_files("#file", f"{OUT}/bad.json")
    pg.wait_for_selector("#toast.show.bad"); check("رفض ملف نسخة غير صالح", "ليس نسخة احتياطية" in pg.inner_text("#toast"))

    check("لا أخطاء JS في الكونسول", not errors, errors)
    b.close()

for f in ("stock", "log"):
    out = subprocess.run(["pdfinfo", f"{OUT}/{f}.pdf"], capture_output=True, text=True).stdout
    pages = [l for l in out.splitlines() if l.startswith("Pages")]
    check(f"PDF {f} صالح", bool(pages), out); print("   ", pages)
subprocess.run(["pdftoppm", "-r", "70", "-png", "-f", "1", "-l", "1", f"{OUT}/stock.pdf", f"{OUT}/pdf_stock"])
subprocess.run(["pdftoppm", "-r", "70", "-png", "-f", "1", "-l", "1", f"{OUT}/log.pdf", f"{OUT}/pdf_log"])
print("\nFAILED:" if fails else "\nALL PASSED", fails if fails else "")
sys.exit(1 if fails else 0)
