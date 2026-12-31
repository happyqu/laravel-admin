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
        $initial = $this->interpolate($template, $this->fieldValues($template));
        $id = 'admin-tip-'.bin2hex(random_bytes(5));
        $hidden = $this->showWhen && !$this->showWhenMatches();

        Admin::script($this->script($id));

        return '<div class="alert alert-'.$style.' admin-tip'.($hidden ? ' hide' : '').'"'
            .' data-admin-tip="'.e($id).'"'
            .' data-admin-tip-template="'.e($template).'"'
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

    protected function showWhenMatches(): bool
    {
        $actual = null;

        foreach ($this->hostFields() as $field) {
            if ($field->column() === $this->showWhen['column']) {
                $actual = old($this->showWhen['column'], $field->value());
                break;
            }
        }

        return Cascade::matches($this->showWhen['operator'], $actual, $this->showWhen['value']);
    }

    protected function hostFields()
    {
        $host = $this->form ?: $this->cascadeHost;

        if (!$host || !method_exists($host, 'fields')) {
            return [];
        }

        return $host->fields();
    }

    protected function fieldValues(string $template): array
    {
        preg_match_all('/\{([^{}]+)\}/', $template, $matches);
        $names = array_unique(array_map('trim', $matches[1] ?? []));
        $fields = collect($this->hostFields());
        $values = [];

        foreach ($names as $name) {
            $field = $fields->first(static fn ($field) => $field->column() === $name);

            if (!$field) {
                continue;
            }

            $value = old($name, $field->value());

            if (is_array($value)) {
                $value = implode('、', array_map(
                    static fn ($item) => is_scalar($item) ? (string) $item : '',
                    $value
                ));
            }

            $values[$name] = is_scalar($value) ? (string) $value : '';
        }

        return $values;
    }

    protected function interpolate(string $template, array $values): string
    {
        return preg_replace_callback('/\{([^{}]+)\}/', static function ($match) use ($values) {
            return $values[trim($match[1])] ?? '';
        }, $template);
    }

    protected function script(string $id): string
    {
        $selector = json_encode('[data-admin-tip="'.$id.'"]',
            JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT);
        $namespace = '.adminTip'.str_replace('-', '', $id);
        $runtime = $this->showWhen ? CascadeScript::runtime() : '';
        $condition = $this->showWhen ? 'true' : 'false';

        return <<<JS
;(function ($) {
    {$runtime}
    var tip = $({$selector});
    if (!tip.length) return;
    var scope = tip.closest('form');
    scope = scope.length ? scope : $(document);
    var template = tip.attr('data-admin-tip-template') || '';

    function collected(name) {
        var values = [];
        scope.find(':input').filter(function () {
            return this.name === name || this.name === name + '[]';
        }).each(function () {
            if ((this.type === 'checkbox' || this.type === 'radio') && !this.checked) return;
            var current = $(this).val();
            if (Array.isArray(current)) values = values.concat(current);
            else if (current !== null && current !== undefined) values.push(current);
        });
        return values.map(function (item) {
            return $.trim(String(item));
        }).filter(function (item) {
            return item !== '';
        });
    }

    function value(name) {
        return collected(name).join('、');
    }

    function actual(name) {
        var values = collected(name);
        return values.length > 1 ? values : (values.length ? values[0] : '');
    }

    function render() {
        tip.text(template.replace(/\{([^{}]+)\}/g, function (match, name) {
            return value($.trim(name));
        }));
        if ({$condition}) {
            tip.toggleClass('hide', !$.admin.cascade.matches(
                tip.attr('data-show-when-operator'),
                actual(tip.attr('data-show-when-column')),
                JSON.parse(tip.attr('data-show-when-value'))
            ));
        }
    }

    scope.off('{$namespace}').on('input{$namespace} change{$namespace}', render);
    render();
})(jQuery);
JS;
    }
}
