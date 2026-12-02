<div class="dropdown pull-right column-selector" data-column-parameter="{{ $parameter }}"
     data-column-defaults="{{ json_encode($defaults) }}">
    <button type="button" class="btn btn-sm btn-instagram dropdown-toggle" data-toggle="dropdown">
        <i class="fa fa-table"></i>
        &nbsp;
        <span class="caret"></span>
    </button>
    <ul class="dropdown-menu" role="menu">
        <li>
            <ul>
                @foreach($columns as $key => $label)
                @php
                if (empty($visible)) {
                    $checked = 'checked';
                } else {
                    $checked = in_array($key, $visible) ? 'checked' : '';
                }
                @endphp

                <li class="checkbox icheck">
                    <label>
                        <input type="checkbox" class="column-select-item" value="{{ $key }}" {{ $checked }}/>&nbsp;&nbsp;&nbsp;{{ $label }}
                    </label>
                </li>
                @endforeach
            </ul>
        </li>
        <li class="divider"></li>
        <li class="text-right">
            <button type="button" class="btn btn-sm btn-default column-select-all">{{ __('admin.all') }}</button>&nbsp;&nbsp;
            <button type="button" class="btn btn-sm btn-primary column-select-submit">{{ __('admin.submit') }}</button>
        </li>
    </ul>
</div>

<style>
.column-selector {
    margin-right: 10px;
}

.column-selector .dropdown-menu {
    padding: 10px;
    height: auto;
    max-height: 500px;
    overflow-x: hidden;
}

.column-selector .dropdown-menu ul {
    padding: 0;
}

.column-selector .dropdown-menu ul li {
    margin: 0;
}

.column-selector .dropdown-menu label {
    width: 100%;
    padding: 3px;
}
</style>

<script>
var content = document.getElementById('admin-content') || document.body;
var pageUrl = new URL(window.location.href);
var restoreUrl = new URL(pageUrl.href);
var listPath = pageUrl.pathname.replace(/\/+$/, '') || '/';
var user = $.admin.user || {};
var account = String(user.id == null ? (user.username || 'guest') : user.id);
var legacyParameter = '_columns_';

function values($items) {
    return $items.map(function () { return this.value; }).get();
}

function sameColumns(first, second) {
    return JSON.stringify(first.slice().sort()) === JSON.stringify(second.slice().sort());
}

function readColumns(key) {
    try {
        var saved = JSON.parse(window.localStorage.getItem(key));
        return Array.isArray(saved) ? saved : [];
    } catch (error) {
        return [];
    }
}

$(content).find('.column-selector[data-column-parameter]').each(function () {
    var $selector = $(this);
    if ($selector.data('columnSelectorReady')) {
        return;
    }
    $selector.data('columnSelectorReady', true);

    var parameter = $selector.attr('data-column-parameter');
    var key = 'laravel-admin.grid-columns.' + JSON.stringify([account, listPath, parameter]);
    var defaults = JSON.parse($selector.attr('data-column-defaults')).map(String);
    var $items = $selector.find('.column-select-item');

    if (!pageUrl.searchParams.has(parameter) && !pageUrl.searchParams.has(legacyParameter)) {
        var saved = readColumns(key);
        var available = values($items).filter(function (column) { return saved.indexOf(column) !== -1; });
        if (available.length && !sameColumns(available, values($items.filter(':checked')))) {
            restoreUrl.searchParams.set(parameter, available.join(','));
        }
    }

    $selector.find('.column-select-submit').on('click', function () {
        var selected = values($items.filter(':checked'));
        if (!selected.length) {
            return;
        }

        var url = new URL(window.location.href);
        var useDefaults = sameColumns(selected, defaults);
        try {
            if (useDefaults) {
                window.localStorage.removeItem(key);
            } else {
                window.localStorage.setItem(key, JSON.stringify(selected));
            }
        } catch (error) {
            // The URL still applies the current selection when storage is unavailable.
        }

        if (!useDefaults) {
            url.searchParams.set(parameter, selected.join(','));
        } else if (url.searchParams.has(legacyParameter)) {
            url.searchParams.set(parameter, '');
        } else {
            url.searchParams.delete(parameter);
        }

        $.admin.redirect(url.href);
    });

    $selector.find('.column-select-all').on('click', function () {
        $items.iCheck('check');
        return false;
    });

    $items.iCheck({ checkboxClass: 'icheckbox_minimal-blue' });
});

if (restoreUrl.href !== pageUrl.href) {
    window.setTimeout(function () {
        if (window.location.href !== pageUrl.href || !document.documentElement.contains(content)) {
            return;
        }

        if ($.admin.navigate) {
            $.admin.navigate(restoreUrl.href, { replace: true, scroll: window.pageYOffset });
        } else {
            window.location.replace(restoreUrl.href);
        }
    }, 0);
}
</script>
