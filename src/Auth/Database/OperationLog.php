<?php

namespace Encore\Admin\Auth\Database;

use Encore\Admin\Traits\DefaultDatetimeFormat;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class OperationLog extends Model
{
    use DefaultDatetimeFormat;

    protected $fillable = ['user_id', 'path', 'method', 'ip', 'input'];

    public static $methodColors = [
        'GET'    => 'green',
        'POST'   => 'yellow',
        'PUT'    => 'blue',
        'DELETE' => 'red',
    ];

    public static $methods = [
        'GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH',
        'LINK', 'UNLINK', 'COPY', 'HEAD', 'PURGE',
    ];

    /**
     * Create a new Eloquent model instance.
     *
     * @param array $attributes
     */
    public function __construct(array $attributes = [])
    {
        $connection = config('admin.database.connection') ?: config('database.default');

        $this->setConnection($connection);

        $this->setTable(config('admin.database.operation_log_table'));

        parent::__construct($attributes);
    }

    public static function operatorOptions(): array
    {
        $userModel = config('admin.database.users_model');
        return $userModel::query()->orderBy('name')->get(['id', 'name', 'username'])
            ->mapWithKeys(fn ($user) => [$user->id => static::formatOperator($user->id, $user->name, $user->username)])
            ->all();
    }

    public function operatorLabel(): string
    {
        $data = json_decode((string) $this->input, true);
        $actor = $data['_admin_audit']['actor'] ?? null;
        if (!is_array($actor)) {
            $actor = ['name' => $this->user->name ?? null, 'username' => $this->user->username ?? null];
        }

        return static::formatOperator($this->user_id, $actor['name'] ?? null, $actor['username'] ?? null);
    }

    protected static function formatOperator($id, $name, $username): string
    {
        $labels = array_filter([$name, $username],
            static fn ($value) => is_string($value) && trim($value) !== '');

        return implode(' · ', [...array_unique($labels), '#'.$id]);
    }

    /**
     * Log belongs to users.
     *
     * @return BelongsTo
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(config('admin.database.users_model'));
    }
}
