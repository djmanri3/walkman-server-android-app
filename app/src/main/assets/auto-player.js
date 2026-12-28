// La restauración automática de la web puede pedir play al abrir la biblioteca.
// Esperar una orden de transporte explícita antes de permitir que suene.
(function () {
    const audio = document.getElementById('audio-player');
    if (!audio || window.wmAttachScreen) return;
    const play = audio.play;
    audio.play = function () {
        return Promise.reject(new DOMException('Esperando a Android Auto', 'AbortError'));
    };
    window.wmEnablePlayback = function () {
        audio.play = play;
        delete window.wmEnablePlayback;
    };
    // La pantalla normal tiene su propio sondeo. Aquí basta con los eventos de audio.
    let last = 0;
    function update(event) {
        if (event.type === 'timeupdate' && Date.now() - last < 1000) return;
        last = Date.now();
        if (typeof notifyAndroidMedia === 'function') notifyAndroidMedia();
    }
    const events = ['playing', 'pause', 'ended', 'seeked', 'timeupdate'];
    events.forEach(name => audio.addEventListener(name, update));
    window.wmAttachScreen = function () {
        events.forEach(name => audio.removeEventListener(name, update));
        delete window.wmAttachScreen;
    };
})();
