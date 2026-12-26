/* مقدمة متحركة + خلفية حيّة مشتركة لكل تطبيقات محمد — بدون أي مكتبة خارجية، تشتغل أوفلاين */
(function () {
  if (window.__kboot) return; window.__kboot = 1;
  try { if (/كتبي/.test(document.title) && localStorage.getItem('own_kutubi') === null) localStorage.setItem('own_kutubi', localStorage.length > 0 ? '1' : '0'); } catch (e) { }
  var APPS = [
    [/خطتي/, { n: 'خطتي', t: 'يومك… بنظام وسكينة', g: '🗓', a: '#0d9488', b: '#f2c14e', bg: '#07141a' }],
    [/كتبي/, { n: 'كتبي', t: 'خلاصة كل كتاب في يدك', g: '📚', a: '#c2410c', b: '#fbbf24', bg: '#140d08' }],
    [/منشوراتي/, { n: 'منشوراتي', t: 'فكرتك وصوتك… بصياغة محكمة', g: '✍️', a: '#7c3aed', b: '#f472b6', bg: '#0e0a1a' }],
    [/كاد موبايل/, { n: 'كاد موبايل', t: 'مخططاتك في جيبك', g: '📐', a: '#2563eb', b: '#22d3ee', bg: '#08101d' }],
    [/تحويل الأوتوكاد/, { n: 'تحويل الأوتوكاد', t: 'DWG ⇄ DXF بضغطة واحدة', g: '🔄', a: '#0891b2', b: '#a3e635', bg: '#07131a' }],
    [/استوديو الصور/, { n: 'استوديو الصور', t: 'عدّل… وامسح… وأبدع', g: '🎨', a: '#db2777', b: '#f59e0b', bg: '#150b13' }],
    [/مراجعة|مشاريع/, { n: 'مشاريعي', t: 'مراجعة المشاريع بذكاء', g: '🏗', a: '#0f766e', b: '#fb923c', bg: '#08141a' }],
    [/Engineer Pen|القلم/i, { n: 'Engineer Pen', t: 'القلم الهندسي على مخططاتك', g: '✒️', a: '#1d4ed8', b: '#e5e7eb', bg: '#0a0f1c' }]
  ];
  var DEF = { n: document.title || 'تطبيق', t: '', g: '✨', a: '#0d9488', b: '#f2c14e', bg: '#0b1220' };
  function pick() { var t = document.title || ''; for (var i = 0; i < APPS.length; i++) if (APPS[i][0].test(t)) return APPS[i][1]; return DEF; }
  var reduce = false; try { reduce = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { }
  var root = document.documentElement, P = pick(), started = false;

  function hexRgb(h) { h = h.replace('#', ''); return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)]; }
  function mk(tag, css, html) { var e = document.createElement(tag); if (css) e.style.cssText = css; if (html) e.innerHTML = html; return e; }

  /* ---------- الأنيميشن المشترك: لطخات ضوء + جزيئات ---------- */
  function aurora(cv, strength, A, B) {
    var g = cv.getContext('2d'), w = 0, h = 0, S = 0.5, run = true, pts = [], t0 = performance.now(), last = 0;
    var ra = hexRgb(A), rb = hexRgb(B);
    function size() { w = Math.max(1, Math.round(cv.clientWidth * S)); h = Math.max(1, Math.round(cv.clientHeight * S)); cv.width = w; cv.height = h; }
    size(); addEventListener('resize', size);
    for (var i = 0; i < 26; i++) pts.push({ x: Math.random(), y: Math.random(), r: 1 + Math.random() * 2.6, v: 0.02 + Math.random() * 0.05, p: Math.random() * 6.28 });
    function blob(x, y, r, c, a) { var gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'); gr.addColorStop(1, 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
    function frame(now) {
      if (!run) return; requestAnimationFrame(frame);
      if (document.hidden || now - last < 33) return; last = now;
      var t = (now - t0) / 1000, m = Math.max(w, h);
      g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, w, h);
      g.globalCompositeOperation = 'lighter';
      blob(w * (0.25 + 0.2 * Math.sin(t * 0.21)), h * (0.28 + 0.15 * Math.cos(t * 0.17)), m * 0.62, ra, 0.34 * strength);
      blob(w * (0.78 + 0.16 * Math.cos(t * 0.19)), h * (0.7 + 0.14 * Math.sin(t * 0.23)), m * 0.58, rb, 0.2 * strength);
      blob(w * (0.5 + 0.3 * Math.sin(t * 0.13 + 2)), h * (0.5 + 0.25 * Math.cos(t * 0.11)), m * 0.5, ra, 0.14 * strength);
      for (var i = 0; i < pts.length; i++) {
        var p = pts[i]; p.y -= p.v / 60 * 2; p.x += Math.sin(t * 0.4 + p.p) * 0.0004; if (p.y < -0.02) { p.y = 1.02; p.x = Math.random(); }
        var al = (0.25 + 0.25 * Math.sin(t * 1.3 + p.p)) * strength;
        g.fillStyle = 'rgba(' + rb[0] + ',' + rb[1] + ',' + rb[2] + ',' + al + ')'; g.beginPath(); g.arc(p.x * w, p.y * h, p.r * S * 1.6, 0, 6.283); g.fill();
      }
    }
    requestAnimationFrame(frame);
    return function () { run = false; removeEventListener('resize', size); };
  }

  /* ---------- الخلفية الحيّة داخل التطبيق ---------- */
  function ambient() {
    if (reduce || window.__kbAmb) return; window.__kbAmb = 1;
    var cs = getComputedStyle(document.body || root), bgc = cs.backgroundColor || '', m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(bgc);
    if (!m) m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(getComputedStyle(root).backgroundColor || '');
    var base = m ? [+m[1], +m[2], +m[3]] : hexRgb(P.bg), lum = (0.299 * base[0] + 0.587 * base[1] + 0.114 * base[2]) / 255;
    if (lum > 0.4) return; /* الثيمات الفاتحة تفضل ثابتة */
    var col = 'rgb(' + base[0] + ',' + base[1] + ',' + base[2] + ')';
    var st = mk('style', '', 'html{background:' + col + '!important}body{background:transparent!important}#kb-amb{background:transparent!important;border:0!important;margin:0!important;border-radius:0!important;position:fixed;inset:0;width:100%;height:100%;z-index:-1;pointer-events:none;opacity:.95}');
    var cv = mk('canvas'); cv.id = 'kb-amb';
    (document.head || root).appendChild(st); document.body.insertBefore(cv, document.body.firstChild);
    aurora(cv, 0.55, P.a, P.b);
  }

  /* ---------- الشاشة الافتتاحية ---------- */
  function splash() {
    if (started) return; started = true; P = pick();
    var css = '#kb{position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;flex-direction:column;background:' + P.bg + ';color:#fff;font-family:system-ui,"Segoe UI",Tahoma,sans-serif;direction:rtl;transition:opacity .55s ease,transform .55s ease;overflow:hidden;cursor:pointer}' +
      '#kb.o{opacity:0;transform:scale(1.04);pointer-events:none}#kb canvas{position:absolute;inset:0;width:100%;height:100%;background:transparent!important;border:0!important;margin:0!important;border-radius:0!important}' +
      '#kb .m{position:relative;display:flex;flex-direction:column;align-items:center;gap:14px;text-align:center;padding:0 24px}' +
      '#kb .r{position:relative;width:132px;height:132px;display:flex;align-items:center;justify-content:center;animation:kbp 2.2s ease-in-out infinite}' +
      '#kb .r svg{position:absolute;inset:0;width:100%;height:100%;transform:rotate(-90deg)}#kb .r circle{fill:none;stroke-width:3;stroke-linecap:round}' +
      '#kb .r .c1{stroke:' + P.b + ';stroke-dasharray:340;stroke-dashoffset:340;animation:kbd 1.15s .15s cubic-bezier(.4,0,.2,1) forwards}' +
      '#kb .r .c2{stroke:' + P.a + ';opacity:.5;stroke-dasharray:6 9;animation:kbs 9s linear infinite;transform-origin:50% 50%}' +
      '#kb .g{font-size:60px;filter:drop-shadow(0 4px 22px ' + P.b + ');animation:kbi .7s .35s cubic-bezier(.2,1.4,.4,1) both}' +
      '#kb h1{margin:6px 0 0;font-size:34px;font-weight:800;letter-spacing:.5px;background:linear-gradient(90deg,#fff,' + P.b + ',#fff);background-size:200% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;animation:kbu .7s .55s both,kbh 2.6s .9s linear infinite}' +
      '#kb p{margin:0;font-size:15px;color:#cfe3e0;opacity:.85;animation:kbu .7s .8s both}' +
      '#kb .l{margin-top:22px;width:150px;height:3px;border-radius:3px;background:rgba(255,255,255,.14);overflow:hidden}#kb .l i{display:block;height:100%;width:0;background:linear-gradient(90deg,' + P.a + ',' + P.b + ');border-radius:3px;animation:kbw 1.9s .25s ease-out forwards}' +
      '#kb small{position:absolute;bottom:max(env(safe-area-inset-bottom),18px);font-size:11px;color:#9fb;opacity:.45}' +
      '@keyframes kbd{to{stroke-dashoffset:0}}@keyframes kbs{to{transform:rotate(360deg)}}@keyframes kbp{50%{transform:scale(1.04)}}@keyframes kbi{from{transform:scale(.2) rotate(-30deg);opacity:0}to{transform:none;opacity:1}}' +
      '@keyframes kbu{from{transform:translateY(16px);opacity:0}to{transform:none;opacity:1}}@keyframes kbh{to{background-position:-200% 0}}@keyframes kbw{to{width:100%}}' +
      '@media (prefers-reduced-motion:reduce){#kb *{animation-duration:.01s!important;animation-delay:0s!important}}';
    var st = mk('style', '', css), box = mk('div'); box.id = 'kb';
    var cv = mk('canvas'); box.appendChild(cv);
    var mid = mk('div', '', '<div class="r"><svg viewBox="0 0 120 120"><circle class="c2" cx="60" cy="60" r="57"/><circle class="c1" cx="60" cy="60" r="54"/></svg><span class="g">' + P.g + '</span></div><h1>' + P.n + '</h1>' + (P.t ? '<p>' + P.t + '</p>' : '') + '<div class="l"><i></i></div>');
    mid.className = 'm'; box.appendChild(mid); box.appendChild(mk('small', '', 'اضغط للتخطي'));
    root.appendChild(st); root.appendChild(box);
    var stop = reduce ? function () { } : aurora(cv, 1, P.a, P.b), done = false;
    function hide() { if (done) return; done = true; box.classList.add('o'); setTimeout(function () { stop(); box.remove(); st.remove(); }, 650); }
    box.addEventListener('click', hide); setTimeout(hide, reduce ? 600 : 2350);
    window.KBOOT = { hide: hide };
  }

  if (root) splash();
  function ready() { P = pick(); setTimeout(ambient, 60); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready); else ready();
})();
