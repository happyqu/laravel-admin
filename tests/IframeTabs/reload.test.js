const assert = require('node:assert/strict');
const test = require('node:test');
const { JSDOM } = require('jsdom');
const read = file => require('node:fs').readFileSync(require.resolve('../../resources/' + file), 'utf8');
const view = read('views/iframe-tabs/index/content.blade.php');
const tabs = read('assets/iframe-tabs/bootstrap-tab.js');

function boot(saved, type = 'reload') {
    const { window: w } = new JSDOM(`<title>Admin</title>
        <ul class="sidebar-menu"><li><a href="/a">A</a></li><li><a href="https://example.org/b">B</a></li></ul>
        <div id="tab-menu" class="menuTabs"><div class="page-tabs-content"></div></div><div id="tab-content"></div>`, {
        url: 'https://example.org/admin', runScripts: 'outside-only'
    });
    w.eval(read('assets/AdminLTE/plugins/jQuery/jQuery-2.1.4.min.js'));
    w.performance.getEntriesByType = () => [{ type }];
    w.layer = { load() { return 1; }, close() {} };
    w.use_icon = true;
    w.home_uri = '/dashboard';
    w.pass_urls = ['/auth/logout', '/auth/lock'];
    w.eval(tabs);
    w.eval(view.slice(view.indexOf('window.openTab ='), view.indexOf('if (!window.layer)'))
        .replace(/@json\(trans\(.*?\)\)/, '"error"'));
    w.addTabs({id: '_admin_dashboard', url: '/dashboard', urlType: 'absolute', title: 'Home', activate: false});
    if (saved) w.sessionStorage.setItem('tabs', saved);
    w.rememberIframeTabs('tabs');
    return w;
}

test('reload preserves order, selection and titles and skips closed tabs', () => {
    const w = boot();
    w.openTab('/a?q=1', 'A', 'fa-list', 'a');
    w.openTab('/b', 'B', '', 'b');
    w.openTab('/c', 'C', '', 'c');
    w.activeTabByPageId('a');
    w.closeTabOnly('c');
    w.editTabTitle('b', 'Changed');
    w.dispatchEvent(new w.Event('pagehide'));
    const saved = w.sessionStorage.getItem('tabs');
    w.close();
    const next = boot(saved);
    assert.deepEqual(Array.from(next.document.querySelectorAll('.page_tab_title'), el => el.textContent), ['Home', 'A', 'Changed']);
    assert.equal(next.getActivePageId(), 'a');
    assert.equal(next.findIframeById('a')[0].src, 'https://example.org/a?q=1');
    assert.equal(next.canRemoveTab('a'), true);
    next.close();
    const fresh = boot(saved, 'navigate');
    assert.equal(fresh.$('.menu_tab').length, 1);
    fresh.close();
});

test('reload restores iframe navigation and links both tabs to their original menus', async () => {
    const w = boot();
    w.openTab('/a', 'A', '', '_a');
    w.openTab('/b', 'B', '', '_b');
    w.findIframeById('_b')[0].contentWindow.history.replaceState(null, '', '/b/42?page=3#details');
    w.dispatchEvent(new w.Event('pagehide'));
    const saved = w.sessionStorage.getItem('tabs');
    w.close();

    const next = boot(saved);
    assert.equal(next.findIframeById('_b')[0].src, 'https://example.org/b/42?page=3#details');
    await new Promise(resolve => next.$(() => resolve()));
    assert.equal(next.$('.sidebar-menu li.active').text(), 'B');
    next.findTabTitle('_a').trigger('click');
    assert.equal(next.$('.sidebar-menu li.active').text(), 'A');
    next.close();
});

test('invalid storage and unsafe URLs leave the dashboard available', () => {
    for (const saved of ['{', JSON.stringify({version: 2, tabs: [{id:'x', title:'X', originalUrl:'/a', currentUrl:'javascript:alert(1)'}]})]) {
        const w = boot(saved);
        assert.equal(w.$('.menu_tab').length, 1);
        w.close();
    }
});

function snapshot(w) {
    w.dispatchEvent(new w.Event('pagehide'));
    return w.sessionStorage.getItem('tabs');
}

test('closing the active tab immediately updates the menu and reload snapshot', t => {
    const w = boot();
    t.after(() => w.close());
    w.openTab('/a', 'A');
    w.openTab('/b', 'B');
    w.closeCurrentTab();
    assert.equal(w.getActivePageId(), '_a');
    assert.equal(w.$('.sidebar-menu li.active').text(), 'A');
    const next = boot(snapshot(w));
    t.after(() => next.close());
    assert.equal(next.getActivePageId(), '_a');
    assert.equal(next.findTabPanel('_b'), null);
});

test('closing a tab cannot steal focus from a newly opened tab', async t => {
    const w = boot();
    t.after(() => w.close());
    w.openTab('/a', 'A');
    w.openTab('/b', 'B');
    w.closeCurrentTab();
    w.openTab('/c', 'C');
    await new Promise(resolve => setTimeout(resolve, 150));
    assert.equal(w.getActivePageId(), '_c');
    w.closeOtherTabs(false);
    assert.equal(w.getActivePageId(), '_c');
    assert.equal(w.$('.menu_tab').length, 2);
    w.closeOtherTabs(true);
    assert.equal(w.getActivePageId(), '_admin_dashboard');
    assert.equal(w.$('.menu_tab').length, 1);
    assert.equal(w.$('.sidebar-menu li.active').length, 0);
});

test('successive reloads preserve the original menu, current page and renamed icon', t => {
    const w = boot();
    t.after(() => w.close());
    w.openTab('/b', 'B', 'fa-list');
    w.editTabTitle('_b', 'Renamed');
    w.findIframeById('_b')[0].contentWindow.history.replaceState(null, '', '/b?page=2');
    const next = boot(snapshot(w));
    t.after(() => next.close());
    next.findIframeById('_b')[0].contentWindow.history.pushState(null, '', '/b?page=1&q=active');
    next.openTab('https://example.org/b', 'B');
    const last = boot(snapshot(next));
    t.after(() => last.close());
    assert.equal(last.$('.menu_tab').length, 2);
    assert.equal(last.$('.sidebar-menu li.active').text(), 'B');
    assert.equal(last.findTabTitle('_b').text(), 'Renamed');
    assert.equal(last.findTabTitle('_b').find('.fa-list').length, 1);
    assert.equal(last.getTabUrlById('_b'), 'https://example.org/b?page=1&q=active');
    last.refreshTabById('_b', true);
    assert.equal(last.findIframeById('_b')[0].src, 'https://example.org/b');
});

test('automatic IDs distinguish punctuation and respect explicit IDs', t => {
    const w = boot();
    t.after(() => w.close());
    w.openTab('/user-list', 'A');
    w.openTab('/user_list', 'B');
    w.openTab('/user/list', 'C');
    w.openTab('https://example.org/user/list', 'C');
    w.openTab('/user/list', 'Custom', '', 'custom');
    assert.equal(w.$('.menu_tab').length, 5);
    assert.equal(w.getActivePageId(), 'custom');
});

test('restore skips pass URLs, foreign origins and duplicates', t => {
    const w = boot(JSON.stringify({ version: 2, active: 'logout', tabs: [
        {id: 'logout', originalUrl: '/a', currentUrl: '/auth/logout', title: 'Logout'},
        {id: 'foreign', originalUrl: '/a', currentUrl: 'https://other.example/b', title: 'Foreign'},
        {id: 'bad', originalUrl: '/auth/lock', currentUrl: '/b', title: 'Blocked'},
        {id: '_a', originalUrl: '/a', currentUrl: '/a', title: 'A'},
        {id: '_a', originalUrl: '/a', currentUrl: '/b', title: 'Duplicate'}
    ]}));
    t.after(() => w.close());
    assert.equal(w.getActivePageId(), '_admin_dashboard');
    assert.equal(w.$('.menu_tab').length, 2);
    assert.equal(w.findTabTitle('_a').text(), 'A');
    assert.equal(w.sessionStorage.getItem('tabs'), null);
});

test('reload discards unversioned and incompatible snapshots and saves the current version', () => {
    for (const version of [undefined, 1, 3]) {
        const w = boot(JSON.stringify({version, active: '_a', tabs: [
            {id: '_a', title: 'A', originalUrl: '/a', currentUrl: '/a?page=2'}
        ]}));
        assert.equal(w.getActivePageId(), '_admin_dashboard');
        assert.equal(w.$('.menu_tab').length, 1);
        assert.equal(w.sessionStorage.getItem('tabs'), null);
        assert.equal(JSON.parse(snapshot(w)).version, 2);
        w.close();
    }
});
