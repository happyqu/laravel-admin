(function () {
    'use strict';
    function initPanel(marker) {
        const bar = marker.parentElement;
        const options = JSON.parse(marker.dataset.gridPanel);
        const zh = /^zh/i.test(options.locale);
        const labels = Object.assign(zh ? {
            title: '全部操作', search: '搜索操作或分组', other: '其他操作',
            empty: '没有匹配的操作', close: '关闭', pin: '常用', hint: '点击星标添加到工具栏'
        } : {
            title: 'All actions', search: 'Search actions or groups', other: 'Other actions',
            empty: 'No matching actions', close: 'Close', pin: 'Favorite', hint: 'Star an action to add it to the toolbar'
        }, options.labels);
        const items = [];
        Array.from(bar.children).forEach(function (node) {
            const meta = JSON.parse(node.dataset.panelAction || '{}');
            const button = node.dataset.panelAction ? node.querySelector('a.btn,button.btn') : node;
            if (meta.confirm) {
                node.addEventListener('click', function (event) {
                    if (event.target.closest('a,button') && !window.confirm(meta.confirm)) {
                        event.preventDefault();
                        event.stopImmediatePropagation();
                    }
                }, true);
            }
            if (!button || !button.matches('a.btn,button.btn') ||
                button.matches('.dropdown-toggle,[data-toggle="dropdown"],[data-panel-ignore]') ||
                node.hidden || button.hidden || getComputedStyle(button).display === 'none') return;
            const name = button.textContent.trim().replace(/\s+/g, ' ');
            if (!name) return;
            items.push({node, button, name, key: meta.key || name, group: meta.group || labels.other,
                favorite: meta.favorite, danger: !!meta.confirm || button.hasAttribute('data-panel-danger')});
        });
        const panel = document.createElement('dialog');
        if (options.disabled || !items.length || items.length < options.threshold || !panel.showModal) return;

        function add(parent, tag, cls, text) {
            const el = document.createElement(tag);
            el.className = cls;
            if (tag === 'button') el.type = 'button';
            if (text) el.textContent = text;
            parent.appendChild(el);
            return el;
        }
        const storageKey = JSON.stringify(['grid-panel', options.user, location.pathname, options.key || 'default']);
        let pins = items.filter(i => i.favorite).map(i => i.key);
        if (!pins.length && !bar.querySelector('[data-panel-action]')) {
            pins = items.filter(i => !i.danger).slice(0, 3).map(i => i.key);
        }
        try {
            const saved = JSON.parse(localStorage.getItem(storageKey));
            if (Array.isArray(saved)) pins = saved;
        } catch (_) {}
        const unique = key => items.filter(i => i.key === key).length === 1;
        const selected = new Set(pins.filter(unique).slice(0, 5));
        const shortcuts = add(bar, 'span', 'gap-shortcuts');
        const trigger = add(bar, 'button', 'btn btn-sm btn-primary gap-trigger', labels.title);
        add(trigger, 'i', 'fa fa-ellipsis-h').setAttribute('aria-hidden', 'true');
        trigger.setAttribute('aria-haspopup', 'dialog');
        panel.className = 'gap-dialog';
        panel.setAttribute('aria-label', labels.title);
        bar.appendChild(panel);
        const header = add(panel, 'div', 'gap-head');
        add(header, 'h2', 'gap-title', labels.title);
        const close = add(header, 'button', 'close gap-close', '×');
        close.setAttribute('aria-label', labels.close);
        close.onclick = () => panel.close();
        const search = add(panel, 'div', 'gap-search');
        add(search, 'i', 'fa fa-search').setAttribute('aria-hidden', 'true');
        const input = add(search, 'input', 'form-control');
        input.type = 'search';
        input.placeholder = labels.search;
        input.setAttribute('aria-label', labels.search);
        const body = add(panel, 'div', 'gap-body');
        const grid = add(body, 'div', 'gap-grid');
        const empty = add(body, 'p', 'gap-empty', labels.empty);
        empty.setAttribute('role', 'status');
        const footer = add(panel, 'div', 'gap-footer');
        add(footer, 'span', '', labels.hint);
        const count = add(footer, 'span', 'gap-count');
        count.setAttribute('aria-live', 'polite');
        const groups = new Map();
        items.forEach(function (item) {
            if (!groups.has(item.group)) {
                const section = add(grid, 'section', '');
                add(section, 'h4', '', item.group);
                groups.set(item.group, add(section, 'div', 'gap-items'));
            }
            const row = item.row = add(groups.get(item.group), 'div', 'gap-row');
            item.slot = add(row, 'div', 'gap-action');
            const star = item.star = add(row, 'button', 'gap-star');
            star.setAttribute('aria-label', labels.pin + ' ' + item.name);
            star.title = labels.pin + ' · ' + item.name;
            star.hidden = !unique(item.key);
            star.onclick = function () {
                if (!selected.delete(item.key)) selected.add(item.key);
                try { localStorage.setItem(storageKey, JSON.stringify(Array.from(selected))); } catch (_) {}
                refresh();
            };
            if (item.danger) row.classList.add('gap-danger');
            item.button.addEventListener('click', function () {
                if (panel.open && !item.button.matches('.disabled,:disabled,[aria-disabled=true]')) panel.close();
            }, true);
        });
        function refresh() {
            const query = input.value.trim().toLowerCase();
            items.forEach(function (item) {
                const pinned = selected.has(item.key);
                item.star.textContent = pinned ? '★' : '☆';
                item.star.setAttribute('aria-pressed', String(pinned));
                item.star.disabled = !pinned && selected.size >= 5;
                item.row.hidden = !(item.group + ' ' + item.name).toLowerCase().includes(query);
                const target = !panel.open && pinned ? shortcuts : item.slot;
                if (item.node.parentElement !== target) target.appendChild(item.node);

                // The modal makes the toolbar inert. Keep a visual copy there
                // while the original button is available inside the dialog.
                if (panel.open && pinned) {
                    if (!item.preview) {
                        item.preview = item.node.cloneNode(true);
                        item.preview.setAttribute('aria-hidden', 'true');
                        item.preview.inert = true;
                        item.preview.removeAttribute('id');
                        item.preview.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'));
                    }
                    shortcuts.appendChild(item.preview);
                } else if (item.preview) {
                    item.preview.remove();
                    item.preview = null;
                }
            });
            groups.forEach(list => { list.parentElement.hidden = !list.querySelector('.gap-row:not([hidden])'); });
            empty.hidden = !!grid.querySelector('section:not([hidden])');
            count.textContent = labels.pin + ' ' + selected.size + '/5';
        }
        input.oninput = refresh;
        trigger.onclick = function () {
            input.value = '';
            panel.showModal();
            refresh();
            body.scrollTop = 0;
            input.focus();
        };
        panel.onclose = refresh;
        panel.onclick = event => {
            if (event.target !== panel) return;
            const rect = panel.getBoundingClientRect();
            if (event.clientX < rect.left || event.clientX > rect.right ||
                event.clientY < rect.top || event.clientY > rect.bottom) panel.close();
        };
        refresh();
    }

    function initPanels() {
        document.querySelectorAll('[data-grid-panel]').forEach(function (marker) {
            try {
                initPanel(marker);
            } catch (error) {
                console.error('Unable to initialize the Grid action panel.', error);
            } finally {
                marker.remove();
            }
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initPanels, {once: true});
    } else {
        initPanels();
    }
    if (window.jQuery) {
        window.jQuery(document).off('admin:navigated.gridActionPanel')
            .on('admin:navigated.gridActionPanel', initPanels);
    }
})();
