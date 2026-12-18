# Laravel Admin

`happyqu/laravel-admin` 是一个 Laravel 后台 Composer 包，提供表格、表单、详情页、iframe 标签页、全局菜单和 AJAX 内容导航。保留 `Encore\Admin` 命名空间，支持 Composer 自动发现；前端资源随包分发，安装时无需 npm 构建。

本文中的业务类、角色、权限和字段名称均为通用示例，使用时请替换为宿主项目自己的定义。

## 目录

- [环境要求](#环境要求)
- [安装与初始化](#安装与初始化)
- [导航与资源](#导航与资源)
- [表单组件](#表单组件)
- [Grid 筛选器](#grid-筛选器)
- [Action 与工具权限](#action-与工具权限)
- [文件与图片](#文件与图片)
- [日志查看器](#日志查看器)
- [升级与迁移](#升级与迁移)
- [常见问题](#常见问题)
- [开发与分发](#开发与分发)

## 环境要求

| 项目 | 要求 |
| --- | --- |
| PHP | `^8.1`，同时满足所选 Laravel 版本的要求 |
| Laravel | `^10.0`、`^11.0`、`^12.0`、`^13.0` |
| PHP 扩展 | `ext-fileinfo`、`ext-dom` |

以下依赖按功能安装：

| 功能 | 可选依赖 |
| --- | --- |
| Orderable Grid | `spatie/eloquent-sortable` |
| Excel 导出 | `maatwebsite/excel:^3.1` |
| 资源压缩 | `matthiasmullie/minify:^1.3` |

## 安装与初始化

配置宿主项目的数据库后执行：

```bash
composer require happyqu/laravel-admin:^2.0
php artisan vendor:publish --tag=laravel-admin-config
php artisan vendor:publish --tag=laravel-admin-lang
php artisan vendor:publish --tag=laravel-admin-migrations
php artisan vendor:publish --tag=laravel-admin-assets
php artisan admin:install
```

`admin:install` 会运行迁移、初始化后台目录和基础数据，并初始化内置菜单与权限。默认访问地址为 `/admin`，初始用户名为 `admin`。安装时会隐藏输入并确认初始密码，要求 8–20 位，包含大小写字母、数字和 `$@!%*?&` 中的符号，不再提供固定初始密码。

自动化安装须通过密钥管理器向进程注入 `ADMIN_INITIAL_PASSWORD`；缺失或不符合强度要求时会停止初始化，程序不输出密码。宿主代码直接调用基础 seeder 时，也可显式传入密码：`app(\Encore\Admin\Auth\Database\AdminTablesSeeder::class)->run($password)`。重复执行该 seeder 会保留已有管理员及权限数据。

后台用户表已有数据时，不重复执行基础数据初始化；后台目录已存在时，不覆盖该目录。

### 手工注册

正常情况下由 Composer 自动发现注册。宿主关闭自动发现时，需要先注册 Provider，再执行初始化命令。

Laravel 10 在 `config/app.php` 的 `providers` 中添加：

```php
Encore\Admin\AdminServiceProvider::class,
```

Laravel 11/12/13 在 `bootstrap/providers.php` 中添加：

```php
return [
    App\Providers\AppServiceProvider::class,
    Encore\Admin\AdminServiceProvider::class,
];
```

需要使用 `Admin` 别名时，在宿主的别名配置中注册：

```php
'Admin' => Encore\Admin\Facades\Admin::class,
```

## 导航与资源

### 标签页与菜单

标签页默认开启，在宿主 `config/admin.php` 中配置：

```php
'iframe_tabs' => [
    'enable' => true,
    'home_action' => App\Admin\Controllers\HomeController::class.'@index',
    'home_title' => '首页',
],
```

未自定义首页时使用包内 dashboard。默认 `/admin` 为标签容器，`/admin/dashboard` 为首页内容。关闭 `iframe_tabs.enable` 后，安装生成的路由使用标准 `HomeController@index`。`admin.route.file` 可指定后台目录中的路由文件，默认为 `routes.php`。

默认使用经典侧栏；在 `.env` 中设置 `ADMIN_GLOBAL_NAVIGATION=true` 可启用全局菜单，支持搜索、分类、收藏和最近访问，状态按管理员隔离。

### AJAX 导航

内容区的同源链接与表单默认使用 AJAX。文件通过 `FormData` 提交，保留服务器重定向、表单校验和 CSRF 校验；导出、外部链接及新窗口链接保持浏览器原有行为。

- 使用 `data-admin-ajax="false"` 让个别链接或表单走整页请求。
- 请求超过 180 毫秒时显示加载提示，并发请求全部结束后关闭。
- 静默请求可设置 `$.ajax({ adminLoading: false })`，错误处理仍保留。
- 提交时显示加载状态并防止重复提交；失败或校验未通过时保留输入。
- 浏览器前进、后退会重新加载对应 URL，并恢复滚动位置。

前端资源统一位于 `resources/assets`，发布到 `public/vendor/laravel-admin`。更新包后需要[重新发布资源](#更新资源)。

## 表单组件

### 常用字段

```php
$form->text('title', '标题')->rules('required');
$form->textarea('description', '说明');
$form->number('quantity', '数量')->min(0)->max(100);
$form->select('status', '状态')->options([1 => '启用', 2 => '停用']);
$form->multipleSelect('labels', '标签')->options([1 => '标签一', 2 => '标签二']);
```

选择类字段还包括 `checkbox`、`radio`、`radioButton`、`radioCard`、`checkboxButton`、`checkboxCard` 和 `listbox`。选项键是提交值，标签用于显示；数值 `0` 是有效选择。

独立的 `cascader` 组件支持多级选择、跨 Model 和第三方数据源，form/filter 共用同一配置方式，详见 [Cascader 使用说明](docs/cascader.md)。

省市区数据已内置，使用 `Encore\Admin\Cascader\RegionSource` 即可直接提交省、市、区名称，无需地区 Model：

```php
$form->cascader(['province', 'city', 'district'], '所属地区')
    ->source(\Encore\Admin\Cascader\RegionSource::class);
```

`readonly()` 表示只读，`disable()` 表示禁用。内置表单在服务端过滤这些字段的客户端修改；自定义提交接口需要自行执行同等校验。数值字段允许清空，完成编辑或提交时处理上下限，业务规则仍应通过 `rules()` 声明。

### 模型表单回调

新增和更新依次执行字段校验、`submitted`、输入整理、`saving`、事务内保存模型与关联、`saved`。字段校验失败时直接返回字段错误。

- `submitted` 在字段校验通过后、表单输入合并前执行。用 `request()->input('字段')` 读取请求值。更新时，`$form->model()` 可以读取原记录。
- `saving` 在输入整理后、表单写入前执行。用 `$form->input('字段')` 读取待保存值，用 `$form->input('字段', $value)` 修改值。若转换结果也受业务规则约束，在回调中显式校验，表单字段规则只执行最初的一轮。
- `saved` 在表单自己的事务结束后执行。用 `$form->model()->getKey()` 取得主键，直接读取本次更新的表单关联。若调用方使用外层事务，需要在最终提交后发送的通知或任务可以注册到模型数据库连接的 `afterCommit()`。

同一阶段的回调按注册顺序执行，遇到首个 HTTP 响应时结束该阶段。`submitted` 和 `saving` 返回响应会中止表单保存，`saved` 返回响应会替换默认成功响应。`submitted` 或 `saving` 抛出普通 `ValidationException` 会返回表单字段错误。浏览器返回上一页并保留输入，JSON 请求收到 422。带有自定义响应、状态、错误包或跳转地址的异常交由 Laravel 处理。

```php
use Encore\Admin\Form;

$form->text('code', '编码')->rules('required|string');

// 字段校验通过后、表单输入整理前调用。
$form->submitted(function (Form $form) {
    // 可以通过 request()->input('code') 读取请求值。
});

$form->saving(function (Form $form) {
    $code = $form->input('code');
    if ($code === null) {
        return;
    }

    $code = strtoupper(trim($code));
    validator(['code' => $code], ['code' => ['required', 'alpha_dash', 'max:32']])->validate();
    $form->input('code', $code);
});

$form->saved(function (Form $form) {
    $id = $form->model()->getKey();
    // 可用主键构造自定义成功响应。
});
```

### Select 选项联动

Form 和 Grid Filter 的 `optionsBy()` 可以按同一作用域内上级 Select 的值查询 Model 选项。选择上级后才查询下级数据，业务项目无需定义接口或路由。

```php
$form->select('province_id', '省份')->options(Province::pluck('name', 'id'));
$form->select('city_id', '城市')->optionsBy('province_id', City::class, 'parent_id', 'city_name');

$grid->filter(function ($filter) {
    $filter->equal('province_id', '省份')->select(Province::pluck('name', 'id'));
    $filter->equal('city_id', '城市')->select()->optionsBy('province_id', City::class, 'parent_id', 'city_name');
});
```

第一个参数是上级表单字段，第三个参数是下级表的外键，省略时使用第一个参数的字段名。第四个参数是显示字段，默认 `name`。选项值使用 Model 主键，查询应用 Model 的全局作用域。

上级必须是同一作用域内的单选 Select：表单普通字段、`fieldset()`、`tab()`、`hasMany`/`table` 的行、`embeds()` 分组各算一个作用域，`radio()`、`multipleSelect()` 或跨分组、跨表单的字段不能作为上级。

编辑或筛选回显只查询当前选项，打开下拉框时再取当前上级的完整列表。切换或清空上级会清空下级值；上级的值已经被改动、下级仍保留旧值时，下级显示为空并在保存时按空值处理。上级选项列表请求失败时保留下级已回显的值，不会静默清空。组件使用 `Admin::routes()` 注册的内置接口。升级已有安装后需[重新发布资源](#更新资源)。

Model 联动从上级 Select 在服务端提供的选项推导可查询的上级 ID。上级选项通过 URL 或 AJAX 搜索加载、或使用 `model()`/`belongsTo()` 只回显当前值时，推导结果只覆盖已回显的 ID，此时应用第 5 个参数显式传入当前用户可选的上级 ID，例如 `->optionsBy('province_id', City::class, 'parent_id', 'city_name', $allowedProvinceIds)`。下级的列表查询和回显都使用该范围。

省略该参数且无法推导时，下级不再查询也不再跟随上级：页面只渲染已保存的选项标签，切换上级不会改变它，保存时保留原值。浏览器控制台会给出一条开发提示。

数据量较小的场景也可以传入 `[上级 ID => [下级 ID => 标签]]` 形式的数组或集合，分组选项随页面加载，切换时在浏览器内更新。传入未分组的普通选项数组会抛出 `InvalidArgumentException`。

Model 源的联动只覆盖两级。中间层自身也是 `optionsBy()` 时，页面上只渲染它当前选中的一项，据此推不出可查询范围，`A → B → C` 会在第三级退化为不查询：第三级始终显示已保存的值，不跟随 `B` 变化，此时中间层用 Model 源还是本地分组都一样。多级联动有两种可行写法：中间层改用普通全量 `options()`（选项都在页面上，范围可推导），或为下一级显式传入第 5 个参数，例如 `$form->select('city')->optionsBy('province', City::class, 'province_id', 'city_name', $provinceIds)`。

### 条件联动

`select`、`multipleSelect`、`belongsTo`、`belongsToMany` 及上述单选、复选变体支持 `when()`：

```php
$form->radio('mode', '模式')->options([1 => '简要', 2 => '详细'])
    ->when(2, function ($form) {
        $form->textarea('details', '详细说明')->rules('required');
    });
```

分支预先渲染；隐藏时保留页面输入，但不参与浏览器校验或提交。服务端根据提交的控制值判断分支，仅校验和处理命中分支的字段；隐藏分支不会自动清空数据库旧值。嵌套分支须同时满足全部上层条件。

只读或禁用的控制字段使用服务端已有值。PATCH 省略可编辑控制字段时使用记录已有值，完整提交省略字段或显式清空多选时则不恢复旧选择。多个分支共用的字段建议定义在 `when()` 外。

### 日期与时间

日期组件使用随包提供的 Flatpickr，默认不自动填入当前时间；空时间字段默认从 `00:00:00` 开始，已有值保持原样。

```php
$form->date('date');                          // YYYY-MM-DD
$form->datetime('scheduled_at');              // YYYY-MM-DD HH:mm:ss
$form->time('time');                          // HH:mm:ss
$form->dateRange('start_date', 'end_date');
$form->datetimeRange('started_at', 'ended_at');
$form->timeRange('start_time', 'end_time');
$form->DateMultiple('dates')->format('DD/MM/YYYY');
```

Grid 列传入 PHP 日期格式时只读展示；不传格式的 `date()` 保留行内编辑行为。展示按 `app.timezone` 转换，空值显示为空。

```php
$grid->column('created_at')->date('Y-m-d');    // 只读日期，例如 2026-11-02
$grid->column('created_at')->date('Y/m/d');    // 只读日期，例如 2026/11/02
$grid->column('published_at')->date();        // 行内日期编辑，YYYY-MM-DD
$grid->column('scheduled_at')->datetime('YYYY-MM-DD HH:mm:ss'); // 行内编辑使用兼容格式
```

范围组件提交两个独立字段。手工输入会检查日期格式、配置边界及范围顺序；无效输入保留在页面中，并阻止正常表单提交。服务端业务校验仍需通过 `rules()` 配置。

- `format()` 使用兼容格式，例如 `YYYY-MM-DD`、`HH:mm:ss`，支持方括号字面量。
- 原生 Flatpickr 格式通过 `options(['dateFormat' => 'Y-m-d'])` 指定。
- 语言默认取 `app.locale`，支持 `zh-CN`、`zh_TW`、`en_US` 等别名；未知语言回退英文。
- `defaultHour`、`defaultMinute`、`defaultSeconds` 可配置初始时间。

| 兼容选项 | 行为 |
| --- | --- |
| `format`、`locale`、`date`、`defaultDate`、`inline` | 保留对应用途 |
| `minDate`、`maxDate` | 日期边界；范围字段自动联动 |
| `stepping` | 转换为 `minuteIncrement` |
| `disabledDates`、`enabledDates`、`daysOfWeekDisabled` | 日期限制 |
| `calendarWeeks` | 转换为 `weekNumbers` |
| `widgetParent` | 转换为 `appendTo` |
| `showClear`、`showTodayButton`、`showClose` | 显示操作按钮 |

旧组件的 `allowInputToggle`、`useCurrent`、`useStrict`、`sideBySide`、`icons`、`tooltips`、`widgetPositioning` 不再控制旧界面。`timeZone`、`disabledTimeIntervals`、`enabledHours`、`disabledHours`、`viewMode`、`toolbarPlacement`、`extraFormats`、`parseInputDate` 不受支持，使用时会报错，需迁移到对应配置或业务校验。

过渡接口保留 `.datetimepicker(options)`、`.data('DateTimePicker')` 的 `date()`、`minDate()`、`maxDate()`、`show()`、`hide()`、`clear()`、`destroy()`，以及 `dp.change`、`dp.show`、`dp.hide`。事件日期对象支持 `format()`、`toDate()`、`clone()`、`valueOf()`、`isValid()`，不是 Moment 对象。直接依赖 Moment 或 combodate 的自定义代码需迁移。

### Widget 与动态组件

Widget 表单的 `form()` 每个实例只构建一次，`fill([])` 清空已填数据。PATCH/DELETE 等方法通过 POST 与 `_method` 提交；渲染时检查 `authorize()`，提交时递归过滤未声明或只读字段。升级前创建的分步流程需重新开始。

内置选择器和异步展开组件会自动生成绑定当前用户、来源页面、组件类及参数的凭据。自定义代码直接生成组件接口 URL 时，应使用 `Encore\Admin\Security\ComponentSubmission::url()`，不要手工拼接 `_handle_selectable_` 或 `_handle_renderable_` 地址。

## Grid 筛选器

### 自动分栏

Grid 筛选表单默认自动分成两列。筛选项按声明顺序从左到右分配，每列从上到下排列。

```php
$grid->filter(function ($filter) {
    $filter->disableIdFilter();

    $filter->like('title', '标题')->date();
    $filter->between('start_at', '开始时间')->date();
    $filter->between('end_at', '结束时间')->date();
    $filter->equal('status', '是否有效')->select([1 => '是', 0 => '否']);
});
```

这个示例的左列显示「标题」和「开始时间」，右列显示「结束时间」和「是否有效」。筛选项尽量均分，多出来的项依次分给靠左的列。日期区间算作一项，隐藏字段随表单提交且不占分栏名额。保留默认 ID 筛选时，ID 作为第一项参与分栏。

可用 `autoColumns(3)` 将列数改为三列，或用 `autoColumns(1)` 使用单列。可传入 `1` 到 `12`，实际列数最多等于可见筛选项数。小屏幕使用单列布局。同一个 Grid 中，显式调用的 `column($width, $callback)` 优先于自动分栏。

## Action 与工具权限

### Grid 工具栏收纳

默认有 8 个及以上可收纳按钮时，Grid 显示可搜索的「全部操作」面板。已有 `append()`、`prepend()` 无需迁移。自动收纳只处理工具栏直属、有文字的 `a.btn` 和 `button.btn`，保留筛选、批量操作和下拉按钮组。为按钮添加 `data-panel-ignore` 可让它始终留在外面。浏览器不支持原生 dialog 时保留平铺布局。

使用 `appendAction()` 可以指定稳定的操作标识、分组、默认常用状态和可选确认文案。它接收与 `append()` 相同的工具对象或 HTML，每项应包含一个按钮。以下示例中的工具对象由业务页面提供。

```php
$grid->tools(function (\Encore\Admin\Grid\Tools $tools) use ($edit, $import, $replace) {
    $tools->actionPanel(['key' => 'records'])
        ->appendAction($edit, 'edit', '记录管理', true)
        ->appendAction($import, 'import', '数据交换')
        ->appendAction($replace, 'replace', '数据交换', false, '将覆盖已有记录，继续吗？');
});
```

- 调用 `actionPanel()` 或首次使用 `appendAction()` 默认从 1 项开始收纳。用 `actionPanel(['threshold' => 6])` 调整数量，用 `actionPanel(false)` 关闭收纳。确认文案仍生效。已有确认弹窗的操作可省略此参数，服务端仍需校验权限。
- 面板支持按名称和分组搜索。未分组的按钮归入「其他操作」。纯自动模式默认展示前 3 个普通按钮。带有确认文案或 `data-panel-danger` 的操作在面板内用红色标识。需要确认时可使用 `appendAction()` 的确认文案，也可沿用按钮已有的确认流程。
- 点击星标可以设置最多 5 个常用操作。设置保存在当前浏览器，按用户、页面路径及 `key` 区分。同页多个 Grid 请分别指定不同的 `key`。未显式指定标识的按钮使用文字作为标识，重名时无法收藏，请改用唯一标识。
- 默认提供中文和英文界面。可用 `actionPanel(['labels' => ['title' => '更多操作']])` 覆盖文案，支持 `title`、`search`、`other`、`empty`、`close`、`pin` 和 `hint`。

### 选择类型

以下类型均位于 `Encore\Admin` 命名空间：

| 类型 | 场景 | 授权范围 |
| --- | --- | --- |
| `Actions\RowAction` | 单条记录操作 | 展示、表单加载和执行时检查记录 |
| `Actions\BatchAction` | 批量操作 | 展示时检查通用条件，加载和执行时检查选中记录 |
| `Actions\Action` / `Actions\GridAction` | 通用按钮、工具栏操作 | 加载和执行通过签名动作流程授权 |
| `Grid\Tools\AbstractTool` / `Widgets\Tool` | 链接、下载、已有工具包装 | 容器渲染前授权，独立接口另行授权 |

### 权限配置

| 方法示例 | 含义 |
| --- | --- |
| `allowRoles(['editor', 'manager'])` | 至少属于一个角色，使用角色 slug |
| `denyRoles(['viewer'])` | 命中任一角色即拒绝 |
| `requirePermissions(['records.view', 'records.update'])` | 必须拥有全部权限 |
| `requireAnyPermission(['records.export', 'reports.export'])` | 至少拥有一个权限 |
| `ability('update')` | 以当前后台用户检查记录的 Gate / Policy |
| `ability('create', Record::class)` | 检查模型级别的 Policy |
| `deniedAsDisabled('无操作权限')` | 无权时显示禁用提示，默认隐藏 |

不同条件取交集，显式拒绝优先；重复调用同一配置方法会替换该项。角色、权限列表不能为空，只接受 slug，不接受 ID、闭包或对象。角色限制、显式拒绝及 Policy 不额外放行管理员。

下面的 `ExampleRowAction`、`ExampleBatchAction`、`Record` 和 `RecordPolicy` 均为宿主自定义的示例类：

```php
$grid->actions(function ($actions) {
    $actions->add(
        (new ExampleRowAction())
            ->requirePermissions(['records.update'])
            ->ability('update')
    );
});

$grid->batchActions(function ($batch) {
    $batch->add((new ExampleBatchAction())->ability('update'));
});

$grid->column('status')->action((new ExampleRowAction())->ability('update'));

\Illuminate\Support\Facades\Gate::policy(Record::class, RecordPolicy::class);
```

批量中任一记录未通过授权，会拒绝整次操作。Action 的 `authorize($user, $model)` 和模型的 `actionAuthorize($user, $actionClass)` 继续生效；批量 Action 的 `authorize()` 接收选中集合。

工具可通过 `Widgets\Tool` 包装现有 Renderable、Htmlable 或 HTML：

```php
use Encore\Admin\Widgets\Tool;

$form->tools(function ($tools) {
    $tools->append(
        (new Tool(new ExampleExportTool()))->requirePermissions(['records.export'])
    );
});
```

工具容器在授权后才执行渲染。`forModel($model)` 可绑定记录级 Policy；容器外使用 `renderAuthorized()` 或 `(string) $tool`。自定义覆盖 Action 的 `render()` 时，先调用 `passesAuthorizationForRendering()`，拒绝时返回 `renderAuthorizationDenied()`。

跳转链接、独立下载和自建接口仍需自行授权，按钮可见性不能替代接口授权。旧的 `Grid\Tools\BatchAction` 和原始 HTML 按钮不属于上述 API。

### 可配置 Action

服务端可直接用 `CallbackRowAction`、`CallbackBatchAction` 和 `CallbackAction` 绑定公共静态回调，无需为每个按钮声明子类；`setName()`、`setDialog()` 和 `ButtonAction` 分别提供名称、确认弹窗与工具栏按钮配置，详见 [可配置 Action 说明](docs/configurable-actions.md)。

### 运行时参数

自定义 Action 中，通过 setter 设置的少量标量、数组属性会自动跨请求恢复，无需额外构造方法或属性白名单。例如在自定义类中：

```php
private $resourceId;

public function setResourceId($value)
{
    $this->resourceId = $value;
    return $this;
}
```

`form()` 和 `handle()` 可直接读取 `$this->resourceId`。自动保存支持自定义父子类中的 private/protected/public 属性；静态、readonly、未初始化属性、对象和资源不自动保存。模型应通过记录上下文绑定，并在服务端重新查询。

保存时与容器新建实例的构造完成状态比较，仅保留发生变化的值；构造时计算的权限在新请求中重新计算，setter 设置的 `null`、`false`、`0` 仍可恢复。因此构造方法只做初始化，业务写操作放在 `handle()`；自动上下文 Action 不应注册为共享单例。

已有显式声明继续兼容，也会参与加密：

```php
protected $contextProperties = ['resourceId'];
```

显式属性始终保存，适合明确要求恢复的配置；不要将需要逐次重新计算的授权结果列入其中。属性状态上限为 4 KiB，完整动作凭据上限为 64 KiB。

### 加载、提交与凭据

- 打开表单时请求 `_load_action_`，提交时请求 `_handle_action_`；普通确认操作直接提交。内置行删除直接提交资源的 DELETE 路由。
- 运行时属性加密存入 `_action_token`，动作凭据签名绑定当前用户和登录会话。
- 其他参数和元数据可读取，`parameters()` 中不要放入密码、密钥或完整模型。
- 参数传递不依赖 Redis 或服务端 Action 映射；执行锁与防重复提交仍使用宿主 Laravel Cache 配置。
- 加载和执行时重新检查权限及记录版本；失败时保留输入，写请求不会自动重发。
- 凭据默认有效 24 小时；打开 Action 表单时签发新的执行凭据。过期后不能执行，需刷新来源页重新打开；不会自动重新提交。
- `admin.actions.ticket_ttl` 可配置有效秒数，范围为 60–604800 秒。完成标记保留至凭据过期后至少 60 秒，防止缓存清理后旧凭据再次执行；不再新增永久完成标记。
- 退出重登、CSRF token 轮换或不兼容的旧凭据需要重新打开来源页面。

新增或收紧按钮配置时，应递增宿主 `config/admin.php` 中的 `actions.authorization_version`，使旧页面凭据失效。撤销用户角色、权限或修改 Policy 判定，会在后续请求重新检查。

```php
'actions' => [
    'authorization_version' => '2',
    'ticket_ttl' => 86400,
],
```

Redis、Memcached 会自动回收过期项。使用 Laravel 文件或数据库缓存时，可定期运行以下命令，回收已经过期且能识别为本包完成标记的文件或行；不会清空共享缓存。`--store` 指定宿主缓存配置名称，省略时使用默认缓存。

```bash
php artisan admin:prune-action-cache --dry-run
php artisan admin:prune-action-cache
```

### 内置写操作与删除

内置行删除同时检查资源 `DELETE /资源/{id}` 的权限；管理员列表中的重置密码检查 `PUT /资源/{id}` 的权限及该路由声明的 `can` Policy。只有列表 GET 权限的用户不会显示这些按钮。打开、执行时会重新检查权限，不能仅凭访问过列表页执行写操作。

资源权限只在该资源确有对应路由时生效。关联网格、仪表盘和 Widget 中嵌入的 Grid 没有自己的资源路由（`Grid::resource()` 返回的是外层页面地址），此时删除按钮沿用通用 Action 端点，并按来源页面权限校验，不会因为找不到资源路由而消失。需要让这类网格按子资源鉴权时，在构建器里显式声明资源路径：`$grid->resource('/admin/comments')`。

内置行删除和批量删除均通过资源控制器的 `destroy()`，默认由 `HasResourceActions` 调用 Form 的删除流程，执行 `deleting` / `deleted` 钩子，并在模型数据库连接的事务提交后清理文件。自定义控制器重写 `destroy()` 时，应保留对父方法的调用，以继续校验行删除凭据。继承内置 Delete 并重写 `handle()` 的自定义 Action 仍执行自己的处理逻辑。

普通 `Form::destroy($id)` 对软删除模型只执行软删除；重复请求会保留已软删除的记录和附件。永久删除通过独立的 `Form::forceDestroy($id)` 调用，且只接受已软删除记录，并在执行 `deleting` 钩子前用一次查询批量校验选中记录的当前后台用户 `forceDelete` Gate / Policy。包不会自动开放永久删除路由或按钮。

宿主需要此功能时，应添加独立的 DELETE 路由、路由权限和确认入口，并在对应控制器方法中调用：

```php
public function forceDestroy($id)
{
    return $this->form()->forceDestroy($id);
}
```

同时为该模型注册 Policy 并实现 `forceDelete($user, $record)`；普通删除权限不会自动授予永久删除权限。

### 操作日志结果

`auth/logs` 的“结果”列展示 HTTP 状态、执行结果和耗时。详情中保留脱敏后的原始请求参数，以及 `_admin_audit` 中的路由、参数和已验证的 Action 目标记录（最多展示 100 个 ID）。`status: false` 的 JSON 业务响应会记为失败；普通响应记为已完成，重定向单独标记，不据此推断业务写入成功。

结果在请求执行后写入现有 `input` JSON 字段，无需新增数据库列；旧日志仍可查看。异常只记录类型，不保存异常消息或完整响应。日志写入失败不影响业务响应，但会通过 `report()` 记录，避免日志表缺列或连接异常完全静默。超大输入保留有效 JSON 和结果信息，并标记截断。此日志不自动采集模型修改前后值。

## 文件与图片

文件和图片字段执行服务端扩展名、实际 MIME、文件名及目标路径检查，包含头像接口；保存前再次校验。图片支持 JPEG、PNG、GIF、WebP、BMP；附件白名单由 `admin.upload.allowed_extensions` 配置。PHP、PHTML、PHAR、HTML、SVG 等类型不能通过白名单开启。

DOCX、XLSX、PPTX 被识别为 `application/octet-stream` 时，会检查 ZIP 文件头并按已有的 `application/zip` 规则处理，无需 PHP `zip` 扩展。该检查不验证 Office 包内部结构。

默认 `admin` 磁盘指向 `public/uploads`，宿主自定义同名磁盘优先。历史文件及自建上传接口需自行检查。

### 浏览器压缩与裁剪

```php
$form->image('photo', '图片')->compress();
$form->multipleImage('photos', '相册')->compress(0.75, 1600, 1200);
$form->image('cover', '封面')->cropper();
$form->image('avatar', '头像')->cropper(400, 400)->compress(0.85, 400, 400);
$form->image('banner', '横幅')->cropper(null, null, ['aspectRatio' => 16 / 9]);
```

默认压缩质量为 0.8，最长宽高为 1920px，保持比例且不放大；同时启用时先裁剪再压缩。此功能随包提供，不依赖服务端图片扩展，仅处理新选择的本地文件。

处理期间阻止提交，取消裁剪会清空本次选择并保留已保存图片。JPEG、PNG、WebP 支持处理，PNG 保留透明通道；单独压缩未减小文件时保留原文件。GIF 压缩时原样上传，裁剪时提示更换格式。Canvas 重编码会移除原有 EXIF 元数据，前端处理不能替代服务端验证。

需要支持 Canvas、`toBlob`、`File` 和可写 `DataTransfer` 的现代浏览器。图片处理统一在前端完成，后端只验证并保存上传结果，不再使用 `intervention/image`。

旧的服务端图片操作已移除：`crop()`、`fit()` 请改用 `cropper($width, $height)`，`resize()` 请改用 `compress($quality, $maxWidth, $maxHeight)`（等比限制最大尺寸，不放大）。两者的交互和尺寸语义与旧 API 不完全相同，请按业务需求调整。`thumbnail()` 不再生成额外文件；如需独立的小图，请使用单独的图片字段，在前端裁剪后上传。历史缩略图可通过 `cleanupThumbnails(['small', 'medium'])` 注册名称，在替换或删除原图时一起清理。宿主项目无其他用途时可执行 `composer remove intervention/image`。

## 日志查看器

内置日志查看器，默认入口 `/admin/logs`，跟随后台路由前缀；支持文件切换、分页、异常详情、实时追加和删除。

新安装自动创建菜单与 `ext.log-viewer` 权限。已有项目执行一次：

```bash
php artisan admin:import log-viewer
```

重复执行不会重复添加菜单和权限。应用文件日志入口为 `logs`，操作日志入口为 `auth/logs`。默认读取 `storage/logs`，也可在宿主配置中声明多个目录：

```php
'log_viewer' => [
    'enabled' => true,
    'default' => 'default',
    'directories' => [
        'default' => storage_path('logs'),
        'archive' => storage_path('logs/archive'),
    ],
    'max_bytes' => 1024 * 1024,
],
```

路径由服务端配置，不接受请求传入任意路径。支持标准 Laravel/Monolog 文本日志，默认每页 20 条；单次读取默认最多 1 MiB，上限 4 MiB，超大单条日志可能只显示部分内容。实时查看每 2 秒轮询，离开页面时停止。

## 升级与迁移

### 更新资源

```bash
php artisan vendor:publish --tag=laravel-admin-assets --force
php artisan optimize:clear
```

发布会覆盖同路径文件，请先保留宿主自身定制。配置、语言和迁移使用各自发布标签；`happy-admin-assets` 是同一资源树的附加标签。

框架 JS 和 CSS 发布到 `public/vendor/laravel-admin`，默认按文件修改时间生成缓存版本。扩展可继续用 `Admin::css()`、`Admin::js()` 注册路径，Blade 直接引用时使用 `admin_static_asset()`。包括全局导航和 Grid 操作面板在内，资源域名由 `admin_asset()` 决定。默认实现遵循 `ASSET_URL`，宿主也可以在 Composer 自动加载前定义自己的 `admin_asset()`。若启用了 `admin:minify`，重新发布后也要重新生成合并文件和清单。

升级后重新打开已有 Action 页面和分步表单。此前按属性声明默认值生成的自动 Action 快照需刷新来源页面，旧的显式属性凭据仍兼容。收紧按钮权限配置时，同时更新 `actions.authorization_version`。

内置行删除已切换到资源 DELETE 路由，须重新发布前端资源并刷新列表页。旧页面的通用 Action 删除请求会被拒绝。此前依赖“再次删除即永久删除”的代码应改为独立调用 `forceDestroy()`，并配置 `forceDelete` Policy。检查账号权限中是否已授予目标资源的 DELETE / PUT 权限。没有对应资源路由的网格（关联网格、仪表盘、Widget）继续使用通用 Action 端点，无需调整。

新增凭据有效期后，旧版未携带过期时间的 Action 凭据须刷新页面后重新生成。历史永久缓存标记不会自动扫描删除，本次调整约束后续生成的标记。已有管理员密码不会因升级改变；新安装须设置初始密码。

`admin:prune-action-cache` 只处理文件与数据库缓存；Redis、Memcached、Apc、DynamoDB 自身按 TTL 回收，命令直接返回 0，不再报“不支持的缓存驱动”。

基础 seeder 只在管理员、角色、权限、菜单四张表全部为空时执行，因此不会清空宿主在空管理员表旁边维护的角色、权限和菜单。初始化密码从 `ADMIN_INITIAL_PASSWORD` 读取时使用 `env()`，宿主调用 `Env::disablePutenv()` 后仍可注入。

`ModelTree` 删除子节点失败时改为抛出 `RuntimeException` 并回滚事务，不再静默返回 `false`；依赖布尔返回值的宿主代码请改为捕获异常。父级链的循环校验只在 `parent_id` 被修改时执行。

### 从旧版导航迁移

2.0 内容导航使用 AJAX，iframe 标签页保留，顶层 AdminLTE 壳不刷新：

| 原有代码 | 迁移方式 |
| --- | --- |
| `$.pjax`、`pjax:*` | `$.admin.navigate(url)`、`$.admin.reload()`、`$.admin.redirect(url)` |
| `#pjax-container` | `#admin-content` |
| `admin.pjax`、`X-PJAX`、`_pjax` | 移除相关依赖 |
| `Admin::disablePjax()`、`Widgets\Form::disablePjax()` | 删除调用 |
| 表单 `pjax-container` 属性 | 删除属性 |
| 页面清理与重新初始化 | 监听 `admin:before-navigate`、`admin:navigated` |

### 其他兼容事项

- 旧 `Admin::grid()`、`form()`、`show()`、`content()` 改为实例化对应类或使用 `Content` 注入；`registerAuthRoutes()` 改为 `Admin::routes()`。
- `Display` 字段默认转义 HTML，需要富文本时显式调用 `unescape()`。
- 菜单树排序通过向 `admin/auth/menu` POST `_order` JSON 完成。
- `admin:make`、`admin:export-seed` 使用 Laravel 原生 Schema，无需 `doctrine/dbal`。
- `admin:export-seed` 保留菜单、角色、权限的主键和关联，只能将生成的 seeder 导入已迁移且后台表为空的库，不会清空已有数据。默认不导出账号；显式加 `--users` 时导出文件含密码哈希，请勿提交或公开。
- 从独立日志扩展迁移时，移除旧扩展、手工 Provider 及自动加载映射，避免覆盖包内实现。
- 日志读取路由名保持兼容；`log-viewer-delete`、`log-viewer-deleteall` 使用 DELETE 请求，需携带 CSRF token 和方法字段。

## 常见问题

### 浏览器提示 unload 策略限制

本包不注册 `unload`。出现 Permissions Policy 提示时，检查当前 iframe 中第三方脚本的事件注册；自定义逻辑可按场景使用 `pagehide` 或 `visibilitychange`。

### 自定义 Action 的参数未恢复

确认属性定义在自定义 Action 类或其父类中，值为标量或数组，Action 可通过容器创建新实例。涉及模型、服务对象或超出状态大小限制的数据，应通过 ID 查询；已有显式属性配置也可继续使用。

## 开发与分发

```bash
composer install
composer validate --strict
composer test
npm ci --ignore-scripts
npm test
```

Node.js 仅用于开发与前端回归测试，安装包和发布现有资源无需 npm 构建。修改内置字段资源声明后，执行 `composer build-field-assets` 更新资源元数据；修改 Flatpickr 本地适配生成逻辑后，执行 `npm run build:datepicker`。

前端资源作为普通 Git 文件分发，可使用 `source-manifest.json` 中的 SHA256 校验完整性。制作 Composer 分发包：

```bash
composer archive --format=zip --dir=build --file=laravel-admin
```

本包采用 [MIT 许可证](LICENSE)，第三方代码与资源的来源和许可证见[第三方说明](THIRD_PARTY_NOTICES.md)。
