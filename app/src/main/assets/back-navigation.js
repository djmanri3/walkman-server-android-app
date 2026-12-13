(function () {
    function visible(element) {
        return !!element && element.getClientRects().length > 0 &&
            getComputedStyle(element).visibility !== 'hidden';
    }
    function close(selector, action) {
        if (!visible(document.querySelector(selector)) || typeof window[action] !== 'function') {
            return false;
        }
        window[action]();
        return true;
    }
    try {
        // PS3-XMB: la capa de opciones es la superior y usa el atributo hidden
        // en vez de la clase .open, así que se comprueba antes que las demás.
        var ps3Options = document.body && document.body.dataset.theme === 'ps3'
            ? document.getElementById('ps3-action-overlay') : null;
        if (visible(ps3Options) && typeof window.ps3PanelBack === 'function') {
            window.ps3PanelBack();
            return true;
        }
        // Cerrar primero las capas superiores, sin navegar bajo un diálogo.
        var panels = [
            ['#playlist-select-overlay.open', 'closePlaylistSelectMenu'],
            ['#context-menu-overlay.open', 'closeContextMenu'],
            ['#album-actions-overlay.open', 'closeAlbumActionsMenu'],
            ['#github-popup-overlay.open', 'closeGithubPopup'],
            ['#emby-modal', 'closeServerModal'],
            ['#library-overlay.open', 'closeLibraryPicker']
        ];
        for (var i = 0; i < panels.length; i++) {
            if (close(panels[i][0], panels[i][1])) return true;
        }
        var section = document.querySelector('.settings-submenu.open');
        if (visible(section) && typeof window.closeSettingsSection === 'function') {
            window.closeSettingsSection(section.id.replace('settings-submenu-', ''));
            return true;
        }
        panels = [
            ['#settings-overlay.open', 'closeSettingsMenu'],
            ['#eq-overlay.open', 'closeEqualizer'],
            ['#search-overlay.open', 'toggleSearchOverlay'],
            ['#queue-drawer.open', 'toggleQueueDrawer'],
            ['#view-lyrics.active', 'toggleLyricsView'],
            ['#visualizer-overlay.open', 'toggleVisualizerView']
        ];
        for (var j = 0; j < panels.length; j++) {
            if (close(panels[j][0], panels[j][1])) return true;
        }
        // Music hides the shared Back buttons and supplies its own library navigation.
        if (document.body && document.body.dataset.theme === 'music' &&
                typeof window.handleMusicAndroidBack === 'function' &&
                window.handleMusicAndroidBack() === true) {
            return true;
        }
        // PS3-XMB oculta los botones Back compartidos; la semántica del botón
        // circular vive en handlePS3Back() (panel de ajustes, pantallas de
        // detalle XMB y lista de categorías). Solo dentro de la biblioteca,
        // igual que la tecla Escape de la web; fuera se aplica el fallback
        // Playing→Música de abajo.
        if (document.body && document.body.dataset.theme === 'ps3' &&
                visible(document.querySelector('#view-music.active')) &&
                typeof window.handlePS3Back === 'function') {
            window.handlePS3Back();
            return true;
        }
        // Los botones de la web conservan su propio historial de álbumes,
        // artistas, playlists y favoritos; no reconstruirlo desde Android.
        var backButtons = document.querySelectorAll('.back-btn');
        for (var k = 0; k < backButtons.length; k++) {
            if (visible(backButtons[k])) {
                backButtons[k].click();
                return true;
            }
        }
        if (visible(document.querySelector('#view-playing.active')) &&
                typeof window.switchTab === 'function') {
            window.switchTab('music');
            return true;
        }
        // Desde el menú principal de My Music, volver al reproductor.
        if (visible(document.querySelector('#view-music.active'))) {
            if (typeof window.switchTab === 'function') window.switchTab('playing');
            return true;
        }
        return false;
    } catch (error) {
        return false;
    }
})()
