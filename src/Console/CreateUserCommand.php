<?php

namespace Encore\Admin\Console;

use Encore\Admin\Rules\Password;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Hash;

class CreateUserCommand extends Command
{
    /**
     * The name and signature of the console command.
     *
     * @var string
     */
    protected $signature = 'admin:create-user';

    /**
     * The console command description.
     *
     * @var string
     */
    protected $description = 'Create a admin user';

    /**
     * Execute the console command.
     */
    public function handle()
    {
        $userModel = config('admin.database.users_model');
        $roleModel = config('admin.database.roles_model');

        $username = $this->ask('Please enter a username to login');
        if (!is_string($username) || trim($username) === '') {
            $this->error('A username is required.');

            return self::FAILURE;
        }

        $rule = new Password();
        do {
            $plainPassword = $this->secret('Please enter a password to login');
            if ($plainPassword === null) {
                return self::FAILURE;
            }
            $valid = is_string($plainPassword) && $plainPassword !== '' && $rule->passesValue($plainPassword);
            if (!$valid) {
                $this->error($rule->message());
            }
        } while (!$valid);
        $password = Hash::make($plainPassword);

        $name = $this->ask('Please enter a name to display');
        if (!is_string($name) || trim($name) === '') {
            $this->error('A display name is required.');

            return self::FAILURE;
        }

        $roles = $roleModel::all();
        $choices = $roles->pluck('name')->all();
        $selected = $choices ? (array) $this->choice('Please choose a role for the user', $choices, null, null, true) : [];
        // Attach only the roles selected explicitly; an empty choice never grants roles.
        $roleIds = $roles->whereInStrict('name', $selected)->modelKeys();
        $user = new $userModel(compact('username', 'password', 'name'));
        $saved = $user->getConnection()->transaction(function () use ($user, $roleIds) {
            if (!$user->save()) {
                return false;
            }
            if ($roleIds !== []) {
                $user->roles()->attach($roleIds);
            }

            return true;
        });

        if (!$saved) {
            $this->error('The user could not be saved.');

            return self::FAILURE;
        }
        $this->info("User [$name] created successfully.");

        return self::SUCCESS;
    }
}
