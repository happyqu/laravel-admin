/*
Thanks to https://github.com/bswsfhcw/AdminLTE-With-Iframe
*/

//保存页面id的field
var pageIdField = "data-pageId";
var load_index;

function getPageId(element) {
    if (element instanceof jQuery) {
        return element.attr(pageIdField);
    } else {
        return $(element).attr(pageIdField);
    }
}

function findTabTitle(pageId) {
    var $ele = null;
    $(".page-tabs-content").find("a.menu_tab").each(function () {
        var $a = $(this);
        if ($a.attr(pageIdField) == pageId) {
            $ele = $a;
            return false; //退出循环
        }
    });
    return $ele;
}

function findTabPanel(pageId) {
    var $ele = null;
    $("#tab-content").find("div.tab-pane").each(function () {
        var $div = $(this);
        if ($div.attr(pageIdField) == pageId) {
            $ele = $div;
            return false; //退出循环
        }
    });
    return $ele;
}

function findIframeById(pageId) {
    return findTabPanel(pageId).children("iframe");
}

function getActivePageId() {
    var $a = $('.page-tabs-content').find('.active');
    return getPageId($a);
}

function canRemoveTab(pageId) {
    return findTabTitle(pageId).find('.page_tab_close').size() > 0;
}

function tabUrlWithSavedColumns(url) {
    return url && window.adminGridColumns ? window.adminGridColumns.withSavedColumns(url) : url;
}

function menuPageId(href) {
    var url = new URL(href, document.baseURI);
    if (window.home_uri && url.href === new URL(window.home_uri, document.baseURI).href) {
        return '_admin_dashboard';
    }
    var path = url.origin === location.origin ? url.pathname + url.search + url.hash : url.href;
    // Reserve underscores for path separators, escaping all other punctuation.
    return path.replace(/[^a-zA-Z0-9]/g, function (ch) {
        return ch === '/' ? '_' : '$' + ch.charCodeAt(0).toString(16) + '$';
    });
}

function syncTabMenu(pageId) {
    var original = findIframeById(pageId).data('adminTabUrl');
    var menuId = original ? menuPageId(original) : pageId;
    var $menu = $('.sidebar-menu');
    var $link = $menu.find('li a[href]').filter(function () {
        var href = $(this).attr('href');
        if (!href || href === '#' || /^javascript:/i.test(href)) return false;
        try {
            return menuPageId(href) === menuId;
        } catch (error) {
            return false;
        }
    }).first();
    var $branches = $link.parents('ul.treeview-menu');
    $menu.find('li.active').removeClass('active');
    $menu.find('ul.treeview-menu.menu-open').not($branches).stop(true, true).removeClass('menu-open').hide();
    $branches.stop(true, true).addClass('menu-open').show();
    $link.parent().add($link.parents('li.treeview')).addClass('active');
}

function isPassUrl(href) {
    return (window.pass_urls || []).some(function (part) {
        return part && href.indexOf(part) !== -1;
    });
}

function restorableTabUrl(href) {
    if (typeof href !== 'string' || !href.trim()) return null;
    try {
        var url = new URL(href, document.baseURI);
        if (url.origin === location.origin && /^https?:$/.test(url.protocol) && !isPassUrl(url.href)) {
            return url.href;
        }
    } catch (error) {
        // Ignore invalid entries without dropping the remaining tabs.
    }
    return null;
}

function rememberIframeTabs(key) {
    var version = 2;
    window.addEventListener('pagehide', function () {
        var tabs = [];
        $('.page-tabs-content a.menu_tab').each(function () {
            var id = getPageId(this);
            if (id === '_admin_dashboard') return;
            var originalUrl = restorableTabUrl(findIframeById(id).data('adminTabUrl'));
            var currentUrl = restorableTabUrl(getTabUrlById(id));
            if (!originalUrl || !currentUrl) return;
            var $title = $(this).find('.page_tab_title');
            tabs.push({
                id: id, originalUrl: originalUrl, currentUrl: currentUrl,
                title: $title.text(), icon: $title.find('i').attr('class') || '',
                close: canRemoveTab(id)
            });
        });
        try {
            sessionStorage.setItem(key, JSON.stringify({version: version, tabs: tabs, active: getActivePageId()}));
        } catch (error) {
            // Storage may be disabled or full.
        }
    });

    var state;
    try {
        var navigation = performance.getEntriesByType('navigation')[0];
        var saved = sessionStorage.getItem(key);
        if (saved && navigation && navigation.type === 'reload') state = JSON.parse(saved);
    } catch (error) {
        // Start with the dashboard if storage is unavailable or corrupt.
    }
    var active = '_admin_dashboard';
    if (state && state.version === version && Array.isArray(state.tabs)) {
        state.tabs.forEach(function (tab) {
            if (!tab || typeof tab.id !== 'string' || !tab.id || findTabPanel(tab.id) ||
                typeof tab.title !== 'string') return;
            var current = restorableTabUrl(tab.currentUrl);
            var original = restorableTabUrl(tab.originalUrl);
            if (!original || !current) return;
            addTabs({
                id: tab.id, url: current, originalUrl: original, urlType: 'absolute',
                title: tab.title, close: tab.close !== false, activate: false,
                icon: '<i class="' + (typeof tab.icon === 'string' ? tab.icon : '') + '"></i>'
            });
        });
        if (typeof state.active === 'string' && findTabPanel(state.active)) active = state.active;
    }
    activeTabByPageId(active);
    try {
        sessionStorage.removeItem(key);
    } catch (error) {
        // Storage may be disabled.
    }
}

var addTabs = function (options) {
    var defaultTabOptions = {
        urlType: "relative",
        title: "New page",
        icon: ''
    };

    options = $.extend(true, defaultTabOptions, options);

    if (options.urlType === "relative") {
        // var url = window.location.protocol + '//' + window.location.host + "/";
        var basePath = window.location.pathname + "/../";
        options.url = basePath + options.url;
    }

    var pageId = options.id != null ? options.id : (options.url ? menuPageId(options.url) : Math.random() * 200);
    if (!window.use_icon) {
        options.icon = '<i class="fa fa-fa-ban" style="visibility:hiden;"></i>';
    }

    //判断这个id的tab是否已经存在,不存在就新建一个
    if (findTabPanel(pageId) === null) {

        //创建新TAB的title
        // title = '<a  id="tab_' + pageId + '"  data-id="' + pageId + '"  class="menu_tab" >';

        var $title = $('<a href="javascript:void(0);"></a>').attr(pageIdField, pageId).addClass("menu_tab");

        var $text = $("<span class='page_tab_title'></span>").appendTo($title);
        var iconHtml = String(options.icon || '');
        var iconClass = iconHtml.match(/^<i[^>]*class=["']([^"']*)["']/i);

        if (iconClass && iconClass[1]) {
            $text.append($('<i>').addClass(iconClass[1]));
        }

        $text.append(document.createTextNode(String(options.title || '')));

        //是否允许关闭
        if (options.close) {
            var $i = $("<i class='fa fa-times-circle page_tab_close' style='cursor: pointer' onclick='closeTab(this);'></i>").attr(pageIdField, pageId).appendTo($title);
            // title += ' <i class="fa fa-times-circle page_tab_close" style="cursor: pointer;" data-id="' + pageId + '" onclick="closeTab(this)"></i>';
        }

        //加入TABS
        $(".page-tabs-content").append($title);


        var $tabPanel = $('<div role="tabpanel" class="tab-pane"></div>').attr(pageIdField, pageId);

        if (options.content) {
            //是否指定TAB内容
            $tabPanel.append(options.content);
        } else {
            //没有内容，使用IFRAME打开链接
            if (!load_index) {
                load_index = layer.load(0, {
                    shade: false,
                    time: 6000
                }); //0代表加载的风格，支持0-2
            }
            var $iframe = $("<iframe></iframe>").data('adminTabUrl', options.originalUrl || options.url)
                .attr("src", tabUrlWithSavedColumns(options.url)).css({
                "width": "100%",
                "height": "100%"
            }).attr("frameborder", "no").attr("id", "iframe_" + pageId).addClass("tab_iframe").attr(pageIdField, pageId);
            //frameborder="no" border="0" marginwidth="0" marginheight="0" scrolling="yes"  allowtransparency="yes"

            //iframe 加载完成事件

            $iframe.load(function () {
                layer.close(load_index);
                load_index = 0;
            });

            $tabPanel.append($iframe);

        }

        // $tab = $(content);
        $("#tab-content").append($tabPanel);
    }

    if (options.activate !== false) activeTabByPageId(pageId);
};

//关闭tab
var closeTab = function (item) {
    //item可以是a标签,也可以是i标签
    //它们都有data-id属性,获取完成之后就没事了
    var pageId = getPageId(item);
    closeTabByPageId(pageId);
};

function getViewPort() {
    var e = window,
        a = 'inner';
    if (!('innerWidth' in window)) {
        a = 'client';
        e = document.documentElement || document.body;
    }

    return {
        width: e[a + 'Width'],
        height: e[a + 'Height']
    };
}

function closeTabByPageId(pageId) {
    var $title = findTabTitle(pageId);
    if (!$title || !canRemoveTab(pageId)) return;
    var $next = $title.next().length ? $title.next() : $title.prev();
    var active = $title.hasClass('active');
    closeTabOnly(pageId);
    if (active && $next.length) activeTabByPageId(getPageId($next));
}

function closeTabOnly(pageId) {
    var $title = findTabTitle(pageId); //有tab的标题
    var $tabPanel = findTabPanel(pageId); //装有iframe
    $title.remove();
    $tabPanel.remove();
}

var closeCurrentTab = function () {
    var pageId = getActivePageId();
    if (canRemoveTab(pageId)) {
        closeTabByPageId(pageId);
    }
};

function refreshTabById(pageId, force) {
    var $iframe = findIframeById(pageId);
    if (!force) {
        try {
            $iframe[0].contentWindow.location.reload();
        } catch (error) {
            // Cross-origin frames cannot be reloaded directly.
            force = true;
        }
    }

    if (force) {
        var url = $iframe.data('adminTabUrl') || $iframe.attr('src');
        $iframe.attr('src', tabUrlWithSavedColumns(url));
    }

    if (!load_index) {
        load_index = layer.load(0, {
            shade: false,
            time: 6000
        }); //0代表加载的风格，支持0-2
    }
}

var refreshTab = function () {
    //刷新当前tab
    var pageId = getActivePageId();
    refreshTabById(pageId);
};

function getTabUrlById(pageId) {
    var $iframe = findIframeById(pageId);
    try {
        var current = $iframe[0].contentWindow.location;
        if (current.origin === location.origin && /^https?:$/.test(current.protocol)) return current.href;
    } catch (error) {
        // A cross-origin redirect can prevent access to the current URL.
    }
    return $iframe.data('adminTabUrl') || $iframe.attr('src');
}

function getTabUrl(element) {
    return getTabUrlById(getPageId(element));
}

/**
 * 编辑tab的标题
 * @param pageId
 * @param title
 */
function editTabTitle(pageId, title) {
    var $title = findTabTitle(pageId); //有tab的标题
    var $span = $title.children("span.page_tab_title");
    $span.contents().filter(function () { return this.nodeType === 3; }).remove();
    $span.append(document.createTextNode(String(title)));
}

//计算多个jq对象的宽度和
var calSumWidth = function (element) {
    var width = 0;
    $(element).each(function () {
        width += $(this).outerWidth(true);
    });
    return width;
};
//滚动到指定选项卡
var scrollToTab = function (element) {
    //element是tab(a标签),装有标题那个
    //div.content-tabs > div.page-tabs-content
    var marginLeftVal = calSumWidth($(element).prevAll()), //前面所有tab的总宽度
        marginRightVal = calSumWidth($(element).nextAll()); //后面所有tab的总宽度
    //一些按钮(向左,向右滑动)的总宽度
    // tab(a标签)显示区域的总宽度
    var visibleWidth = $('.navbar.navbar-static-top').outerWidth() - window.tabs_left - $('.navbar-custom-menu').outerWidth();
    //将要滚动的长度
    var scrollVal = 0;
    if ($(".page-tabs-content").outerWidth() < visibleWidth) {
        //所有的tab都可以显示的情况
        scrollVal = 0;
    } else if (marginRightVal <= (visibleWidth - $(element).outerWidth(true) - $(element).next().outerWidth(true))) {
        //向右滚动
        //marginRightVal(后面所有tab的总宽度)小于可视区域-(当前tab和下一个tab的宽度)
        if ((visibleWidth - $(element).next().outerWidth(true)) > marginRightVal) {
            scrollVal = marginLeftVal;
            var tabElement = element;
            while ((scrollVal - $(tabElement).outerWidth()) > ($(".page-tabs-content").outerWidth() - visibleWidth)) {
                scrollVal -= $(tabElement).prev().outerWidth();
                tabElement = $(tabElement).prev();
            }
        }
    } else if (marginLeftVal > (visibleWidth - $(element).outerWidth(true) - $(element).prev().outerWidth(true))) {
        //向左滚动
        scrollVal = marginLeftVal - $(element).prev().outerWidth(true);
    }
    //执行动画
    $('.page-tabs-content').stop(true).animate({
        marginLeft: 0 - scrollVal + 'px'
    }, "fast");
};
//滚动条滚动到左边
var scrollTabLeft = function () {
    var marginLeftVal = Math.abs(parseInt($('.page-tabs-content').css('margin-left')));
    var visibleWidth = $('.navbar.navbar-static-top').outerWidth() - window.tabs_left - $('.navbar-custom-menu').outerWidth();
    var scrollVal = 0;
    if ($(".page-tabs-content").width() < visibleWidth) {
        return false;
    } else {
        var tabElement = $(".menu_tab:first");
        var offsetVal = 0;
        while ((offsetVal + $(tabElement).outerWidth(true)) <= marginLeftVal) {
            offsetVal += $(tabElement).outerWidth(true);
            tabElement = $(tabElement).next();
        }
        offsetVal = 0;
        if (calSumWidth($(tabElement).prevAll()) > visibleWidth) {
            while ((offsetVal + $(tabElement).outerWidth(true)) < (visibleWidth) && tabElement.length > 0) {
                offsetVal += $(tabElement).outerWidth(true);
                tabElement = $(tabElement).prev();
            }
            scrollVal = calSumWidth($(tabElement).prevAll());
        }
    }
    $('.page-tabs-content').stop(true).animate({
        marginLeft: 0 - scrollVal + 'px'
    }, "fast");
};
//滚动条滚动到右边
var scrollTabRight = function () {
    var marginLeftVal = Math.abs(parseInt($('.page-tabs-content').css('margin-left')));
    var visibleWidth = $('.navbar.navbar-static-top').outerWidth() - window.tabs_left - $('.navbar-custom-menu').outerWidth();
    var scrollVal = 0;
    if ($(".page-tabs-content").width() < visibleWidth) {
        return false;
    } else {
        var tabElement = $(".menu_tab:first");
        var offsetVal = 0;
        while ((offsetVal + $(tabElement).outerWidth(true)) <= marginLeftVal) {
            offsetVal += $(tabElement).outerWidth(true);
            tabElement = $(tabElement).next();
        }
        offsetVal = 0;
        while ((offsetVal + $(tabElement).outerWidth(true)) < (visibleWidth) && tabElement.length > 0) {
            offsetVal += $(tabElement).outerWidth(true);
            tabElement = $(tabElement).next();
        }
        scrollVal = calSumWidth($(tabElement).prevAll());
        if (scrollVal > 0) {
            $('.page-tabs-content').stop(true).animate({
                marginLeft: 0 - scrollVal + 'px'
            }, "fast");
        }
    }
};

//关闭其他选项卡
var closeOtherTabs = function (isAll) {
    var $tabs = $('.page-tabs-content a.menu_tab');
    $tabs.each(function () {
        if ((isAll || !$(this).hasClass('active')) && $(this).find('.page_tab_close').length) {
            closeTabOnly(getPageId(this));
        }
    });
    if (isAll) activeTabByPageId(getPageId($tabs.first()));
    else scrollTabCurrent();
};

function scrollTabCurrent() {
    var $title = findTabTitle(getActivePageId());
    if ($title) scrollToTab($title[0]);
}

function activeTabByPageId(pageId) {
    var $title = findTabTitle(pageId);
    var $panel = findTabPanel(pageId);
    if (!$title || !$panel) return;
    $('.page-tabs-content .menu_tab.active, #tab-content > .tab-pane.active').removeClass('active');
    $title.addClass('active');
    $panel.addClass('active');
    syncTabMenu(pageId);
    scrollToTab($title[0]);

    var titleText = $('head title').text();

    if (/\|/.test(titleText)) {
        titleText = titleText.split('|')[0] + '| ' + $title.text();
    }
    else {
        titleText += ' | ' + $title.text();
    }
    $('head title').text(titleText);
}

/*
 * Context.js
 * Copyright Jacob Kelley
 * MIT License
 *
 * Modified by Joshua Christman
 */

context = (function () {

    var options = {
        fadeSpeed: 100,
        filter: function ($obj) {
            // Modify $obj, Do not return
        },
        above: 'auto',
        left: 'auto',
        preventDoubleContext: true,
        compress: false
    };

    function initialize(opts) {

        options = $.extend({}, options, opts);

        $(document).on('click', function () {
            $('.dropdown-context').fadeOut(options.fadeSpeed, function () {
                $('.dropdown-context').css({
                    display: ''
                }).find('.drop-left').removeClass('drop-left');
            });
        });
        if (options.preventDoubleContext) {
            $(document).on('contextmenu', '.dropdown-context', function (e) {
                e.preventDefault();
            });
        }
        $(document).on('mouseenter', '.dropdown-submenu', function () {
            var $sub = $(this).find('.dropdown-context-sub:first'),
                subWidth = $sub.width(),
                subLeft = $sub.offset().left,
                collision = (subWidth + subLeft) > window.innerWidth;
            if (collision) {
                $sub.addClass('drop-left');
            }
        });

    }

    function updateOptions(opts) {
        options = $.extend({}, options, opts);
    }

    function buildMenu(data, id, subMenu) {
        var subClass = (subMenu) ? ' dropdown-context-sub' : '',
            compressed = options.compress ? ' compressed-context' : '',
            $menu = $('<ul class="dropdown-menu dropdown-context' + subClass + compressed + '" id="dropdown-' + id + '"></ul>');

        return buildMenuItems($menu, data, id, subMenu);
    }

    function buildMenuItems($menu, data, id, subMenu, addDynamicTag) {
        var linkTarget = '';
        for (var i = 0; i < data.length; i++) {
            if (typeof data[i].divider !== 'undefined') {
                var divider = '<li class="divider';
                divider += (addDynamicTag) ? ' dynamic-menu-item' : '';
                divider += '"></li>';
                $menu.append(divider);
            } else if (typeof data[i].header !== 'undefined') {
                var header = '<li class="nav-header';
                header += (addDynamicTag) ? ' dynamic-menu-item' : '';
                header += '">' + data[i].header + '</li>';
                $menu.append(header);
            } else if (typeof data[i].menu_item_src !== 'undefined') {
                var funcName;
                if (typeof data[i].menu_item_src === 'function') {
                    if (data[i].menu_item_src.name === "") { // The function is declared like "foo = function() {}"
                        for (var globalVar in window) {
                            if (data[i].menu_item_src == window[globalVar]) {
                                funcName = globalVar;
                                break;
                            }
                        }
                    } else {
                        funcName = data[i].menu_item_src.name;
                    }
                } else {
                    funcName = data[i].menu_item_src;
                }
                $menu.append('<li class="dynamic-menu-src" data-src="' + funcName + '"></li>');
            } else {
                if (typeof data[i].href == 'undefined') {
                    data[i].href = '#';
                }
                if (typeof data[i].target !== 'undefined') {
                    linkTarget = ' target="' + data[i].target + '"';
                }
                if (typeof data[i].subMenu !== 'undefined') {
                    var sub_menu = '<li class="dropdown-submenu';
                    sub_menu += (addDynamicTag) ? ' dynamic-menu-item' : '';
                    sub_menu += '"><a tabindex="-1" href="' + data[i].href + '">' + data[i].text + '</a></li>'
                    $sub = (sub_menu);
                } else {
                    var element = '<li';
                    element += (addDynamicTag) ? ' class="dynamic-menu-item"' : '';
                    element += '><a tabindex="-1" href="' + data[i].href + '"' + linkTarget + '>';
                    if (typeof data[i].icon !== 'undefined')
                        element += '<span class="glyphicon ' + data[i].icon + '"></span> ';
                    element += data[i].text + '</a></li>';
                    $sub = $(element);
                }
                if (typeof data[i].action !== 'undefined') {
                    $action = data[i].action;
                    $sub
                        .find('a')
                        .addClass('context-event')
                        .on('click', createCallback($action));
                }
                $menu.append($sub);
                if (typeof data[i].subMenu != 'undefined') {
                    var subMenuData = buildMenu(data[i].subMenu, id, true);
                    $menu.find('li:last').append(subMenuData);
                }
            }
            if (typeof options.filter == 'function') {
                options.filter($menu.find('li:last'));
            }
        }
        return $menu;
    }

    function addContext(selector, data) {
        if (typeof data.id !== 'undefined' && typeof data.data !== 'undefined') {
            var id = data.id;
            $menu = $('body').find('#dropdown-' + id)[0];
            if (typeof $menu === 'undefined') {
                $menu = buildMenu(data.data, id);
                $('body').append($menu);
            }
        } else {
            var d = new Date(),
                id = d.getTime(),
                $menu = buildMenu(data, id);
            $('body').append($menu);
        }

        //右键事件
        $(selector).on('contextmenu', function (e) {
            e.preventDefault();
            e.stopPropagation();

            rightClickEvent = e;
            currentContextSelector = $(this);

            $('.dropdown-context:not(.dropdown-context-sub)').hide();

            $dd = $('#dropdown-' + id);

            $dd.find('.dynamic-menu-item').remove(); // Destroy any old dynamic menu items
            $dd.find('.dynamic-menu-src').each(function (idx, element) {
                var menuItems = window[$(element).data('src')]($(selector));
                $parentMenu = $(element).closest('.dropdown-menu.dropdown-context');
                $parentMenu = buildMenuItems($parentMenu, menuItems, id, undefined, true);
            });

            if (typeof options.above == 'boolean' && options.above) {
                $dd.addClass('dropdown-context-up').css({
                    top: e.pageY - 20 - $('#dropdown-' + id).height(),
                    left: e.pageX - 13
                }).fadeIn(options.fadeSpeed);
            } else if (typeof options.above == 'string' && options.above == 'auto') {
                $dd.removeClass('dropdown-context-up');
                var autoH = $dd.height() + 12;
                if ((e.pageY + autoH) > $('html').height()) {
                    $dd.addClass('dropdown-context-up').css({
                        top: e.pageY - 20 - autoH,
                        left: e.pageX - 13
                    }).fadeIn(options.fadeSpeed);
                } else {
                    $dd.css({
                        top: e.pageY + 10,
                        left: e.pageX - 13
                    }).fadeIn(options.fadeSpeed);
                }
            }

            if (typeof options.left == 'boolean' && options.left) {
                $dd.addClass('dropdown-context-left').css({
                    left: e.pageX - $dd.width()
                }).fadeIn(options.fadeSpeed);
            } else if (typeof options.left == 'string' && options.left == 'auto') {
                $dd.removeClass('dropdown-context-left');
                var autoL = $dd.width() - 12;
                if ((e.pageX + autoL) > $('html').width()) {
                    $dd.addClass('dropdown-context-left').css({
                        left: e.pageX - $dd.width() + 13
                    });
                }
            }
        });
    }

    function destroyContext(selector) {
        $(document).off('contextmenu', selector).off('click', '.context-event');
    }

    return {
        init: initialize,
        settings: updateOptions,
        attach: addContext,
        destroy: destroyContext
    };
})();


var createCallback = function (func) {
    return function (event) {
        func(event, currentContextSelector, rightClickEvent)
    };
};


$(function () {
    var $tabs = $(".menuTabs");
    //点击选项卡的时候就激活tab
    $tabs.on("click", ".menu_tab", function () {
        var pageId = getPageId(this);
        activeTabByPageId(pageId);
    });

    //双击选项卡刷新页面
    $tabs.on("dblclick", ".menu_tab", function () {
        refreshTabById(getPageId(this));
    });

    //选项卡右键菜单
    function findTabElement(target) {
        var $ele = $(target);
        if (!$ele.is("a")) {
            $ele = $ele.parents("a.menu_tab");
        }
        return $ele;
    }

    context.init({
        preventDoubleContext: false, //不禁用原始右键菜单
        compress: true //元素更少的padding
    });
    context.attach('.page-tabs-content', [
        //            {header: 'Options'},
        {
            text: window.refresh_current,
            action: function (e, $selector, rightClickEvent) {
                //e是点击菜单的事件
                //$selector就是＄（".page-tabs-content")
                //rightClickEvent就是右键打开菜单的事件

                var pageId = getPageId(findTabElement(rightClickEvent.target));
                refreshTabById(pageId);

            }
        }, {
            text: window.open_in_pop,
            action: function (e, $selector, rightClickEvent) {
                var pageId = getPageId(findTabElement(rightClickEvent.target));
                var url = getTabUrlById(pageId);
                var title = findTabTitle(pageId);
                title = title ? title.text() : false;
                window.openPop(url, title);
            }
        },
        {
            text: window.open_in_new,
            action: function (e, $selector, rightClickEvent) {
                var pageId = getPageId(findTabElement(rightClickEvent.target));
                var url = getTabUrlById(pageId);
                window.open(url);

            }
        }
    ]);
});
