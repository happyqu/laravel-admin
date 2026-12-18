{{-- Keep pending tools out of the first paint even when the CDN stylesheet is delayed. --}}
<style>
    @media (scripting: enabled) {
        html:not(.gap-load-failed) [data-panel-pending] ~
        :is(a.btn, button.btn, [data-panel-action]:has(:is(a.btn, button.btn):not(.dropdown-toggle, [data-toggle="dropdown"], [data-panel-ignore], [hidden]))):not(.dropdown-toggle, [data-toggle="dropdown"], [data-panel-ignore], [hidden]) {
            position: absolute !important;
            visibility: hidden !important;
            opacity: 0 !important;
        }
    }
</style>
<link rel="stylesheet" href="{{ admin_static_asset('vendor/laravel-admin/grid-action-panel.css') }}">
<script defer src="{{ admin_static_asset('vendor/laravel-admin/grid-action-panel.js') }}"
        onerror="document.documentElement.classList.add('gap-load-failed')"></script>
