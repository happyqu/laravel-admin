<?php

namespace Encore\Admin\Form\Field;

use Encore\Admin\Admin;
use Encore\Admin\Form\Cascade;
use Encore\Admin\Form\CascadeScript;
use Encore\Admin\Form\Field;

class Tip extends Field
{
    protected $content = '';

    protected $style = 'info';

    protected $showWhen = null;

    public function __construct($content = '', $arguments = [])
    {
        $this->content = (string) $content;
        $this->style = is_array($arguments) ? ($arguments[0] ?? 'info') : 'info';
    }

    public function content($content)
    {
        $this->content = (string) $content;

        return $this;
    }

    public function type($style = 'info')
    {
        $this->style = $style;

        return $this;
    }

    /**
     * Only display this tip when another field matches the given condition.
     *
     * @param string $column
     * @param string $operator
     * @param mixed  $value
     *
     * @return $this
     */
    public function showWhen($column, $operator = '=', $value = null)
    {
        if (func_num_args() === 2) {
            $value = $operator;
            $operator = '=';
        }

        $this->showWhen = [
            'column'   => (string) $column,
            'operator' => (string) $operator,
            'value'    => $this->formatConditionValue($operator, $value),
        ];

        return $this;
    }

    protected function formatConditionValue($operator, $value)
    {
        if (in_array($operator, ['in', 'notIn', 'oneIn', 'oneNotIn'], true)) {
            return array_values(array_map(
                static fn ($item) => is_scalar($item) ? (string) $item : $item,
                (array) $value
            ));
        }

        if (is_array($value)) {
            return array_map('strval', $value);
        }

        if (is_scalar($value) || $value === null) {
            return (string) $value;
        }

        return $value;
    }

    public function render()
    {
        if (!$this->shouldRender()) {
            return '';
        }

        $style = in_array($this->style, ['info', 'success', 'warning', 'danger'], true)
            ? $this->style : 'info';
        $template = $this->content;
        preg_match_all('/\{([^{}]+)\}/', $template, $matches);
        $names = array_unique(array_map('trim', $matches[1] ?? []));
        if ($this->showWhen) {
            $names[] = $this->showWhen['column'];
        }

        [$fields, $values] = $this->resolveFields(array_unique($names));
        $initial = $this->interpolate($template, $values);
        $id = 'admin-tip-'.bin2hex(random_bytes(5));
        $hidden = $this->showWhen && !Cascade::matches($this->showWhen['operator'],
            $values[$this->showWhen['column']] ?? null, $this->showWhen['value']);

        if ($names) {
            Admin::script($this->script($id));
        }

        return '<div class="alert alert-'.$style.' admin-tip'.($hidden ? ' hide' : '').'"'
            .' data-admin-tip="'.e($id).'"'
            .' data-admin-tip-template="'.e($template).'"'
            .' data-admin-tip-fields="'.e(json_encode((object) $fields, JSON_INVALID_UTF8_SUBSTITUTE)).'"'
            .$this->conditionAttributes().'>'.e($initial).'</div>';
    }

    protected function conditionAttributes(): string
    {
        if (!$this->showWhen) {
            return '';
        }

        $value = json_encode(
            $this->showWhen['value'],
            JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS
                | JSON_HEX_QUOT | JSON_INVALID_UTF8_SUBSTITUTE
        );

        return ' data-show-when-column="'.e($this->showWhen['column']).'"'
            .' data-show-when-operator="'.e($this->showWhen['operator']).'"'
            .' data-show-when-value="'.e($value).'"';
    }

    protected function hostFields()
    {
        $host = $this->cascadeHost ?: $this->form;

        return $host && method_exists($host, 'fields') ? $host->fields() : [];
    }

    /** Resolve actual HTML names, including row-specific names in nested forms. */
    protected function resolveFields(array $names): array
    {
        $fields = $values = [];
        foreach ($names as $name) {
            $fields[$name] = [];
        }

        foreach ($this->hostFields() as $field) {
            $columns = $field->column();
            foreach ((array) $columns as $key => $column) {
                if (!array_key_exists($column, $fields)) {
                    continue;
                }
                $inputName = $field->getElementName();
                $inputName = is_array($columns) ? ($inputName[$key] ?? '') : $inputName;
                if (is_string($inputName) && $inputName !== '') {
                    $fields[$column][] = $inputName;
                }

                if (array_key_exists($column, $values) || !$field->isCascadeActiveForRender()) {
                    continue;
                }
                $value = $field->value();
                if (is_array($columns)) {
                    $value = $value[$key] ?? null;
                }
                $path = trim(str_replace(['[', ']'], ['.', ''], $inputName), '.');
                $values[$column] = old($path, $value);
            }
        }

        foreach ($fields as $name => &$inputNames) {
            $inputNames = array_values(array_unique($inputNames ?: [$this->formatName($name)]));
        }

        return [$fields, $values];
    }

    protected function interpolate(string $template, array $values): string
    {
        return preg_replace_callback('/\{([^{}]+)\}/', static function ($match) use ($values) {
            $value = $values[trim($match[1])] ?? '';
            return implode('、', array_filter(array_map(
                static fn ($item) => is_scalar($item) ? (string) $item : '',
                (array) $value
            ), static fn ($item) => $item !== ''));
        }, $template);
    }

    protected function script(string $id): string
    {
        $selector = json_encode('[data-admin-tip="'.$id.'"]',
            JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT);
        $runtime = $this->showWhen ? CascadeScript::runtime() : '';

        return <<<JS
;(function ($) {
    {$runtime}
    $.admin = $.admin || {};
    if (!$.admin.tip) {
        $.admin.tip = {
            init: function (element) {
                var tip = $(element);
                if (tip.data('adminTipState')) return;
                var scope = tip.closest('form');
                scope = scope.length ? scope : $(document);
                var template = tip.attr('data-admin-tip-template') || '';
                var fields = JSON.parse(tip.attr('data-admin-tip-fields') || '{}');
                var column = tip.attr('data-show-when-column');
                var operator = tip.attr('data-show-when-operator');
                var expected = operator ? JSON.parse(tip.attr('data-show-when-value')) : null;
                var names = [];
                Object.keys(fields).forEach(function (name) {
                    fields[name].forEach(function (inputName) {
                        names.push(inputName, inputName + '[]');
                    });
                });

                function controls(name) {
                    var result = $();
                    (fields[name] || []).forEach(function (inputName) {
                        [inputName, inputName + '[]'].forEach(function (exact) {
                            var form = scope[0];
                            var matches = form.elements ? $(form.elements.namedItem(exact)) : scope.find(':input[name]');
                            result = result.add(matches.filter(function () {
                                return this.name === exact && !$(this).closest('.cascade-group.hide').length;
                            }));
                        });
                    });
                    return result;
                }

                function collected(name) {
                    var inputs = controls(name);
                    var multiple = inputs.is('select[multiple], input[type=checkbox]') ||
                        inputs.filter(function () { return /\[\]$/.test(this.name); }).length > 0;
                    var values = [];
                    inputs.each(function () {
                        if ((this.type === 'checkbox' || this.type === 'radio') && !this.checked) return;
                        var current = $(this).val();
                        if (Array.isArray(current)) values = values.concat(current);
                        else if (current !== null && current !== undefined) values.push(current);
                    });
                    if (multiple) values = values.filter(function (item) { return item !== ''; });
                    return multiple ? values : (values.length ? values[0] : null);
                }

                function render() {
                    var cache = Object.create(null);
                    function actual(name) {
                        if (!Object.prototype.hasOwnProperty.call(cache, name)) cache[name] = collected(name);
                        return cache[name];
                    }
                    tip.text(template.replace(/\{([^{}]+)\}/g, function (match, name) {
                        var value = actual($.trim(name));
                        return value == null ? '' : (Array.isArray(value) ? value.join('、') : String(value));
                    }));
                    if (operator) {
                        tip.toggleClass('hide', !$.admin.cascade.matches(operator, actual(column), expected));
                    }
                }

                tip.data('adminTipState', {names: names, render: render});
                $.admin.tip.listen(scope);
                render();
            },
            listen: function (scope) {
                if (scope.data('adminTipListening')) return;
                scope.data('adminTipListening', true);
                scope.on('input.adminTip change.adminTip ifChanged.adminTip admin:cascade-change.adminTip', function (event) {
                    scope.find('.admin-tip').each(function () {
                        var tip = $(this);
                        var owner = tip.closest('form')[0] || document;
                        var state = tip.data('adminTipState');
                        if (owner === scope[0] && state &&
                            (event.type === 'admin:cascade-change' || state.names.indexOf(event.target.name) !== -1)) {
                            state.render();
                        }
                    });
                });
            }
        };
    }
    $({$selector}).each(function () { $.admin.tip.init(this); });
})(jQuery);
JS;
    }
}
