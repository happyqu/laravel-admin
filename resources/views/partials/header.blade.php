@php
    $sidebarStorageKey = 'laravel-admin.sidebar.collapsed.'.admin_base_path().'.'.(Admin::user()->id ?? 'guest');
@endphp
<script>
    (function (window, $, storageKey) {
        var $body = $(window.document.body);
        var $window = $(window);
        var wasDesktop = false;
        var collapsed = $body.hasClass('sidebar-collapse');

        try {
            var saved = window.localStorage.getItem(storageKey);
            if (saved === 'collapsed' || saved === 'expanded') {
                collapsed = saved === 'collapsed';
            }
        } catch (error) {
            // Browser storage may be unavailable.
        }

        function isDesktop() {
            var options = $.AdminLTE ? $.AdminLTE.options : window.AdminLTEOptions;
            var smallScreen = options && options.screenSizes && options.screenSizes.sm;
            return $window.width() > (smallScreen || 768) - 1;
        }

        function restoreSidebar() {
            var desktop = isDesktop();
            if (desktop && !wasDesktop) {
                $body.toggleClass('sidebar-collapse', collapsed);
            }
            wasDesktop = desktop;
        }

        restoreSidebar();
        $window.on('resize.adminSidebar', restoreSidebar);

        $body.on('collapsed.pushMenu.adminSidebar expanded.pushMenu.adminSidebar', function (event) {
            if (!isDesktop()) {
                return;
            }

            collapsed = event.type === 'collapsed';
            try {
                window.localStorage.setItem(storageKey, event.type);
            } catch (error) {
                // The sidebar still works when browser storage is unavailable.
            }
        });
    })(window, window.jQuery, @json($sidebarStorageKey));
</script>

<!-- Main Header -->
<header class="main-header">

    <!-- Logo -->
    <a href="{{ admin_url('/') }}" class="logo">
        <!-- mini logo for sidebar mini 50x50 pixels -->
        <span class="logo-mini">{!! config('admin.logo-mini', config('admin.name')) !!}</span>
        <!-- logo for regular state and mobile devices -->
        <span class="logo-lg">{!! config('admin.logo', config('admin.name')) !!}</span>
    </a>

    <!-- Header Navbar -->
    <nav class="navbar navbar-static-top" role="navigation">
        <!-- Sidebar toggle button-->
        <a href="#" class="sidebar-toggle" data-toggle="offcanvas" role="button">
            <span class="sr-only">Toggle navigation</span>
        </a>
        <ul class="nav navbar-nav hidden-sm visible-lg-block">
        {!! Admin::getNavbar()->render('left') !!}
        </ul>

        <!-- Navbar Right Menu -->
        <div class="navbar-custom-menu">
            <ul class="nav navbar-nav">

                {!! Admin::getNavbar()->render() !!}

                <!-- User Account Menu -->
                <li class="dropdown user user-menu">
                    <!-- Menu Toggle Button -->
                    <a href="#" class="dropdown-toggle" data-toggle="dropdown">
                        <!-- The user image in the navbar-->
                        <img src="{{ Admin::user()->avatar }}" class="user-image" alt="User Image">
                        <!-- hidden-xs hides the username on small devices so only the image appears. -->
                        <span class="hidden-xs">{{ Admin::user()->name }}</span>
                    </a>
                    <ul class="dropdown-menu">
                        <!-- The user image in the menu -->
                        <li class="user-header">
                            <img src="{{ Admin::user()->avatar }}" class="img-circle" alt="User Image">

                            <p>
                                {{ Admin::user()->name }}
                                <small>Member since admin {{ Admin::user()->created_at }}</small>
                            </p>
                        </li>
                        <li class="user-footer">
                            <div class="pull-left">
                                <a href="{{ admin_url('auth/setting') }}" class="btn btn-default btn-flat">{{ trans('admin.setting') }}</a>
                            </div>
                            <div class="pull-right">
                                <a href="{{ admin_url('auth/logout') }}" class="btn btn-default btn-flat">{{ trans('admin.logout') }}</a>
                            </div>
                        </li>
                    </ul>
                </li>
                <!-- Control Sidebar Toggle Button -->
                {{--<li>--}}
                    {{--<a href="#" data-toggle="control-sidebar"><i class="fa fa-gears"></i></a>--}}
                {{--</li>--}}
            </ul>
        </div>
    </nav>
</header>
