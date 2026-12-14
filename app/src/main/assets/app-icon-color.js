// Color del icono de la app en el launcher (exclusivo de esta app Android).
//
// Android no permite cambiar el icono del launcher en tiempo de ejecución:
// cada color es un activity-alias con su icono pregenerado y se conmuta con
// PackageManager.setComponentEnabledSetting (LauncherIcons.java). La opción
// se inyecta aquí, en la web, usando el puente AndroidBridge
// (listIconColors/getIconColor/setIconColor); walkman-server no se modifica.
// La lista de colores la devuelve el propio Android, así que este script y
// el nativo nunca se desincronizan.
//
// Dos puntos de entrada:
//  - Menú general de Ajustes (.settings-menu): grupo de muestras junto a
//    Idioma, antes del primer botón de sección.
//  - Tema PS3-XMB: fila en la lista «Ajustes» (#items-container) que monta
//    ese mismo grupo dentro del panel de ajustes XMB
//    (#ps3-settings-panel-body), reutilizando el mecanismo del servidor
//    (restorePS3SettingsPanel/closePS3SettingsPanel/ps3EmbeddedSettings)
//    para que Atrás/Escape/devolver el grupo a su sitio y re-seleccionen la
//    fila. Si el servidor cambia su interior, la fila recorre los colores en
//    cada toque como mínimo común denominador.
(function () {
    if (window.__wmIconColorEmbedded) return;

    var GROUP_ID = 'wm-icon-color-group';
    var STYLE_ID = 'wm-icon-color-style';
    var ROW_ID = 'wm-icon-color-row';
    var HINT_ID = 'wm-icon-color-hint';
    var XMB_ROW_CLASS = 'wm-icon-color-xmb-row';
    var XMB_SETTING = 'iconColor';
    var RETRIES = 30;      // el menú de Ajustes puede tardar en existir
    var RETRY_MS = 400;

    // Estado compartido entre instancias: el script puede evaluarse más de
    // una vez (reintentos), y todas deben compartir el mismo palette y el
    // mismo color actual, no copias privadas que se desincronicen.
    if (!window.__wmIconColorState) {
        window.__wmIconColorState = { colors: [], current: '' };
    }
    var state = window.__wmIconColorState;

    function bridge() {
        var b = window.AndroidBridge;
        if (!b || typeof b.listIconColors !== 'function' ||
                typeof b.getIconColor !== 'function') return null;
        return b;
    }

    function isPS3() {
        return !!document.body && document.body.dataset.theme === 'ps3';
    }

    function colorById(id) {
        for (var i = 0; i < state.colors.length; i++) {
            if (state.colors[i].id === id) return state.colors[i];
        }
        return null;
    }

    function appendStyle() {
        if (document.getElementById(STYLE_ID)) return;
        var style = document.createElement('style');
        style.id = STYLE_ID;
        style.textContent = [
            '#' + ROW_ID + '{display:flex;flex-wrap:wrap;gap:10px;margin-top:8px;}',
            '#' + ROW_ID + ' button{width:30px;height:30px;border-radius:50%;',
            '  border:1px solid rgba(255,255,255,.28);padding:0;cursor:pointer;',
            '  position:relative;-webkit-tap-highlight-color:transparent;',
            '  box-shadow:0 1px 4px rgba(0,0,0,.4);}',
            '#' + ROW_ID + ' button.active{box-shadow:0 0 0 2px rgba(0,0,0,.6),',
            '  0 0 0 4px #fff;}',
            '#' + ROW_ID + ' button.active::after{content:"\\2713";position:absolute;',
            '  inset:0;display:flex;align-items:center;justify-content:center;',
            '  color:#fff;mix-blend-mode:difference;font-size:14px;font-weight:700;}',
            '#' + HINT_ID + '{margin:8px 0 0;font-size:11px;line-height:1.4;',
            '  color:rgba(255,255,255,.55);}'
        ].join('');
        document.head.appendChild(style);
    }

    function markActive(row, id) {
        row.querySelectorAll('button').forEach(function (btn) {
            var on = btn.dataset.id === id;
            btn.classList.toggle('active', on);
            btn.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
    }

    // Aplica un color: persiste en el nativo, marca la muestra activa,
    // actualiza la pista y el título de la fila XMB.
    function applyColor(id) {
        var b = bridge();
        if (!b) return false;
        try { b.setIconColor(id); } catch (e) { return false; }
        state.current = id;
        var c = colorById(id);
        var row = document.getElementById(ROW_ID);
        if (row) markActive(row, id);
        var hint = document.getElementById(HINT_ID);
        if (hint) {
            hint.textContent = 'Icono «' + ((c && (c.label || c.id)) || id) +
                '» aplicado. La app se reabrirá un momento para que el ' +
                'launcher muestre el nuevo icono; la música no se corta.';
        }
        updateXmbRow();
        return true;
    }

    function createGroup() {
        var g = document.createElement('div');
        g.className = 'settings-group';
        g.id = GROUP_ID;
        g.innerHTML = '<div class="settings-group-label">Color del icono de la app</div>'
            + '<div id="' + ROW_ID + '"></div>'
            + '<p class="wm-icon-color-hint" id="' + HINT_ID + '">'
            + 'Toca un color para cambiar el icono que aparece en el launcher.'
            + '</p>';
        var row = g.querySelector('#' + ROW_ID);
        state.colors.forEach(function (c) {
            var btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'wm-icon-color-swatch';
            btn.dataset.id = c.id;
            btn.style.background = c.color || '#888';
            btn.title = c.label || c.id;
            btn.setAttribute('aria-label', 'Icono ' + (c.label || c.id));
            btn.setAttribute('aria-pressed', 'false');
            btn.addEventListener('click', function () { applyColor(c.id); });
            row.appendChild(btn);
        });
        // Flechas del D-pad entre muestras cuando el grupo vive en el panel
        // XMB (el resto de la web ignora las teclas dentro de
        // #ps3-settings-content); Enter/espacio ya activan el botón con foco.
        g.addEventListener('keydown', function (event) {
            var keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
            if (keys.indexOf(event.key) < 0) return;
            var buttons = row.querySelectorAll('button');
            var index = -1;
            for (var i = 0; i < buttons.length; i++) {
                if (buttons[i] === document.activeElement) { index = i; break; }
            }
            if (index < 0) return;
            event.preventDefault();
            var delta = (event.key === 'ArrowRight' || event.key === 'ArrowDown') ? 1 : -1;
            buttons[(index + delta + buttons.length) % buttons.length].focus({
                preventScroll: true
            });
        });
        return g;
    }

    function inject() {
        var b = bridge();
        if (!b) return false;
        var menu = document.querySelector('.settings-menu');
        if (!menu) return false;
        if (!document.getElementById(GROUP_ID)) {
            var parsed;
            try { parsed = JSON.parse(b.listIconColors() || '[]'); }
            catch (e) { parsed = []; }
            if (!parsed.length) return false;
            state.colors = parsed;
            try { state.current = b.getIconColor() || ''; } catch (e) { state.current = ''; }

            appendStyle();
            var g = createGroup();
            // Antes del primer botón de sección (Personalización): queda en la
            // zona general del menú de Ajustes, junto a Idioma.
            var anchor = menu.querySelector('.settings-section-btn');
            if (anchor) menu.insertBefore(g, anchor);
            else menu.appendChild(g);
            markActive(g.querySelector('#' + ROW_ID), state.current);
            window.__wmIconColorEmbedded = true;
        }
        ensureXmbRow();
        return true;
    }

    function updateXmbRow() {
        var row = document.querySelector('.' + XMB_ROW_CLASS);
        if (!row) return;
        var title = row.querySelector('.list-item-title');
        var c = colorById(state.current);
        if (title) {
            title.textContent = 'Color del icono: ' +
                ((c && (c.label || c.id)) || state.current || 'sin definir');
        }
    }

    // Inserta la opción al principio de la lista «Ajustes» del tema PS3-XMB.
    // openPS3Settings() reconstruye la lista con replaceChildren(), así que
    // se repite cuando el observador detecta cambios en el contenedor.
    function ensureXmbRow() {
        if (!isPS3()) return;
        var container = document.getElementById('items-container');
        if (!container) return;
        // Solo dentro de la lista de Ajustes (no en categorías ni playlists).
        if (!container.querySelector('.ps3-settings-row')) return;
        if (container.querySelector('.' + XMB_ROW_CLASS)) { updateXmbRow(); return; }
        var row = document.createElement('button');
        row.type = 'button';
        row.className = 'list-item ps3-settings-row ' + XMB_ROW_CLASS;
        row.dataset.ps3Setting = XMB_SETTING;
        row.innerHTML = '<span class="material-icons ps3-settings-icon" '
            + 'aria-hidden="true">palette</span>'
            + '<span class="list-item-info">'
            + '<span class="list-item-title"></span></span>';
        row.addEventListener('click', onXmbRowClick);
        container.insertBefore(row, container.firstChild);
        updateXmbRow();
    }

    function onXmbRowClick() {
        var group = document.getElementById(GROUP_ID);
        if (group && openXmbPanel(group)) return;
        // Sin panel XMB disponible: cada toque recorre los colores.
        if (!state.colors.length) return;
        var index = -1;
        for (var i = 0; i < state.colors.length; i++) {
            if (state.colors[i].id === state.current) { index = i; break; }
        }
        applyColor(state.colors[(index + 1) % state.colors.length].id);
    }

    // Monta el grupo dentro del panel de ajustes XMB del servidor, igual que
    // hace openPS3SettingsPanel(): marcador de posición en el sitio de origen,
    // clases ps3-embedded-settings/open y registro en ps3EmbeddedSettings
    // para que handlePS3Back()/Escape/closePS3SettingsPanel() lo devuelvan a
    // .settings-menu y re-seleccionen la fila (closePS3SettingsPanel busca la
    // fila por data-ps3-setting).
    function openXmbPanel(group) {
        try {
            if (typeof restorePS3SettingsPanel !== 'function' ||
                    typeof closePS3SettingsPanel !== 'function' ||
                    typeof ps3EmbeddedSettings === 'undefined') return false;
            var body = document.getElementById('ps3-settings-panel-body');
            var content = document.getElementById('ps3-settings-content');
            if (!body || !content) return false;
            restorePS3SettingsPanel();
            var placeholder = document.createComment('XMB settings home');
            group.before(placeholder);
            group.classList.add('ps3-embedded-settings', 'open');
            body.appendChild(group);
            ps3EmbeddedSettings = {
                nodes: [{ node: group, placeholder: placeholder }],
                key: XMB_SETTING
            };
            var title = document.getElementById('ps3-settings-panel-title');
            if (title) {
                title.removeAttribute('data-i18n');
                title.textContent = 'Color del icono';
            }
            content.hidden = false;
            var listView = document.getElementById('list-view');
            if (listView) listView.classList.add('ps3-settings-panel-open');
            // Sin fila seleccionada, ✕ (confirm) activa la muestra con foco en
            // vez de volver a pulsar esta fila (ps3ControllerAction prioriza
            // la fila .ps3-selected sobre el elemento enfocado).
            var selected = document.querySelector(
                '#items-container .ps3-settings-row.ps3-selected');
            if (selected) {
                selected.classList.remove('ps3-selected');
                selected.tabIndex = -1;
            }
            if (typeof animatePS3Navigation === 'function') {
                animatePS3Navigation(content);
            }
            var first = group.querySelector('button');
            if (first) first.focus({ preventScroll: true });
            return true;
        } catch (e) {
            try {
                if (typeof ps3EmbeddedSettings !== 'undefined' && ps3EmbeddedSettings &&
                        ps3EmbeddedSettings.nodes.some(function (n) {
                            return n.node === group;
                        })) {
                    restorePS3SettingsPanel();
                }
            } catch (ignored) { }
            return false;
        }
    }

    function observe(target, options, callback) {
        if (!target || typeof MutationObserver === 'undefined') return;
        new MutationObserver(callback).observe(target, options);
    }

    function observeXmb() {
        if (window.__wmIconColorXmb) return;
        window.__wmIconColorXmb = true;
        observe(document.body,
            { attributes: true, attributeFilter: ['data-theme'] },
            function () { ensureXmbRow(); });
        observe(document.getElementById('items-container'),
            { childList: true }, function () { ensureXmbRow(); });
    }

    function attempt(left) {
        if (inject()) { observeXmb(); return; }
        if (left > 0) {
            setTimeout(function () { attempt(left - 1); }, RETRY_MS);
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', function () {
            attempt(RETRIES);
        });
    } else {
        attempt(RETRIES);
    }
})();