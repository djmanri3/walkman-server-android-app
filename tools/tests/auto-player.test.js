const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const script = fs.readFileSync(path.join(__dirname, '../../app/src/main/assets/auto-player.js'), 'utf8');
(async () => {
    let plays = 0, updates = 0;
    const audio = new EventTarget();
    audio.play = async () => { plays++; };
    const page = { document: { getElementById: () => audio }, DOMException,
        notifyAndroidMedia: () => updates++ };
    page.window = page;
    vm.runInNewContext(script, page);
    await assert.rejects(audio.play(), { name: 'AbortError' });
    assert.equal(plays, 0);
    page.wmEnablePlayback();
    await audio.play();
    audio.dispatchEvent(new Event('playing'));
    assert.equal(plays, 1);
    assert.equal(updates, 1);
    page.wmAttachScreen();
    audio.dispatchEvent(new Event('pause'));
    assert.equal(updates, 1);
    await audio.play();
    assert.equal(plays, 2);
    console.log('PASS: silent browsing, explicit playback and handoff to phone');
})().catch(error => { console.error(error); process.exitCode = 1; });
