/* صاحب الجهاز: أول تشغيل بعد التحديث — لو فيه بيانات مخزّنة قبل كده يبقى جهازه (يفضل شايف كل حاجته)، غير كده تثبيت جديد = فاضي */
export const isOwner = (app, key) => {
  try {
    const mk = 'own_' + app; let v = localStorage.getItem(mk);
    if (v === null) { v = (key ? localStorage.getItem(key) !== null : localStorage.length > 0) ? '1' : '0'; localStorage.setItem(mk, v); }
    return v === '1';
  } catch (e) { return true; }
};
