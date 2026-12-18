(function () {
    'use strict';
    document.querySelectorAll('[data-grid-panel]').forEach(function (marker) {
        const bar = marker.parentElement;
        const options = JSON.parse(marker.dataset.gridPanel);
        marker.remove();
        const zh = /^zh/i.test(options.locale);
        const labels = Object.assign(zh ? {
            title: '全部操作', search: '搜索操作或分组', other: '其他操作',
            empty: '没有匹配的操作', close: '关闭', pin: '常用', hint: '点击星标设置常用操作，最多 5 项'
        } : {
            title: 'All actions', search: 'Search actions or groups', other: 'Other actions',
            empty: 'No matching actions', close: 'Close', pin: 'Favorite', hint: 'Star up to 5 actions for the toolbar'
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
                favorite: meta.favorite, danger: !!meta.confirm || button.classList.contains('btn-danger')});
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
        const trigger = add(bar, 'button', 'btn btn-sm btn-primary', labels.title);
        trigger.setAttribute('aria-haspopup', 'dialog');
        panel.className = 'gap-dialog';
        panel.setAttribute('aria-label', labels.title);
        bar.appendChild(panel);
        const header = add(panel, 'div', 'gap-head');
        add(header, 'strong', '', labels.title);
        const input = add(header, 'input', 'form-control');
        input.type = 'search';
        input.placeholder = labels.search;
        input.setAttribute('aria-label', labels.search);
        const close = add(header, 'button', 'close', '×');
        close.setAttribute('aria-label', labels.close);
        close.onclick = () => panel.close();
        add(panel, 'div', 'gap-hint', labels.hint);
        const grid = add(panel, 'div', 'gap-grid');
        const empty = add(panel, 'p', '', labels.empty);
        const groups = new Map();
        items.forEach(function (item) {
            if (!groups.has(item.group)) {
                const section = add(grid, 'section', '');
                add(section, 'h4', '', item.group);
                groups.set(item.group, section);
            }
            const row = item.row = add(groups.get(item.group), 'div', 'gap-row');
            const star = item.star = add(row, 'button', 'gap-star');
            star.setAttribute('aria-label', labels.pin + ' ' + item.name);
            star.hidden = !unique(item.key);
            star.onclick = function () {
                if (!selected.delete(item.key)) selected.add(item.key);
                try { localStorage.setItem(storageKey, JSON.stringify(Array.from(selected))); } catch (_) {}
                refresh();
            };
            if (item.danger) item.button.classList.add('gap-danger');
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
                const target = !panel.open && pinned ? shortcuts : item.row;
                if (item.node.parentElement !== target) target.appendChild(item.node);
            });
            groups.forEach(section => { section.hidden = !section.querySelector('.gap-row:not([hidden])'); });
            empty.hidden = !!grid.querySelector('section:not([hidden])');
        }
        input.oninput = refresh;
        trigger.onclick = function () {
            input.value = '';
            panel.showModal();
            refresh();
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
    });
})();
