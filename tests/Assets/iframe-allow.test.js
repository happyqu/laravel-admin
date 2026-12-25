const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { JSDOM, VirtualConsole } = require('jsdom');

const root = path.join(__dirname, '../..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const jquery = read('resources/assets/AdminLTE/plugins/jQuery/jQuery-2.1.4.min.js');
const tabs = read('resources/assets/iframe-tabs/bootstrap-tab.js');

function page() {
    const dom = new JSDOM(
        '<!doctype html><html><body><div class="menuTabs page-tabs-content"></div><div id="tab-content"></div></body></html>',
        { url: 'http://localhost/admin', runScripts: 'outside-only', virtualConsole: new VirtualConsole() }
    );
    const window = dom.window;
    window.use_icon = false;
    window.layer = { load: () => 1, close() {} };
    window.eval(jquery);
    window.eval(tabs);

    return window;
}

test('tab iframes use the browser default permissions policy', () => {
    const window = page();

    window.addTabs({ id: 'users', url: 'users', title: 'Users' });

    const iframe = window.document.querySelector('#tab-content iframe');
    assert.ok(iframe, 'the tab iframe is created');
    assert.equal(iframe.hasAttribute('allow'), false);
    window.close();
});

test('tab iframes request the saved columns on open and use the latest choices on forced refresh', t => {
    const window = page();
    t.after(() => window.close());
    const script = read('resources/views/partials/grid-column-preferences.blade.php').match(/<script>([\s\S]*?)<\/script>/)[1];
    window.eval(script.replace('@json($columnPreferenceAccount)', '"1"')
        .replace("@json(request()->isMethod('GET'))", 'false'));
    const url = new window.URL('http://localhost/admin/users');
    window.adminGridColumns.save(url, '_columns_default', ['name']);
    window.addTabs({ id: 'users', url: url.href, urlType: 'absolute', title: 'Users' });

    const iframe = window.document.querySelector('#tab-content iframe');
    assert.equal(new URL(iframe.src).searchParams.get('_columns_default'), 'name');
    window.adminGridColumns.save(url, '_columns_default', ['email']);
    window.refreshTabById('users', true);
    assert.equal(new URL(iframe.src).searchParams.get('_columns_default'), 'email');
});

test('double-click reloads the current page after returning from page two', async t => {
    const w = page();
    t.after(() => w.close());
    await new Promise(resolve => w.$(() => resolve()));
    w.addTabs({ id: 'users', url: '/users?page=2', urlType: 'absolute', title: 'Users' });
    const frame = w.findIframeById('users')[0];
    const current = frame.contentWindow;
    current.history.pushState(null, '', '/users?page=1&q=active');
    const reloads = [];
    Object.defineProperty(frame, 'contentWindow', {
        configurable: true,
        value: { location: { reload: () => reloads.push(current.location.href) } }
    });
    w.findTabTitle('users').trigger('dblclick');
    delete frame.contentWindow;
    assert.deepEqual(reloads, ['http://localhost/users?page=1&q=active']);
});
