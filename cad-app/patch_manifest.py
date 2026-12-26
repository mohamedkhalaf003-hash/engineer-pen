# يضيف تطبيق كاد موبايل لقايمة «فتح بواسطة» لملفات DWG / DXF
import re
p = 'android/app/src/main/AndroidManifest.xml'
s = open(p, encoding='utf-8').read()
if 'cadmobile-open' not in s:
    mimes = ['application/acad', 'application/x-acad', 'application/autocad_dwg', 'application/dwg', 'application/x-dwg', 'application/x-autocad',
             'image/vnd.dwg', 'image/x-dwg', 'application/dxf', 'application/x-dxf', 'image/vnd.dxf', 'image/x-dxf', 'application/octet-stream']
    f = '\n            <!-- cadmobile-open -->\n            <intent-filter>\n                <action android:name="android.intent.action.VIEW" />\n                <category android:name="android.intent.category.DEFAULT" />\n                <category android:name="android.intent.category.BROWSABLE" />\n                <data android:scheme="content" />\n                <data android:scheme="file" />\n'
    f += ''.join('                <data android:mimeType="%s" />\n' % m for m in mimes) + '            </intent-filter>\n'
    for sch in ('content', 'file'):
        f += '            <intent-filter>\n                <action android:name="android.intent.action.VIEW" />\n                <category android:name="android.intent.category.DEFAULT" />\n                <category android:name="android.intent.category.BROWSABLE" />\n                <data android:scheme="%s" android:host="*" android:mimeType="*/*" />\n' % sch
        for ext in ('dwg', 'dxf', 'DWG', 'DXF'):
            for pre in ('.*\\\\.', '.*\\\\..*\\\\.', '.*\\\\..*\\\\..*\\\\.'):
                f += '                <data android:pathPattern="%s%s" />\n' % (pre, ext)
        f += '            </intent-filter>\n'
    f += '            <intent-filter>\n                <action android:name="android.intent.action.SEND" />\n                <category android:name="android.intent.category.DEFAULT" />\n'
    f += ''.join('                <data android:mimeType="%s" />\n' % m for m in mimes) + '            </intent-filter>\n'
    for sch in ('content', 'file'):
        f += '            <intent-filter>\n                <action android:name="android.intent.action.VIEW" />\n                <category android:name="android.intent.category.DEFAULT" />\n                <data android:scheme="%s" />\n                <data android:mimeType="*/*" />\n            </intent-filter>\n' % sch
    # قبل نهاية أول activity (MainActivity)
    i = s.index('</activity>')
    s = s[:i] + f + '        ' + s[i:]
    open(p, 'w', encoding='utf-8').write(s)
    print('manifest patched')
