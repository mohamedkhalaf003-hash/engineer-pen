#!/bin/sh
# يبني الثلاث نسخ من المصدر. لازم يتشغّل بعد أي تعديل في src/ أو khotati-plan/src/ وقبل الـcommit.
set -e
cd "$(dirname "$0")"
npm install --no-save --no-package-lock esbuild pdfjs-dist@4.10.38 pdf-lib xlsx@0.18.5 tesseract.js@7.0.0 \
  @fontsource/aref-ruqaa @fontsource/caveat @capacitor/core@7 @capacitor/filesystem@7 @capacitor/share@7 \
  @capacitor/local-notifications@7 @capacitor/browser@7 @capacitor-community/speech-recognition@7
B="npx esbuild --bundle --minify --format=esm --target=es2020 --loader:.woff2=dataurl"
$B src/app.js --outfile=app.js
$B src/app.js --define:APP_MODE='"review"' --outfile=review/app.js
$B khotati-plan/src/main.js --outfile=khotati-plan/web/app.js
