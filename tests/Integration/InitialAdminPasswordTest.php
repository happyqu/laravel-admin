<?php

namespace Encore\Admin\Tests\Integration;

use Encore\Admin\Auth\Database\Administrator;
use Encore\Admin\Auth\Database\AdminTablesSeeder;
use Encore\Admin\Auth\Database\Menu;
use Encore\Admin\Auth\Database\OperationLog;
use Encore\Admin\Auth\Database\Permission;
use Encore\Admin\Auth\Database\Role;
use Encore\Admin\Console\CreateUserCommand;
use Encore\Admin\Console\ExportSeedCommand;
use Encore\Admin\Console\InstallCommand;
use Encore\Admin\Facades\Admin;
use Illuminate\Config\Repository;
use Illuminate\Container\Container;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Foundation\Application;
use Illuminate\Support\Facades\Facade;
use Illuminate\Support\Facades\Hash;
use PHPUnit\Framework\TestCase;

class InitialAdminPasswordTest extends TestCase
{
    private $previous;
    private $resolver;
    private $dispatcher;
    private Application $app;

    protected function setUp(): void
    {
        if (!in_array('sqlite', \PDO::getAvailableDrivers(), true)) {
            $this->markTestSkipped('The pdo_sqlite extension is required for seeder integration tests.');
        }
        $this->previous = Container::getInstance();
        $this->resolver = Model::getConnectionResolver();
        $this->dispatcher = Model::getEventDispatcher();
        $this->app = new Application(dirname(__DIR__, 2));
        $this->app->instance('config', new Repository([
            'database' => ['default' => 'sqlite', 'connections' => [
                'sqlite' => ['driver' => 'sqlite', 'database' => ':memory:', 'prefix' => ''],
            ]],
            'hashing' => ['driver' => 'bcrypt', 'bcrypt' => ['rounds' => 4]],
        ]));
        $this->app['config']->set('admin', require dirname(__DIR__, 2).'/config/admin.php');
        $this->app['config']->set('admin.database.connection', 'sqlite');
        foreach ([\Illuminate\Events\EventServiceProvider::class, \Illuminate\Database\DatabaseServiceProvider::class,
            \Illuminate\Hashing\HashServiceProvider::class] as $provider) {
            $this->app->register($provider);
        }
        (new \Illuminate\Database\DatabaseServiceProvider($this->app))->boot();
        Model::clearBootedModels();
        Facade::clearResolvedInstances();
        Facade::setFacadeApplication($this->app);
        require_once dirname(__DIR__, 2).'/database/migrations/2016_01_04_173148_create_admin_tables.php';
        (new \CreateAdminTables())->up();
    }

    protected function tearDown(): void
    {
        if (!isset($this->app)) return;
        Model::clearBootedModels();
        if ($this->resolver) Model::setConnectionResolver($this->resolver);
        else Model::unsetConnectionResolver();
        if ($this->dispatcher) Model::setEventDispatcher($this->dispatcher);
        else Model::unsetEventDispatcher();
        Facade::clearResolvedInstances();
        Facade::setFacadeApplication($this->previous);
        Container::setInstance($this->previous);
    }

    public function test_initialization_hashes_the_supplied_password_and_never_resets_an_existing_account(): void
    {
        $seeder = new AdminTablesSeeder();
        $seeder->run('InitialStrong123!');
        $admin = Administrator::firstOrFail();
        $this->assertTrue(Hash::check('InitialStrong123!', $admin->password));
        $this->assertFalse(Hash::check('admin', $admin->password));
        $this->assertSame('administrator', $admin->roles()->firstOrFail()->slug);
        $admin->name = 'Preserve me';
        $admin->save();
        Role::create(['name' => 'Business role', 'slug' => 'business']);
        $seeder->run('OtherStrong123!');
        $this->assertSame(1, Administrator::count());
        $this->assertSame('Preserve me', $admin->fresh()->name);
        $this->assertTrue(Hash::check('InitialStrong123!', $admin->fresh()->password));
        $this->assertTrue(Role::where('slug', 'business')->exists());
    }

    public function test_initialization_skips_when_any_admin_table_already_holds_data(): void
    {
        // A host may customize roles, permissions or menus before (or without) an administrator.
        // Running the seeder again must not truncate them.
        Role::create(['name' => 'Preserve role', 'slug' => 'preserve']);
        Permission::insert(['name' => 'Preserve permission', 'slug' => 'preserve', 'http_method' => '', 'http_path' => '/preserved']);
        Menu::insert(['parent_id' => 0, 'order' => 1, 'title' => 'Preserved menu', 'icon' => 'fa-star', 'uri' => 'preserved']);
        (new AdminTablesSeeder())->run('InitialStrong123!');
        $this->assertSame(0, Administrator::count());
        $this->assertTrue(Role::where('slug', 'preserve')->exists());
        $this->assertTrue(Permission::where('slug', 'preserve')->exists());
        $this->assertTrue(Menu::where('title', 'Preserved menu')->exists());
    }

    public function test_failed_seeding_rolls_back_and_retry_uses_actual_menu_ids(): void
    {
        Menu::create(['title' => 'Previous menu', 'icon' => 'fa-list'])->delete();
        $connection = (new Administrator())->getConnection();
        $connection->unprepared("CREATE TRIGGER prevent_menu_seed BEFORE INSERT ON admin_menu BEGIN SELECT RAISE(ABORT, 'fixture failure'); END");
        $seeder = new AdminTablesSeeder();

        try {
            $seeder->run('InitialStrong123!');
            $this->fail('The fixture must stop menu creation.');
        } catch (\Illuminate\Database\QueryException $e) {
            $this->assertStringContainsString('fixture failure', $e->getMessage());
        }
        foreach ([Administrator::class, Role::class, Permission::class, Menu::class] as $model) {
            $this->assertSame(0, $model::count());
        }
        foreach (['admin_role_users', 'admin_role_permissions', 'admin_role_menu'] as $table) {
            $this->assertSame(0, $connection->table($table)->count());
        }

        $connection->unprepared('DROP TRIGGER prevent_menu_seed');
        $seeder->run('InitialStrong123!');
        $parent = Menu::where('title', 'Admin')->firstOrFail();
        $this->assertGreaterThan(2, $parent->getKey());
        $this->assertSame($parent->getKey(), Menu::where('uri', 'auth/users')->firstOrFail()->parent_id);
        $this->assertSame(['administrator'], $parent->roles()->pluck('slug')->all());
    }

    public function test_create_user_attaches_only_the_selected_role(): void
    {
        Role::create(['name' => 'Administrator', 'slug' => 'administrator']);
        Role::create(['name' => 'Operator', 'slug' => 'operator']);

        $command = $this->getMockBuilder(CreateUserCommand::class)
            ->onlyMethods(['ask', 'secret', 'choice', 'info'])
            ->getMock();
        $command->method('ask')->willReturnOnConsecutiveCalls('new-operator', 'New operator');
        $command->method('secret')->willReturn('OperatorStrong123!');
        $command->expects($this->once())->method('choice')
            ->with($this->anything(), $this->equalToCanonicalizing(['Administrator', 'Operator']), null, null, true)
            ->willReturn(['Operator']);

        $this->assertSame(0, $command->handle());
        $user = Administrator::where('username', 'new-operator')->firstOrFail();
        $this->assertSame(['operator'], $user->roles()->pluck('slug')->all());
        $this->assertTrue(Hash::check('OperatorStrong123!', $user->password));
    }

    public function test_exported_seed_preserves_ids_and_uses_the_admin_connection(): void
    {
        foreach (['export', 'restore'] as $name) {
            config(['database.connections.'.$name => config('database.connections.sqlite')]);
            $this->app['db']->setDefaultConnection($name);
            Facade::clearResolvedInstance('db.schema');
            (new \CreateAdminTables())->up();
        }
        $this->app['db']->setDefaultConnection('sqlite');
        Facade::clearResolvedInstance('db.schema');
        config(['admin.database.connection' => 'export']);
        $source = $this->app['db']->connection('export');
        $source->table('admin_roles')->insert(['id' => 23, 'name' => 'Export role', 'slug' => 'export-role']);
        $source->table('admin_menu')->insert([
            ['id' => 41, 'parent_id' => 0, 'title' => 'Parent', 'icon' => 'fa-list'],
            ['id' => 87, 'parent_id' => 41, 'title' => 'Child', 'icon' => 'fa-list'],
        ]);
        $source->table('admin_role_menu')->insert(['menu_id' => 87, 'role_id' => 23]);
        $source->table('admin_users')->insert(['id' => 73, 'username' => 'not-exported', 'name' => 'Private', 'password' => 'fixture-user-hash']);
        $this->app['db']->connection('sqlite')->table('admin_roles')->insert(['id' => 29, 'name' => 'Default marker', 'slug' => 'default-marker']);

        $file = tempnam(sys_get_temp_dir(), 'admin-seed-test-');
        $this->app->instance('files', new class($file) extends \Illuminate\Filesystem\Filesystem {
            public function __construct(private string $file) {}
            public function put($path, $contents, $lock = false)
            {
                return parent::put($this->file, $contents, $lock);
            }
        });
        try {
            $command = $this->getMockBuilder(ExportSeedCommand::class)
                ->onlyMethods(['argument', 'option', 'line'])
                ->getMock();
            $command->setLaravel($this->app);
            $command->method('argument')->with('classname')->willReturn('FixtureAdminSeed');
            $command->method('option')->willReturnMap([
                ['except-fields', 'id,parent_id,role_id,menu_id,created_at,updated_at'],
                ['users', false],
            ]);
            $this->assertSame(0, $command->handle());
            $contents = file_get_contents($file);
            $this->assertStringNotContainsString('fixture-user-hash', $contents);
            $this->assertStringNotContainsString('default-marker', $contents);
            require $file;

            config(['admin.database.connection' => 'restore']);
            $restore = $this->app['db']->connection('restore');
            $seeder = new \Database\Seeders\FixtureAdminSeed();
            $seeder->run();
            $this->assertEquals(41, $restore->table('admin_menu')->where('id', 87)->value('parent_id'));
            $this->assertEquals(23, $restore->table('admin_role_menu')->where('menu_id', 87)->value('role_id'));
            $this->assertEquals('export-role', $restore->table('admin_roles')->where('id', 23)->value('slug'));
            $this->assertSame(0, $restore->table('admin_users')->count());

            try {
                $seeder->run();
                $this->fail('Replaying a seed into initialized admin tables must fail.');
            } catch (\RuntimeException $e) {
                $this->assertStringContainsString('empty admin tables', $e->getMessage());
            }
            $this->assertSame(2, $restore->table('admin_menu')->count());
            $this->assertSame(1, $restore->table('admin_role_menu')->count());
            $this->assertSame('default-marker', $this->app['db']->connection('sqlite')->table('admin_roles')->value('slug'));
        } finally {
            unlink($file);
        }
    }

    public function test_install_propagates_failed_seed_and_skips_scaffolding(): void
    {
        $command = $this->getMockBuilder(InstallCommand::class)
            ->onlyMethods(['call', 'initAdminDirectory'])
            ->getMock();
        $command->expects($this->exactly(2))->method('call')->willReturnCallback(
            static fn ($name) => match ($name) {
                'migrate' => 0,
                'db:seed' => 1,
            }
        );
        $command->expects($this->never())->method('initAdminDirectory');

        $this->assertSame(1, $command->handle());
    }

    public function test_management_permission_covers_resource_operations_without_matching_similar_paths(): void
    {
        (new AdminTablesSeeder())->run('InitialStrong123!');
        config(['admin.route.prefix' => 'admin']);
        $permission = Permission::where('slug', 'auth.management')->firstOrFail();
        foreach (['users', 'roles', 'permissions', 'menu', 'logs'] as $resource) {
            foreach ([['GET', ''], ['POST', ''], ['GET', '/create'], ['GET', '/2'],
                ['GET', '/2/edit'], ['PUT', '/2'], ['PATCH', '/2'], ['DELETE', '/2']] as [$method, $suffix]) {
                $this->assertTrue($permission->shouldPassThrough(\Illuminate\Http\Request::create('/admin/auth/'.$resource.$suffix, $method)));
            }
            $this->assertFalse($permission->shouldPassThrough(\Illuminate\Http\Request::create('/admin/auth/'.$resource.'-other')));
        }
        $this->assertFalse($permission->shouldPassThrough(\Illuminate\Http\Request::create('/admin/orders')));
    }

    public function test_invalid_initial_password_does_not_truncate_fresh_lookup_tables(): void
    {
        try {
            (new AdminTablesSeeder())->run('weak');
            $this->fail('Weak initialization password was accepted.');
        } catch (\InvalidArgumentException $exception) {
            $this->assertSame(0, Administrator::count());
            $this->assertSame(0, Role::count());
        }
    }

    public function test_audit_result_is_persisted_in_the_existing_log_schema(): void
    {
        (new AdminTablesSeeder())->run('InitialStrong123!');
        $admin = $this->createMock(\Encore\Admin\Admin::class);
        $admin->method('user')->willReturn(Administrator::firstOrFail());
        Admin::swap($admin);
        config(['admin.operation_log.enable' => true, 'admin.operation_log.except' => []]);
        $request = \Illuminate\Http\Request::create('/admin/orders/7', 'PUT', ['title' => 'Changed', 'password' => 'not-for-the-log']);
        (new \Encore\Admin\Middleware\LogOperation())->handle($request, fn () => new \Illuminate\Http\JsonResponse(['status' => true]));
        $log = OperationLog::firstOrFail();
        $data = json_decode($log->input, true, 512, JSON_THROW_ON_ERROR);
        $this->assertSame('Changed', $data['title']);
        $this->assertSame('[REDACTED]', $data['password']);
        $this->assertSame('succeeded', $data['_admin_audit']['outcome']);
        $this->assertSame(200, $data['_admin_audit']['http_status']);
        $user = Administrator::firstOrFail();
        $label = $user->name.' · '.$user->username.' · #'.$user->id;
        $this->assertSame($label, OperationLog::operatorOptions()[$user->id]);
        $user->update(['name' => 'Renamed']);
        $this->assertSame($label, $log->operatorLabel());
        Administrator::query()->whereKey($user->id)->delete();
        $this->assertSame($label, $log->refresh()->operatorLabel());
        $this->assertArrayNotHasKey($user->id, OperationLog::operatorOptions());
        $log->input = '{}';
        $this->assertSame('#'.$user->id, $log->operatorLabel());
    }
}
