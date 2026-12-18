(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory;
    else factory(root, root.jQuery);
}(typeof window !== 'undefined' ? window : globalThis, function (root, $) {
    'use strict';

    function State() { this.sequence = 0; this.request = null; this.saving = false; }
    State.prototype.open = function () {
        if (this.saving) return null;
        this.sequence++;
        if (this.request && this.request.abort) this.request.abort();
        this.request = null;
        return this.sequence;
    };
    State.prototype.current = function (id) { return this.sequence === id; };
    State.prototype.lock = function () { if (this.saving) return false; this.saving = true; return true; };
    State.prototype.unlock = function () { this.saving = false; };
    State.prototype.close = function () { if (!this.saving) this.open(); };

    function append(form, key, value) {
        if (Array.isArray(value)) value.forEach(function (item, index) { append(form, key + '[' + index + ']', item); });
        else if (value && typeof value === 'object' && !(root.Blob && value instanceof root.Blob)) {
            Object.keys(value).forEach(function (name) { append(form, key + '[' + name + ']', value[name]); });
        } else form.append(key, value == null ? '' : value);
    }

    function Resources(load) { this.promises = Object.create(null); this.load = load; }
    Resources.prototype.get = function (kind, url) {
        var key = kind + ':' + url, self = this;
        if (!self.promises[key]) self.promises[key] = Promise.resolve().then(function () {
            return self.load(kind, url);
        }).catch(function (error) { delete self.promises[key]; throw error; });
        return self.promises[key];
    };
    var api = { State: State, Resources: Resources, append: append };
    if (!$ || !root.document) return api;
    if (root.HappyAdminActions) return root.HappyAdminActions;
    root.HappyAdminActions = api;

    var state = new State(), active = null, shell = null, closing = false, queued = null;
    function failureMessage(error) {
        var payload = error && error.responseJSON;
        var message = $.admin.responseMessage(payload, $.admin.responseMessage(error));
        if (message) return message;

        var fallback = $('meta[name="admin-loading-text"]').attr('data-failed') || 'Unable to complete this action.';
        if (!error) return fallback;
        if (error.statusText === 'timeout') return fallback + ' (timeout)';
        if (error.status === 0) return fallback + ' (network error)';
        if (error.statusText === 'parsererror') return fallback + ' (invalid JSON response)';
        if (error.status) return fallback + ' (HTTP ' + error.status + ')';

        return fallback;
    }
    function notify(error) {
        if (error && error.adminActionReported) return;
        if (error && typeof error === 'object') error.adminActionReported = true;
        // 401 is handled globally by laravel-admin.js (redirect to login).
        if (error && error.status === 401) return;
        $.admin.toastr.error(failureMessage(error));
    }
    var resources = new Resources(function (kind, url) {
        var absolute = new URL(url, root.document.baseURI).href;
        if (kind === 'js' && $.admin && $.admin.loadPageScript) {
            return $.admin.loadPageScript(absolute);
        }
        var selector = kind === 'js' ? 'script[src]' : 'link[rel="stylesheet"]';
        var found = Array.from(root.document.querySelectorAll(selector)).some(function (node) {
            return (kind === 'js' ? node.src : node.href) === absolute;
        });
        if (found) return Promise.resolve();
        return new Promise(function (resolve, reject) {
            var node = root.document.createElement(kind === 'js' ? 'script' : 'link');
            node.onload = resolve;
            node.onerror = function () { node.remove(); reject(new Error('Unable to load action resource.')); };
            if (kind === 'js') { node.src = absolute; node.async = false; }
            else { node.rel = 'stylesheet'; node.href = absolute; }
            root.document.head.appendChild(node);
        });
    });
    function assets(definition) {
        definition = definition || {};
        return Promise.all((definition.css || []).map(function (url) { return resources.get('css', url); }))
            .then(function () { return (definition.js || []).reduce(function (chain, url) {
                return chain.then(function () { return resources.get('js', url); });
            }, Promise.resolve()); });
    }
    function destroyFields() {
        if (!shell) return;
        shell.find(':input').each(function () {
            var input = $(this);
            if (input.data('select2') && $.fn.select2) input.select2('destroy');
            if (input.data('fileinput') && $.fn.fileinput) input.fileinput('destroy');
            if (input.data('DateTimePicker')) input.data('DateTimePicker').destroy();
            if (input.data('iCheck') && $.fn.iCheck) input.iCheck('destroy');
        });
    }
    function modal() {
        if (!shell) {
            shell = $('<div class="modal fade" data-admin-action-shell="1" tabindex="-1" role="dialog"></div>').appendTo(root.document.body);
            shell.on('hide.bs.modal', function (event) {
                if (state.saving) event.preventDefault();
                else { closing = true; state.close(); }
            });
            shell.on('hidden.bs.modal', function () {
                destroyFields(); shell.empty(); active = null; closing = false;
                if (queued) { var next = queued; queued = null; open(next); }
            });
            shell.on('submit.happyAdminAction', 'form', function (event) {
                if (event.isDefaultPrevented()) return;
                event.preventDefault();
                if ($.admin.prepareDependentSelects && !$.admin.prepareDependentSelects(this)) return;
                if ($.admin.datepicker && !$.admin.datepicker.prepare(this)) return;
                if (!active || !state.lock()) return;
                var form = this, current = active;
                var confirmation = current.confirm ? $.admin.swal({ type: 'question', title: current.confirm, showCancelButton: true }) : Promise.resolve({ value: true });
                Promise.resolve(confirmation).then(function (result) {
                    if (!result.value) return;
                    shell.find(':submit').button('loading');
                    clearErrors();
                    var data = new root.FormData(form);
                    data.set('_action_token', current.ticket);
                    data.set('_token', $.admin.token);
                    return send(current, data, true);
                }).catch(notify).finally(function () { state.unlock(); shell.find(':submit').button('reset'); });
            });
        }
        return shell;
    }
    function clearErrors() { shell.find('.has-error').removeClass('has-error'); shell.find('[data-admin-action-error]').remove(); }
    function showErrors(error) {
        var errors = error.responseJSON && error.responseJSON.errors;
        if (!errors || !shell) return false;
        Object.keys(errors).forEach(function (key) {
            var parts = key.split('.'), name = parts.shift() + parts.map(function (part) { return '[' + part + ']'; }).join('');
            var input = shell.find(':input').filter(function () { return this.name === name || this.name === name + '[]'; }).first();
            if (input.length) $('<span class="help-block" data-admin-action-error="1"></span>')
                .text([].concat(errors[key]).join('\n')).appendTo(input.closest('.form-group').addClass('has-error'));
        });
        notify(error);
        return true;
    }
    // SweetAlert2 closes by clearing `.swal2-container`, and a popup opened while that
    // container still exists reuses it, so the closing animation's `animationend` removes
    // the new popup together with the old one. Render results only after it is gone.
    function afterDialogClosed(callback) {
        var document = root.document, observer = null, fallback = null, fired = false;
        function done() {
            if (fired) return;
            fired = true;
            if (observer) { observer.disconnect(); observer = null; }
            if (fallback !== null) { root.clearTimeout(fallback); fallback = null; }
            callback();
        }
        if (!document.querySelector('.swal2-container')) return done();
        if (root.MutationObserver) {
            observer = new root.MutationObserver(function () {
                if (!document.querySelector('.swal2-container')) done();
            });
            observer.observe(document.body, {childList: true, subtree: true});
        }
        // Safety net for implementations that keep the container in place.
        fallback = root.setTimeout(done, 600);
    }
    function runThen(command) {
        if (command.action === 'refresh') { $.admin.reload({adminLoading: false}); }
        if (command.action === 'redirect') { $.admin.redirect(command.value); }
        if (command.action === 'location') { root.location.assign(command.value); }
        if (['open', 'download'].indexOf(command.action) !== -1) { root.open(command.value, '_blank', 'noopener'); }
    }
    function hasText(value) {
        return typeof value === 'string' && value.trim() !== '';
    }
    function validDialogFields(fields) {
        if (!Array.isArray(fields) || !fields.length) return false;
        var keys = new Set();
        return fields.every(function (field) {
            if (!field || !hasText(field.key) || !hasText(field.label) || keys.has(field.key)) return false;
            keys.add(field.key);
            return true;
        });
    }
    function dialogValue(value) {
        return ['string', 'number', 'boolean'].indexOf(typeof value) === -1 ? '—' : String(value);
    }
    function dialogSummary(items) {
        if (!validDialogFields(items)) return null;
        var summary = $('<dl>');
        items.forEach(function (item) {
            $('<dt>').text(item.label).appendTo(summary);
            $('<dd>').text(dialogValue(item.value)).appendTo(summary);
        });
        return summary;
    }
    function dialogTable(table) {
        if (!table || !validDialogFields(table.columns) || !Array.isArray(table.rows) || !table.rows.length) return null;
        if (!table.rows.every(function (row) { return row && typeof row === 'object' && !Array.isArray(row); })) return null;

        var wrapper = $('<div class="table-responsive">');
        var element = $('<table class="table table-bordered table-condensed">').appendTo(wrapper);
        var heading = $('<tr>').appendTo($('<thead>').appendTo(element));
        var body = $('<tbody>').appendTo(element);
        table.columns.forEach(function (column) {
            $('<th scope="col">').text(column.label).appendTo(heading);
        });
        table.rows.forEach(function (row) {
            var line = $('<tr>').appendTo(body);
            table.columns.forEach(function (column) {
                var value = Object.prototype.hasOwnProperty.call(row, column.key) ? row[column.key] : null;
                $('<td>').text(dialogValue(value)).appendTo(line);
            });
        });
        if (Number.isInteger(table.totalRows) && table.totalRows > table.rows.length) {
            var template = $('meta[name="admin-action-dialog-rows"]').attr('content');
            if (!template || template === 'admin.action_dialog_rows') template = 'Showing the first :shown of :total rows.';
            var caption = template.replace(':shown', table.rows.length).replace(':total', table.totalRows);
            $('<caption>').text(caption).prependTo(element);
        }
        return wrapper;
    }
    function structuredDialog(dialog, failed) {
        if (!dialog || typeof dialog !== 'object' || Array.isArray(dialog)) return null;
        var data = dialog.data || {};
        var summary = dialogSummary(data.summary), table = dialogTable(data.table);
        var title = hasText(dialog.title), text = hasText(dialog.text);
        if (!title && !text && !summary && !table) return null;

        var types = ['success', 'error', 'warning', 'info'];
        var settings = {type: types.indexOf(dialog.type) !== -1 ? dialog.type : (failed ? 'error' : 'success')};
        if (title) settings.titleText = dialog.title;
        if (hasText(dialog.confirmButtonText)) settings.confirmButtonText = $('<div>').text(dialog.confirmButtonText).html();
        if (summary || table) {
            var content = $('<div class="text-left">').append(summary, table);
            if (text) $('<p>').css('white-space', 'pre-wrap').text(dialog.text).prependTo(content);
            settings.html = content[0];
            if (table) settings.width = '48em';
        } else if (text) {
            settings.text = dialog.text;
        }
        return settings;
    }
    function hasToast(data) {
        return !!(data.toastr && data.toastr.type);
    }
    function resultPopup(data, failed) {
        var structured = structuredDialog(data.dialog, failed);
        if (structured) return {settings: structured, structured: true};
        if (!data.swal) return null;
        if (data.swal.title || data.swal.titleText || data.swal.text || data.swal.html) return {settings: data.swal};
        if (!failed || hasToast(data)) return null;

        return {settings: Object.assign({}, data.swal, {title: failureMessage({responseJSON: data})})};
    }
    function response(data, target, popup) {
        if (data.html !== undefined) target.html(data.html);
        var command = $.admin.isResponseError(data) ? null : (data.then || null);
        if (popup) {
            return Promise.resolve($.admin.swal(popup.settings)).then(function (result) {
                if (!command) return;
                if (!popup.structured) {
                    runThen(command);
                } else if (['open', 'download'].indexOf(command.action) !== -1) {
                    if (result && result.value) runThen(command);
                } else {
                    afterDialogClosed(function () { runThen(command); });
                }
            });
        }
        if (hasToast(data)) {
            $.admin.toastr[data.toastr.type](data.toastr.content, '', data.toastr.options);
            // Let the toast stay visible briefly before the page goes away.
            if (command) { setTimeout(function () { runThen(command); }, 700); }
            return;
        }
        if (command) { runThen(command); }
    }
    function send(current, data, multipart, deferPopup) {
        var method = current.method || 'POST';
        // PHP only parses multipart bodies on POST; Laravel applies the method override.
        if (multipart && method !== 'POST') {
            data.set('_method', method);
            method = 'POST';
        }
        return Promise.resolve($.ajax({ url: current.url, method: method, data: multipart ? data : JSON.stringify(data),
            processData: false, contentType: multipart ? false : 'application/json', dataType: 'json' }))
            .then(function (result) {
                var failed = $.admin.isResponseError(result), popup = resultPopup(result, failed);
                if (deferPopup && popup) return {data: result, popup: popup};

                var form = current.mode === 'form' ? shell : null;
                var closeForm = form && result.status === true && !failed;
                function present() { response(result, current.target, popup); }
                if (form && popup && popup.structured) {
                    function presentAfterConfirmation() { afterDialogClosed(present); }
                    if (closeForm) {
                        state.unlock();
                        form.one('hidden.bs.modal', presentAfterConfirmation).modal('hide');
                    } else {
                        // Keep focus inside Bootstrap's still-open form modal.
                        popup.settings.target = form[0];
                        popup.settings.keydownListenerCapture = true;
                        presentAfterConfirmation();
                    }
                } else {
                    present();
                    if (closeForm) {
                        state.unlock();
                        form.modal('hide');
                    }
                }
                if (failed) {
                    throw { responseJSON: result, adminActionReported: !!(popup || hasToast(result)) };
                }
                return {data: result};
            }).catch(function (error) {
                if (current.mode === 'form' && error.status === 422) showErrors(error);
                else notify(error);
                throw error;
            });
    }
    function selected(button) {
        if (button.attr('data-admin-batch') !== '1') {
            // Toolbar actions carry a placeholder key (0) but act on the page,
            // not on a selected record.
            if (button.attr('data-admin-keyed') === '0') return [];
            var key = button.attr('data-_key');
            return key == null || key === '' ? [] : [key];
        }
        var grid = button.closest('.grid-box');
        var name = button.attr('data-admin-selection');
        return grid.find('input[type="checkbox"][data-id]:checked').filter(function () {
            return this.classList.contains(name);
        }).map(function () { return this.getAttribute('data-id'); }).get();
    }
    function warnStaleRow() {
        var message = $('meta[name="admin-action-row-stale"]').attr('content');
        if (!message || message === 'admin.action_row_stale') {
            message = 'The row changed and this action did not run. Refresh the list and reopen the action.';
        }
        $.admin.toastr.warning(message, '', {positionClass: 'toast-top-center'});
    }
    function showDialog(current, settings, sequence) {
        settings = Object.assign({}, settings);
        settings.preConfirm = function (value) {
            if (!state.current(sequence)) return Promise.reject();
            if (current.target.attr('data-admin-stale')) return Promise.resolve({staleRow: true});
            if (!state.lock()) return Promise.reject();
            function execute() {
                var data = new root.FormData();
                append(data, '_input', value);
                append(data, '_key', current.keys);
                data.set('_action_token', current.ticket); data.set('_token', $.admin.token);
                return send(current, data, true, true);
            }
            return execute().finally(function () { state.unlock(); });
        };
        settings.allowOutsideClick = function () { return !state.saving; };
        settings.allowEscapeKey = function () { return !state.saving; };
        Promise.resolve($.admin.swal(settings)).then(function (result) {
            // preConfirm must finish closing the confirmation before opening its result,
            // and a failed result deserves the same result popup as a successful one.
            var value = result && result.value;
            if (value && value.staleRow) {
                afterDialogClosed(warnStaleRow);
                return;
            }
            if (!value || !value.popup) return;
            afterDialogClosed(function () { response(value.data, current.target, value.popup); });
        }).catch(function () {});
    }
    function open(button) {
        var stale = button.attr('data-admin-stale');
        if (stale) {
            if (stale === 'retry') $.admin.reload();
            return;
        }
        if (closing) { queued = button; return; }
        var sequence = state.open();
        if (sequence === null) return;
        var keys = selected(button), mode = button.attr('data-admin-mode');
        if (button.attr('data-admin-batch') === '1' && !keys.length) { $.admin.toastr.warning('No data selected!'); return; }
        var current = { target: button, url: button.attr('data-admin-execute'), method: button.attr('data-admin-method') || 'POST', ticket: button.attr('data-admin-action'), mode: mode,
            keys: keys };
        var inlineDialog = button.attr('data-admin-dialog');
        if (mode === 'dialog' && inlineDialog) {
            try { showDialog(current, JSON.parse(inlineDialog), sequence); }
            catch (error) { notify(error); }
            return;
        }
        if (mode === 'direct') {
            state.lock();
            send(current, { _action_token: current.ticket, _key: keys, _token: $.admin.token }, false)
                .catch(function () {}).finally(function () { state.unlock(); });
            return;
        }
        var request = $.ajax({
            url: button.attr('data-admin-load'), method: 'POST',
            data: { _action_token: current.ticket, _key: keys, _token: $.admin.token }, dataType: 'json', cache: false
        });
        state.request = request;
        Promise.resolve(request).then(function (payload) {
            if ($.admin.isResponseError(payload)) { throw { responseJSON: payload }; }
            return assets(payload.assets).then(function () {
                if (!state.current(sequence)) return;
                if (!payload.ticket) { throw new Error('Unable to prepare this action.'); }
                current.ticket = payload.ticket;
                current.confirm = payload.confirm;
                active = current;
                if (payload.mode === 'form') {
                    var markup = $('<div>').append($.parseHTML(payload.html, root.document, false));
                    var content = markup.find('.modal').first();
                    var dialog = content.find('.modal-dialog').first();
                    var title = button.text().trim();
                    if (title) dialog.find('.modal-title').text(title);
                    // The form only appears once its loading finished.
                    modal(); destroyFields();
                    shell.attr('id', content.attr('id'));
                    var holder = shell.children('.modal-dialog').first();
                    if (!holder.length) { holder = $('<div class="modal-dialog"></div>').appendTo(shell); }
                    holder.attr('class', dialog.attr('class')).empty().append(dialog.children());
                    shell.children('[data-admin-action-extra]').remove();
                    $('<div data-admin-action-extra="1"></div>').append(markup.contents().not(content)).appendTo(shell);
                    (payload.styles || []).forEach(function (style) { $('<style>').text(style).appendTo(shell); });
                    (payload.scripts || []).forEach(function (script) {
                        // A failing widget initializer must not turn the
                        // successfully loaded form into an error toast.
                        try {
                            Function('jQuery', '$', script).call(root, $, $);
                        } catch (e) {
                            window.console && window.console.error('Admin action form script failed:', e);
                        }
                    });
                    shell.modal('show');
                } else if (payload.mode === 'dialog') {
                    showDialog(current, payload.settings, sequence);
                }
            });
        }).catch(function (error) {
            if (error.statusText !== 'abort' && state.current(sequence)) {
                notify(error);
                if (shell) shell.find('.modal-body').empty().text('Unable to load action. Close and retry.');
            }
        });
    }
    $(root.document).on('click.happyAdminAction', '[data-admin-action]', function (event) { event.preventDefault(); open($(this)); });
    api.open = open;
    return api;
}));
