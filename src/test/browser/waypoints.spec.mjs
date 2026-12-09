import test from 'node:test';
import assert from 'node:assert/strict';

const { openFixture, assertCleanLoad, closeBrowser } = await import(process.env.JWEBMP_BROWSER_HARNESS);
const dir = process.env.PLUGIN_DIR;

test.after(closeBrowser);

/** Scrolls and waits until the waypoints scroll handling (animation frame based) has run. */
async function scrollTo(f, y) {
  await f.page.evaluate((to) => window.scrollTo(0, to), y);
  await f.page.waitForFunction((to) => Math.abs(window.scrollY - to) < 1, y);
  await f.page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 50)))));
}
const log = (f) => f.page.evaluate(() => window.__log.slice());

test('the library loads after jQuery, registers the jQuery adapter and the page has a clean console', async () => {
  const f = await openFixture(dir, 'waypoints');
  try {
    assertCleanLoad(f);
    const info = await f.page.evaluate(() => ({ framework: Waypoint.Adapter.name || typeof Waypoint.Adapter, adapter: typeof jQuery.fn.waypoint, jq: jQuery.fn.jquery, waypoints: Object.keys(window.__wps) }));
    assert.equal(info.adapter, 'function');
    assert.match(info.jq, /^4\./);
    assert.deepEqual(info.waypoints, ['top', 'half', 'px']);
    assert.deepEqual(await log(f), [], 'nothing fires before the page is scrolled');
  } finally { await f.close(); }
});

test('the handler gets the scroll direction at the trigger point: down when passed, up when scrolled back', async () => {
  const f = await openFixture(dir, 'waypoints');
  try {
    assertCleanLoad(f);
    await scrollTo(f, 1100);
    assert.deepEqual(await log(f), [], 'the marker at y=1200 is still below the top of the viewport');
    await scrollTo(f, 1300);
    assert.deepEqual(await log(f), ['top:down']);
    await scrollTo(f, 1350);
    assert.deepEqual(await log(f), ['top:down'], 'scrolling on past the point does not fire again');
    await scrollTo(f, 1000);
    assert.deepEqual(await log(f), ['top:down', 'top:up']);
    assert.deepEqual(f.pageErrors, []);
  } finally { await f.close(); }
});

test('offset as a percentage of the viewport and as pixels move the trigger point', async () => {
  const f = await openFixture(dir, 'waypoints');
  try {
    assertCleanLoad(f);
    // the markers sit 1200, 2450 and 3700 below the 8px body margin
    const points = await f.page.evaluate(() => ({ top: __wps.top.triggerPoint, half: __wps.half.triggerPoint, px: __wps.px.triggerPoint, vh: innerHeight }));
    assert.equal(points.top, 1208);
    assert.equal(points.half, 2458 - Math.round(points.vh * 0.5));
    assert.equal(points.px, 3708 - 100);
    await scrollTo(f, points.half - 20);
    assert.ok(!(await log(f)).includes('half:down'));
    await scrollTo(f, points.half + 20);
    assert.ok((await log(f)).includes('half:down'));
    await scrollTo(f, 3598);
    assert.ok(!(await log(f)).includes('px:down'));
    await scrollTo(f, 3618);
    assert.ok((await log(f)).includes('px:down'));
  } finally { await f.close(); }
});

test('a resize recomputes percentage offsets', async () => {
  const f = await openFixture(dir, 'waypoints');
  try {
    assertCleanLoad(f);
    const before = await f.page.evaluate(() => __wps.half.triggerPoint);
    await f.page.setViewportSize({ width: 1000, height: 400 });
    await f.page.waitForFunction((was) => __wps.half.triggerPoint !== was, before, { timeout: 3000 });
    assert.equal(await f.page.evaluate(() => __wps.half.triggerPoint), 2458 - 200);
    assert.deepEqual(f.pageErrors, []);
  } finally { await f.close(); }
});

test('disable() stops the handler without removing the waypoint, enable() brings it back', async () => {
  const f = await openFixture(dir, 'waypoints');
  try {
    assertCleanLoad(f);
    await f.page.evaluate(() => __wps.top.disable());
    await scrollTo(f, 1300);
    assert.deepEqual(await log(f), [], 'a disabled waypoint does not fire');
    await scrollTo(f, 1000);
    await f.page.evaluate(() => __wps.top.enable());
    await scrollTo(f, 1300);
    assert.deepEqual(await log(f), ['top:down'], 'enabled again it fires on the next pass');
    assert.equal(await f.page.evaluate(() => __wps.top.enabled), true);
    assert.deepEqual(f.pageErrors, []);
  } finally { await f.close(); }
});

test('destroy() stops the handler for good and leaves the others working', async () => {
  const f = await openFixture(dir, 'waypoints');
  try {
    assertCleanLoad(f);
    await f.page.evaluate(() => __wps.top.destroy());
    await scrollTo(f, 1300);
    await scrollTo(f, 1000);
    await scrollTo(f, 1300);
    assert.deepEqual(await log(f), [], 'a destroyed waypoint never fires');
    assert.equal(await f.page.evaluate(() => Waypoint.Context.findByElement(window).waypoints ? 'ok' : 'none'), 'ok');
    await scrollTo(f, 3618);
    assert.ok((await log(f)).includes('px:down'), 'the other waypoints are unaffected');
    // destroying twice is harmless
    await f.page.evaluate(() => __wps.top.destroy());
    assert.deepEqual(f.pageErrors, []);
  } finally { await f.close(); }
});

test('destroyAll() and disableAll()/enableAll() act on every waypoint', async () => {
  const f = await openFixture(dir, 'waypoints');
  try {
    assertCleanLoad(f);
    await f.page.evaluate(() => Waypoint.disableAll());
    await scrollTo(f, 3700);
    assert.deepEqual(await log(f), []);
    await scrollTo(f, 0);
    await f.page.evaluate(() => { Waypoint.enableAll(); Waypoint.destroyAll(); });
    await scrollTo(f, 3700);
    await scrollTo(f, 0);
    assert.deepEqual(await log(f), [], 'nothing fires after destroyAll');
    assert.deepEqual(f.pageErrors, []);
  } finally { await f.close(); }
});

test('invalid use fails with a clear error and selecting nothing is harmless', async () => {
  const f = await openFixture(dir, 'waypoints-none');
  try {
    assertCleanLoad(f);
    const results = await f.page.evaluate(() => {
      const out = {};
      const attempt = (name, fn) => { try { out[name] = fn(); } catch (e) { out[name] = 'threw: ' + e.message; } };
      attempt('noOptions', () => new Waypoint());
      attempt('noElement', () => new Waypoint({ handler() {} }));
      attempt('noHandler', () => new Waypoint({ element: document.getElementById('t1') }));
      attempt('emptySelection', () => $('#does-not-exist').waypoint(() => {}).length);
      attempt('unknownOffsetAlias', () => new Waypoint({ element: document.getElementById('t1'), handler() {}, offset: 'nonsense' }).options.offset);
      return out;
    });
    assert.match(results.noOptions, /^threw: No options passed/);
    assert.match(results.noElement, /^threw: No element option passed/);
    assert.match(results.noHandler, /^threw: No handler option passed/);
    assert.equal(results.emptySelection, 0);
    assert.equal(results.unknownOffsetAlias, 'nonsense', 'unknown offset strings are kept, not rejected');
    assert.deepEqual(f.pageErrors, []);
  } finally { await f.close(); }
});

test('the context option scrolls a container instead of the window', async () => {
  const f = await openFixture(dir, 'waypoints-none');
  try {
    assertCleanLoad(f);
    await f.page.evaluate(() => {
      const box = document.createElement('div');
      box.id = 'box';
      box.style.cssText = 'height:100px;overflow:auto;position:fixed;top:0;right:0;width:200px';
      box.innerHTML = '<div style="height:400px"></div><div id="inner" style="height:20px">x</div><div style="height:400px"></div>';
      document.body.appendChild(box);
      window.__wps = { inner: $('#inner').waypoint(function (d) { window.__log.push('inner:' + d); }, { context: '#box', offset: 'bottom-in-view' })[0] };
    });
    await f.page.evaluate(() => { document.getElementById('box').scrollTop = 380; });
    await f.page.waitForFunction(() => window.__log.length > 0, undefined, { timeout: 3000 });
    assert.deepEqual(await log(f), ['inner:down']);
    assert.equal(await f.page.evaluate(() => window.scrollY), 0, 'the window itself did not scroll');
    assert.deepEqual(f.pageErrors, []);
  } finally { await f.close(); }
});

test('without jquery.waypoints.js the page script fails loudly (regression guard)', async () => {
  const f = await openFixture(dir, 'waypoints', {
    extraRoutes: { '/node_modules/waypoints/lib/jquery.waypoints.js': (req, res) => { res.writeHead(404); res.end('gone'); return true; } },
  });
  try {
    assert.ok(f.pageErrors.some((e) => /waypoint/i.test(e)), 'a missing library must surface as a page error: ' + JSON.stringify(f.pageErrors));
  } finally { await f.close(); }
});

test('without jQuery the library fails loudly (regression guard for the jquery dependency)', async () => {
  const f = await openFixture(dir, 'waypoints', {
    jwScript: false,
    extraRoutes: { '/node_modules/jquery/dist/jquery.js': (req, res) => { res.writeHead(404); res.end('gone'); return true; } },
  });
  try {
    assert.ok(f.pageErrors.length > 0, 'waypoints needs jQuery: ' + JSON.stringify(f.pageErrors));
  } finally { await f.close(); }
});

test('jQuery 4 removed jQuery.isFunction, which waypoints 4.0.1 still calls: it works only through jQuery Migrate', async () => {
  // with Migrate (as the jquery plugin registers it) the page works and Migrate logs the removed API
  const f = await openFixture(dir, 'waypoints');
  try {
    assertCleanLoad(f);
    assert.ok(f.consoleMessages.some((m) => /jQuery\.isFunction\(\) is removed/.test(m)), 'Migrate is what keeps waypoints working: ' + JSON.stringify(f.consoleMessages));
  } finally { await f.close(); }
  // without Migrate the adapter cannot even register a waypoint
  const g = await openFixture(dir, 'waypoints', {
    extraRoutes: { '/node_modules/jquery-migrate/dist/jquery-migrate.js': (req, res) => { res.writeHead(200, { 'content-type': 'text/javascript' }); res.end(''); return true; } },
  });
  try {
    assert.ok(g.pageErrors.some((e) => /isFunction/.test(e)), 'expected the removed isFunction to break the page script: ' + JSON.stringify(g.pageErrors));
  } finally { await g.close(); }
});
