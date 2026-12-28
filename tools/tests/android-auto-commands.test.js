// Run the injected JavaScript as global scripts, just like WebView.evaluateJavascript.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const activity = fs.readFileSync(path.join(__dirname,
    '../../app/src/main/java/com/djmanri3/Walkman/WebCommands.java'), 'utf8');
const audio = { currentTime: 0, duration: 180, paused: false, pause() { this.paused = true; } };
const translate = key => key;
const page = vm.createContext({
    t: translate, document: { getElementById: id => id === 'audio-player' ? audio : null },
    AndroidBridge: { setMediaState(json) { page.state = JSON.parse(json); } },
    playlist: [0, 1, 2], index: 0, repeatMode: 0, isShuffle: false
});
page.window = page;
vm.runInContext(`
    function toggleRepeat() { repeatMode = (repeatMode + 1) % 3; }
    function toggleShuffle() { isShuffle = !isShuffle; }
    function playTrack(i) { t('myMusic'); index = i; }
    function nextTrack() { playTrack(index + 1); }
`, page);
function command(name, value) {
    const body = activity.split('case "' + name + '":')[1].split('break;')[0];
    const expression = body.split('mWebView.evaluateJavascript(')[1].split(', null);')[0]
        .replace('("1".equals(arg) ? "true" : "false")', JSON.stringify(String(!!value)))
        .replace('org.json.JSONObject.quote(arg)', 'a');
    const script = vm.runInNewContext(expression, { a: JSON.stringify(String(value)), rep: value });
    vm.runInContext(script, page);
    assert.equal(page.t, translate, name + ' replaced the translation function');
    for (const key of ['d', 'w', 'i', 'c', 'seconds', 'target'])
        assert.equal(Object.hasOwn(page, key), false, name + ' leaked ' + key);
}
command('seek', 178500);
assert.equal(audio.currentTime, 178.5);
assert.equal(page.state.position, 178.5);
command('seek', 12000);
assert.equal(audio.currentTime, 12);
command('repeat', 1);
assert.equal(page.repeatMode, 1);
vm.runInContext('nextTrack()', page);
assert.equal(page.index, 1);
command('play_queue', 2);
assert.equal(page.index, 2);
command('shuffle', true);
assert.equal(page.isShuffle, true);
command('stop');
assert.equal(audio.paused, true);
assert.equal(audio.currentTime, 0);
console.log('PASS: Android Auto commands preserve web globals and automatic track advance');
