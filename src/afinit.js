/* فولدر التطبيق على الجوال/اللابتوب: لازم يتحمّل قبل proj.js علشان واجهة window.desktop تبقى جاهزة */
import { appFolder, desktopShim } from '../common/appfolder.js';
const REV = typeof APP_MODE !== 'undefined' && APP_MODE === 'review';
export const ROOT = REV ? 'مراجعة مشاريع' : 'انجينيرمنت';
export const AF = appFolder(ROOT, ROOT);
if (typeof window !== 'undefined' && AF.native && !window.desktop) window.desktop = desktopShim(AF);
if (typeof window !== 'undefined' && AF.desk && REV && !window.desktop) { /* اللابتوب عنده window.desktop جاهز من preload */ }
