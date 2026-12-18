<?php

namespace Encore\Admin\Tests\Grid;

use Encore\Admin\Admin;
use Encore\Admin\Grid;
use Encore\Admin\Grid\Tools;
use Illuminate\Config\Repository;
use Illuminate\Container\Container;
use Illuminate\Foundation\Application;
use PHPUnit\Framework\TestCase;

class ActionPanelTest extends TestCase
{
    public function testPanelRespectsToolRenderingAndPrependOrder(): void
    {
        $previous = Container::getInstance();
        $assets = [Admin::$style, Admin::$deferredScript];
        try {
            $app = new Application(dirname(__DIR__, 2));
            $app->instance('config', new Repository(['app' => ['locale' => 'zh-CN']]));
            $app->instance("translator", new \Illuminate\Translation\Translator(new \Illuminate\Translation\ArrayLoader(), "en"));
            $tools = new Tools($this->createStub(Grid::class));
            $tools->disableBatchActions();
            $tools->disableFilterButton();
            $tools->appendAction('<button class="btn">Save</button>', 'save', 'A & B', true)
                ->appendAction(new class extends Tools\AbstractTool {
                    public function allowed() { return false; }
                    public function render() { throw new \LogicException(); }
                }, 'restricted', 'Private')
                ->prepend('<a class="btn">First</a>');
            $html = html_entity_decode($tools->render());
            self::assertStringContainsString('data-grid-panel', $html);
            self::assertStringContainsString('data-panel-pending></span>', $html);
            self::assertStringNotContainsString('gap-loading', $html);
            self::assertStringContainsString('"group":"A & B"', $html);
            self::assertStringNotContainsString('restricted', $html);
            self::assertLessThan(strpos($html, 'Save'), strpos($html, 'First'));
            self::assertSame($assets, [Admin::$style, Admin::$deferredScript]);
            self::assertStringNotContainsString('data-panel-pending', $tools->actionPanel(false)->render());
        } finally {
            [Admin::$style, Admin::$deferredScript] = $assets;
            Container::setInstance($previous);
        }
    }
}
