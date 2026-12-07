<?php

namespace Encore\Admin\Grid\Filter\Layout;

use Encore\Admin\Grid\Filter;
use Illuminate\Support\Collection;

class Layout
{
    public const DEFAULT_AUTO_COLUMN_COUNT = 2;

    private const GRID_WIDTH = 12;

    private int $autoColumnCount = self::DEFAULT_AUTO_COLUMN_COUNT;

    /**
     * @var Collection
     */
    protected $columns;

    /**
     * @var Column
     */
    protected $current;

    /**
     * @var Filter
     */
    protected $parent;

    /**
     * Layout constructor.
     *
     * @param Filter $filter
     */
    public function __construct(Filter $filter)
    {
        $this->parent = $filter;

        $this->current = new Column();

        $this->columns = new Collection();
    }

    /**
     * Add a filter to layout column.
     *
     * @param Filter\AbstractFilter $filter
     */
    public function addFilter(Filter\AbstractFilter $filter)
    {
        $this->current->addFilter($filter);
    }

    /**
     * Add a new column in layout.
     *
     * @param int      $width
     * @param \Closure $closure
     */
    public function column($width, \Closure $closure)
    {
        if ($this->columns->isEmpty()) {
            $column = $this->current;

            $column->setWidth($width);
        } else {
            $column = new Column($width);

            $this->current = $column;
        }

        $this->columns->push($column);

        $closure($this->parent);
    }

    public function autoColumns(int $count): void
    {
        if ($count < 1 || $count > self::GRID_WIDTH) {
            throw new \InvalidArgumentException('Automatic filter columns must be between 1 and 12.');
        }

        $this->autoColumnCount = $count;
    }

    /**
     * Get all columns in filter layout.
     *
     * @return Collection
     */
    public function columns()
    {
        if ($this->columns->isNotEmpty()) {
            return $this->columns;
        }

        return $this->automaticColumns();
    }

    private function automaticColumns(): Collection
    {
        $filters = collect($this->parent->filters());
        $visibleCount = $filters->reject(fn ($filter) => $filter instanceof Filter\Hidden)->count();
        $count = min($this->autoColumnCount, max(1, $visibleCount));
        $columnWidth = intdiv(self::GRID_WIDTH, $count);
        $extraWidth = self::GRID_WIDTH % $count;
        $filtersPerColumn = intdiv($visibleCount, $count);
        $extraFilters = $visibleCount % $count;

        $columns = new Collection();
        for ($index = 0; $index < $count; $index++) {
            $columns->push(new Column($columnWidth + (int) ($index < $extraWidth)));
        }

        $index = 0;
        $remaining = $filtersPerColumn + (int) ($extraFilters > 0);
        foreach ($filters as $filter) {
            if (!$filter instanceof Filter\Hidden) {
                if ($remaining === 0) {
                    $index++;
                    $remaining = $filtersPerColumn + (int) ($index < $extraFilters);
                }

                $remaining--;
            }

            $columns[$index]->addFilter($filter);
        }

        return $columns;
    }

    /**
     * Remove the default ID filter of the default(first) column.
     */
    public function removeDefaultIDFilter()
    {
        $firstColumn = $this->columns->first() ?? $this->current;
        $firstColumn->filters()->shift();
    }
}
