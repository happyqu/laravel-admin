<?php

namespace Encore\Admin\Auth\Database;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;
use Encore\Admin\Rules\Password;

class AdminTablesSeeder extends Seeder
{
    /**
     * Run the database seeds.
     *
     * @return void
     */
    public function run(?string $password = null)
    {
        // Do not prompt or overwrite settings on an initialized installation.
        if ($this->isInitialized()) {
            return;
        }
        $password = $this->initialPassword($password);

        // DML only: MySQL TRUNCATE implicitly commits and would break rollback.
        (new Administrator())->getConnection()->transaction(function () use ($password) {
            if ($this->isInitialized()) {
                return;
            }

            $this->seedDefaults(Hash::make($password));
        });
    }

    protected function seedDefaults(string $passwordHash): void
    {
        $admin = Administrator::create([
            'username' => 'admin',
            'password' => $passwordHash,
            'name'     => 'Administrator',
        ]);

        $role = Role::create([
            'name' => 'Administrator',
            'slug' => 'administrator',
        ]);

        $admin->roles()->attach($role);
        Permission::insert([
            [
                'name'        => 'All permission',
                'slug'        => '*',
                'http_method' => '',
                'http_path'   => '*',
            ],
            [
                'name'        => 'Dashboard',
                'slug'        => 'dashboard',
                'http_method' => 'GET',
                'http_path'   => '/',
            ],
            [
                'name'        => 'Login',
                'slug'        => 'auth.login',
                'http_method' => '',
                'http_path'   => "/auth/login\r\n/auth/logout",
            ],
            [
                'name'        => 'User setting',
                'slug'        => 'auth.setting',
                'http_method' => 'GET,PUT',
                'http_path'   => '/auth/setting',
            ],
            [
                'name'        => 'Auth management',
                'slug'        => 'auth.management',
                'http_method' => '',
                'http_path'   => "/auth/users\n/auth/users/*\n/auth/roles\n/auth/roles/*\n/auth/permissions\n/auth/permissions/*\n/auth/menu\n/auth/menu/*\n/auth/logs\n/auth/logs/*",
            ],
        ]);

        $role->permissions()->attach(Permission::where('slug', '*')->firstOrFail());

        Menu::create([
            'parent_id' => 0,
            'order'     => 1,
            'title'     => 'Dashboard',
            'icon'      => 'fa-bar-chart',
            'uri'       => '/',
        ]);
        $menu = Menu::create([
            'parent_id' => 0,
            'order'     => 2,
            'title'     => 'Admin',
            'icon'      => 'fa-tasks',
            'uri'       => '',
        ]);
        Menu::insert([
            [
                'parent_id' => $menu->getKey(),
                'order'     => 3,
                'title'     => 'Users',
                'icon'      => 'fa-users',
                'uri'       => 'auth/users',
            ],
            [
                'parent_id' => $menu->getKey(),
                'order'     => 4,
                'title'     => 'Roles',
                'icon'      => 'fa-user',
                'uri'       => 'auth/roles',
            ],
            [
                'parent_id' => $menu->getKey(),
                'order'     => 5,
                'title'     => 'Permission',
                'icon'      => 'fa-ban',
                'uri'       => 'auth/permissions',
            ],
            [
                'parent_id' => $menu->getKey(),
                'order'     => 6,
                'title'     => 'Menu',
                'icon'      => 'fa-bars',
                'uri'       => 'auth/menu',
            ],
            [
                'parent_id' => $menu->getKey(),
                'order'     => 7,
                'title'     => 'Operation log',
                'icon'      => 'fa-history',
                'uri'       => 'auth/logs',
            ],
        ]);

        $menu->roles()->attach($role);
    }

    /**
     * Whether any admin table already holds host or previously seeded data.
     */
    protected function isInitialized(): bool
    {
        foreach ([Administrator::class, Role::class, Permission::class, Menu::class] as $model) {
            if ($model::query()->exists()) {
                return true;
            }
        }

        return false;
    }

    protected function initialPassword(?string $password): string
    {
        if ($password === null) {
            // env() also sees values that were loaded without the putenv adapter.
            $environment = env('ADMIN_INITIAL_PASSWORD');
            $password = is_string($environment) && $environment !== '' ? $environment : null;
        }
        if ($password === null && $this->command) {
            $password = $this->command->secret('Set the initial administrator password', false);
            $confirmation = $this->command->secret('Confirm the initial administrator password', false);
            if (!is_string($password) || $password !== $confirmation) {
                throw new \InvalidArgumentException('The initial administrator passwords do not match.');
            }
        }
        $rule = new Password();
        if (!is_string($password) || $password === '' || !$rule->passesValue($password)) {
            throw new \InvalidArgumentException($rule->message().' For unattended installation, inject ADMIN_INITIAL_PASSWORD into the process environment.');
        }

        return $password;
    }
}
