#!/bin/sh
# ينسخ نواة الكاد المشتركة من cad-app إلى محوّل الأوتوكاد
cd "$(dirname "$0")/.." && for f in dxf.js geom.js layoutpdf.js library.js; do cp cad-app/web/$f dwg-app/web/$f; done
