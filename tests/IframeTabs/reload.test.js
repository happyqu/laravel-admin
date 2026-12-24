const assert = require('node:assert/strict');
const test = require('node:test');
const { JSDOM } = require('jsdom');
const read = file => require('node:fs').readFileSync(require.resolve('../../resources/' + file), 'utf8');
const view = read('views/iframe-tabs/index/content.blade.php');
const tabs = read('assets/iframe-tabs/bootstrap-tab.js');

function boot(saved, type = 'reload') {
    const { window: w } = new JSDOM(`<title>Admin</title>
        <ul class="sidebar-menu"><li><a href="/a">A</a></li><li><a href="https://example.org/b">B</a></li></ul>
        <div id="tab-menu"><div class="page-tabs-content"></div></div><div id="tab-content"></div>`, {
        url: 'https://example.org/admin', runScripts: 'outside-only'
    });
    w.eval(read('assets/AdminLTE/plugins/jQuery/jQuery-2.1.4.min.js'));
    w.performance.getEntriesByType = () => [{ type }];
    w.layer = { load() { return 1; }, close() {} };
    w.use_icon = true;
    w.home_uri = '/dashboard';
    w.eval(view.slice(view.indexOf('function menuPageId'), view.indexOf('window.clickTab =')));
    w.eval(tabs.slice(0, tabs.indexOf('context = (function')));
    w.eval(view.slice(view.indexOf('window.openTab ='), view.indexOf('if (!window.layer)'))
        .replace(/@json\(trans\(.*?\)\)/, '"error"'));
    w.eval(view.slice(view.indexOf('function rememberIframeTabs'), view.indexOf("$('.navbar-custom-menu').css"))
        .split("$('body').on('click', '.main-header")[0]);
    w.openTab('/dashboard', 'Home', 'fa-home', '_admin_dashboard', false);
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
    await new Promise(resolve => setTimeout(resolve, 550));
    assert.equal(next.$('.sidebar-menu li.active').text(), 'B');
    next.findTabTitle('_a').trigger('click');
    await new Promise(resolve => setTimeout(resolve, 550));
    assert.equal(next.$('.sidebar-menu li.active').text(), 'A');
    next.close();
});

test('invalid storage and unsafe URLs leave the dashboard available', () => {
    for (const saved of ['{', JSON.stringify({tabs: [{id:'x', title:'X', url:'javascript:alert(1)'}]})]) {
        const w = boot(saved);
        assert.equal(w.$('.menu_tab').length, 1);
        w.close();
    }
});
