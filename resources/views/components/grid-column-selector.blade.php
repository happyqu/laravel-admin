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
var legacyParameter = '_columns_';

function values($items) {
    return $items.map(function () { return this.value; }).get();
}

function sameColumns(first, second) {
    return JSON.stringify(first.slice().sort()) === JSON.stringify(second.slice().sort());
}

$(content).find('.column-selector[data-column-parameter]').each(function () {
    var $selector = $(this);
    if ($selector.data('columnSelectorReady')) {
        return;
    }
    $selector.data('columnSelectorReady', true);

    var parameter = $selector.attr('data-column-parameter');
    var defaults = JSON.parse($selector.attr('data-column-defaults')).map(String);
    var $items = $selector.find('.column-select-item');

    $selector.find('.column-select-submit').on('click', function () {
        var selected = values($items.filter(':checked'));
        if (!selected.length) {
            return;
        }

        var url = new URL(window.location.href);
        var useDefaults = sameColumns(selected, defaults);
        if (window.adminGridColumns) {
            window.adminGridColumns.save(url, parameter, useDefaults ? [] : selected);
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
</script>
