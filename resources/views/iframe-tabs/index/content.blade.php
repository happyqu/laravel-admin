@extends('admin::index', ['header' => strip_tags($header)])
@section('content')
<div class="tab-content " id="tab-content">
</div>

<script>

    $(function () {

        //Note! You cannot use both layout-boxed and fixed at the same time. Anything else can be mixed together.
        if(!$('body').hasClass('layout-boxed'))
        {
            $('body').addClass('fixed'); //layout Fixed: use the class .fixed to get a fixed header and sidebar.
        }

        window.refresh_current = @json($trans['refresh_current'] ?? trans('admin.iframe_tabs.refresh_current'));
        window.open_in_new = @json($trans['open_in_new'] ?? trans('admin.iframe_tabs.open_in_new'));
        window.open_in_pop = @json($trans['open_in_pop'] ?? trans('admin.iframe_tabs.open_in_pop'));
        window.refresh_succeeded = @json($trans['refresh_succeeded'] ?? trans('admin.refresh_succeeded'));

        window.use_icon = @json(($use_icon ?? '1') === '1');
        window.pass_urls = @json(explode(',', (string) ($pass_urls ?? '')));
        window.home_title = @json($home_title ?? trans('admin.title'));
        window.home_uri = @json($home_uri ?? admin_base_path('dashboard'));
        window.home_icon = @json($home_icon ?? 'fa-home');
        window.iframes_index = @json($iframes_index ?? admin_url());
        window.tabs_left = @json((int) ($tabs_left ?? 42));
        window.bind_urls = @json($bind_urls ?? 'none');
        window.bind_selecter = @json($bind_selecter ?? '');

        window.Pops = [];

        window.openPop = function (url, title, area) {
            if (!area) {
                area = [$('#tab-content').width() + 'px', ($('#tab-content').height() - 5) + 'px'];
            }
            var index = layer.open({
                content: url,
                type: 2,
                title: title,
                anim: 2,
                closeBtn: 1,
                shade: false,
                maxmin: true, //开启最大化最小化按钮
                area: area,
                //offset: 'rb'
            });
            window.Pops.push(index);

            return index;
        }

        window.openTab = function (url, title, icon, page_id, close, urlType) {
            if (!url) {
                $.admin.swal({type: 'error', title: @json(trans('admin.request_failed'))});
                return;
            }
            if (icon) {
                if (!/^<i/i.test(icon)) {
                    icon = '<i class="fa ' + icon + '"></i>';
                }
            } else {
                icon = '<i class="fa fa-file-text"></i>';
            }

            addTabs({
                id: page_id || url.replace(/\W/g, '_'),
                title: title || 'New page',
                close: close != false && close != 0,
                url: url,
                urlType: urlType || 'absolute',
                icon: icon
            });
        }

        if (!window.layer) {
            window.layer = {
                load: function () {
                    var $indicator = $('<div style="z-index:999;margin:0 auto;position:fixed;top:90px;left:50%;" class="loading-message"><img alt=""></div>');
                    $indicator.find('img').attr('src', @json(admin_asset('vendor/laravel-admin/iframe-tabs/images/loading-spinner-grey.gif')));
                    $('.tab-content').append($indicator);
                    return 1;
                },
                close: function (index) {
                    $('.tab-content .loading-message').remove();
                },
                open: function () {
                    $.admin.swal({type: 'error', title: @json(trans('admin.request_failed'))});
                }
            };
        }

        function menuPageId(url) {
            var path = url.replace(/^(https?:\/\/[^\/]+?)(\/.+)$/,'$2');
            return path == window.home_uri ? '_admin_dashboard' : path.replace(/\W/g, '_');
        }

        $('body').on('click', '#tab-menu a.menu_tab', function () {
            syncTabMenu(getPageId(this));
        });

        function syncTabMenu(pageId) {
            var $ele = null;
            $(".sidebar-menu li a").each(function () {
                var $meun = $(this);
                if ($meun.attr('data-pageid') == pageId) {
                    $ele = $meun;
                    return false; //退出循环
                }
            });
            if ($ele) {
                $ele.parents('.treeview').not('.active').find('> a').trigger('click');
                setTimeout(function () {
                    var $parent = $ele.parent().addClass('active');
                    $parent.siblings('.treeview.active').removeClass('active');
                    $parent.siblings().removeClass('active').find('li').removeClass('active')
                }, 500);
            }
        }

        window.clickTab = function (href) {
            $(".sidebar-menu li a").each(function(){
                if( $(this).attr('href').indexOf(href)!=-1 ){
                    $(this).parents('.treeview-menu').each(function(index){            
                        if(index==1&&!$(this).parent().hasClass('active')){
                            $(this).prev().click()
                        }else if(index==0&&!$(this).parent().hasClass('active')){
                            if( $(this).parents('.treeview-menu').length<=1 ){
                                $(this).prev().click()
                            }else{
                                setTimeout(()=>{
                                    $(this).prev().click()
                                }, 100)
                            }
                        }
                    })
                    $(this).click()
                    setTimeout(()=>{
                        $(this).click()
                    },600)
                }
            })
        }

        $('body').on('click', '.sidebar-menu li a,.navbar-nav>li a,.sidebar .user-panel a,.sidebar-form .dropdown-menu li a', function () {
            console.log('执行了点击事件');
            if ($(this).hasClass('container-refresh')) {
                var pageId = getActivePageId();

                var iframe = findIframeById(pageId);

                iframe[0].contentWindow.$.admin.reload();

                $.admin.toastr.success(refresh_succeeded, '', { positionClass: "toast-top-center" });

                return false;
            }

            var url = $(this).attr('href');
            if (!url || url == '#' || /^javascript|\(|\)/i.test(url)) {
                return;
            }

            if ($(this).attr('target') == '_blank') {
                return;
            }

            if ($(this).hasClass('iframes-pass-url')) {
                return;
            }

            if (window.pass_urls) {
                for (var i in window.pass_urls) {
                    if (url.indexOf(window.pass_urls[i]) > -1) {
                        return true;
                    }
                }
            }
            var icon = '<i class="fa fa-file-text"></i>';
            if ($(this).find('i.fa').size()) {
                icon = $(this).find('i.fa').prop("outerHTML");
            }
            var span = $(this).find('span');

            var id = menuPageId(url);
            addTabs({
                id: id,
                title: span.size() ? span.text() : $(this).text().length ? $(this).text() : '*',
                close: true,
                url: url,
                urlType: 'absolute',
                icon: icon
            });

            $(this).attr('data-pageid', id);

            var toggle = false;
            if ($(this).parents('.dropdown').size() && (toggle = $(this).parents('.dropdown').find('.dropdown-toggle'))) {
                toggle.trigger('click');
            }

            if ($(this).parents('.sidebar-form') && (toggle = $(this).parents('.sidebar-form').find('.input-group-btn button'))) {
                toggle.trigger('click');
            }

            return false;
        });

        // var windowTop=window;
        // while(true){
        //     try{
        //         if(windowTop==windowTop.parent){
        //             break;
        //         }
        //         windowTop=windowTop.parent;
        //     }catch(err){
        //         break;
        //     }
        // }
        // if (window == top) {
        if ($("#tab-content").length>0) {
            window.windowTop=window;
            addTabs({
                id: '_admin_dashboard',
                title: window.home_title,
                close: false,
                url: window.home_uri,
                urlType: 'absolute',
                icon: '<i class="fa ' + window.home_icon + '"></i>'
            });
            rememberIframeTabs(@json('laravel-admin.tabs.'.admin_base_path().'.'.(Admin::user()->id ?? 'guest')));
        } else {
            location.href = window.home_uri;
            $('body').html('....');
        }

        function rememberIframeTabs(key) {
            // Snapshot once on exit, including tabs closed or renamed by child frames.
            window.addEventListener('pagehide', function () {
                var tabs = [];
                $('.page-tabs-content a.menu_tab').each(function () {
                    var id = getPageId(this);
                    if (id === '_admin_dashboard') return;

                    var iframe = findIframeById(id);
                    var url = iframe.data('adminTabUrl');
                    if (!url) return;
                    try {
                        var current = iframe[0].contentWindow.location;
                        if (current.origin === location.origin && /^https?:$/.test(current.protocol)) {
                            url = current.href;
                        }
                    } catch (e) {
                        // A cross-origin redirect can prevent access to the current URL.
                    }
                    tabs.push({
                        id: id,
                        url: url,
                        title: $(this).find('.page_tab_title').text(),
                        icon: $(this).find('.page_tab_title i').attr('class') || '',
                        close: canRemoveTab(id)
                    });
                });
                try {
                    sessionStorage.setItem(key, JSON.stringify({tabs: tabs, active: getActivePageId()}));
                } catch (e) {
                    // Storage may be disabled or full.
                }
            });

            var state;
            try {
                var navigation = performance.getEntriesByType('navigation')[0];
                var saved = sessionStorage.getItem(key);
                sessionStorage.removeItem(key);
                if (!navigation || navigation.type !== 'reload' || !saved) return;
                state = JSON.parse(saved);
            } catch (e) {
                return;
            }
            if (!state || !Array.isArray(state.tabs)) return;

            state.tabs.forEach(function (tab) {
                if (!tab || typeof tab.id !== 'string' || !tab.id || findTabPanel(tab.id) ||
                    typeof tab.url !== 'string' || !tab.url || typeof tab.title !== 'string') return;
                var url;
                try {
                    url = new URL(tab.url, document.baseURI);
                } catch (e) {
                    return;
                }
                if (url.origin !== location.origin || !/^https?:$/.test(url.protocol)) return;
                window.openTab(url.href, tab.title, typeof tab.icon === 'string' ? tab.icon : '', tab.id, tab.close !== false);
            });
            $('.sidebar-menu li a[href]').each(function () {
                var href = $(this).attr('href');
                if (href && href !== '#' && !/^javascript|\(|\)/i.test(href)) {
                    $(this).attr('data-pageid', menuPageId(href));
                }
            });
            var active = typeof state.active === 'string' && findTabPanel(state.active)
                ? state.active : '_admin_dashboard';
            activeTabByPageId(active);
            syncTabMenu(active);
        }

        $('body').on('click', '.main-header a.logo', function () {
            return false;
        });

        $('.navbar-custom-menu').css('background-color', $('.main-header .navbar').css('background-color'));

        $('.navbar-custom-menu').show(); // delete it in future

        if (!$(".navbar-custom-menu>ul>*:first").hasClass('tab-options')) {
            $(".navbar-custom-menu>ul>*:first").before($('.navbar-custom-menu>ul>li.tab-options'));
        }

        $('.content-tabs').css({
            'left': window.tabs_left + 'px',
            'width': '100%'
        });

        setTimeout(function () {
            $('.container-refresh').off('click');
        }, 1000);

        window.handleIframeContent = function ()
        {
            $(".tab_iframe").css({
                height: "100%",
                width: "100%"
            });
        }

        $('.content-wrapper,#app,#tab-content').css('height','100%');

    });
</script>

@endsection
