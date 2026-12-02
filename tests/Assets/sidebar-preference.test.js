const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { JSDOM } = require('jsdom');

const read = file => readFileSync(path.join(__dirname, '../..', file), 'utf8');
const jquery = read('resources/assets/AdminLTE/plugins/jQuery/jQuery-2.1.4.min.js');
const adminLTE = read('resources/assets/AdminLTE/dist/js/app.min.js');
const header = read('resources/views/partials/header.blade.php');
const key = 'laravel-admin.sidebar.collapsed./admin.1';
const preference = header.match(/<script>([\s\S]*?)<\/script>/)[1]
    .replace('@json($sidebarStorageKey)', JSON.stringify(key));

async function page(t, { saved, defaultCollapsed = false, width = 1024 } = {}) {
    const { window } = new JSDOM(`<!doctype html>
        <body class="sidebar-mini${defaultCollapsed ? ' sidebar-collapse' : ''}">
            <header class="main-header"><a href="#" data-toggle="offcanvas">Toggle</a></header>
            <aside class="main-sidebar"><section class="sidebar"></section></aside>
            <main class="content-wrapper"></main>
        </body>`, { url: 'https://example.test/admin', runScripts: 'outside-only' });
    t.after(() => window.close());
    const { document, localStorage } = window;
    Object.defineProperty(document.documentElement, 'clientWidth', { get: () => width });
    if (saved !== undefined) {
        localStorage.setItem(key, saved);
    }

    window.eval(jquery);
    const $ = window.jQuery;
    $.fn.tooltip = function () { return this; };
    window.eval(preference);
    const collapsed = () => document.body.classList.contains('sidebar-collapse');
    const initiallyCollapsed = collapsed();
    window.eval(adminLTE);
    await new Promise(resolve => $(resolve));

    return {
        window,
        collapsed,
        initiallyCollapsed,
        saved: () => localStorage.getItem(key),
        toggle: () => document.querySelector('[data-toggle="offcanvas"]').click(),
        resize(nextWidth) {
            width = nextWidth;
            window.dispatchEvent(new window.Event('resize'));
        },
    };
}

test('desktop sidebar restores the last explicit choice before AdminLTE initializes', async t => {
    const expandedByDefault = await page(t);
    assert.equal(expandedByDefault.initiallyCollapsed, false);
    expandedByDefault.toggle();
    assert.equal(expandedByDefault.collapsed(), true);
    assert.equal(expandedByDefault.saved(), 'collapsed');

    const restored = await page(t, { saved: expandedByDefault.saved() });
    assert.equal(restored.initiallyCollapsed, true);
    restored.window.jQuery.AdminLTE.pushMenu.expand();
    assert.equal(restored.saved(), 'collapsed');
    restored.window.jQuery.AdminLTE.pushMenu.collapse();
    restored.toggle();
    assert.equal(restored.collapsed(), false);
    assert.equal(restored.saved(), 'expanded');

    const collapsedByDefault = await page(t, { defaultCollapsed: true });
    assert.equal(collapsedByDefault.initiallyCollapsed, true);
    assert.equal(collapsedByDefault.saved(), null);
    const expanded = await page(t, { defaultCollapsed: true, saved: restored.saved() });
    assert.equal(expanded.initiallyCollapsed, false);
});

test('mobile sidebar toggles preserve the saved desktop choice', async t => {
    const mobile = await page(t, { width: 767, saved: 'collapsed' });
    const { body } = mobile.window.document;
    assert.equal(mobile.initiallyCollapsed, false);
    assert.equal(body.classList.contains('sidebar-open'), false);
    mobile.toggle();
    assert.equal(body.classList.contains('sidebar-open'), true);
    mobile.toggle();
    assert.equal(body.classList.contains('sidebar-open'), false);
    assert.equal(mobile.saved(), 'collapsed');
    mobile.resize(768);
    assert.equal(mobile.collapsed(), true);
});
