#!/bin/bash
# ينسخ boot.js لكل تطبيق ويضيف وسمه في index.html بعد <title> (مرة واحدة)
set -e
cd "$(dirname "$0")/.."
for d in khotati-plan/web kutubi-app/web social-app/web cad-app/web dwg-app/web photo-app/web review .; do
  cp common/boot.js "$d/boot.js"
  f="$d/index.html"
  grep -q 'boot.js' "$f" || python3 - "$f" <<'PY'
import sys,re
p=sys.argv[1]; s=open(p,encoding='utf-8').read()
assert '</title>' in s, p
s=s.replace('</title>','</title><script src="boot.js"></script>',1)
open(p,'w',encoding='utf-8').write(s)
PY
done
