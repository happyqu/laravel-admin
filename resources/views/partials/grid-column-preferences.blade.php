<script>
    (function (window, document, account, initialGet) {
        var legacyParameter = '_columns_';
        var redirectKey = 'laravel-admin.grid-columns.redirect';

        function storagePrefix(url) {
            var listPath = url.pathname.replace(/\/+$/, '') || '/';
            return 'laravel-admin.grid-columns.' + JSON.stringify([account, listPath]).slice(0, -1) + ',';
        }

        function readColumns(storage, key) {
            try {
                var columns = JSON.parse(storage.getItem(key));
                return Array.isArray(columns) ? columns.filter(function (column) {
                    return typeof column === 'string' && column !== '';
                }) : [];
            } catch (error) {
                return [];
            }
        }

        function withSavedColumns(href) {
            var url;
            try {
                url = new URL(href, window.location.href);
            } catch (error) {
                return href;
            }
            var original = url.href;
            if (url.origin !== window.location.origin || url.searchParams.has(legacyParameter)) {
                return href;
            }

            try {
                var storage = window.localStorage;
                var prefix = storagePrefix(url);
                for (var index = 0; index < storage.length; index++) {
                    var key = storage.key(index);
                    if (!key || key.indexOf(prefix) !== 0) {
                        continue;
                    }
                    var match = /^"(_columns_(?:default|[a-f0-9]{64}))"\]$/.exec(key.slice(prefix.length));
                    if (!match || url.searchParams.has(match[1])) {
                        continue;
                    }
                    var columns = readColumns(storage, key);
                    if (columns.length) {
                        url.searchParams.set(match[1], columns.join(','));
                    }
                }
            } catch (error) {
                // Navigation can continue when browser storage is unavailable.
            }

            return url.href === original ? href : url.href;
        }

        function save(url, parameter, columns) {
            var key = storagePrefix(url) + JSON.stringify(parameter) + ']';
            try {
                if (columns.length) {
                    window.localStorage.setItem(key, JSON.stringify(columns));
                } else {
                    window.localStorage.removeItem(key);
                }
            } catch (error) {
                // The URL still applies the selection when browser storage is unavailable.
            }
        }

        window.adminGridColumns = { withSavedColumns: withSavedColumns, save: save };

        if (!initialGet) {
            return;
        }

        var current = window.location.href;
        var preferred = withSavedColumns(current);
        try {
            var session = window.sessionStorage;
            if (preferred === current || session.getItem(redirectKey) === preferred) {
                session.removeItem(redirectKey);
                return;
            }
            session.setItem(redirectKey, preferred);
        } catch (error) {
            return;
        }

        document.documentElement.style.visibility = 'hidden';
        window.addEventListener('pageshow', function (event) {
            if (event.persisted) {
                document.documentElement.style.visibility = '';
            }
        });
        window.location.replace(preferred);
    })(window, document, @json($columnPreferenceAccount), @json(request()->isMethod('GET')));
</script>
