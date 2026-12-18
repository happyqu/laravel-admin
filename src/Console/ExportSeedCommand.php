<?php

namespace Encore\Admin\Console;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

class ExportSeedCommand extends Command
{
    /**
     * The console command name.
     *
     * @var string
     */
    protected $signature = 'admin:export-seed {classname=AdminTablesSeeder}
                                              {--users : add to seed users tables}
                                              {--except-fields=created_at,updated_at : except fields; relational IDs are always preserved}';

    /**
     * The console command description.
     *
     * @var string
     */
    protected $description = 'Export seed a Laravel-admin database tables menu, roles and permissions';

    /**
     * Execute the console command.
     *
     * @return void
     */
    public function handle()
    {
        $name = $this->argument('classname');
        if (!preg_match('/^[A-Za-z_][A-Za-z0-9_]*$/D', $name)) {
            $this->error('Please provide a valid seeder class name.');

            return self::FAILURE;
        }
        $exceptFields = array_map('trim', explode(',', $this->option('except-fields')));
        // Parent and pivot references depend on the exact keys, not fresh sequences.
        $exceptFields = array_filter($exceptFields, static fn ($field) => $field !== 'id' && !str_ends_with($field, '_id'));
        $connection = DB::connection(config('admin.database.connection') ?: config('database.default'));

        $keys = ['menu_table', 'permissions_table', 'roles_table', 'role_menu_table', 'role_permissions_table'];
        if ($this->option('users')) {
            $keys = array_merge($keys, ['users_table', 'role_users_table', 'user_permissions_table']);
        }

        $tables = $connection->transaction(function () use ($keys, $connection, $exceptFields) {
            $result = [];
            foreach ($keys as $key) {
                $table = config('admin.database.'.$key);
                $fields = array_values(array_diff($connection->getSchemaBuilder()->getColumnListing($table), $exceptFields));
                $result[$key] = $connection->table($table)->get($fields)->map(static fn ($row) => (array) $row)->all();
            }

            return $result;
        });
        $seedFile = $this->laravel->databasePath().'/seeders/'.$name.'.php';
        $contents = strtr($this->getStub('AdminTablesSeeder'), [
            'DummyClass' => $name,
            'DummyTables' => $this->varExport($tables, str_repeat(' ', 8)),
        ]);

        $this->laravel['files']->put($seedFile, $contents);

        $this->line('<info>Admin tables seed file was created:</info> '.str_replace(base_path(), '', $seedFile));
        $this->line("Use on an empty admin database: <info>php artisan db:seed --class={$name}</info>");

        return self::SUCCESS;
    }

    /**
     * Get stub contents.
     *
     * @param $name
     *
     * @return string
     */
    protected function getStub($name)
    {
        return $this->laravel['files']->get(__DIR__."/stubs/$name.stub");
    }

    /**
     * Custom var_export for correct work with \r\n.
     *
     * @param $var
     * @param string $indent
     *
     * @return string
     */
    protected function varExport($var, $indent = '')
    {
        switch (gettype($var)) {

            case 'string':
                return '"'.addcslashes($var, "\\\$\"\r\n\t\v\f").'"';

            case 'array':
                $indexed = array_keys($var) === range(0, count($var) - 1);

                $r = [];

                foreach ($var as $key => $value) {
                    $r[] = "$indent    "
                        .($indexed ? '' : $this->varExport($key).' => ')
                        .$this->varExport($value, "{$indent}    ");
                }

                return "[\n".implode(",\n", $r)."\n".$indent.']';

            case 'boolean':
                return $var ? 'true' : 'false';

            case 'integer':
            case 'double':
                return $var;

            default:
                return var_export($var, true);
        }
    }
}
