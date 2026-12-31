(function (window, $) {
    'use strict';
    if (!$ || !window.flatpickr || ($.admin && $.admin.datepicker)) return;

    var flatpickr = window.flatpickr;
    // Avoid timezone shims that offset the multi-argument Date constructor.
    // Keep local calendar semantics (including DST) without a fixed UTC offset.
    function localDate(year, month, day, hours, minutes, seconds, milliseconds) {
        var date = new Date(0);
        var integerYear = Number(year) < 0 ? Math.ceil(Number(year)) : Math.floor(Number(year));
        date.setHours(0, 0, 0, 0);
        date.setFullYear(integerYear >= 0 && integerYear <= 99 ? 1900 + integerYear : Number(year), month,
            arguments.length > 2 ? day : 1);
        date.setHours(arguments.length > 3 ? hours : 0, arguments.length > 4 ? minutes : 0,
            arguments.length > 5 ? seconds : 0, arguments.length > 6 ? milliseconds : 0);
        return date;
    }

    var document = window.document;
    var live = new Set();
    var nextId = 0;
    // Flatpickr normally uses document coordinates. A calendar next to its input
    // must instead use its actual containing block, including scrolled dialogs.
    function positionCalendar(instance, position, element) {
        instance.config.onPreCalendarPosition.forEach(function (hook) {
            hook(instance.selectedDates, instance.input.value, instance);
        });
        var calendar = instance.calendarContainer;
        var anchor = (element || instance._positionElement).getBoundingClientRect();
        var viewportHeight = window.innerHeight;
        // Reset any previous constraint before measuring (the viewport may have grown).
        calendar.style.maxHeight = '';
        calendar.style.overflowY = '';
        var height = calendar.offsetHeight, width = calendar.offsetWidth;
        if (height > viewportHeight) {
            calendar.style.maxHeight = viewportHeight + 'px';
            calendar.style.overflowY = 'auto';
            height = viewportHeight;
        }
        var parts = String(position || 'auto').split(' ');
        var belowSpace = viewportHeight - anchor.bottom - 2;
        var aboveSpace = anchor.top - 2;
        var fitsBelow = belowSpace >= height;
        var fitsAbove = aboveSpace >= height;
        var above = parts[0] === 'above' || (parts[0] !== 'below' && !fitsBelow &&
            (fitsAbove || aboveSpace > belowSpace));
        var top = above ? anchor.top - height - 2 : anchor.bottom + 2;
        top = Math.max(0, Math.min(top, viewportHeight - height));
        var left = anchor.left;
        if (parts[1] === 'right') left = anchor.right - width;
        if (parts[1] === 'center') left -= (width - anchor.width) / 2;
        left = Math.max(0, Math.min(left, window.innerWidth - width));
        calendar.classList.toggle('arrowTop', !above);
        calendar.classList.toggle('arrowBottom', above);
        calendar.classList.toggle('arrowLeft', !parts[1] || parts[1] === 'left');
        calendar.classList.toggle('arrowRight', parts[1] === 'right');
        calendar.classList.toggle('arrowCenter', parts[1] === 'center');
        var parent = calendar.offsetParent;
        if (parent && parent !== document.documentElement &&
            (parent !== document.body || window.getComputedStyle(parent).position !== 'static')) {
            var origin = parent.getBoundingClientRect();
            top += parent.scrollTop - origin.top - parent.clientTop;
            left += parent.scrollLeft - origin.left - parent.clientLeft;
        } else {
            top += window.pageYOffset;
            left += window.pageXOffset;
        }
        calendar.style.top = top + 'px';
        calendar.style.left = left + 'px';
        calendar.style.right = 'auto';
    }

    var tokens = { YYYY: 'Y', YY: 'y', MMMM: 'F', MMM: 'M', MM: 'm', M: 'n', DD: 'd', D: 'j',
        dddd: 'l', ddd: 'D', d: 'w', HH: 'H', hh: 'G', h: 'h', mm: 'i',
        ss: 'S', s: 's', A: 'K', X: 'U' };
    var tokenPattern = /\[[^\]]*\]|\\.|YYYY|MMMM|dddd|MMM|ddd|YY|MM|DD|HH|hh|mm|ss|[YMDdHhmsAaX]|./g;

    function convertFormat(format) {
        return String(format || 'YYYY-MM-DD').match(tokenPattern).map(function (part) {
            if (part[0] === '[') return part.slice(1, -1).split('').map(function (c) { return '\\' + c; }).join('');
            if (part[0] === '\\') return part;
            if (tokens[part]) return tokens[part];
            if (/[A-Za-z]/.test(part)) throw new Error('Unsupported date format token: ' + part);
            return part;
        }).join('');
    }

    function localeFor(name) {
        if (name && typeof name === 'object') return name;
        var code = String(name || 'en').toLowerCase().replace(/-/g, '_');
        var aliases = { zh_cn: 'zh', zh_hans: 'zh', zh_hant: 'zh_tw', zh_hk: 'zh_tw', pt_br: 'pt', vi: 'vn' };
        code = aliases[code] || code;
        var locale = flatpickr.l10ns[code] || flatpickr.l10ns[code.split('_')[0]];
        if (locale) {
            // Match the Bootstrap calendar: Monday first and compact Chinese weekdays.
            if (/^zh(?:_|$)/.test(code)) return $.extend({}, locale, {
                firstDayOfWeek: 1,
                weekdays: $.extend({}, locale.weekdays, { shorthand: ['日', '一', '二', '三', '四', '五', '六'] })
            });
            return locale;
        }
        console.warn('Unknown datepicker locale, using English: ' + name);
        return flatpickr.l10ns.en;
    }

    function parse(value, format, locale, bound) {
        if (value === false || value === null || value === undefined || value === '') return null;
        if (value && typeof value.toDate === 'function') value = value.toDate();
        if (value instanceof Date) return isNaN(value.getTime()) ? null : new Date(value.getTime());
        if (typeof value === 'number') return isNaN(new Date(value).getTime()) ? null : new Date(value);
        if (bound && (value === 'now' || value === 'today')) return new Date();
        if (typeof value !== 'string') return null;
        function matches(text, pattern) {
            var digits = { Y: '\\d{4}', y: '\\d{2}', m: '\\d{2}', n: '\\d{1,2}', d: '\\d{2}', j: '\\d{1,2}',
                H: '\\d{2}', h: '\\d{1,2}', G: '\\d{2}', i: '\\d{2}', S: '\\d{2}', s: '\\d{1,2}', U: '-?\\d+', w: '[0-6]' };
            var regex = '';
            for (var i = 0; i < pattern.length; i++) {
                var c = pattern[i];
                if (c === '\\') regex += pattern[++i].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                else regex += digits[c] || (/[FMlDK]/.test(c) ? '.+?' : c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
            }
            return new RegExp('^' + regex + '$').test(text);
        }
        // Flatpickr's parser rolls impossible dates forward. Verify the formatted result too.
        var date = matches(value, format) ? flatpickr.parseDate(value, format, false, locale) : null;
        if (date && flatpickr.formatDate(date, format, locale) === value) return date;
        if (bound && /^\d{4}-\d\d-\d\d(?:[ T]\d\d:\d\d(?::\d\d)?)?$/.test(value)) {
            var isoFormat = value.length === 10 ? 'Y-m-d' : 'Y-m-d' + (value[10] === 'T' ? '\\T' : ' ') + 'H:i' + (value.length === 19 ? ':S' : '');
            date = flatpickr.parseDate(value, isoFormat, false, locale);
            if (date && flatpickr.formatDate(date, isoFormat, locale) === value) return date;
        }
        return null;
    }

    // Accept unpadded numeric fields and omitted trailing time fields, but still
    // let the strict parser reject impossible dates and out-of-range times.
    function normalizeInput(value, format, locale) {
        if (typeof value !== 'string') return value;
        var parts = format.match(/\\.|./g) || [];
        var numeric = /^[YymndjHhGiSs]$/;
        var field = /^[YymndjHhGiSsFMlDK]$/;
        if (parts.some(function (part) { return /^[A-Za-z]$/.test(part) && !field.test(part); })) return value;
        function escape(text) { return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
        // Keep a meridiem suffix while progressively omitting seconds/minutes.
        var suffix = parts.indexOf('K');
        var tail = suffix === -1 ? parts.length : suffix;
        while (tail > 0 && !numeric.test(parts[tail - 1])) tail--;
        var end = parts.length;
        if (suffix !== -1) end = tail;
        while (end > 0) {
            var fields = [];
            var pattern = parts.map(function (part, index) {
                if (index >= end && (suffix === -1 || index < tail)) return '';
                if (field.test(part)) {
                    fields.push(index);
                    if (part === 'K') return '(' + locale.amPM.map(escape).join('|') + ')';
                    if (!numeric.test(part)) return '(.+?)';
                    return part === 'Y' ? '(\\d{4})' : part === 'y' ? '(\\d{2})' : '(\\d{1,2})';
                }
                return escape(part[0] === '\\' ? part.slice(1) : part);
            }).join('');
            var match = fields.length && new RegExp('^' + pattern + '$', 'i').exec(value.trim());
            if (match) {
                return parts.map(function (part, index) {
                    if (!field.test(part)) return part[0] === '\\' ? part.slice(1) : part;
                    var position = fields.indexOf(index);
                    var text = position === -1 ? '0' : match[position + 1];
                    if (part === 'K') return locale.amPM.filter(function (amPM) { return amPM.toLowerCase() === text.toLowerCase(); })[0];
                    if (/^[njhs]$/.test(part)) return String(Number(text));
                    return /^[mdHGiS]$/.test(part) && text.length < 2 ? '0' + text : text;
                }).join('');
            }
            // Only time may be omitted; never invent missing calendar fields.
            if (!/^[HiSs]$/.test(parts[end - 1])) break;
            end--;
            while (end > 0 && !numeric.test(parts[end - 1])) end--;
        }
        return value;
    }

    function parseManual(value, format, locale) {
        if (typeof value !== 'string') return parse(value, format, locale, false);
        var text = value.trim();
        var result = parse(normalizeInput(text, format, locale), format, locale, false);
        if (result) return result;
        var unescaped = format.replace(/\\./g, '');
        // A complete date may carry a valid time. Validate the whole string
        // before reducing it to the field's configured precision.
        var formats = [];
        // In twelve-hour mode, a date without a time means midnight. An hour
        // without a meridiem remains ambiguous and must not be guessed.
        if (/K/.test(unescaped) && /[Yy]/.test(unescaped) && /[mnFM]/.test(unescaped) && /[dj]/.test(unescaped)) {
            var parts = format.match(/\\.|./g) || [];
            var firstTime = parts.findIndex(function (part) { return /^[HhGiSsK]$/.test(part); });
            var dateFormat = parts.slice(0, firstTime).join('').replace(/(?:\s|\\T)+$/, '');
            result = parse(normalizeInput(text, dateFormat, locale), dateFormat, locale, false);
            if (result) return result;
        }
        if (!/[HhGiSsK]/.test(unescaped) && /[Yy]/.test(unescaped) && /[mnFM]/.test(unescaped) && /[dj]/.test(unescaped)) {
            formats.push(format + ' H:i:S', format + '\\TH:i:S');
        } else if (/i$/.test(format) && !/[SsK]/.test(unescaped)) {
            formats.push(format + ':S');
        }
        for (var i = 0; i < formats.length; i++) {
            result = parse(normalizeInput(text, formats[i], locale), formats[i], locale, false);
            if (result) return parse(flatpickr.formatDate(result, format, locale), format, locale, false);
        }
        return null;
    }

    function DateValue(date, format, locale) {
        this.date = new Date(date.getTime());
        this.formatString = format;
        this.locale = locale;
    }
    DateValue.prototype.toDate = function () { return new Date(this.date.getTime()); };
    DateValue.prototype.valueOf = function () { return this.date.getTime(); };
    DateValue.prototype.clone = function () { return new DateValue(this.date, this.formatString, this.locale); };
    DateValue.prototype.isValid = function () { return !isNaN(this.date.getTime()); };
    DateValue.prototype.format = function (format) { return flatpickr.formatDate(this.date, format ? convertFormat(format) : this.formatString, this.locale); };

    function inputOf(node) {
        return $(node).is('input') ? node : $(node).find('input').first()[0];
    }

    // Bootstrap datetimepicker-style drill-up navigation, backed by Flatpickr's date handling.
    function calendarNavigation(instance) {
        if (instance.config.noCalendar || instance.config.showMonths !== 1) return;
        var calendar = instance.calendarContainer;
        var mode = 'days', viewYear = instance.currentYear, firstYear = viewYear - 5;
        calendar.classList.add('admin-datepicker-tiered');
        var header = document.createElement('div');
        header.className = 'admin-datepicker-navigation';
        function button(className, label) {
            var el = document.createElement('button');
            el.type = 'button'; el.className = className; el.textContent = label;
            return el;
        }
        var prev = button('admin-datepicker-prev', '');
        var title = button('admin-datepicker-title', '');
        var next = button('admin-datepicker-next', '');
        prev.innerHTML = instance.config.prevArrow;
        next.innerHTML = instance.config.nextArrow;
        header.appendChild(prev); header.appendChild(title); header.appendChild(next);
        calendar.insertBefore(header, instance.monthNav);
        var panel = document.createElement('div');
        panel.className = 'admin-datepicker-periods';
        panel.id = 'admin-datepicker-periods-' + (++nextId);
        panel.setAttribute('role', 'group');
        title.setAttribute('aria-controls', panel.id);
        calendar.insertBefore(panel, instance.innerContainer);
        var numericMonths = /月$/.test(instance.l10n.months.longhand[0]);
        function allowed(year, month) {
            var min = instance.config.minDate, max = instance.config.maxDate;
            var start = localDate(year, month === undefined ? 0 : month, 1);
            var end = localDate(year, month === undefined ? 12 : month + 1, 0, 23, 59, 59, 999);
            return year >= 1 && year <= 9999 && !(min && end < min) && !(max && start > max);
        }
        function canMove(step) {
            if (mode === 'days') {
                var date = localDate(instance.currentYear, instance.currentMonth + step, 1);
                return allowed(date.getFullYear(), date.getMonth());
            }
            if (mode === 'months') return allowed(viewYear + step);
            var start = firstYear + step * 12;
            for (var year = start; year < start + 12; year++) if (allowed(year)) return true;
            return false;
        }
        function render() {
            calendar.setAttribute('data-admin-calendar-view', mode);
            panel.hidden = mode === 'days';
            title.setAttribute('aria-expanded', String(mode !== 'days'));
            title.textContent = mode === 'days'
                ? instance.l10n.months.longhand[instance.currentMonth] + ' ' + instance.currentYear
                : mode === 'months' ? String(viewYear) : firstYear + '-' + (firstYear + 11);
            panel.setAttribute('aria-label', mode === 'months' ? instance.l10n.monthAriaLabel : instance.l10n.yearAriaLabel);
            prev.setAttribute('aria-label', mode === 'days' ? 'Previous month' : mode === 'months' ? 'Previous year' : 'Previous years');
            next.setAttribute('aria-label', mode === 'days' ? 'Next month' : mode === 'months' ? 'Next year' : 'Next years');
            prev.disabled = !canMove(-1); next.disabled = !canMove(1);
            panel.textContent = '';
            if (mode === 'days') return;
            for (var index = 0; index < 12; index++) {
                (function (value) {
                    var monthView = mode === 'months';
                    var year = monthView ? viewYear : firstYear + value;
                    var item = button('admin-datepicker-period', monthView
                        ? (numericMonths ? (value + 1) + '月' : instance.l10n.months.shorthand[value]) : String(year));
                    item.disabled = !allowed(year, monthView ? value : undefined);
                    var selected = year === instance.currentYear && (!monthView || value === instance.currentMonth);
                    item.setAttribute('aria-pressed', String(selected));
                    item.addEventListener('click', function () {
                        if (monthView) {
                            instance.jumpToDate(localDate(viewYear, value, 1), true);
                            mode = 'days';
                        } else {
                            viewYear = year;
                            mode = 'months';
                        }
                        render(); title.focus();
                    });
                    panel.appendChild(item);
                }(index));
            }
        }
        title.addEventListener('click', function () {
            if (mode === 'days') { mode = 'months'; viewYear = instance.currentYear; }
            else if (mode === 'months') { mode = 'years'; firstYear = viewYear - 5; }
            render();
        });
        function move(step) {
            if (!canMove(step)) return;
            if (mode === 'days') instance.changeMonth(step);
            else if (mode === 'months') viewYear += step;
            else firstYear += step * 12;
            render();
        }
        prev.addEventListener('click', function () { move(-1); });
        next.addEventListener('click', function () { move(1); });
        header.addEventListener('keydown', function (event) {
            // Keep Flatpickr's day-grid keyboard handler away from the navigation buttons.
            event.stopPropagation();
            if (event.key === 'Escape') {
                event.preventDefault();
                if (mode === 'days') instance.close();
                else { mode = mode === 'years' ? 'months' : 'days'; render(); title.focus(); }
            }
        });
        panel.addEventListener('keydown', function (event) {
            event.stopPropagation();
            if (event.key === 'Escape') {
                event.preventDefault(); mode = mode === 'years' ? 'months' : 'days'; render(); title.focus(); return;
            }
            var offset = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -4, ArrowDown: 4 }[event.key];
            if (!offset && event.key !== 'Home' && event.key !== 'End') return;
            event.preventDefault();
            var items = Array.from(panel.children), index = items.indexOf(document.activeElement);
            var target = event.key === 'Home' ? 0 : event.key === 'End' ? 11 : index + offset;
            while (target >= 0 && target < 12 && items[target].disabled) target += offset < 0 || event.key === 'End' ? -1 : 1;
            if (items[target]) items[target].focus();
        });
        instance.config.onClose.push(function () { mode = 'days'; render(); });
        instance.config.onOpen.push(function () { mode = 'days'; render(); });
        instance.config.onMonthChange.push(render);
        instance.config.onYearChange.push(render);
        instance.config.onValueUpdate.push(render);
        // Silent jumpToDate/setDate/clear calls still rebuild the day grid.
        // Keep the custom header in that same redraw, even without change hooks.
        var redraw = instance.redraw;
        instance.redraw = function () {
            var result = redraw.apply(instance, arguments);
            render();
            return result;
        };
        instance.config.onDestroy.push(function () { instance.redraw = redraw; });
        render();
    }

    function init(node, supplied) {
        var input = inputOf(node);
        if (!input) return null;
        input.setAttribute('autocomplete', 'off');
        var existing = $(input).data('adminDatepicker');
        if (existing) existing.destroy();
        else if (input._flatpickr) input._flatpickr.destroy();
        var options = $.extend({}, supplied);
        var cascadeDisabled = $(input).data('adminCascadeDisabled');
        // Flatpickr itself adds readonly when manual typing is disabled.
        var managedReadonly = options.allowInput === false && !input.readOnly;
        function locked() { return (input.readOnly && !managedReadonly) || input.matches(':disabled'); }
        var nativeFormat = options.dateFormat || convertFormat(options.format);
        var locale = $.extend({}, flatpickr.l10ns.default, localeFor(options.locale));
        var unescaped = nativeFormat.replace(/\\./g, '');
        var hasTime = /[HhGgiSsK]/.test(unescaped);
        var hasDate = /[YymndjFMlDwWU]/.test(unescaped);
        var invalid = null;
        var parseRejected = false;
        var rawValue = input.value;
        var previous = null;
        var previousSelection = '';
        var committing = false;
        var manuallyEdited = false;
        var internalInput = false;
        var fp;
        var id = ++nextId;
        var host = $(node);
        var group = $(input).closest('.input-group');
        var baseMin = options.minDate;
        var baseMax = options.maxDate;
        var cleanup = [];
        var destroyed = false;
        var modal = $(input).closest('.modal');
        var modalNamespace = '.adminDatepickerModal' + id;
        var modalOpening = !!(modal.hasClass('fade') && modal.data('bs.modal') &&
            modal.data('bs.modal').isShown && !modal.hasClass('in'));
        var pendingOpen = false;
        if (modal.length) {
            modal.on('show.bs.modal' + modalNamespace, function (event) {
                if (event.target === this && !event.isDefaultPrevented()) modalOpening = true;
            }).on('shown.bs.modal' + modalNamespace, function (event) {
                if (event.target !== this) return;
                modalOpening = false;
                if (pendingOpen && !destroyed) {
                    pendingOpen = false;
                    controller.show();
                }
            }).on('hide.bs.modal' + modalNamespace, function (event) {
                if (event.target === this && !event.isDefaultPrevented()) { modalOpening = false; pendingOpen = false; }
            });
            cleanup.push(function () { modal.off(modalNamespace); });
        }
        var ignored = ['allowInputToggle', 'useCurrent', 'useStrict', 'sideBySide', 'icons', 'tooltips', 'widgetPositioning'];
        var unsupported = ['timeZone', 'disabledTimeIntervals', 'enabledHours', 'disabledHours', 'viewMode', 'toolbarPlacement', 'extraFormats', 'parseInputDate'];
        unsupported.forEach(function (key) {
            if (options[key] !== undefined && options[key] !== false && options[key] !== '') {
                throw new Error('Datepicker option ' + key + ' is not supported; migrate it to Flatpickr options.');
            }
        });

        function parseInput(value, format) {
            if (typeof options.parseDate !== 'function') return parseManual(value, format, locale);
            var date = options.parseDate(value, format);
            return date && typeof date.getTime === 'function' && !isNaN(date.getTime())
                ? new Date(date.getTime()) : null;
        }

        function bound(value) {
            var result = parse(value, nativeFormat, locale, true);
            if (!result && value !== undefined && value !== null && value !== false && value !== '') throw new Error('Invalid datepicker boundary: ' + value);
            return result;
        }
        baseMin = bound(baseMin);
        baseMax = bound(baseMax);
        var config = $.extend({}, options, {
            dateFormat: nativeFormat, locale: locale,
            enableTime: options.enableTime === undefined ? hasTime : options.enableTime,
            noCalendar: options.noCalendar === undefined ? !hasDate : options.noCalendar,
            enableSeconds: options.enableSeconds === undefined ? /[Ss]/.test(unescaped) : options.enableSeconds,
            time_24hr: options.time_24hr === undefined ? !/K/.test(unescaped) : options.time_24hr,
            minuteIncrement: options.stepping || options.minuteIncrement || 1,
            defaultHour: options.defaultHour === undefined ? 0 : options.defaultHour,
            defaultMinute: options.defaultMinute === undefined ? 0 : options.defaultMinute,
            defaultSeconds: options.defaultSeconds === undefined ? 0 : options.defaultSeconds,
            allowInput: options.allowInput === undefined ? true : options.allowInput,
            clickOpens: options.clickOpens !== false,
            allowInvalidPreload: false, disableMobile: true,
            errorHandler: function (error) {
                if (!invalid) (options.errorHandler || console.warn)(error);
            },
            minDate: baseMin || undefined, maxDate: baseMax || undefined,
            monthSelectorType: 'static',
            parseDate: function (text, format) {
                var result = parseInput(text, format);
                if (!result && text) {
                    invalid = rawValue || String(text);
                    parseRejected = true;
                }
                return result || undefined;
            },
            onChange: [function (dates, text) {
                // Flatpickr dispatches an input event after its change hooks.
                internalInput = true;
                // Reject only the failed parse that caused this change. A subsequent calendar
                // selection is a new valid edit, even when the previous input was invalid.
                if (parseRejected) { parseRejected = false; restoreInvalid(); return; }
                var recovering = !!invalid || input.validity.customError;
                manuallyEdited = false;
                invalid = null;
                rawValue = text;
                input.setCustomValidity('');
                if (fp && fp.altInput) fp.altInput.setCustomValidity('');
                var selection = dates.map(function (date) { return date.getTime(); }).join(',');
                if (selection === previousSelection && !recovering) return;
                previousSelection = selection;
                var date = dates.length ? new DateValue(dates[0], nativeFormat, locale) : false;
                var event = $.Event('dp.change', { date: date, oldDate: previous });
                previous = date;
                host.trigger(event);
            }].concat(options.onChange || []),
            onOpen: [function (dates, text, instance) {
                if (locked()) { instance.close(); return; }
                if (modalOpening) { pendingOpen = true; instance.close(); return; }
                document.addEventListener('scroll', reposition, true);
                host.trigger('dp.show');
            }].concat(options.onOpen || []),
            onClose: [function () {
                document.removeEventListener('scroll', reposition, true);
                host.trigger('dp.hide');
            }].concat(options.onClose || []),
            onReady: [function (dates, text, instance) {
                if (dates.length) previous = new DateValue(dates[0], nativeFormat, locale);
                previousSelection = dates.map(function (date) { return date.getTime(); }).join(',');
                restoreInvalid();
                parseRejected = false;
                var calendar = instance.calendarContainer;
                calendar.classList.add('admin-datepicker');
                calendarNavigation(instance);
                // Bootstrap dropdowns and X-Editable must not treat calendar interactions as outside clicks.
                calendar.addEventListener('click', function (event) { event.stopPropagation(); });
                if (options.showClear || options.showTodayButton || options.showClose || options.mode === 'multiple') {
                    var footer = document.createElement('div');
                    footer.className = 'admin-datepicker-buttons';
                    var chinese = /^zh/i.test(String(options.locale));
                    function button(label, click) {
                        var el = document.createElement('button');
                        el.type = 'button'; el.className = 'btn btn-default btn-xs'; el.textContent = label;
                        el.addEventListener('click', click); footer.appendChild(el);
                    }
                    if (options.showTodayButton) button(chinese ? '今天' : 'Today', function () { controller.date(new Date()); });
                    if (options.showClear || options.mode === 'multiple') button(chinese ? '清空' : 'Clear', function () { controller.clear(); instance.close(); });
                    if (options.showClose) button(chinese ? '关闭' : 'Close', function () { instance.close(); });
                    calendar.appendChild(footer);
                }
            }].concat(options.onReady || [])
        });
        function restoreInvalid() {
            if (invalid) {
                var visible = fp && fp.altInput || input;
                visible.value = invalid;
                visible.setCustomValidity('Invalid date');
                input.setCustomValidity('Invalid date');
            }
        }
        if (options.calendarWeeks !== undefined) config.weekNumbers = options.calendarWeeks;
        if (options.date !== undefined) config.defaultDate = options.date;
        if (options.defaultDate === false) delete config.defaultDate;
        if (options.widgetParent) config.appendTo = $(options.widgetParent)[0];
        // Modal calendars stay in the field's DOM branch so a press released on
        // the calendar remains inside .modal-dialog. Other calendars are mounted
        // on body to escape clipped table and dropdown containers.
        if (!config.appendTo) {
            config.appendTo = config.inline || config.static || modal.length ? input.parentNode : document.body;
        }
        if (!config.inline && !config.static && typeof config.position !== 'function') {
            var calendarPosition = config.position;
            config.position = function (instance, element) { positionCalendar(instance, calendarPosition, element); };
        }
        var disable = [].concat(config.disable || []);
        if (options.disabledDates) disable = disable.concat(options.disabledDates.map(function (value) {
            return bound(value);
        }));
        if (options.daysOfWeekDisabled) disable.push(function (date) { return options.daysOfWeekDisabled.indexOf(date.getDay()) !== -1; });
        if (disable.length) config.disable = disable;
        if (options.enabledDates) config.enable = options.enabledDates.map(function (value) { return bound(value); });
        ['minTime', 'maxTime'].forEach(function (key) {
            if (typeof options[key] === 'string') {
                config[key] = parse(options[key], 'H:i:S', locale, false) || parse(options[key], 'H:i', locale, false);
                if (!config[key]) throw new Error('Invalid datepicker boundary: ' + options[key]);
            }
        });
        ignored.concat(unsupported, ['format', 'date', 'stepping', 'calendarWeeks', 'widgetParent', 'disabledDates', 'enabledDates', 'daysOfWeekDisabled', 'showClear', 'showTodayButton', 'showClose']).forEach(function (key) { delete config[key]; });

        var controller = {
            input: input, baseMin: baseMin, baseMax: baseMax,
            show: function () {
                if (locked()) return controller;
                if (modalOpening) pendingOpen = true;
                else fp.open();
                return controller;
            },
            hide: function () { pendingOpen = false; fp.close(); return controller; },
            clear: function () { invalid = null; rawValue = ''; input.setCustomValidity(''); fp.clear(); return controller; },
            date: function (value) {
                if (!arguments.length) return fp.selectedDates.length ? new DateValue(fp.selectedDates[0], nativeFormat, locale) : null;
                if (value === false || value === null || value === '') return controller.clear();
                invalid = null; rawValue = typeof value === 'string' ? value : '';
                if (Array.isArray(value)) value = window.Array.from(value);
                fp.setDate(value && typeof value.toDate === 'function' ? value.toDate() : value, true);
                return controller;
            },
            minDate: function (value) { if (!arguments.length) return fp.config.minDate || false; fp.set('minDate', bound(value) || undefined); return controller; },
            maxDate: function (value) { if (!arguments.length) return fp.config.maxDate || false; fp.set('maxDate', bound(value) || undefined); return controller; },
            destroy: function () {
                if (destroyed) return;
                destroyed = true;
                cleanup.forEach(function (fn) { fn(); });
                $(input).off('.adminDatepicker').removeData('adminDatepicker').removeData('DateTimePicker');
                if (node !== input) host.removeData('DateTimePicker').removeData('adminDatepicker');
                input.setCustomValidity('');
                if (fp) fp.destroy();
                live.delete(controller);
            },
            cleanup: cleanup,
            parseInput: function () { return inputDates()[0] || null; },
            validate: validate,
            commit: commit,
            locked: locked,
            rangeBounds: function (min, max) {
                // Updating Flatpickr's boundaries rewrites inputs and filters selected
                // dates. Preserve pending edits until they have been committed.
                function equal(a, b) { return (!a && !b) || (a && b && a.getTime() === b.getTime()); }
                if (equal(min, fp.config.minDate) && equal(max, fp.config.maxDate)) return;
                var text = input.value, altText = fp.altInput && fp.altInput.value;
                var selected = fp.selectedDates.slice(), latest = fp.latestSelectedDateObj;
                fp.set({ minDate: min || undefined, maxDate: max || undefined });
                fp.selectedDates = selected;
                fp.latestSelectedDateObj = latest;
                input.value = text;
                if (fp.altInput) fp.altInput.value = altText;
                fp.redraw();
            }
        };
        function visibleInput() { return fp && fp.altInput || input; }
        function visibleFormat() { return fp && fp.altInput ? fp.config.altFormat : nativeFormat; }
        function selectedText(format) {
            var separator = fp.config.mode === 'range' ? fp.l10n.rangeSeparator : fp.config.conjunction;
            return fp.selectedDates.map(function (date) { return fp.formatDate(date, format); }).join(separator);
        }
        function unchangedInput() {
            return fp && !manuallyEdited && visibleInput().value === selectedText(visibleFormat());
        }
        function inputDates() {
            // Rendered text may omit precision or be outside a custom parser's
            // accepted input syntax. Reuse its already accepted dates until edited.
            if (unchangedInput()) return fp.selectedDates.slice();
            var text = visibleInput().value;
            return text ? inputValues(text).map(function (value) { return parseInput(value, visibleFormat()); }) : [];
        }
        function inputValues(text) {
            return options.mode === 'multiple' ? text.split(options.conjunction || ', ')
                : options.mode === 'range' ? text.split(locale.rangeSeparator || ' to ') : [text];
        }
        function withinLimits(date) {
            if (!fp || !fp.isEnabled(date, true)) return !fp;
            var limits = fp.config;
            if (hasTime && ((fp.minDateHasTime && date < limits.minDate) ||
                (fp.maxDateHasTime && date > limits.maxDate))) return false;
            function seconds(value) { return value.getHours() * 3600 + value.getMinutes() * 60 + value.getSeconds(); }
            var time = seconds(date), min = limits.minTime && seconds(limits.minTime), max = limits.maxTime && seconds(limits.maxTime);
            if (min != null && max != null && min > max) return time >= min || time <= max;
            return !(min != null && time < min || max != null && time > max);
        }
        function validate() {
            // Flatpickr also dispatches input after onChange; keep the restored invalid value invalid.
            var visible = visibleInput();
            rawValue = visible.value;
            invalid = rawValue && inputDates().some(function (date) {
                return !date || !withinLimits(date);
            }) ? rawValue : null;
            var message = invalid ? 'Invalid date' : '';
            if (!invalid && controller.validateRange && !controller.validateRange()) message = 'Invalid date range';
            input.setCustomValidity(message);
            visible.setCustomValidity(message);
        }
        function commit() {
            if (!fp || locked() || committing) return !input.validity.customError;
            committing = true;
            try {
                if (controller.refreshRange) controller.refreshRange();
                validate();
                if (input.validity.customError) return false;
                if (unchangedInput()) return true;
                var dates = inputDates().map(function (date) {
                    // The submitted precision also controls the selected date.
                    return parse(flatpickr.formatDate(date, nativeFormat, locale), nativeFormat, locale, false) || date;
                });
                var changed = dates.map(function (date) { return date.getTime(); }).join(',') !== previousSelection;
                invalid = null; parseRejected = false;
                fp.setDate(window.Array.from(dates), changed);
                validate();
                return !input.validity.customError;
            } finally { committing = false; }
        }
        function guardInput(event) {
            if (locked()) { event.stopImmediatePropagation(); return; }
            if (modalOpening && (event.type === 'focus' || event.type === 'click')) {
                pendingOpen = true;
                event.stopImmediatePropagation();
                return;
            }
            if (event.type === 'keydown' && (event.key === 'Escape' || event.keyCode === 27) && fp && fp.isOpen) {
                fp.close();
                event.stopPropagation();
            }
            if (event.type === 'blur' || (event.type === 'keydown' && event.key === 'Enter')) {
                commit();
                if (input.validity.customError) {
                    event.stopImmediatePropagation();
                    if (event.type === 'keydown') { event.preventDefault(); visibleInput().reportValidity(); }
                }
            }
        }
        ['focus', 'click', 'keydown', 'blur'].forEach(function (type) {
            input.addEventListener(type, guardInput, true);
            cleanup.push(function () { input.removeEventListener(type, guardInput, true); });
        });
        function onInput() {
            if (!internalInput) manuallyEdited = true;
            internalInput = false;
            validate();
        }
        $(input).on('input.adminDatepicker', onInput);
        fp = flatpickr(input, config);
        if (!fp || !fp.config) throw new Error('Unable to initialize datepicker.');
        // Enter also invokes Flatpickr's own setDate handler after our commit.
        // Suppress its duplicate notification while preserving normal DOM events.
        var setDate = fp.setDate;
        fp.setDate = function (value, trigger, format) {
            if (!invalid && unchangedInput() && typeof value === 'string' && value === selectedText(format || nativeFormat) &&
                fp.selectedDates.map(function (date) { return date.getTime(); }).join(',') === previousSelection) return;
            var result = setDate.call(fp, value, trigger, format);
            if (!parseRejected) manuallyEdited = false;
            return result;
        };
        restoreInvalid();
        validate();
        function reposition(event) {
            if (!fp.isOpen || fp.config.inline || fp.config.static) return;
            if (event && fp.calendarContainer.contains(event.target)) return;
            var anchor = fp._positionElement;
            if (event && event.target !== document && event.target !== window &&
                !$.contains(event.target, anchor)) return;
            var rect = anchor.getBoundingClientRect();
            // The popup is mounted outside scrolling panels; close it when its anchor
            // is entirely outside the viewport or a clipping ancestor.
            if (rect.width && rect.height) {
                var top = 0, left = 0, bottom = window.innerHeight, right = window.innerWidth;
                for (var parent = anchor.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
                    var style = window.getComputedStyle(parent);
                    var box = parent.getBoundingClientRect();
                    if (/^(auto|scroll|hidden|clip|overlay)$/.test(style.overflowY || style.overflow)) {
                        top = Math.max(top, box.top + parent.clientTop);
                        bottom = Math.min(bottom, box.top + parent.clientTop + parent.clientHeight);
                    }
                    if (/^(auto|scroll|hidden|clip|overlay)$/.test(style.overflowX || style.overflow)) {
                        left = Math.max(left, box.left + parent.clientLeft);
                        right = Math.min(right, box.left + parent.clientLeft + parent.clientWidth);
                    }
                }
                if (rect.bottom <= top || rect.top >= bottom || rect.right <= left || rect.left >= right) {
                    fp.close();
                    return;
                }
            }
            fp._positionCalendar();
        }
        // Capture scrolls from any enclosing panel; scroll events do not bubble.
        cleanup.push(function () { document.removeEventListener('scroll', reposition, true); });
        function guardCalendar(event) {
            if (locked()) { event.preventDefault(); event.stopImmediatePropagation(); fp.close(); }
        }
        ['click', 'mousedown', 'touchstart', 'keydown', 'input', 'change', 'increment', 'blur'].forEach(function (type) {
            fp.calendarContainer.addEventListener(type, guardCalendar, true);
            cleanup.push(function () { fp.calendarContainer.removeEventListener(type, guardCalendar, true); });
        });
        function calendarKeydown(event) {
            if (event.key === 'Escape' || event.keyCode === 27) event.stopPropagation();
        }
        fp.calendarContainer.addEventListener('keydown', calendarKeydown);
        cleanup.push(function () { fp.calendarContainer.removeEventListener('keydown', calendarKeydown); });
        var stateObserver = new MutationObserver(function (records) {
            if (records.some(function (record) { return record.target === input && record.attributeName === 'readonly'; })) managedReadonly = false;
            if (fp.altInput) {
                fp.altInput.disabled = input.disabled;
                fp.altInput.readOnly = input.readOnly || !fp.config.allowInput;
                fp.altInput.required = input.required;
            }
            if (locked()) fp.close();
        });
        stateObserver.observe(input, { attributes: true, attributeFilter: ['readonly', 'disabled', 'required'] });
        $(input).parents('fieldset').each(function () { stateObserver.observe(this, { attributes: true, attributeFilter: ['disabled'] }); });
        cleanup.push(function () { stateObserver.disconnect(); });
        if (fp.altInput) {
            fp.altInput.setAttribute('autocomplete', 'off');
            fp.altInput.readOnly = input.readOnly || !fp.config.allowInput;
            if (cascadeDisabled) $(fp.altInput).data('adminCascadeDisabled', {disabled: cascadeDisabled.disabled});
            ['focus', 'click', 'keydown', 'blur'].forEach(function (type) {
                fp.altInput.addEventListener(type, guardInput, true);
                cleanup.push(function () { fp.altInput.removeEventListener(type, guardInput, true); });
            });
            $(fp.altInput).on('input.adminDatepicker', onInput);
            cleanup.push(function () { $(fp.altInput).off('.adminDatepicker'); });
        }
        controller.instance = fp;
        controller.id = id;
        $(input).data('adminDatepicker', controller).data('DateTimePicker', controller);
        if (node !== input) host.data('DateTimePicker', controller).data('adminDatepicker', controller);
        if (group.length) {
            var ns = '.adminDatepicker' + id;
            group.on('click' + ns, '.input-group-addon,.input-group-btn', function (event) { event.preventDefault(); controller.show(); });
            cleanup.push(function () { group.off(ns); });
        }
        live.add(controller);
        return controller;
    }

    function range(start, end, options) {
        var starts = $(start), ends = $(end);
        starts.each(function (index) {
            if (!ends[index]) return;
            var a = init(this, options), b = init(ends[index], $.extend({}, options, { useCurrent: false }));
            var ns = '.adminDateRange' + a.id;
            function ordered() {
                var from = a.parseInput(), to = b.parseInput();
                return !from || !to || from <= to;
            }
            a.validateRange = b.validateRange = ordered;
            function validateRange() { a.validate(); b.validate(); }
            function update() {
                var from = a.parseInput(), to = b.parseInput();
                // Conflicting edits must remain editable. Retain only configured
                // bounds until both endpoints form an ordered range.
                var compatible = !from || !to || from <= to;
                var min = compatible ? from : null, max = compatible ? to : null;
                if (a.baseMax && (!max || max > a.baseMax)) max = a.baseMax;
                if (b.baseMin && (!min || min < b.baseMin)) min = b.baseMin;
                a.rangeBounds(a.baseMin, max); b.rangeBounds(min, b.baseMax);
                validateRange();
            }
            a.refreshRange = b.refreshRange = update;
            var inputs = $(a.input).add(b.input).add(a.instance.altInput || []).add(b.instance.altInput || []);
            inputs.on('change' + ns + ' input' + ns, update);
            var unlink = function () { inputs.off(ns); };
            a.cleanup.push(unlink); b.cleanup.push(unlink);
            update();
        });
    }

    function destroy(root) {
        live.forEach(function (controller) {
            if (!root || root === controller.input || $.contains(root, controller.input)) controller.destroy();
        });
    }

    $.admin = $.admin || {};
    function prepare(root) {
        var controllers = [];
        live.forEach(function (controller) {
            if (!controller.locked() && (root === controller.input || $.contains(root, controller.input) || controller.input.form === root)) controllers.push(controller);
        });
        controllers.forEach(function (controller) { controller.commit(); });
        controllers.forEach(function (controller) { controller.validate(); });
        var invalid = controllers.filter(function (controller) { return controller.input.validity.customError; })[0];
        if (invalid) (invalid.instance.altInput || invalid.input).reportValidity();
        return !invalid;
    }
    $.admin.datepicker = { init: init, range: range, destroy: destroy, convertFormat: convertFormat, prepare: prepare };
    // Commit before Flatpickr's outside handler can clear or clamp pending edits.
    ['mousedown', 'touchstart', 'focus'].forEach(function (type) {
        document.addEventListener(type, function (event) {
            live.forEach(function (controller) {
                var fp = controller.instance;
                if (!fp.isOpen || fp.config.inline || fp.calendarContainer.contains(event.target) ||
                    event.target === controller.input || event.target === fp.altInput ||
                    fp.config.ignoredFocusElements.some(function (element) { return element.contains(event.target); })) return;
                controller.commit();
                fp.close();
            });
        }, true);
    });
    document.addEventListener('submit', function (event) {
        if (!prepare(event.target)) { event.preventDefault(); event.stopImmediatePropagation(); }
    }, true);
    $.fn.adminDatepicker = function (options) { return this.each(function () { init(this, options); }); };
    // Limited transition API for existing host scripts. Event dates expose format()/toDate(), not Moment.
    $.fn.datetimepicker = $.fn.adminDatepicker;
    $(window).on('admin:before-navigate.adminDatepicker', function () { destroy(document.getElementById('admin-content')); });
    $(document).on('hidden.bs.modal.adminDatepicker', '.modal', function () {
        if ($(this).is('[data-admin-action-shell]')) destroy(this);
        else {
            var modal = this;
            live.forEach(function (controller) { if ($.contains(modal, controller.input)) controller.hide(); });
        }
    });
    var observer = new MutationObserver(function () {
        if (!window.document || !document.documentElement) { observer.disconnect(); return; }
        live.forEach(function (controller) { if (!document.documentElement.contains(controller.input)) controller.destroy(); });
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });

    // X-Editable's bundled combodate input depends on Moment. Route its date types through Flatpickr.
    if ($.fn.editabletypes && $.fn.editabletypes.text) {
        var Text = $.fn.editabletypes.text;
        var DateInput = function (options) { this.init('adminDate', options, DateInput.defaults); };
        $.fn.editableutils.inherit(DateInput, Text);
        $.extend(DateInput.prototype, {
            render: function () {
                this.setClass();
                var options = $.extend({}, this.options.datepicker, { format: this.options.format, locale: this.options.locale, showClear: true, inline: true });
                var combo = this.options.combodate || {};
                if (/Y/.test(convertFormat(options.format))) {
                    if (combo.minYear && !options.minDate) options.minDate = String(combo.minYear) + '-01-01';
                    if (combo.maxYear && !options.maxDate) options.maxDate = String(combo.maxYear) + '-12-31';
                }
                this.$input.adminDatepicker(options);
            },
            value2input: function (value) { this.$input.data('adminDatepicker').date(value || null); },
            input2value: function () { return this.$input.val(); },
            destroy: function () { var picker = this.$input.data('adminDatepicker'); if (picker) picker.destroy(); }
        });
        DateInput.defaults = $.extend({}, Text.defaults, { format: 'YYYY-MM-DD', locale: 'en', clear: false, combodate: null, datepicker: null });
        $.fn.editabletypes.adminDate = DateInput;
        $.fn.editabletypes.combodate = DateInput;
    }
})(window, window.jQuery);
