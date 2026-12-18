<!DOCTYPE html>
<html lang="{{ config('app.locale') }}">
<head>
    <meta charset="utf-8">
    <meta http-equiv="X-UA-Compatible" content="IE=edge,chrome=1">
    <meta name="renderer" content="webkit">
    <meta name="csrf-token" content="{{ csrf_token() }}">
    <meta name="admin-loading-text" content="{{ trans('admin.loading') }}" data-submitting="{{ trans('admin.submitting') }}" data-failed="{{ trans('admin.request_failed') }}">
    <meta name="admin-action-dialog-rows" content="{{ trans('admin.action_dialog_rows') }}">
    <meta name="admin-action-row-stale" content="{{ trans('admin.action_row_stale') }}">
    <title>{{ Admin::title() }} @if($header) | {{ $header }}@endif</title>
    <!-- Tell the browser to be responsive to screen width -->
    <meta content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" name="viewport">

    @include('admin::partials.grid-column-preferences', [
        'columnPreferenceAccount' => (string) ($_user_['id'] ?? $_user_['username'] ?? 'guest'),
    ])

    @if(!is_null($favicon = Admin::favicon()))
    <link rel="shortcut icon" href="{{$favicon}}">
    @endif

    {!! Admin::css() !!}

    <script src="{{ Admin::jQuery() }}"></script>
    @include('admin::partials.grid-action-panel-assets')
    {!! Admin::headerJs() !!}
    <!--[if lt IE 9]>
    <script src="https://oss.maxcdn.com/html5shiv/3.7.3/html5shiv.min.js"></script>
    <script src="https://oss.maxcdn.com/respond/1.4.2/respond.min.js"></script>
    <![endif]-->

</head>

<body class="hold-transition {{config('admin.skin')}} {{join(' ', config('admin.layout'))}}">

@if($alert = config('admin.top_alert'))
    <div style="text-align: center;padding: 5px;font-size: 12px;background-color: #ffffd5;color: #ff0000;">
        {!! $alert !!}
    </div>
@endif

<div class="wrapper">

    @include('admin::partials.header')

    @include('admin::partials.sidebar')

    <div class="content-wrapper" id="admin-content">
        {!! Admin::style() !!}
        <div id="app">
        @yield('content')
        </div>
        {!! Admin::script() !!}
        {!! Admin::html() !!}
    </div>

    @include('admin::partials.footer')

</div>

<button id="totop" title="Go to top" style="display: none;"><i class="fa fa-chevron-up"></i></button>

<script>
    function LA() {}
    LA.token = "{{ csrf_token() }}";
    LA.user = @json($_user_);
</script>
<meta name="admin-login-url" content="{{ admin_url(config('admin.auth.redirect_to', 'auth/login')) }}" data-expired="{{ trans('admin.authentication_expired') }}" data-expired-page="{{ trans('admin.request_failed') }}">

<!-- REQUIRED JS SCRIPTS -->
{!! Admin::js() !!}

</body>
</html>
