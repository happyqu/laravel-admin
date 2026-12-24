<div class="grid-dropdown-actions dropdown">
    <a href="#" style="padding: 0 10px;" class="dropdown-toggle" data-toggle="dropdown">
        <i class="fa fa-ellipsis-v"></i>
    </a>
    <ul class="dropdown-menu" style="min-width: 70px !important;box-shadow: 0 2px 3px 0 rgba(0,0,0,.2);border-radius:0;left: -65px;top: 5px;">

        @foreach($default as $action)
            <li>{!! $action->render() !!}</li>
        @endforeach

        @if(!empty($custom))

            @if(!empty($default))
                <li class="divider"></li>
            @endif

            @foreach($custom as $action)
                <li>{!! $action->render() !!}</li>
            @endforeach
        @endif
    </ul>
</div>

<script>
    $('.table-responsive').off('.gridDropdownActions')
        .on('shown.bs.dropdown.gridDropdownActions', '.grid-dropdown-actions', function () {
            var table = $(this).closest('.table-responsive')[0],
                menu = $(this).children('.dropdown-menu')[0],
                rect = this.getBoundingClientRect(),
                bounds = table.getBoundingClientRect(),
                scrollable = table.scrollWidth > table.clientWidth,
                above = rect.bottom - Math.max(8, scrollable ? bounds.top : 0),
                below = window.innerHeight - rect.top - 13,
                up = menu.offsetHeight > below && above > below;

            // Override row-based positioning in previously published admin styles.
            menu.style.setProperty('top', up ? 'auto' : '5px', 'important');
            menu.style.setProperty('bottom', up ? '0' : 'auto', 'important');
            menu.style.maxHeight = Math.max(0, up ? above : below) + 'px';
            menu.style.overflowY = 'auto';

            if (!scrollable) {
                table.style.overflow = 'visible';
            } else if (!up) {
                var extra = menu.getBoundingClientRect().bottom - bounds.bottom + 8;
                if (extra > 0) {
                    table.style.setProperty('padding-bottom', extra + 'px', 'important');
                }
            }
        })
        .on('hidden.bs.dropdown.gridDropdownActions', '.grid-dropdown-actions', function () {
            $(this).children('.dropdown-menu').css({top: '', bottom: '', maxHeight: '', overflowY: ''});
            $(this).closest('.table-responsive').css({paddingBottom: '', overflow: ''});
        });
</script>

@yield('child')
