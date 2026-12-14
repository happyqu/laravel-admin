<?php

namespace Encore\Admin\Grid\Displayers;

use Encore\Admin\Admin;
use Illuminate\Support\Arr;

class Editable extends AbstractDisplayer
{
    /**
     * @var array
     */
    protected $arguments = [];

    /**
     * Type of editable.
     *
     * @var string
     */
    protected $type = '';

    /**
     * Options of editable function.
     *
     * @var array
     */
    protected $options = [
        'emptytext'  => '<i class="fa fa-pencil"></i>',
    ];

    /**
     * @var array
     */
    protected $attributes = [];

    /**
     * Add options for editable.
     *
     * @param array $options
     */
    public function addOptions($options = [])
    {
        $this->options = array_merge($this->options, $options);
    }

    /**
     * Add attributes for editable.
     *
     * @param array $attributes
     */
    public function addAttributes($attributes = [])
    {
        $this->attributes = array_merge($this->attributes, $attributes);
    }

    /**
     * Text type editable.
     */
    public function text()
    {
    }

    /**
     * Textarea type editable.
     */
    public function textarea()
    {
    }

    /**
     * Select type editable.
     *
     * @param array|\Closure $options
     */
    public function select($options = [])
    {
        $useClosure = false;

        if ($options instanceof \Closure) {
            $useClosure = true;
            $options = $options->call($this, $this->row);
        }

        $source = [];

        foreach ($options as $value => $text) {
            $source[] = compact('value', 'text');
        }

        if ($useClosure) {
            $this->addAttributes(['data-source' => json_encode($source)]);
        } else {
            $this->addOptions(compact('source'));
        }
    }

    /**
     * Date type editable.
     */
    public function date()
    {
        $this->combodate();
    }

    /**
     * Datetime type editable.
     */
    public function datetime()
    {
        $this->combodate('YYYY-MM-DD HH:mm:ss');
    }

    /**
     * Year type editable.
     */
    public function year()
    {
        $this->combodate('YYYY');
    }

    /**
     * Month type editable.
     */
    public function month()
    {
        $this->combodate('MM');
    }

    /**
     * Day type editable.
     */
    public function day()
    {
        $this->combodate('DD');
    }

    /**
     * Time type editable.
     */
    public function time()
    {
        $this->combodate('HH:mm:ss');
    }

    /**
     * Combodate type editable.
     *
     * @param string $format
     */
    public function combodate($format = 'YYYY-MM-DD')
    {
        $this->type = 'adminDate';

        $this->addOptions([
            'format'     => $format,
            'locale'     => config('app.locale'),
            'viewformat' => $format,
            'template'   => $format,
            'combodate'  => [
                'maxYear' => 2035,
            ],
        ]);
    }

    /**
     * @param array $arguments
     */
    protected function buildEditableOptions(array $arguments = [])
    {
        $this->type = Arr::get($arguments, 0, 'text');

        call_user_func_array([$this, $this->type], array_slice($arguments, 1));
    }

    /**
     * @return string
     */
    public function display()
    {
        $this->options['name'] = $column = $this->getName();

        $class = 'grid-editable-'.preg_replace('/[^A-Za-z0-9_-]/', '-', (string) $column);
        $editableClass = $class.'-'.substr(sha1($this->grid->tableID.':'.$column), 0, 12);

        $this->buildEditableOptions(func_get_args());

        $options = json_encode($this->options, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_INVALID_UTF8_SUBSTITUTE);

        $options = substr($options, 0, -1).<<<'STR'
    ,
    "success":function(response, newValue){
        if (response && response.status){
            $.admin.toastr.success(response.message, '', {positionClass:"toast-top-center"});
            $(this).trigger('admin:inline-saved');
        } else {
            var message = response && (response.message || response.msg);
            if (typeof message !== 'string' || !message) {
                message = $('meta[name="admin-loading-text"]').attr('data-failed') || 'Request failed, please try again.';
            }
            $.admin.toastr.error(message, '', {positionClass:"toast-top-center"});
            // X-Editable keeps the old value and the editor open when an error string is returned.
            return message;
        }
    }
}
STR;

        Admin::script("$('.$editableClass').editable($options);");

        $value = e($this->value ?? '');

        $attributes = [
            'href'       => '#',
            'class'      => $class.' '.$editableClass,
            'data-type'  => $this->type,
            'data-pk'    => (string) $this->getKey(),
            'data-url'   => "{$this->getResource()}/{$this->getKey()}",
            'data-value' => $this->value ?? '',
        ];

        if (!empty($this->attributes)) {
            $attributes = array_merge($attributes, $this->attributes);
        }

        $attributes = collect($attributes)->map(function ($attribute, $name) {
            $name = preg_replace('/[^A-Za-z0-9_:-]/', '', (string) $name);

            return $name === '' ? '' : $name.'="'.e($attribute).'"';
        })->filter()->implode(' ');

        $html = $this->type === 'select' ? '' : $value;

        return "<a $attributes>{$html}</a>";
    }
}
