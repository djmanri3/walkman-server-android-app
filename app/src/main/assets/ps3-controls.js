// Controles en pantalla para el tema PS3-XMB (exclusivo de la app Android).
//
// La opción vive dentro de la lista "Ajustes" del tema PS3 (se inyecta aquí,
// por lo que solo existe bajo el tema PS3). Al activarla aparece sobre la
// biblioteca un overlay con estilo XMB: la cruceta ▲◀▶▼ a la izquierda y los
// botones del mando a la derecha en diamante (△ arriba, □ izquierda, ○
// derecha, ✕ abajo), como el DualShock 3. △□○✕ se mapean a las acciones de
// mando del web (ps3-experience.js: options/start/back/confirm) y se ejecutan
// en click; la cruceta envía teclas en pointerdown con repetición al mantener
// pulsado. El estado se guarda en AndroidBridge (SharedPreferences);
// walkman-server no se modifica.
(function () {
    if (window.__wmPs3Controls) return;
    window.__wmPs3Controls = true;

    var OVERLAY_ID = 'wm-ps3-controls';
    var STYLE_ID = 'wm-ps3-controls-style';
    var ROW_CLASS = 'wm-ps3-controls-row';
    var REPEAT_DELAY_MS = 420;
    var REPEAT_INTERVAL_MS = 110;

    function enabled() {
        try {
            return !!(window.AndroidBridge && AndroidBridge.getPs3Controls());
        } catch (e) {
            return false;
        }
    }

    function setEnabled(value) {
        try {
            if (window.AndroidBridge) AndroidBridge.setPs3Controls(!!value);
        } catch (e) { /* Fuera de la app no hay puente. */ }
    }

    function isPS3() {
        return !!(document.body && document.body.dataset.theme === 'ps3');
    }

    function inLibrary() {
        var view = document.getElementById('view-music');
        return !!view && view.classList.contains('active');
    }

    function dialogOpen() {
        return !!document.querySelector(
            '#settings-overlay.open,#search-overlay.open,#library-overlay.open');
    }

    // Envía una tecla como si viniera de un teclado físico: el tema PS3
    // escucha keydown en document (flechas, Enter y Escape). El destino es el
    // elemento activo para que la web aplique sus propias exclusiones (por
    // ejemplo, mientras se escribe en la búsqueda).
    function sendKey(key) {
        var target = document.activeElement;
        if (!target || target.nodeType !== 1) target = document.body;
        var overlay = document.getElementById(OVERLAY_ID);
        if (overlay && overlay.contains(target)) target = document.body;
        ['keydown', 'keyup'].forEach(function (type) {
            try {
                target.dispatchEvent(new KeyboardEvent(type, {
                    key: key, bubbles: true, cancelable: true
                }));
            } catch (e) { /* WebView antiguo sin constructor KeyboardEvent. */ }
        });
    }

    // El panel de opciones del tema (#ps3-action-overlay) gestiona su propio
    // teclado: Escape cierra y ↑/↓ mueven el foco, pero un Enter sintético no
    // activa los botones del panel, así que se hace click directamente.
    function panelOpen() {
        var panel = document.getElementById('ps3-action-overlay');
        return !!panel && !panel.hidden;
    }

    // Aspa (✕): acción "confirm" del mando, la misma que usa el botón ✕ del
    // gamepad en el web. Resuelve todos los contextos: panel de opciones,
    // modal, transporte de reproducción o fila seleccionada de la biblioteca.
    // El Enter sintético por sí solo solo funcionaba cuando el foco estaba
    // justo en una fila, así que se usa como último recurso.
    function accept() {
        try {
            if (typeof ps3ControllerAction === 'function') {
                ps3ControllerAction('confirm');
                return;
            }
        } catch (e) { /* Fuera del tema PS3 no hay acciones de mando. */ }
        var active = document.activeElement;
        var panel = document.getElementById('ps3-action-overlay');
        if (panelOpen() && panel && active && active.nodeType === 1 &&
                panel.contains(active) && typeof active.click === 'function') {
            active.click();
            return;
        }
        sendKey('Enter');
    }

    // Triángulo y cuadrado no existen como teclas en el web; se mapean a las
    // mismas acciones de mando que ya usa el gamepad (ps3-experience.js):
    // options (△) abre el panel de acciones y start (□) reproduce/pausa.
    function openOptions() {
        try {
            if (typeof ps3ControllerAction === 'function') {
                ps3ControllerAction('options');
                return;
            }
            if (typeof openPS3Options === 'function') openPS3Options();
        } catch (e) { /* Fuera del tema PS3 no hay acciones de mando. */ }
    }

    function togglePlayback() {
        try {
            if (typeof ps3ControllerAction === 'function') {
                ps3ControllerAction('start');
                return;
            }
            if (typeof togglePlay === 'function') togglePlay();
        } catch (e) { /* Fuera del tema PS3 no hay acciones de mando. */ }
    }

    // Círculo: acción "back" del mando (cierra panel/modal o retrocede);
    // si no existe, se envía Escape como antes.
    function goBack() {
        try {
            if (typeof ps3ControllerAction === 'function') {
                ps3ControllerAction('back');
                return;
            }
        } catch (e) { /* Fuera del tema PS3 no hay acciones de mando. */ }
        sendKey('Escape');
    }

    function capturePointer(button, event) {
        if (typeof button.setPointerCapture === 'function' &&
                event.pointerId != null) {
            try { button.setPointerCapture(event.pointerId); } catch (e) { }
        }
    }

    function suppressContextMenu(button) {
        button.addEventListener('contextmenu', function (event) {
            event.preventDefault();
        });
    }

    // Cruceta: la acción se ejecuta en pointerdown (sin latencia) y se
    // repite al mantener pulsado, como una flecha del mando. Las flechas no
    // cambian de vista, así que el botón sigue visible durante todo el gesto.
    function bindRepeatButton(button, repeat) {
        var holdTimer = null;
        var repeatTimer = null;
        function stop() {
            if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; }
            if (repeatTimer) { clearInterval(repeatTimer); repeatTimer = null; }
            button.classList.remove('wm-ps3-pressed');
        }
        button.addEventListener('pointerdown', function (event) {
            event.preventDefault();
            event.stopPropagation();
            stop();
            button.classList.add('wm-ps3-pressed');
            sendKey(button.dataset.key);
            if (repeat) {
                // Mantener pulsado equivale a sujetar la flecha del mando.
                var key = button.dataset.key;
                holdTimer = setTimeout(function () {
                    repeatTimer = setInterval(function () { sendKey(key); },
                        REPEAT_INTERVAL_MS);
                }, REPEAT_DELAY_MS);
            }
            capturePointer(button, event);
        });
        button.addEventListener('pointerup', stop);
        button.addEventListener('pointercancel', stop);
        button.addEventListener('lostpointercapture', stop);
        suppressContextMenu(button);
    }

    // Botones de acción (△□○✕): la acción se ejecuta en click, no en
    // pointerdown. El ✕ puede abrir una canción y saltar al playing, lo que
    // oculta el overlay a mitad del gesto; si la acción se ejecutara en
    // pointerdown, el click sintético del toque terminaría cayendo sobre los
    // elementos que quedan debajo (el selector de fondos del playing),
    // cambiando la escena a Partículas sin querer. Con click, la acción solo
    // se dispara si el gesto completo ocurrió sobre el propio botón.
    function bindActionButton(button, press) {
        function stop() {
            button.classList.remove('wm-ps3-pressed');
        }
        button.addEventListener('pointerdown', function (event) {
            event.stopPropagation();
            button.classList.add('wm-ps3-pressed');
            capturePointer(button, event);
        });
        button.addEventListener('pointerup', stop);
        button.addEventListener('pointercancel', stop);
        button.addEventListener('lostpointercapture', stop);
        button.addEventListener('click', function (event) {
            event.preventDefault();
            event.stopPropagation();
            press();
        });
        suppressContextMenu(button);
    }

    function makeButton(key, label, glyph, repeat) {
        var button = document.createElement('button');
        button.type = 'button';
        button.dataset.key = key;
        button.textContent = glyph;
        button.setAttribute('aria-label', label);
        bindRepeatButton(button, repeat);
        return button;
    }

    function makeActionButton(key, label, glyph, action) {
        var button = document.createElement('button');
        button.type = 'button';
        button.dataset.key = key;
        button.textContent = glyph;
        button.setAttribute('aria-label', label);
        bindActionButton(button, action);
        return button;
    }

    function buildOverlay() {
        if (document.getElementById(OVERLAY_ID)) return;
        var style = document.createElement('style');
        style.id = STYLE_ID;
        style.textContent = [
            '#' + OVERLAY_ID + '{position:fixed;'
                + 'left:calc(env(safe-area-inset-left,0px) + 10px);'
                + 'right:calc(env(safe-area-inset-right,0px) + 10px);'
                + 'bottom:calc(env(safe-area-inset-bottom,0px) + 10px);'
                + 'display:flex;align-items:flex-end;justify-content:space-between;'
                + 'z-index:1600;pointer-events:none;}',
            '#' + OVERLAY_ID + '[hidden]{display:none;}',
            '.wm-ps3-dpad{display:grid;grid-template-columns:repeat(3,46px);'
                + 'grid-template-rows:repeat(3,46px);}',
            '.wm-ps3-face{display:grid;grid-template-columns:repeat(3,50px);'
                + 'grid-template-rows:repeat(3,50px);}',
            '#' + OVERLAY_ID + ' button{pointer-events:auto;touch-action:none;'
                + 'user-select:none;-webkit-user-select:none;'
                + '-webkit-tap-highlight-color:transparent;'
                + 'border:1px solid rgba(255,255,255,.30);'
                + 'background:rgba(8,10,18,.48);color:rgba(255,255,255,.9);'
                + 'border-radius:50%;padding:0;margin:0;'
                + 'display:flex;align-items:center;justify-content:center;'
                + 'cursor:pointer;}',
            '#' + OVERLAY_ID + ' button.wm-ps3-pressed{'
                + 'background:rgba(255,255,255,.30);color:#fff;}',
            '.wm-ps3-dpad button{width:46px;height:46px;font-size:16px;}',
            '.wm-ps3-face button{width:50px;height:50px;font-size:20px;}'
        ].join('');
        document.head.appendChild(style);

        var root = document.createElement('div');
        root.id = OVERLAY_ID;
        root.hidden = true;
        root.setAttribute('role', 'group');
        root.setAttribute('aria-label', 'Controles en pantalla PS3');

        var dpad = document.createElement('div');
        dpad.className = 'wm-ps3-dpad';
        var up = makeButton('ArrowUp', 'Arriba', '▲', true);
        up.style.gridArea = '1 / 2';
        var left = makeButton('ArrowLeft', 'Izquierda', '◀', true);
        left.style.gridArea = '2 / 1';
        var center = document.createElement('div');
        center.style.gridArea = '2 / 2';
        var right = makeButton('ArrowRight', 'Derecha', '▶', true);
        right.style.gridArea = '2 / 3';
        var down = makeButton('ArrowDown', 'Abajo', '▼', true);
        down.style.gridArea = '3 / 2';
        dpad.append(up, left, center, right, down);

        // Botones del mando en diamante, como el PS3: △ arriba, □ a la
        // izquierda, ○ a la derecha y ✕ abajo.
        var face = document.createElement('div');
        face.className = 'wm-ps3-face';
        var triangle = makeActionButton('options', 'Opciones (triángulo)', '△',
            openOptions);
        triangle.style.gridArea = '1 / 2';
        var square = makeActionButton('play', 'Reproducir o pausar (cuadrado)',
            '□', togglePlayback);
        square.style.gridArea = '2 / 1';
        var circle = makeActionButton('Escape', 'Atrás (círculo)', '○', goBack);
        circle.style.gridArea = '2 / 3';
        var cross = makeActionButton('Enter', 'Aceptar (aspa)', '✕', accept);
        cross.style.gridArea = '3 / 2';
        face.append(triangle, square, circle, cross);

        root.append(dpad, face);
        document.body.appendChild(root);
    }

    function updateRow() {
        var row = document.querySelector('.' + ROW_CLASS);
        if (!row) return;
        var title = row.querySelector('.list-item-title');
        if (title) {
            title.textContent = 'Controles en pantalla PS3: ' +
                (enabled() ? 'activados' : 'desactivados');
        }
    }

    // Inserta la opción al principio de la lista "Ajustes" del tema PS3.
    // openPS3Settings() reconstruye la lista con replaceChildren(), así que
    // se repite cuando el observador detecta cambios en el contenedor.
    function ensureRow() {
        if (!isPS3()) return;
        var container = document.getElementById('items-container');
        if (!container) return;
        // Solo dentro de la lista de Ajustes (no en categorías ni playlists).
        if (!container.querySelector('.ps3-settings-row')) return;
        if (container.querySelector('.' + ROW_CLASS)) { updateRow(); return; }
        var row = document.createElement('button');
        row.type = 'button';
        row.className = 'list-item ps3-settings-row ' + ROW_CLASS;
        row.dataset.ps3Setting = 'ps3Controls';
        row.innerHTML = '<span class="material-icons ps3-settings-icon" '
            + 'aria-hidden="true">sports_esports</span>'
            + '<span class="list-item-info">'
            + '<span class="list-item-title"></span></span>';
        row.addEventListener('click', function () {
            setEnabled(!enabled());
            updateRow();
            sync();
        });
        container.insertBefore(row, container.firstChild);
        updateRow();
    }

    function sync() {
        var root = document.getElementById(OVERLAY_ID);
        if (root) {
            root.hidden = !(isPS3() && inLibrary() && enabled() && !dialogOpen());
        }
        updateRow();
    }

    function observe(target, options, callback) {
        if (!target || typeof MutationObserver === 'undefined') return;
        new MutationObserver(callback).observe(target, options);
    }

    function init() {
        buildOverlay();
        ensureRow();
        sync();
        observe(document.body,
            { attributes: true, attributeFilter: ['data-theme'] },
            function () { ensureRow(); sync(); });
        ['view-music', 'settings-overlay', 'search-overlay', 'library-overlay']
            .forEach(function (id) {
                observe(document.getElementById(id),
                    { attributes: true, attributeFilter: ['class'] }, sync);
            });
        observe(document.getElementById('items-container'),
            { childList: true }, function () { ensureRow(); });
        window.addEventListener('resize', sync);
        window.__wmPs3ControlsSync = sync;
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
