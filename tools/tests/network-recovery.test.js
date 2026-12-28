// Run with Node, or load in an isolated WebView after copying the three assets.
if (typeof window === 'undefined') {
    const fs = require('node:fs'), path = require('node:path');
    const { spawnSync } = require('node:child_process');
    const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'walkman-network-'));
    try {
        for (const name of ['sony-audio.js', 'android-playback.js', 'network-recovery.js'])
            fs.copyFileSync(path.join(__dirname, '../../app/src/main/assets', name), path.join(dir, name));
        fs.copyFileSync(__filename, path.join(dir, 'test.js'));
        fs.writeFileSync(path.join(dir, 'index.html'), '<body><script src="test.js"></script>');
        const chrome = spawnSync(process.env.WALKMAN_TEST_CHROME || 'google-chrome', [
            '--headless', '--no-sandbox', '--disable-gpu', '--user-data-dir=' + dir + '/profile',
            '--dump-dom', 'file://' + dir + '/index.html'
        ], { encoding: 'utf8', timeout: 30000 });
        if (!chrome.stdout?.includes('<pre>PASS</pre>')) throw Error(chrome.stdout || chrome.stderr);
        console.log('PASS: network handover, Sony seeking, stalls, cancellation and server retries');
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
} else {
    document.body.innerHTML = '<audio id="audio-player"></audio><pre>RUNNING</pre>';
    const audio = document.querySelector('audio'), output = document.querySelector('pre');
    const host = 'https://music.invalid';
    window.embyConfig = {host, serverType:'emby'};
    let version = 0, seek = 0, calls = 0, now = 0, id = 0;
    const timers = new Map();
    window.setTimeout = (fn, delay) => { timers.set(++id, {fn, at:now+delay}); return id; };
    window.clearTimeout = key => timers.delete(key);
    Date.now = () => now;
    function tick(ms) {
        const end = now + ms;
        while (true) {
            const next = [...timers].sort((a,b) => a[1].at-b[1].at)[0];
            if (!next || next[1].at > end) break;
            timers.delete(next[0]); now = next[1].at; next[1].fn();
        }
        now = end;
    }
    window.SonyAudio = {
        isAvailable:()=>true, isEqualizerInstalled:()=>true, getState:()=>'{}',
        load:(url,v)=>version=v, seek:t=>seek=t, play(){}, pause(){}, setVolume(){}
    };
    window.fetch = async () => ({status: ++calls === 1 ? 503 : 200});
    function check(ok, label) { if (!ok) throw Error(label); }
    function start(url) {
        audio.src = url;
        audio.play().catch(()=>{});
        wmSonyAudioState({version, ready:true, playing:true, position:42.75, duration:180});
        return version;
    }
    function fail() { wmSonyAudioState({version, ready:false, playing:false, position:0, error:'disconnected'}); }
    async function run() {
        for (const name of ['sony-audio.js','android-playback.js','network-recovery.js']) {
            await new Promise((resolve,reject) => {
                const script = document.createElement('script');
                script.src = name; script.onload = resolve; script.onerror = reject;
                document.head.appendChild(script);
            });
        }
        wmNetworkChanged(true);
        const url = host + '/stream';
        let v = start(url);
        fail(); tick(200); wmNetworkChanged(true); tick(500);
        check(version === v+1 && seek === 42.75, 'error before network callback');
        v = start(url);
        wmNetworkChanged(false); fail(); tick(12000);
        check(version === v, 'wait for validation');
        wmNetworkChanged(true); tick(500);
        check(version === v+1 && seek === 42.75 && audio.src === url, 'restore source and position');
        fail(); tick(1500); fail(); tick(3500); fail(); tick(20000);
        check(version === v+3, 'bounded retries');
        v = start(url); wmNetworkChanged(true); tick(4500);
        check(version === v+1, 'stalled without error');
        fail(); wmAndroidTransport('pause'); tick(15000);
        check(version === v+1, 'pause during retry');
        v = start(url); fail(); audio.src = host+'/other'; tick(5000);
        check(version === v+1, 'new track wins');
        v = start('http://127.0.0.1/local'); wmNetworkChanged(true); fail(); tick(6000);
        check(version === v, 'local playback');
        const result = fetch(url);
        await Promise.resolve(); tick(500);
        check((await result).status === 200 && calls === 2, 'retry GET');
        calls = 0;
        check((await fetch(url,{method:'POST'})).status === 503 && calls === 1, 'never retry POST');
        calls = 0;
        const controller = new AbortController();
        const aborted = fetch(url,{signal:controller.signal}).catch(e=>e.name);
        await Promise.resolve(); controller.abort();
        check(await aborted === 'AbortError' && calls === 1, 'abort backoff');

        // WebView sin Sony. Simular el transporte sin abrir conexiones.
        const media = document.createElement('audio');
        media.id = audio.id;
        audio.replaceWith(media);
        delete window.wmNetworkChanged;
        let loads = 0;
        Object.defineProperties(media, {
            src: {value:url}, paused: {value:false}, readyState: {value:4},
            error: {value:null, writable:true}
        });
        media.play = () => Promise.resolve();
        media.load = () => { loads++; media.error = null; media.currentTime = 0; };
        await new Promise((resolve,reject) => {
            const script = document.createElement('script');
            script.src = 'network-recovery.js'; script.onload = resolve; script.onerror = reject;
            document.head.appendChild(script);
        });
        wmNetworkChanged(true);
        media.currentTime = 16.25;
        await media.play();
        wmNetworkChanged(true);
        media.currentTime = 17;
        media.dispatchEvent(new Event('timeupdate'));
        tick(4000);
        check(!loads, 'preserve buffered playback');
        media.error = {code:2};
        media.dispatchEvent(new Event('error'));
        tick(500);
        check(loads === 1 && media.currentTime === 17, 'web seek after network error');
        media.error = {code:3};
        media.dispatchEvent(new Event('error'));
        tick(12000);
        check(loads === 1, 'no retries on decode error');
    }
    run().then(()=>output.textContent='PASS').catch(e=>output.textContent='FAIL '+e.message);
}
