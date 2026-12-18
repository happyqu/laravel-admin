<?php

namespace Encore\Admin\Tests\Integration;

use DOMDocument;
use DOMXPath;
use Encore\Admin\Admin;
use Encore\Admin\Auth\Database\Administrator;
use Encore\Admin\Auth\Database\Permission;
use Encore\Admin\Auth\Database\Role;
use Encore\Admin\Facades\Admin as AdminFacade;
use Illuminate\Config\Repository;
use Illuminate\Container\Container;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Events\EventServiceProvider;
use Illuminate\Filesystem\Filesystem;
use Illuminate\Foundation\AliasLoader;
use Illuminate\Foundation\Application;
use Illuminate\Http\Request;
use Illuminate\Routing\RoutingServiceProvider;
use Illuminate\Support\Facades\Facade;
use Illuminate\Support\Facades\Lang;
use Illuminate\Translation\TranslationServiceProvider;
use Illuminate\View\ViewServiceProvider;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

class MenuSearchPermissionTest extends TestCase
{
    private Container $previousContainer;
    private $previousFacadeApplication;

    protected function setUp(): void
    {
        $this->previousContainer = Container::getInstance();
        $this->previousFacadeApplication = Facade::getFacadeApplication();
        $app = new Application(dirname(__DIR__, 2));
        $app->instance('config', new Repository([
            'app' => ['locale' => 'en'],
            'view' => ['paths' => [], 'compiled' => sys_get_temp_dir()],
            'admin' => ['route' => ['prefix' => 'admin'], 'enable_menu_search' => true],
        ]));
        $app->instance('files', new Filesystem());
        $app->instance('request', Request::create('http://localhost/admin'));
        foreach ([EventServiceProvider::class, RoutingServiceProvider::class,
            TranslationServiceProvider::class, ViewServiceProvider::class] as $provider) {
            $app->register($provider);
        }
        $app['view']->addNamespace('admin', dirname(__DIR__, 2).'/resources/views');
        $app['translator']->addLines([
            'admin.menu_titles.reports_folder' => '第三方管理',
            'admin.menu_titles.daily_report' => '每日报表',
        ], 'en');
        Facade::clearResolvedInstances();
        Facade::setFacadeApplication($app);
        $aliases = AliasLoader::getInstance();
        $aliases->alias('Admin', AdminFacade::class);
        $aliases->alias('Lang', Lang::class);
        $aliases->register();
    }

    protected function tearDown(): void
    {
        Facade::clearResolvedInstances();
        Facade::setFacadeApplication($this->previousFacadeApplication);
        Container::setInstance($this->previousContainer);
    }

    public static function navigationModes(): array
    {
        return ['classic' => [false], 'global with classic sidebar' => [true]];
    }

    public function test_classic_search_assets_use_the_configured_asset_url(): void
    {
        config(['app.asset_url' => 'https://assets.example.com/prefix']);

        $html = $this->renderSidebar([], 'administrator');

        $this->assertStringContainsString('href="https://assets.example.com/prefix/vendor/laravel-admin/classic-menu-search.css?v=', $html);
        $this->assertStringContainsString('src="https://assets.example.com/prefix/vendor/laravel-admin/classic-menu-search.js?v=', $html);
    }

    public function test_static_assets_share_versioning_and_use_the_configured_asset_url(): void
    {
        config(['app.asset_url' => 'https://assets.example.com/prefix']);
        $public = sys_get_temp_dir().'/admin-assets-'.bin2hex(random_bytes(8));
        $package = $public.'/vendor/laravel-admin';
        mkdir($package, 0777, true);
        $file = $package.'/grid-action-panel.js';
        try {
            file_put_contents($file, '');
            touch($file, 1700000000);
            app()->usePublicPath($public);
            $path = 'vendor/laravel-admin/grid-action-panel.js';

            $this->assertSame('https://assets.example.com/prefix/'.$path.'?v=1700000000', admin_static_asset('/'.$path));
            $this->assertSame('https://assets.example.com/prefix/'.$path.'?lang=en&v=1700000000#start',
                admin_static_asset($path.'?lang=en#start'));
            $this->assertSame('https://assets.example.com/prefix/'.$path.'?id=manifest', admin_static_asset($path.'?id=manifest'));
            $this->assertSame('https://example.com/map.js?v=3', admin_static_asset('https://example.com/map.js?v=3'));
            $gridAssets = view('admin::partials.grid-action-panel-assets')->render();
            $this->assertMatchesRegularExpression('~<style>\s*@media.*?visibility: hidden !important;.*?</style>\s*<link~s', $gridAssets);
            $this->assertStringContainsString('src="https://assets.example.com/prefix/'.$path.'?v=1700000000"', $gridAssets);
            config(['admin.navigation.enabled' => true]);
            $this->assertStringContainsString('src="https://assets.example.com/prefix/vendor/laravel-admin/global-navigation.js?v=',
                $this->renderSidebar([], 'administrator'));
        } finally {
            unlink($file);
            rmdir($package);
            rmdir($public.'/vendor');
            rmdir($public);
        }
    }

    #[DataProvider('navigationModes')]
    public function test_classic_search_uses_only_the_visible_sidebar_menu_tree(bool $globalNavigation): void
    {
        config(['admin.navigation.enabled' => $globalNavigation]);

        $open = $this->menu('Overview', 'public-overview');
        $allowed = $this->menu('Daily report', 'daily-report', [
            'roles' => [['slug' => 'operator']], 'permission' => 'reports.view',
        ]);
        $wrongRole = $this->menu('Billing roles', 'billing-roles', ['roles' => [['slug' => 'billing']]]);
        $wrongPermission = $this->menu('Payroll export', 'payroll-export', ['permission' => 'payroll.export']);
        $hiddenChild = $this->menu('Hidden descendant', 'hidden-descendant');
        $tree = [
            $open,
            $this->menu('Reports folder', '', ['children' => [$allowed]]),
            $wrongRole,
            $wrongPermission,
            $this->menu('Private folder', '', ['roles' => [['slug' => 'billing']], 'children' => [$hiddenChild]]),
        ];

        $html = $this->renderSidebar($tree, 'operator', [new Permission(['slug' => 'reports.view'])]);
        $this->assertSame(['Overview', '每日报表'], $this->sidebarLeafTitles($html));
        $this->assertStringContainsString('http://localhost/admin/daily-report', $html);
        $this->assertStringContainsString('<span>第三方管理</span>', $html);
        $this->assertStringContainsString('data-menu-search-title="Reports folder"', $html);
        $this->assertStringContainsString('data-menu-search-title="Daily report"', $html);
        $this->assertStringContainsString('data-menu-search-uri="daily-report"', $html);
        $this->assertStringContainsString('aria-controls="classic-sidebar-menu"', $html);
        foreach ([$wrongRole, $wrongPermission, $hiddenChild] as $hidden) {
            $this->assertStringNotContainsString($hidden['title'], $html);
            $this->assertStringNotContainsString($hidden['uri'], $html);
        }

        $html = $this->renderSidebar($tree, 'administrator');
        $this->assertSame(['Overview', '每日报表', 'Billing roles', 'Payroll export', 'Hidden descendant'], $this->sidebarLeafTitles($html));

        config(['admin.enable_menu_search' => false]);
        $html = view('admin::partials.sidebar')->render();
        $this->assertStringNotContainsString('data-menu-search-input', $html);
        $this->assertStringNotContainsString('classic-menu-search.js', $html);
        $this->assertStringNotContainsString('data-menu-search-title', $html);
        $this->assertStringContainsString('http://localhost/admin/daily-report', $html);
    }

    private function menu(string $title, string $uri, array $attributes = []): array
    {
        return $attributes + ['id' => $title, 'title' => $title, 'uri' => $uri, 'icon' => 'fa-circle-o'];
    }

    private function renderSidebar(array $tree, string $roleSlug, array $permissions = []): string
    {
        $role = (new Role(['slug' => $roleSlug]))->setRelation('permissions', new Collection());
        $user = new Administrator(['name' => $roleSlug, 'avatar' => 'http://localhost/avatar.png']);
        $user->setRelation('roles', new Collection([$role]));
        $user->setRelation('permissions', new Collection($permissions));
        $admin = $this->getMockBuilder(Admin::class)->onlyMethods(['menu', 'user'])->getMock();
        $admin->method('menu')->willReturn($tree);
        $admin->method('user')->willReturn($user);
        AdminFacade::swap($admin);

        return view('admin::partials.sidebar')->render();
    }

    private function sidebarLeafTitles(string $html): array
    {
        $document = new DOMDocument();
        $document->loadHTML('<meta charset="UTF-8">'.$html, LIBXML_NOERROR | LIBXML_NOWARNING);
        $titles = [];
        foreach ((new DOMXPath($document))->query('//ul[@id="classic-sidebar-menu"]//li[not(ul)]/a/span') as $link) {
            $titles[] = trim($link->textContent);
        }

        return $titles;
    }
}
