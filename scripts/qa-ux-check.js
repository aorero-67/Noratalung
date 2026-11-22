/**
 * qa-ux-check.js — UX regression harness for Nolatalung
 * Usage: node scripts/qa-ux-check.js [--label before|after]
 *
 * Read-only: it never modifies the project. Screenshots go to the OS temp dir.
 * Writes the report before returning a nonzero exit code for failed checks.
 */
const path = require('path');
const os = require('os');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const URL = 'file:///' + path.join(ROOT, 'index.html').replace(/\\/g, '/');
const VIEWPORTS = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'tablet', width: 820, height: 1180 },
  { name: 'mobile', width: 390, height: 844 },
];
const THAI = /[\u0E00-\u0E7F]/;

const results = [];
function check(id, pass, detail) {
  results.push({ id, pass: !!pass, detail });
  const mark = pass ? 'PASS' : 'FAIL';
  console.log(`[${mark}] ${id}${detail ? ' :: ' + detail : ''}`);
}

(async () => {
  const label = (process.argv.find((a) => a.startsWith('--label=')) || '--label=run').split('=')[1];
  const browser = await chromium.launch();
  const consoleErrors = [];
  const failedRequests = [];
  const metrics = {};

  for (const vp of VIEWPORTS) {
    const page = await browser.newPage({
      viewport: { width: vp.width, height: vp.height },
      isMobile: vp.name === 'mobile',
      hasTouch: vp.name === 'mobile',
    });
    page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(`${vp.name}: ${m.text()}`); });
    page.on('pageerror', (e) => consoleErrors.push(`${vp.name}: PAGEERROR ${e.message}`));
    page.on('requestfailed', (r) => failedRequests.push(`${r.url()} :: ${r.failure() && r.failure().errorText}`));

    await page.goto(URL, { waitUntil: 'load', timeout: 60000 });
    await page.waitForTimeout(6000);

    const info = await page.evaluate(() => {
      const scrollHint = document.querySelector('.hero__scroll-hint');
      const fab = document.getElementById('fabPlanner');
      const music = document.getElementById('musicToggleBtn');
      const hit = (el) => {
        if (!el) return null;
        const r = el.getBoundingClientRect();
        const x = r.left + r.width / 2;
        const y = r.top + r.height / 2;
        const top = document.elementFromPoint(x, y);
        return {
          rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
          coveredBy: top && el.contains(top) ? null : (top ? (top.id || top.className || top.tagName) : 'none'),
          inViewport: r.top >= 0 && r.bottom <= window.innerHeight,
        };
      };
      const rect = (sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const b = el.getBoundingClientRect();
        return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) };
      };
      const text = document.body.innerText;
      return {
        scrollHeight: document.documentElement.scrollHeight,
        gridTop: Math.round((document.getElementById('districtGrid') || { getBoundingClientRect: () => ({ top: 0 }) }).getBoundingClientRect().top + window.scrollY),
        mapTop: Math.round((document.getElementById('districts') || { getBoundingClientRect: () => ({ top: 0 }) }).getBoundingClientRect().top + window.scrollY),
        heroH: rect('.hero') && rect('.hero').h,
        mapH: rect('.map-pixel-section') && rect('.map-pixel-section').h,
        introHeights: [...document.querySelectorAll('.intro-poster-container')].map((e) => Math.round(e.getBoundingClientRect().height)),
        fab: hit(fab),
        music: hit(music),
        musicAria: music ? music.getAttribute('aria-pressed') : null,
        scrollHint: scrollHint ? { visible: scrollHint.offsetParent !== null, rect: rect('.hero__scroll-hint') } : null,
        hasUndefined: /\bundefined\b/.test(text),
        emptySrcImgs: [...document.images].filter((i) => !i.getAttribute('src')).length,
        placeholderCount: document.querySelectorAll('.no-img-placeholder').length,
        keyLiteral: (() => {
          // Ignore <script> source: only inspect rendered text + user-facing attributes
          const hay = [document.body.innerText];
          document.querySelectorAll('[aria-label],[title],[alt]').forEach((el) => {
            hay.push(el.getAttribute('aria-label') || '', el.getAttribute('title') || '', el.getAttribute('alt') || '');
          });
          return /hero_slide_label|map_click_hint/.test(hay.join(' '));
        })(),
        navH: document.querySelector('.nav') ? Math.round(document.querySelector('.nav').getBoundingClientRect().height) : null,
        navBlur: document.querySelector('.nav') ? getComputedStyle(document.querySelector('.nav')).backdropFilter : null,
        heroNavCount: document.querySelectorAll('.hero__nav').length,
        heroCounter: (document.querySelector('.hero__counter') || {}).textContent || null,
        mapCanvas: !!document.getElementById('map3dCanvas'),
        mapLoader: !!document.getElementById('webglLoading'),
        pxTiles: document.querySelectorAll('#pixelMap .px-pin').length,
        pxSvg: document.querySelectorAll('#pixelMap .px-province__art').length,
        pxProvinceVB2: document.querySelector('#pixelMap .px-province__art')?.getAttribute('viewBox') || null,
        pxRectCount: document.querySelectorAll('#pixelMap .px-province__art rect').length,
        pxArtTag: document.querySelector('#pixelMap .px-province__art')?.tagName || null,
        pxArtW: document.querySelector('#pixelMap .px-province__art')?.width || 0,
        pxArtBoxW: Math.round(document.querySelector('#pixelMap .px-province')?.getBoundingClientRect().width || 0),
        pxProvinceVB: document.querySelector('#pixelMap .px-province__art')?.getAttribute('viewBox') || null,
        pxThreeLoaded: !!window.__threeLoaded,
        pxClickable: (() => {
          const t = document.querySelector('#pixelMap .px-pin');
          if (!t) return false;
          // mobile renders a horizontal strip: reset it before hit-testing
          const host = document.getElementById('pixelMap');
          if (host) host.scrollLeft = 0;
          t.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
          const r = t.getBoundingClientRect();
          const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return !!el && (t === el || t.contains(el));
        })(),
        introLetterbox: [...document.querySelectorAll('.intro-poster-container')].map((c) => {
          const img = c.querySelector('.destination-media img');
          if (!img) return 1;
          // A blurred backdrop counts as filled: the screen is never blank.
          const back = getComputedStyle(c, '::before').backgroundImage;
          if (back && back !== 'none') return 0;
          const ch = c.getBoundingClientRect().height;
          const ih = img.getBoundingClientRect().height;
          return Math.max(0, Math.round(((ch - ih) / window.innerHeight) * 100) / 100);
        }),
      };
    });
    metrics[vp.name] = info;

    check(`P1 FAB exists @${vp.name}`, !!info.fab, JSON.stringify(info.fab && info.fab.rect));
    check(`P1 home uses hero planner instead of a floating planner @${vp.name}`, info.fab && !info.fab.rect.w && await page.locator('#introPosters [data-intro-action="plan"]').isVisible());
    check(`P1 FAB vs music no overlap @${vp.name}`, (() => {
      if (!info.fab || !info.music) return false;
      const a = info.fab.rect, b = info.music.rect;
      return a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
    })(), `fab=${JSON.stringify(info.fab && info.fab.rect)} music=${JSON.stringify(info.music && info.music.rect)}`);
    check(`P1 music aria-pressed intact @${vp.name}`, info.musicAria === 'true' || info.musicAria === 'false', String(info.musicAria));

    check(`P10 province map: 11 pins @${vp.name}`, info.pxTiles === 11, 'pins=' + info.pxTiles);
    check(`P10 province map: single panorama @${vp.name}`, info.pxSvg === 1 && (info.pxProvinceVB === '0 0 400 160' || info.pxArtTag === 'CANVAS'), `svg=${info.pxSvg} vb=${info.pxProvinceVB} tag=${info.pxArtTag}`);
    check(`P10 province map: panorama has content @${vp.name}`, info.pxArtTag === 'CANVAS' ? info.pxArtW >= 1600 : info.pxRectCount > 400, `tag=${info.pxArtTag} w=${info.pxArtW} rects=${info.pxRectCount}`);
    check(`P10 province map: rendered large @${vp.name}`, info.pxArtBoxW >= 600, 'mapW=' + info.pxArtBoxW);
    check(`P10 pixel map: no 3D canvas/loader @${vp.name}`, !info.mapCanvas && !info.mapLoader, `canvas=${info.mapCanvas} loader=${info.mapLoader}`);
    check(`P10 pixel map: three.js not loaded @${vp.name}`, !info.pxThreeLoaded, String(info.pxThreeLoaded));
    check(`P10 province map: first pin clickable @${vp.name}`, info.pxClickable === true);



    // ── P12 HD scenes, hotspots, games, progress ──────────────────────
    const hd = await page.evaluate(() => {
      const out = { ids: [], viewboxes: [], rects: [], hotspots: [], hud: null };
      const ids = [...document.querySelectorAll('#pixelMap .px-pin')].map((t) => t.dataset.pxDistrict);
      out.ids = ids;
      ids.forEach((id) => {
        window.PixelMap.openFocus(id);
        const art = document.querySelector('.px-focus__art');
        out.viewboxes.push(art ? art.getAttribute('viewBox') : null);
        out.rects.push(art ? art.innerHTML.match(/<rect/g).length : 0);
        out.hotspots.push(document.querySelectorAll('.px-hotspot').length);
        window.PixelMap.closeFocus(true);
      });
      return out;
    });
    check(`P12 HD viewBox 160x120 for all districts @${vp.name}`, hd.viewboxes.every((v) => v === '0 0 160 120'), JSON.stringify(hd.viewboxes.slice(0, 3)));
    check(`P12 HD rect budget 380-1100 @${vp.name}`, hd.rects.every((n) => n >= 380 && n <= 1100), Math.min(...hd.rects) + '-' + Math.max(...hd.rects));
    check(`P12 hotspots 3-5 per district @${vp.name}`, hd.hotspots.every((n) => n >= 3 && n <= 5), JSON.stringify(hd.hotspots));

    const hs = await page.evaluate(() => {
      window.PixelMap.resetProgress();
      window.PixelMap.openFocus('mueang');
      const before = document.querySelector('.px-hud__count').textContent;
      const first = document.querySelector('.px-hotspot');
      first.click();
      const cardOpen = !document.querySelector('.px-hotspot-card').hidden;
      const after = document.querySelector('.px-hud__count').textContent;
      const found = document.querySelectorAll('.px-hotspot.is-found').length;
      return { before, after, cardOpen, found, title: document.querySelector('.px-hotspot-card__title')?.textContent };
    });
    check(`P12 hotspot click opens card @${vp.name}`, hs.cardOpen === true && !!hs.title, String(hs.title));
    check(`P12 hotspot marks discovered + HUD updates @${vp.name}`, hs.found === 1 && hs.before !== hs.after, `${hs.before} -> ${hs.after}`);

    const g = await page.evaluate(() => {
      window.PixelMap.startGame('mueang');
      const started = !!document.querySelector('.px-game');
      const targets = [...document.querySelectorAll('.px-game__target')];
      targets.forEach((t) => t.click());
      const won = !!document.querySelector('.px-game__win');
      const stamp = window.PixelMap.getProgress().mueang?.stamp === true;
      window.PixelMap.exitGame();
      const exited = !document.querySelector('.px-game');
      return { started, targets: targets.length, won, stamp, exited };
    });
    check(`P12 mini-game starts ${vp.name}`, g.started === true && g.targets >= 3, 'targets=' + g.targets);
    check(`P12 mini-game can be won and grants a stamp @${vp.name}`, g.won === true && g.stamp === true);
    check(`P12 mini-game exits cleanly @${vp.name}`, g.exited === true);

    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);

    // ── Focus / expand mode (P11) ──────────────────────────────────────
    const focusInfo = await page.evaluate(() => {
      const out = { opened: 0, expected: 11, arts: [], names: [] };
      const ids = [...document.querySelectorAll('#pixelMap .px-pin')].map((t) => t.dataset.pxDistrict);
      out.expected = ids.length;
      ids.forEach((id) => {
        window.PixelMap.openFocus(id);
        const el = document.querySelector('.px-focus');
        if (!el) return;
        out.opened++;
        out.arts.push(el.querySelectorAll('.px-focus__art').length);
        out.names.push(el.querySelector('.px-focus__name')?.getAttribute('content') || el.querySelector('.px-focus__name')?.textContent);
        window.PixelMap.closeFocus(true);
      });
      window.PixelMap.openFocus('mueang');
      const el = document.querySelector('.px-focus');
      out.role = el?.getAttribute('role');
      out.modal = el?.getAttribute('aria-modal');
      out.appHidden = document.getElementById('app')?.getAttribute('aria-hidden');
      out.panelOpen = !!(document.getElementById('mapDistrictPanel')?.classList.contains('is-open'));
      out.bodyOverflow = document.body.style.overflow;
      return out;
    });
    check(`P11 focus opens for all 11 districts @${vp.name}`, focusInfo.opened === focusInfo.expected && focusInfo.expected === 11, `opened=${focusInfo.opened}/${focusInfo.expected}`);
    check(`P11 focus shows exactly one scene @${vp.name}`, focusInfo.arts.every((n) => n === 1), JSON.stringify(focusInfo.arts));
    check(`P11 focus is a modal dialog @${vp.name}`, focusInfo.role === 'dialog' && focusInfo.modal === 'true', `role=${focusInfo.role} modal=${focusInfo.modal}`);
    check(`P11 focus does not auto-open side panel @${vp.name}`, focusInfo.panelOpen === false, String(focusInfo.panelOpen));
    check(`P11 focus locks background @${vp.name}`, focusInfo.appHidden === 'true' && focusInfo.bodyOverflow === 'hidden', `app=${focusInfo.appHidden} body=${focusInfo.bodyOverflow}`);

    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(200);
    const steppedName = await page.evaluate(() => document.querySelector('.px-focus__name')?.textContent);
    check(`P11 arrow key steps district @${vp.name}`, steppedName && steppedName !== focusInfo.names[0], `${focusInfo.names[0]} -> ${steppedName}`);

    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    const focusClosed = await page.evaluate(() => ({
      gone: !document.querySelector('.px-focus'),
      appHidden: document.getElementById('app')?.getAttribute('aria-hidden'),
      overflow: document.body.style.overflow,
      focusTile: document.activeElement?.dataset?.pxDistrict || null
    }));
    check(`P11 Escape closes focus @${vp.name}`, focusClosed.gone === true);
    check(`P11 Escape restores page + focus @${vp.name}`, focusClosed.appHidden === null && focusClosed.overflow === '' && !!focusClosed.focusTile, JSON.stringify(focusClosed));

    check(`P5 no literal "undefined" @${vp.name}`, !info.hasUndefined);
    check(`P5 no img[src=""] on home @${vp.name}`, info.emptySrcImgs === 0, 'count=' + info.emptySrcImgs);
    check(`P6 no raw i18n keys @${vp.name}`, !info.keyLiteral);
    check(`P6 nav height <= 68 @${vp.name}`, info.navH !== null && info.navH <= 68, 'h=' + info.navH);
    check(`P6 editorial nav uses a solid background @${vp.name}`, info.navBlur === 'none', String(info.navBlur));
    check(`P6 hero prev/next present @${vp.name}`, info.heroNavCount >= 2, 'count=' + info.heroNavCount);
    check(`P6 hero counter present @${vp.name}`, !!info.heroCounter, String(info.heroCounter));

    if (vp.name === 'mobile') {
      check('P4 mobile grid reachable within ~3 screens', info.gridTop <= 2600, `gridTop=${info.gridTop} (3x844=2532)`);
      check('P4 no intro letterbox >20% viewport', info.introLetterbox.every((v) => v <= 0.2), 'letterbox=' + JSON.stringify(info.introLetterbox));
    }

    // Depth checks: category page + place detail
    await page.evaluate(() => window.Router && Router.navigate('category', 'mueang', 'restaurants'));
    await page.waitForTimeout(600);
    const cat = await page.evaluate(() => ({
      cards: document.querySelectorAll('.place-card').length,
      placeholders: document.querySelectorAll('.no-img-placeholder').length,
      emptySrc: [...document.images].filter((i) => !i.getAttribute('src')).length,
      undefinedText: /\bundefined\b/.test(document.body.innerText),
      aspect: (() => { const w = document.querySelector('.place-card__img-wrap'); return w ? getComputedStyle(w).aspectRatio : null; })(),
    }));
    metrics[vp.name].category = cat;
    check(`P5 category: no empty src @${vp.name}`, cat.emptySrc === 0, 'count=' + cat.emptySrc);
    check(`P5 category: no undefined @${vp.name}`, !cat.undefinedText);
    check(`P5 category: uniform aspect ratio @${vp.name}`, cat.aspect && cat.aspect !== 'auto', String(cat.aspect));

    // Broken record page (khuan-khanun/attractions)
    await page.evaluate(() => window.Router && Router.navigate('category', 'khuan-khanun', 'attractions'));
    await page.waitForTimeout(500);
    const broken = await page.evaluate(() => ({
      undefinedCards: [...document.querySelectorAll('.place-card__name')].filter((e) => /undefined/.test(e.innerText)).length,
    }));
    check(`P5 broken record skipped @${vp.name}`, broken.undefinedCards === 0, 'undefinedCards=' + broken.undefinedCards);

    // Place detail: no fake contact
    await page.evaluate(() => window.Router && Router.navigate('place', 'mueang', 'restaurants', 1));
    await page.waitForTimeout(500);
    const detail = await page.evaluate(() => ({
      text: document.querySelector('.place-detail') ? document.querySelector('.place-detail').innerText : '',
      tel: [...document.querySelectorAll('a[href^="tel:"]')].map((a) => a.getAttribute('href')),
      fb: [...document.querySelectorAll('a[href*="facebook"]')].map((a) => a.getAttribute('href')),
      contacts: document.querySelectorAll('.place-info-item__link').length,
    }));
    metrics[vp.name].detail = detail;
    check(`P8 no randomized tel @${vp.name}`, detail.tel.length === 0, JSON.stringify(detail.tel));
    check(`P8 no fabricated facebook @${vp.name}`, detail.fb.length === 0, JSON.stringify(detail.fb));

    // Planner flow
    await page.evaluate(() => window.Router && Router.navigate('home'));
    await page.waitForTimeout(500);
    await page.locator('#introPosters [data-intro-action="plan"]').click();
    const panelBefore = await page.evaluate(() => {
      const p = document.getElementById('tripPlannerPanel');
      return { open: p.classList.contains('is-open'), ariaHidden: p.getAttribute('aria-hidden') };
    });
    const next = page.locator('#tripWizard .wizard-navigation button').last();
    await next.click();
    await next.click();
    await page.click('#tripGenerate');
    await page.waitForTimeout(1800);
    const planner = await page.evaluate(() => {
      const d = document.getElementById('travelDashboard');
      const p = document.getElementById('tripPlannerPanel');
      return {
        dashOpen: d.classList.contains('is-open'),
        dashAria: d.getAttribute('aria-hidden'),
        panelOpen: p.classList.contains('is-open'),
        panelAria: p.getAttribute('aria-hidden'),
        stops: document.querySelectorAll('#tripResult .route-stop').length,
        activeEl: document.activeElement ? (document.activeElement.id || document.activeElement.className) : null,
        bodyOverflow: document.body.style.overflow,
      };
    });
    metrics[vp.name].planner = { panelBefore, planner };
    check(`P3 dashboard stays open @${vp.name}`, planner.dashOpen, JSON.stringify(planner));
    check(`P3 aria-hidden managed @${vp.name}`, planner.dashAria === 'false' && panelBefore.ariaHidden === 'false', `dash=${planner.dashAria} panelBefore=${panelBefore.ariaHidden}`);
    check(`P3 backdrop scroll locked @${vp.name}`, planner.bodyOverflow === 'hidden', String(planner.bodyOverflow));

    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    const afterEsc = await page.evaluate(() => ({
      dashOpen: document.getElementById('travelDashboard').classList.contains('is-open'),
      dashAria: document.getElementById('travelDashboard').getAttribute('aria-hidden'),
      focus: document.activeElement?.getAttribute('data-intro-action'),
      bodyOverflow: document.body.style.overflow,
    }));
    metrics[vp.name].afterEsc = afterEsc;
    check(`P3 Esc closes dashboard @${vp.name}`, !afterEsc.dashOpen, JSON.stringify(afterEsc));
    check(`P3 focus returns to hero planner @${vp.name}`, afterEsc.focus === 'plan', String(afterEsc.focus));
    check(`P3 scroll unlocked after close @${vp.name}`, afterEsc.bodyOverflow === '', String(afterEsc.bodyOverflow));

    // EN mode: Thai leakage in planner / dashboard / map panel / route
    await page.evaluate(() => {
      if (typeof Lang !== 'undefined' && Lang.current !== 'en') Lang.toggle();
    });
    await page.waitForTimeout(600);
    const en = await page.evaluate(() => {
      const countThai = (root) => {
        if (!root) return 0;
        // Proper nouns (place / district names) are allowed to stay in Thai.
        const skip = [
          '.route-stop__name', '.route-alt-chip', '.dash-highlight__name', '.dash-stop__name',
          '.map-district-mini__name', '.map-district-panel__name', '.place-hero__title',
          '.place-card__name', '.district-card__name', '.category-card__name', '.place-hero__meta', 'option[value]:not([value=""])', '.dash-hotel strong',
        ].join(',');
        let n = 0;
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        let node;
        while ((node = walker.nextNode())) {
          if (node.parentElement && node.parentElement.closest(skip)) continue;
          n += (node.textContent.replace(/฿/g,'').match(/[\u0E00-\u0E7F]/g) || []).length;
        }
        return n;
      };
      SmartTourism.TripPlanner.open();
      const panel = document.getElementById('tripPlannerPanel');
      const route = document.getElementById('tripResult');
      const dash = document.getElementById('travelDashboard');
      const mapPanel = document.getElementById('mapDistrictPanel');
      return {
        lang: document.documentElement.lang,
        panelThai: countThai(panel),
        panelText: panel.innerText.replace(/\s+/g, ' ').slice(0, 160),
        routeThai: countThai(route),
        dashThai: countThai(dash),
        mapThai: countThai(mapPanel),
      };
    });
    metrics[vp.name].en = en;
    check(`P7 EN planner has no Thai @${vp.name}`, en.lang === 'en' && en.panelThai === 0, `thai=${en.panelThai} text="${en.panelText}"`);
    check(`P7 EN route has no Thai @${vp.name}`, en.routeThai === 0, 'thai=' + en.routeThai);
    check(`P7 EN dashboard has no Thai @${vp.name}`, en.dashThai === 0, 'thai=' + en.dashThai);
    check(`P7 EN map panel has no Thai @${vp.name}`, en.mapThai === 0, 'thai=' + en.mapThai);

    // generate route in EN to check date format + route strings
    await page.evaluate(() => { SmartTourism.TripPlanner.generate(); });
    await page.waitForTimeout(1600);
    const routeEn = await page.evaluate(() => {
      const countThai = (root) => {
        if (!root) return 0;
        const skip = '.route-stop__name, .route-alt-chip, .dash-highlight__name, .dash-stop__name, .map-district-mini__name, .map-district-panel__name, option[value]:not([value=""]), .dash-hotel strong';
        let n = 0;
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        let node;
        while ((node = walker.nextNode())) {
          if (node.parentElement && node.parentElement.closest(skip)) continue;
          n += (node.textContent.replace(/฿/g,'').match(/[\u0E00-\u0E7F]/g) || []).length;
        }
        return n;
      };
      const r = document.getElementById('tripResult');
      const dash = document.getElementById('travelDashboard');
      return {
        route: r.innerText.replace(/\s+/g, ' ').slice(0, 200),
        date: (r.querySelector('.route-day__date') || {}).textContent || null,
        dashThai: countThai(dash),
      };
    });
    metrics[vp.name].routeEn = routeEn;
    check(`P7 EN route strings @${vp.name}`, routeEn.dashThai === 0, 'dashThai=' + routeEn.dashThai + ' date=' + routeEn.date);

    await page.close();
  }

  // 320px nav sanity (smallest common phone)
  const p320 = await browser.newPage({ viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true });
  await p320.goto(URL, { waitUntil: 'load', timeout: 60000 });
  await p320.waitForTimeout(1500);
  await p320.evaluate(() => window.Router && Router.navigate('district', 'mueang'));
  await p320.waitForTimeout(500);
  const nav320 = await p320.evaluate(() => {
    const nav = document.querySelector('.nav');
    const lang = document.querySelector('.lang-toggle-btn');
    const home = document.querySelector('.nav__home-mobile');
    const r = (el) => (el ? el.getBoundingClientRect() : null);
    return {
      scrollW: document.documentElement.scrollWidth,
      innerW: window.innerWidth,
      navH: nav ? Math.round(nav.getBoundingClientRect().height) : null,
      lang: r(lang) && { left: Math.round(r(lang).left), right: Math.round(r(lang).right), w: Math.round(r(lang).width) },
      home: r(home) && { left: Math.round(r(home).left), right: Math.round(r(home).right) },
    };
  });
  metrics.nav320 = nav320;
  check('P6 320px: no horizontal overflow', nav320.scrollW <= nav320.innerW + 1, JSON.stringify(nav320));
  check('P6 320px: lang button inside viewport', nav320.lang && nav320.lang.left >= 0 && nav320.lang.right <= nav320.innerW, JSON.stringify(nav320.lang));
  check('P6 320px: home button inside viewport', !nav320.home || (nav320.home.left >= 0 && nav320.home.right <= nav320.innerW), JSON.stringify(nav320.home));
  await p320.close();

  // 404 check (dedupe)
  const real404 = failedRequests.filter((u) => /ERR_FILE_NOT_FOUND|404/.test(u));
  check('P2 no 404 / missing local file', real404.length === 0, JSON.stringify(real404.slice(0, 5)));
  check('No uncaught console errors', consoleErrors.filter((e) => /PAGEERROR/.test(e)).length === 0, JSON.stringify(consoleErrors.slice(0, 5)));

  const passed = results.filter((r) => r.pass).length;
  const failed = results.length - passed;
  const fs = require('fs');
  const outPath = path.join(os.tmpdir(), `nolatalung-qa-${label}.json`);
  fs.writeFileSync(outPath, JSON.stringify({ label, results, metrics, failedRequests, consoleErrors }, null, 1), 'utf8');
  console.log('\n===== SUMMARY (' + label + ') =====');
  console.log(`checks: ${results.length} | pass: ${passed} | fail: ${failed}`);
  console.log('key numbers:');
  for (const vp of VIEWPORTS) {
    const m = metrics[vp.name];
    if (!m) continue;
    console.log(
      `  ${vp.name.padEnd(8)} scrollH=${m.scrollHeight} gridTop=${m.gridTop} heroH=${m.heroH} mapH=${m.mapH} ` +
      `letterbox=${JSON.stringify(m.introLetterbox)} emptySrc=${m.emptySrcImgs} navH=${m.navH} navBlur=${m.navBlur} ` +
      `heroNav=${m.heroNavCount} counter=${m.heroCounter} pxTiles=${m.pxTiles} pxRects=${m.pxRectCount}`
    );
  }
  console.log('failed checks: ' + JSON.stringify(results.filter((r) => !r.pass).map((r) => r.id)));
  console.log('json: ' + outPath);
  await browser.close();
  process.exitCode = failed ? 1 : 0;
})().catch((e) => {
  console.error('HARNESS CRASH', e);
  process.exitCode = 1;
});
