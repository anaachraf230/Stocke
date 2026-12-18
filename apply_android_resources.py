#!/usr/bin/env python3
"""
يُشغَّل بعد `npx cap add android`: يستبدل أيقونة Capacitor الافتراضية وشاشة البداية
وألوان شريط الحالة بهوية MY STOCK (كحلي/أخضر). يعتمد على مكتبة بايثون القياسية فقط.
"""
import glob, os, re, shutil, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
RES = os.path.join(ROOT, "android", "app", "src", "main", "res")
SRC = os.path.join(ROOT, "resources", "android")
NAVY = "#0F2747"

if not os.path.isdir(RES):
    sys.exit("android/ غير موجود. شغّل: npx cap add android")

# 1) الأيقونات: نحذف أي نسخ webp/xml قديمة بنفس الاسم حتى لا يحدث تعارض موارد
for dens in ("mdpi", "hdpi", "xhdpi", "xxhdpi", "xxxhdpi"):
    dst = os.path.join(RES, "mipmap-" + dens)
    os.makedirs(dst, exist_ok=True)
    for name in ("ic_launcher", "ic_launcher_round", "ic_launcher_foreground"):
        for old in glob.glob(os.path.join(dst, name + ".*")):
            os.remove(old)
        shutil.copy(os.path.join(SRC, "mipmap-" + dens, name + ".png"), os.path.join(dst, name + ".png"))

# 2) خلفية الأيقونة التكيفية
vals = os.path.join(RES, "values")
os.makedirs(vals, exist_ok=True)
with open(os.path.join(vals, "ic_launcher_background.xml"), "w", encoding="utf-8") as f:
    f.write('<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">%s</color>\n</resources>\n' % NAVY)

# 3) شاشة البداية: لون كحلي موحّد (بدل شعار Capacitor)
n = 0
for p in glob.glob(os.path.join(RES, "drawable*", "splash.png")):
    shutil.copy(os.path.join(SRC, "splash.png"), p); n += 1

# 4) لون شريط الحالة / الواجهة
colors = os.path.join(vals, "colors.xml")
if os.path.exists(colors):
    s = open(colors, encoding="utf-8").read()
    for key in ("colorPrimary", "colorPrimaryDark"):
        s = re.sub(r'(<color name="%s">)[^<]*(</color>)' % key, r'\g<1>%s\g<2>' % NAVY, s)
    open(colors, "w", encoding="utf-8").write(s)

print("تم تطبيق الأيقونات وشاشة البداية (%d ملف splash) والألوان." % n)
