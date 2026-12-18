<?php

namespace Encore\Admin\Grid;

use Encore\Admin\Actions\GridAction;
use Encore\Admin\Admin;
use Encore\Admin\Grid;
use Encore\Admin\Grid\Tools\AbstractTool;
use Encore\Admin\Grid\Tools\BatchActions;
use Encore\Admin\Grid\Tools\FilterButton;
use Illuminate\Contracts\Support\Htmlable;
use Illuminate\Contracts\Support\Renderable;
use Illuminate\Support\Collection;

class Tools implements Renderable
{
    /**
     * Parent grid.
     *
     * @var Grid
     */
    protected $grid;

    /**
     * Collection of tools.
     *
     * @var Collection
     */
    protected $tools;

    protected $panel = [];

    protected $actionMetadata = [];

    public function appendAction($tool, string $key, string $group, bool $favorite = false, string $confirm = '')
    {
        if ($key === '' || isset($this->actionMetadata[$key])) {
            throw new \InvalidArgumentException('Each toolbar action needs a unique, non-empty key.');
        }
        $this->actionMetadata[$key] = compact('key', 'group', 'favorite', 'confirm');
        if ($tool instanceof GridAction) {
            $tool->setGrid($this->grid);
        }
        $this->tools->put('action:'.$key, $tool);
        if ($this->panel === []) {
            $this->actionPanel();
        }

        return $this;
    }

    /** Configure the action panel, or pass false to preserve the inline toolbar. */
    public function actionPanel($options = [])
    {
        $this->panel = $options === false ? false : array_replace(['threshold' => 1], $options);

        return $this;
    }

    /**
     * Create a new Tools instance.
     *
     * @param Grid $grid
     */
    public function __construct(Grid $grid)
    {
        $this->grid = $grid;

        $this->tools = new Collection();

        $this->appendDefaultTools();
    }

    /**
     * Append default tools.
     */
    protected function appendDefaultTools()
    {
        $this->append(new BatchActions())
            ->append(new FilterButton());
    }

    /**
     * Append tools.
     *
     * @param AbstractTool|string $tool
     *
     * @return $this
     */
    public function append($tool)
    {
        if ($tool instanceof GridAction) {
            $tool->setGrid($this->grid);
        }

        $this->tools->push($tool);

        return $this;
    }

    /**
     * Prepend a tool.
     *
     * @param AbstractTool|string $tool
     *
     * @return $this
     */
    public function prepend($tool)
    {
        if ($tool instanceof GridAction) {
            $tool->setGrid($this->grid);
        }

        $this->tools->prepend($tool);

        return $this;
    }

    /**
     * Disable filter button.
     *
     * @return void
     */
    public function disableFilterButton(bool $disable = true)
    {
        $this->tools = $this->tools->map(function ($tool) use ($disable) {
            if ($tool instanceof FilterButton) {
                return $tool->disable($disable);
            }

            return $tool;
        });
    }

    /**
     * Disable refresh button.
     *
     * @return void
     *
     * @deprecated
     */
    public function disableRefreshButton(bool $disable = true)
    {
        //
    }

    /**
     * Disable batch actions.
     *
     * @return void
     */
    public function disableBatchActions(bool $disable = true)
    {
        $this->tools = $this->tools->map(function ($tool) use ($disable) {
            if ($tool instanceof BatchActions) {
                return $tool->disable($disable);
            }

            return $tool;
        });
    }

    /**
     * @param \Closure $closure
     */
    public function batch(\Closure $closure)
    {
        call_user_func($closure, $this->tools->first(function ($tool) {
            return $tool instanceof BatchActions;
        }));
    }

    /**
     * Render header tools bar.
     *
     * @return string
     */
    public function render()
    {
        $html = $this->tools->map(function ($tool) {
            if ($tool instanceof AbstractTool) {
                $tool->setGrid($this->grid);
                if (!$tool->allowed()) {
                    return '';
                }

                return $tool->renderAuthorized();
            }

            if ($tool instanceof \Encore\Admin\Widgets\Tool) {
                return $tool->setGrid($this->grid)->renderAuthorized();
            }

            if ($tool instanceof Renderable) {
                return $tool->render();
            }

            if ($tool instanceof Htmlable) {
                return $tool->toHtml();
            }

            return (string) $tool;
        })->map(function ($html, $index) {
            if ($html && is_string($index) && str_starts_with($index, 'action:')) {
                $meta = $this->actionMetadata[substr($index, 7)];

                return '<span data-panel-action="'.e(json_encode($meta)).'">'.$html.'</span>';
            }

            return $html;
        })->implode(' ');

        if (!$html || ($this->panel === false && !$this->actionMetadata)) {
            return $html;
        }

        $options = $this->panel === false ? ['disabled' => true] : $this->panel;
        $options += ['threshold' => 8];
        if (!$this->actionMetadata && preg_match_all('/<(?:a|button)\b/i', $html) < $options['threshold']) {
            return $html;
        }

        $user = app()->bound('auth') ? \Encore\Admin\Facades\Admin::user() : null;
        $options['user'] = $user ? $user->getAuthIdentifier() : null;
        $options['locale'] = app()->getLocale();
        $assets = __DIR__.'/../../resources/assets/grid-action-panel';
        Admin::style(file_get_contents($assets.'.css'));
        Admin::script(file_get_contents($assets.'.js'), true);

        return '<span hidden data-grid-panel="'.e(json_encode($options)).'"></span>'.$html;
    }
}
