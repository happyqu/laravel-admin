# 可配置 Action

`CallbackAction`、`CallbackRowAction`、`CallbackBatchAction` 直接执行服务端配置的公共静态方法，无需为每个按钮声明子类。回调接收解析后的模型（批量 Action 接收选中的整个 Eloquent 集合）和当前请求。

```php
use Encore\Admin\Actions\CallbackRowAction;

$action = (new CallbackRowAction())
    ->setName('通过')
    ->setDialog('确定通过该订单？')
    ->setCallback(OrderActions::class, 'approve');
```

回调配置和动态名称通过签名后的 Action 上下文恢复。请求参数 `_class`、`_cb`、`_model` 不参与选择回调或模型。非表格 Action 用 `setModel($model)` 绑定记录；表格 Action 使用表格自身的记录上下文。

回调可以返回 Action `Response` 以控制提示和跳转。否则返回字符串表示错误信息，返回 `false` 表示失败，其它返回值表示成功，且不会自动追加刷新。覆盖 `callbackResponse($result)` 可以自定义这套判定。回调缺失、类或方法不存在、方法不是公共静态方法时均抛出异常，而不是报告成功。

## 确认弹窗

`setDialog()` 为没有表单的 Action 启用确认弹窗，包括未声明 `dialog()` 的 Action。

```php
(new CallbackRowAction())->setName('删除')->setDialog('确定删除？');
```

`form()` 和 `dialog()` 不能声明在同一个类上；对已声明其中任意一个的 Action 调用 `setDialog()` 会抛出 `LogicException`，避免 setter 静默覆盖类自身的配置。

## 结构化结果弹窗

Action 执行完成后，可以在响应顶层返回可选的 `dialog`，用 `dialog.data` 展示统计和明细。执行前的确认由 `setDialog()` 或 `Action::dialog()` 配置。下面的订单导入示例允许跳过个别记录，因此以成功状态返回，并用警告样式展示跳过原因。

```json
{
  "status": true,
  "dialog": {
    "title": "订单导入完成",
    "type": "warning",
    "confirmButtonText": "知道了",
    "data": {
      "summary": [
        { "key": "imported", "label": "成功导入", "value": 18 },
        { "key": "skipped", "label": "跳过", "value": 2 }
      ],
      "table": {
        "columns": [
          { "key": "row", "label": "行号" },
          { "key": "orderNo", "label": "订单号" },
          { "key": "reason", "label": "跳过原因" }
        ],
        "rows": [
          { "row": 7, "orderNo": "A1007", "reason": "订单号已存在" },
          { "row": 12, "orderNo": "A1012", "reason": "缺少收货地址" }
        ],
        "totalRows": 2
      }
    }
  },
  "then": { "action": "refresh", "value": true }
}
```

### 数据约定

| 字段 | 约定 |
| --- | --- |
| `dialog.title`、`dialog.text` | 可选的标题和正文。有效的 `data` 也可单独构成弹窗内容。 |
| `dialog.type` | 可选的显示样式，支持 `success`、`error`、`warning`、`info`。缺省时按外层 `status` 选择 `success` 或 `error`。 |
| `dialog.confirmButtonText` | 可选的按钮文案。缺省时使用弹窗组件的默认文案。 |
| `dialog.data.summary` | 可选的键值列表，按数组顺序展示。每项有 `key`、`label` 和 `value`，`key` 在列表内唯一。 |
| `dialog.data.table` | 可选的明细表。按 `columns` 的顺序渲染表头和单元格，每列有唯一的 `key` 和可读的 `label`。每条 `rows` 记录是按列 `key` 取值的 JSON 对象。 |
| `dialog.data.table.totalRows` | 可选的非负整数，表示截断前的明细总条数，至少等于 `rows` 的长度。省略时以 `rows` 的长度为准。 |

`summary.value` 和表格单元格保留 JSON 原类型，支持字符串、数字、布尔值和 `null`。`0`、`false` 正常显示，`null` 和缺失值显示为 `—`。后端可省略空区块，前端跳过空区块和格式无效的区块，并继续渲染有效内容。

批量操作可在服务端截断 `table.rows`。当 `totalRows` 大于返回条数时，弹窗显示类似「展示前 50 条，共 247 条」的提示。`summary` 按完整执行结果统计。

### PHP 接口与前端行为

`Response::dialog(array $dialog)` 设置弹窗数据，`Response::send()` 仅在设置后输出该字段。业务成败由 `success()` 或 `error()` 设置。这两个方法的消息也可以作为旧版前端的提示。

```php
return $this->response()
    ->success('订单导入完成')
    ->dialog([
        'title' => '订单导入完成',
        'type' => 'warning',
        'data' => ['summary' => $summary, 'table' => $table],
    ])
    ->refresh();
```

- 直接执行的 Action 收到响应后展示结果。确认型 Action 等执行前的确认弹窗关闭后再展示结果。表单提交成功时先关闭表单，失败时保留表单和输入。HTTP 422 继续显示字段错误。
- 每个响应只显示一条提示。优先展示有内容的 `dialog`，没有可展示内容时依次回退到现有的 `swal`、`toastr`。成功响应在结果弹窗关闭后执行一次 `then`，失败响应仅展示结果。
- 标题、正文、按钮文案、摘要标签与值、表头和单元格都按纯文本处理。前端用 DOM 构建明细表并逐格写入文本，传给 SweetAlert2 的自定义按钮文案先转义。

### 验收标准

- PHP 序列化测试覆盖可选字段、链式调用，以及结构化数据与 `status`、`then` 和旧提示共存。
- 前端测试覆盖直接执行、确认后执行和表单提交，验证结果弹窗时序、失败时保留输入、HTTP 422 字段错误、无效内容回退，以及 `then` 只执行一次。
- 渲染测试覆盖空区块、列顺序、缺失值、`0`、`false`、含 HTML 字符的纯文本和截断计数。

## 表单联动与动态提示

Action 表单支持与普通表单一致的 `when()` 条件字段。被隐藏的分支会禁用其中的输入控件，服务端校验和提交也只会处理当前激活的分支。

`tip()` 用于渲染随输入实时变化的提示块，支持 `{字段名}` 占位符；字段值变化时前端会重新计算文本，占位符使用字段的当前值（不是选项的显示文本），所有插值按纯文本写入，不会解析 HTML。`tip()` 可以放在 `when()` 的分支中，只在对应条件满足时显示。

```php
$this->select('operation', '要执行的操作')->options([
    'replace' => '更换号码',
    'unbind' => '解绑号码',
])->rules('required');

$this->text('pin', '会员 PIN')->value($pin)->readonly();

$this->select('operation')
    ->when('in', ['replace', 'unbind'], function ($form) use ($mobileOptions) {
        $form->select('current_mobile', '当前手机号')->options($mobileOptions);
    })
    ->when('replace', function ($form) {
        $form->text('new_mobile', '新手机号')->rules('required');
        $form->tip('操作后：会员 {pin} 的号码将替换为 {new_mobile}。');
    })
    ->when('unbind', function ($form) {
        $form->tip('操作后：号码将从会员 {pin} 解绑。', 'warning');
    });
```

`tip($content, $style)` 的样式支持 `info`、`success`、`warning`、`danger`，也可以使用 `->type('warning')` 修改。普通表单同样可以使用 `$form->tip(...)`。

如果希望提示块放在表单最上面、不跟随 `when()` 分组的位置，可以给 `tip()` 单独设置显示条件。`showWhen($column, $value)`（或 `showWhen($column, $operator, $value)`）让提示块按任意字段的当前值显示或隐藏，匹配规则与 `when()` 一致，`$column` 可以在 tip 之前或之后定义：

```php
$this->tip('操作后：会员 {pin} 的号码将替换为 {new_mobile}。')->showWhen('operation', 'replace');
$this->tip('操作后：号码将从会员 {pin} 解绑。', 'warning')->showWhen('operation', 'unbind');
```

## 名称

`setName()` 设置按钮文案。配置的名称会随签名上下文传递，因此执行时的 Action 与页面渲染时的文案一致。直接给 `$name` 赋值仍然只影响渲染，不进入凭据。

## 链接按钮

`RowAction::setHref($url, $target = null)` 输出转义后的链接，文案和属性都会转义。

```php
(new CallbackRowAction())->setName('详情')->setHref('/admin/orders/1', '_blank');
```

`ButtonAction` 在此基础上增加 `setButtonStyle()`、`setIcon()`，以及同样的 `setHref()` / `getHref()` 接口。

```php
use Encore\Admin\Actions\ButtonAction;

$button = (new ButtonAction())
    ->setName('同步')
    ->setIcon('fa-refresh')
    ->setButtonStyle('btn-primary')
    ->setCallback(OrderActions::class, 'sync');
```

链接形态只负责跳转，不会触发 Action 执行。`target` 为 `_blank` 时自动补充 `noopener noreferrer`。额外的链接属性用 `attribute()` 设置。链接配置同样进入签名上下文，重建后的 Action 保持相同的跳转目标。
