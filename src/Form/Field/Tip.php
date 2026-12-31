<?php

namespace Encore\Admin\Form\Field;

use Encore\Admin\Admin;
use Encore\Admin\Form\Field;

class Tip extends Field
{
    protected $content = '';

    protected $style = 'info';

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

        Admin::script($this->script($id));

        return '<div class="alert alert-'.$style.' admin-tip" data-admin-tip="'.e($id).'"'
            .' data-admin-tip-template="'.e($template).'">'.e($initial).'</div>';
    }

    protected function fieldValues(string $template): array
    {
        $host = $this->form ?: $this->cascadeHost;

        if (!$host || !method_exists($host, 'fields')) {
            return [];
        }

        preg_match_all('/\{([^{}]+)\}/', $template, $matches);
        $names = array_unique(array_map('trim', $matches[1] ?? []));
        $fields = collect($host->fields());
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

        return <<<JS
;(function ($) {
    var tip = $({$selector});
    if (!tip.length) return;
    var scope = tip.closest('form');
    scope = scope.length ? scope : $(document);
    var template = tip.attr('data-admin-tip-template') || '';

    function value(name) {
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
        }).join('、');
    }

    function render() {
        tip.text(template.replace(/\{([^{}]+)\}/g, function (match, name) {
            return value($.trim(name));
        }));
    }

    scope.off('{$namespace}').on('input{$namespace} change{$namespace}', render);
    render();
})(jQuery);
JS;
    }
}
