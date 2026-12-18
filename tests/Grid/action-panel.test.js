const {test} = require('node:test');
const assert = require('node:assert/strict');
const {JSDOM} = require('jsdom');
const source = require('node:fs').readFileSync(require.resolve('../../resources/assets/grid-action-panel.js'), 'utf8');
const jquery = require('node:fs').readFileSync(require.resolve(
    '../../resources/assets/AdminLTE/plugins/jQuery/jQuery-2.1.4.min.js'), 'utf8');

function setup(count, configured = false) {
    const dom = new JSDOM('<div><span hidden data-grid-panel><span class="gap-loading">Loading</span></span><div class="btn-group"><button class="btn">Filter</button></div></div>',
        {url: 'https://example.test/admin/items', runScripts: 'outside-only'});
    const {window} = dom;
    const {document, HTMLDialogElement} = window;
    HTMLDialogElement.prototype.showModal = function () { this.open = true; };
    HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new window.Event('close')); };
    const bar = document.querySelector('div');
    bar.firstChild.dataset.gridPanel = JSON.stringify({threshold: configured ? 1 : 8, user: 42});
    for (let i = 0; i < count; i++) {
        const node = document.createElement(configured ? 'span' : 'button');
        if (configured) {
            node.dataset.panelAction = JSON.stringify({key: String(i), group: i ? 'Records' : 'Danger',
                favorite: i === 1, confirm: i ? '' : 'Confirm?'});
            node.innerHTML = '<button class="btn">Item ' + i + '</button>';
        } else {
            node.className = 'btn btn-danger';
            if (i === 9) node.setAttribute('data-panel-danger', '');
            node.textContent = 'Item ' + i;
        }
        bar.append(node);
    }
    const markup = bar.outerHTML;
    window.eval(jquery);
    window.eval(source);
    document.dispatchEvent(new window.Event('DOMContentLoaded'));
    return {window, bar, markup, find: selector => bar.querySelector(selector)};
}

test('short bars stay inline, long bars preserve groups and existing button nodes', () => {
    const short = setup(7);
    assert.equal(short.find('dialog'), null);
    assert.equal(short.find('.gap-loading'), null);
    const {bar, find, window} = setup(10);
    assert.equal(find('.gap-loading'), null);
    const original = find('.gap-shortcuts button');
    assert.equal(find('.gap-shortcuts').childElementCount, 3);
    assert.ok(find('.btn-group button'));
    window.eval(source);
    find('.btn-primary').click();
    assert.equal(find('.gap-row .btn'), original);
    assert.deepEqual(
        Array.from(find('.gap-shortcuts').children, button => button.textContent),
        ['Item 0', 'Item 1', 'Item 2']
    );
    assert.equal(bar.querySelectorAll('.gap-row.gap-danger .btn').length, 1);
    assert.equal(find('.gap-count').textContent, 'Favorite 3/5');
    assert.equal(bar.querySelectorAll('dialog').length, 1);
    find('.gap-star[aria-pressed="true"]').click();
    assert.equal(find('.gap-shortcuts').childElementCount, 2);
    for (const star of bar.querySelectorAll('.gap-star')) if (star.getAttribute('aria-pressed') === 'false') star.click();
    assert.equal(find('.gap-shortcuts').childElementCount, 5);
    find('.close').click();
    assert.equal(find('.gap-shortcuts').childElementCount, 5);
    assert.equal(find('.gap-shortcuts button'), original);
    assert.equal(find('.gap-count').textContent, 'Favorite 5/5');
    assert.equal(JSON.parse(window.localStorage.getItem(window.localStorage.key(0))).length, 5);
});

test('group search, pinning and confirmation preserve original handlers', () => {
    const {window, find} = setup(3, true);
    assert.equal(find('.gap-shortcuts').textContent, 'Item 1');
    find('.btn-primary').click();
    const input = find('input');
    input.value = 'missing';
    input.oninput();
    assert.equal(find('p').hidden, false);
    input.value = 'danger';
    input.oninput();
    assert.equal(find('section:not([hidden]) h4').textContent, 'Danger');
    const button = find('.gap-danger .btn');
    button.classList.add('btn-danger');
    find('.gap-danger .gap-star').click();
    let calls = 0;
    button.onclick = () => calls++;
    window.confirm = () => false;
    button.click();
    assert.equal(calls, 0);
    assert.ok(find('dialog').open);
    window.confirm = () => true;
    button.click();
    assert.equal(calls, 1);
    assert.equal(find('dialog').open, false);
    assert.equal(find('.gap-shortcuts .btn-danger'), button);
    assert.equal(button.className, 'btn btn-danger');
});

test('the shared asset initializes grids after AJAX navigation', () => {
    const {window, bar, markup} = setup(10);
    bar.outerHTML = markup;
    assert.equal(window.document.querySelector('dialog'), null);
    window.jQuery(window.document).trigger('admin:navigated');
    window.jQuery(window.document).trigger('admin:navigated');
    assert.equal(window.document.querySelectorAll('dialog').length, 1);
});
