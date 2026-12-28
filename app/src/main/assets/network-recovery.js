(function () {
    const audio = document.getElementById('audio-player');
    if (!audio || window.wmNetworkChanged) return;

    let online, transitionUntil = 0;
    const delays = [500, 1500, 3500];
    const transitioning = () => online === false || Date.now() < transitionUntil;
    function serverUrl(value) {
        try {
            if (!value || typeof embyConfig === 'undefined' || !embyConfig.host ||
                embyConfig.serverType === 'local') return false;
            const url = new URL(value, document.baseURI);
            return /^https?:$/.test(url.protocol) && url.origin === new URL(embyConfig.host).origin;
        } catch (_) { return false; }
    }

    // Solo repetir lecturas del servidor. Conservar la señal de cancelación original.
    const fetchOnce = window.fetch.bind(window);
    window.fetch = async function (input, options) {
        const method = (options?.method || input?.method || 'GET').toUpperCase();
        if (!['GET', 'HEAD'].includes(method) || !serverUrl(input?.url || input)) {
            return fetchOnce(input, options);
        }
        const signal = options?.signal || input?.signal;
        for (let i = 0; ; i++) {
            try {
                const response = await fetchOnce(input, options);
                if (![502, 503, 504].includes(response.status) || !transitioning() || i >= delays.length)
                    return response;
            } catch (error) {
                if (error.name !== 'TypeError' || signal?.aborted || i >= delays.length) throw error;
                // El fallo del socket puede preceder al aviso de Android.
                if (!transitioning()) {
                    await wait(500, signal);
                    if (!transitioning()) throw error;
                }
            }
            await wait(delays[i], signal);
            const deadline = Date.now() + 10000;
            while (online === false && Date.now() < deadline) await wait(250, signal);
            if (online === false) throw new TypeError('Sin conexión');
        }
    };
    function wait(ms, signal) {
        return new Promise((resolve, reject) => {
            const timer = setTimeout(() => {
                signal?.removeEventListener('abort', abort);
                resolve();
            }, ms);
            function abort() {
                clearTimeout(timer);
                reject(new DOMException('Cancelado', 'AbortError'));
            }
            if (signal?.aborted) abort();
            else signal?.addEventListener('abort', abort, { once: true });
        });
    }

    // El adaptador Sony también expone play, pause, load y currentTime.
    const play = audio.play.bind(audio), pause = audio.pause.bind(audio);
    let source = !audio.paused && serverUrl(audio.src) ? audio.src : '';
    let position = audio.currentTime, attempts = 0, timer, pending = false;
    function active() {
        return source && audio.src === source && !audio._userPaused && !audio.ended;
    }
    function cancel() {
        clearTimeout(timer);
        source = '';
        attempts = 0;
        pending = false;
    }
    audio.pause = function () {
        cancel();
        return pause();
    };
    audio.play = function () {
        cancel();
        source = serverUrl(audio.src) ? audio.src : '';
        position = audio.currentTime;
        if (transitioning()) watch();
        return play();
    };
    audio.addEventListener('ended', cancel);
    audio.addEventListener('timeupdate', () => {
        if (!active() || audio.error || !audio.currentTime || !audio.readyState) return;
        if (pending && audio.currentTime > position && !audio.paused) {
            pending = false;
            attempts = 0;
            clearTimeout(timer);
        }
        position = audio.currentTime;
    });
    function retry() {
        clearTimeout(timer);
        if (!active() || !serverUrl(source) || attempts >= delays.length) return;
        pending = true;
        if (!online) return;
        timer = setTimeout(() => {
            if (!active() || !online || !serverUrl(source)) return;
            attempts++;
            audio.load();
            // HTMLMediaElement guarda el inicio hasta recibir metadatos. Sony
            // aplica la búsqueda pendiente antes de arrancar el decodificador.
            audio.currentTime = position;
            watch();
            play().catch(error => {
                if (error.name === 'NotAllowedError') cancel();
            });
        }, delays[attempts]);
    }
    function watch() {
        clearTimeout(timer);
        if (!active() || !online) return;
        const start = audio.currentTime;
        timer = setTimeout(() => {
            if (!active()) return;
            if (audio.paused && !audio.error && audio.readyState) return;
            if (audio.currentTime === start || audio.error) retry();
            else if (transitioning()) watch();
        }, 4000);
    }
    audio.addEventListener('error', event => {
        if (!active()) return;
        if (attempts >= delays.length || audio.error?.code === 3) {
            cancel();
            return;
        }
        if (transitioning() || pending) {
            event.stopImmediatePropagation();
            retry();
        } else {
            // Si el callback de red llega después, wmNetworkChanged recuperará la pista.
            clearTimeout(timer);
            timer = setTimeout(cancel, 2000);
        }
    }, true);
    for (const name of ['waiting', 'stalled']) {
        audio.addEventListener(name, () => {
            if (transitioning() && !pending) watch();
        });
    }
    window.wmNetworkChanged = function (validated) {
        const initial = online === undefined;
        online = validated;
        if (initial && online) return;
        transitionUntil = Date.now() + 30000;
        clearTimeout(timer);
        if (!active() || !online) return;
        if (pending || audio.error) retry();
        else if (!audio.paused) watch();
    };
})();
