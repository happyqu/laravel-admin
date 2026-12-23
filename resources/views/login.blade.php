<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <title>{{config('admin.title')}} | {{ trans('admin.login') }}</title>
  <!-- Tell the browser to be responsive to screen width -->
  <meta content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" name="viewport">
  
  @if(!is_null($favicon = Admin::favicon()))
  <link rel="shortcut icon" href="{{$favicon}}">
  @endif

  <!-- Bootstrap 3.3.5 -->
  <link rel="stylesheet" href="{{ admin_static_asset("vendor/laravel-admin/AdminLTE/bootstrap/css/bootstrap.min.css") }}">
  <!-- Font Awesome -->
  <link rel="stylesheet" href="{{ admin_static_asset("vendor/laravel-admin/font-awesome/css/font-awesome.min.css") }}">
  <!-- Theme style -->
  <link rel="stylesheet" href="{{ admin_static_asset("vendor/laravel-admin/AdminLTE/dist/css/AdminLTE.min.css") }}">
  <!-- iCheck -->
  <link rel="stylesheet" href="{{ admin_static_asset("vendor/laravel-admin/AdminLTE/plugins/iCheck/square/blue.css") }}">

  <!-- HTML5 Shim and Respond.js IE8 support of HTML5 elements and media queries -->
  <!-- WARNING: Respond.js doesn't work if you view the page via file:// -->
  <!--[if lt IE 9]>
  <script src="//oss.maxcdn.com/html5shiv/3.7.3/html5shiv.min.js"></script>
  <script src="//oss.maxcdn.com/respond/1.4.2/respond.min.js"></script>
  <![endif]-->
</head>
<body class="hold-transition login-page" @if(config('admin.login_background_image'))style="background: url({{config('admin.login_background_image')}}) no-repeat;background-size: cover;"@endif>
<div class="login-box">
  <div class="login-logo">
    <a href="{{ admin_url('/') }}"><b>{{config('admin.name')}}</b></a>
  </div>
  <!-- /.login-logo -->
  <div class="login-box-body">
    <p class="login-box-msg">{{ trans('admin.login') }}</p>

    <form id="login-form" action="{{ admin_url('auth/login') }}" method="post">
      <div id="login-error" class="alert alert-danger" role="alert" hidden>
        <span></span>
        <a href="{{ admin_url('auth/login') }}" hidden>{{ trans('admin.refresh') }}</a>
      </div>
      @foreach(['username', 'password'] as $field)
      <div class="form-group has-feedback {{ $errors->has($field) ? 'has-error' : '' }}">
        <input type="{{ $field === 'password' ? 'password' : 'text' }}" class="form-control"
               placeholder="{{ trans('admin.'.$field) }}" aria-label="{{ trans('admin.'.$field) }}"
               name="{{ $field }}" aria-describedby="{{ $field }}-error" required
               autocomplete="{{ $field === 'password' ? 'current-password' : 'username' }}"
               @if($field === 'username') value="{{ old('username') }}" @endif>
        <span class="glyphicon glyphicon-{{ $field === 'password' ? 'lock' : 'envelope' }} form-control-feedback"></span>
        <span id="{{ $field }}-error" class="help-block" role="alert">{{ $errors->first($field) }}</span>
      </div>
      @endforeach
      <div class="row">
        <div class="col-xs-8">
          @if(config('admin.auth.remember'))
          <div class="checkbox icheck">
            <label>
              <input type="checkbox" name="remember" value="1" {{ (!old('username') || old('remember')) ? 'checked' : '' }}>
              {{ trans('admin.remember_me') }}
            </label>
          </div>
          @endif
        </div>
        <!-- /.col -->
        <div class="col-xs-4">
          <input type="hidden" name="_token" value="{{ csrf_token() }}">
          <button type="submit" class="btn btn-primary btn-block btn-flat">{{ trans('admin.login') }}</button>
        </div>
        <!-- /.col -->
      </div>
    </form>

  </div>
  <!-- /.login-box-body -->
</div>
<!-- /.login-box -->

<!-- jQuery 2.1.4 -->
<script src="{{ admin_static_asset("vendor/laravel-admin/AdminLTE/plugins/jQuery/jQuery-2.1.4.min.js")}}"></script>
<!-- Bootstrap 3.3.5 -->
<script src="{{ admin_static_asset("vendor/laravel-admin/AdminLTE/bootstrap/js/bootstrap.min.js")}}"></script>
<!-- iCheck -->
<script src="{{ admin_static_asset("vendor/laravel-admin/AdminLTE/plugins/iCheck/icheck.min.js")}}"></script>
<script>
  $(function () {
    var form = $('#login-form');
    var button = form.find(':submit');
    var alertBox = $('#login-error');
    var label = button.text();
    var failed = @json(trans('admin.login_request_failed'));

    function resetButton() {
      button.prop('disabled', false).text(label);
    }

    window.addEventListener('pageshow', function (event) {
      if (event.persisted) resetButton();
    });

    form.on('submit', function (event) {
      event.preventDefault();
      if (button.prop('disabled')) return;

      alertBox.prop('hidden', true);
      form.find('.has-error').removeClass('has-error');
      form.find('.help-block').empty();
      form.find('[aria-invalid]').removeAttr('aria-invalid');
      button.prop('disabled', true).text(@json(trans('admin.loading')));

      $.ajax({
        url: form.attr('action'),
        type: 'POST',
        data: form.serialize(),
        dataType: 'json',
        timeout: 15000
      }).done(function (data) {
        if (data && data.redirect) {
          window.location.assign(data.redirect);
          return;
        }
        showError(failed);
      }).fail(function (xhr) {
        var data = xhr.responseJSON || {};
        if (xhr.status === 422 && data.errors) {
          form.find('[name=username], [name=password]').each(function () {
            var messages = data.errors[this.name];
            if (!messages) return;
            $(this).attr('aria-invalid', 'true').closest('.form-group')
              .addClass('has-error').find('.help-block').text(messages[0]);
          });
          var invalid = form.find('[aria-invalid=true]').first();
          if (invalid.length) {
            resetButton();
            invalid.focus();
            return;
          }
        }
        if (xhr.status === 419) {
          showError(@json(trans('admin.login_expired')), true);
        } else if (xhr.status === 422 || xhr.status === 429) {
          showError(data.message || failed);
          if (xhr.status === 422) form.find('[name=password]').focus().select();
        } else {
          showError(failed);
        }
      });
    });

    function showError(message, expired) {
      resetButton();
      alertBox.find('span').text(message);
      alertBox.find('a').prop('hidden', !expired);
      alertBox.prop('hidden', false);
    }

    $('input').iCheck({
      checkboxClass: 'icheckbox_square-blue',
      radioClass: 'iradio_square-blue',
      increaseArea: '20%' // optional
    });
  });
</script>
</body>
</html>
