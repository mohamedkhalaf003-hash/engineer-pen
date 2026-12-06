/* فولدر التطبيق على الجوال/اللابتوب: لازم يتحمّل قبل proj.js علشان واجهة window.desktop تبقى جاهزة */
import { appFolder, desktopShimSAF } from '../common/appfolder.js';
const REV = typeof APP_MODE !== 'undefined' && APP_MODE === 'review';
export const ROOT = REV ? 'مراجعة مشاريع' : 'انجينيرمنت';
export const AF = appFolder(ROOT, ROOT);
if (typeof window !== 'undefined' && AF.native && REV && !window.desktop) { try { window.desktop = desktopShimSAF(window.Capacitor.registerPlugin('Folder')); } catch (e) { } }
if (typeof window !== 'undefined' && AF.desk && REV && !window.desktop) { /* اللابتوب عنده window.desktop جاهز من preload */ }
