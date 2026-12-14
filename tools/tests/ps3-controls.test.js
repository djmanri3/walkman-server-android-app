// Run: node tools/tests/ps3-controls.test.js (requires Google Chrome).
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const script = fs.readFileSync(path.join(__dirname, '../../app/src/main/assets/ps3-controls.js'), 'utf8');
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'walkman-ps3c-test-'));
const fixture = path.join(directory, 'test.html');
fs.writeFileSync(fixture, `<!doctype html><body>
<div id="view-music" class="active">My Music</div>
<div id="view-playing">Playing</div>
<div id="settings-overlay"></div>
<div id="search-overlay"></div>
<div id="library-overlay"></div>
<div id="items-container"></div>
<pre id="result">RUNNING</pre>
<script>
const controlsScript = ${JSON.stringify(script)};
let calls = [];
let keys = [];
let controllerActions = [];
let enabled = false;
window.AndroidBridge = {
  getPs3Controls() { return enabled; },
  setPs3Controls(value) { enabled = value; calls.push('set:' + value); }
};
document.addEventListener('keydown', e => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', 'Escape'].includes(e.key)) {
    keys.push(e.key + '@' + (e.target === document.body ? 'body'
      : (e.target.id || e.target.className || e.target.tagName)));
  }
});
function check(condition, message) { if (!condition) throw new Error(message); }
const sleep = ms => new Promise(r => setTimeout(r, ms));
function settingsList() {
  document.getElementById('items-container').innerHTML =
    '<button class="list-item ps3-settings-row" data-ps3-setting="theme">' +
    '<span class="list-item-info"><span class="list-item-title">Theme</span></span></button>';
}
function press(el, id) {
  el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: id || 1 }));
  el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerId: id || 1 }));
}
function tap(el) {
  press(el);
  el.click();
}
(async () => {
try {
  let count = 0;

  // 1. Fuera del tema PS3 no existe la opción ni el overlay.
  document.body.dataset.theme = 'classic';
  settingsList();
  eval(controlsScript);
  await sleep(20);
  check(!document.querySelector('.wm-ps3-controls-row'), 'The option must not exist outside the PS3 theme');
  check(document.getElementById('wm-ps3-controls').hidden, 'Overlay hidden outside PS3'); count++;

  // 2. En PS3 la opción aparece dentro de la lista de Ajustes.
  document.body.dataset.theme = 'ps3';
  settingsList();
  await sleep(20);
  const row = document.querySelector('.wm-ps3-controls-row');
  check(row, 'The option appears inside the PS3 settings list');
  check(row === document.getElementById('items-container').firstChild, 'The option is placed first in the list');
  check(/desactivados/.test(row.textContent), 'Initial label shows the controls as disabled');

  // 3. Al pulsarla se guarda en AndroidBridge y la etiqueta se actualiza.
  row.click();
  await sleep(20);
  check(calls.join() === 'set:true', 'Clicking the option must call AndroidBridge.setPs3Controls(true)');
  check(/activados/.test(document.querySelector('.wm-ps3-controls-row').textContent), 'Label updates to enabled');

  // 4. Con los controles activados el overlay aparece en la biblioteca PS3.
  check(!document.getElementById('wm-ps3-controls').hidden, 'Overlay appears on the PS3 library'); count++;

  // 5. Los botones envían teclas al elemento enfocado (por defecto, body).
  keys = [];
  press(document.querySelector('#wm-ps3-controls [data-key="ArrowDown"]'));
  check(keys.some(k => k.startsWith('ArrowDown@body')), 'D-pad down sends ArrowDown to body');
  tap(document.querySelector('#wm-ps3-controls [data-key="Escape"]'));
  check(keys.some(k => k.startsWith('Escape@body')), 'Circle button sends Escape'); count++;

  // 5b. La cruceta queda a la izquierda y los cuatro botones a la derecha.
  const overlay = document.getElementById('wm-ps3-controls');
  check(overlay.children[0].classList.contains('wm-ps3-dpad'), 'D-pad sits on the left');
  const face = overlay.children[1];
  check(face && face.classList.contains('wm-ps3-face'), 'Face buttons sit on the right');
  const glyphs = [...face.querySelectorAll('button')].map(button => button.textContent).join('');
  check(glyphs === '△□○✕', 'Face buttons complete the PS3 diamond, got: ' + glyphs);
  count++;

  // 5c. △/□/○/✕ usan las acciones de mando del web cuando existen.
  controllerActions = [];
  window.ps3ControllerAction = action => controllerActions.push(action);
  tap(face.querySelector('[data-key="options"]'));
  tap(face.querySelector('[data-key="play"]'));
  tap(face.querySelector('[data-key="Escape"]'));
  tap(face.querySelector('[data-key="Enter"]'));
  check(controllerActions.join(',') === 'options,start,back,confirm',
    'Triangle/square/circle/cross map to web controller actions');
  count++;

  // 5d. Regresión: la acción de un botón se dispara en click, no en
  // pointerdown. Si ✕ abriera una canción en pointerdown, el overlay se
  // ocultaría a mitad del gesto y el toque terminaría sobre el selector de
  // fondos del playing (cambiando la escena a Partículas sin querer).
  controllerActions = [];
  const cross = face.querySelector('[data-key="Enter"]');
  cross.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 7 }));
  cross.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerId: 7 }));
  check(controllerActions.length === 0, 'Face button action must not run on pointerdown alone');
  cross.click();
  check(controllerActions.join(',') === 'confirm', 'Cross runs the confirm action exactly once on click');
  delete window.ps3ControllerAction; count++;

  // 6. Enter se dirige a la fila enfocada (así la web abre el elemento).
  document.getElementById('items-container').innerHTML =
    '<button class="list-item" id="song-row">Song</button>';
  await sleep(20);
  const songRow = document.getElementById('song-row');
  songRow.focus();
  keys = [];
  tap(document.querySelector('#wm-ps3-controls [data-key="Enter"]'));
  check(keys.some(k => k.startsWith('Enter@song-row')), 'Cross button targets the focused row');
  check(!document.querySelector('.wm-ps3-controls-row'), 'The option only exists inside the settings list'); count++;

  // 6b. Con el panel de opciones abierto, ✕ activa el botón enfocado.
  const panel = document.createElement('div');
  panel.id = 'ps3-action-overlay';
  const panelButton = document.createElement('button');
  let panelClicks = 0;
  panelButton.addEventListener('click', () => panelClicks++);
  panel.append(panelButton);
  document.body.append(panel);
  panelButton.focus();
  tap(document.querySelector('#wm-ps3-controls [data-key="Enter"]'));
  check(panelClicks === 1, 'Cross clicks the focused panel button');
  panel.remove(); count++;

  // 7. Mantener pulsada una flecha la repite; soltarla la detiene.
  songRow.focus();
  keys = [];
  const down = document.querySelector('#wm-ps3-controls [data-key="ArrowDown"]');
  down.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 9 }));
  await sleep(700);
  down.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerId: 9 }));
  check(keys.filter(k => k.startsWith('ArrowDown@')).length >= 3, 'Holding an arrow repeats the key');
  const afterRelease = keys.length;
  await sleep(400);
  check(keys.length === afterRelease, 'Releasing the arrow stops the repeat'); count++;

  // 8. El overlay se oculta con diálogos abiertos y fuera de la biblioteca.
  songRow.blur();
  document.getElementById('settings-overlay').classList.add('open');
  window.__wmPs3ControlsSync();
  check(document.getElementById('wm-ps3-controls').hidden, 'Overlay hides while a dialog is open');
  document.getElementById('settings-overlay').classList.remove('open');
  document.getElementById('view-music').classList.remove('active');
  await sleep(20);
  check(document.getElementById('wm-ps3-controls').hidden, 'Overlay hides outside the music library');
  document.getElementById('view-music').classList.add('active');
  await sleep(20);
  check(!document.getElementById('wm-ps3-controls').hidden, 'Overlay returns when the library is active'); count++;

  // 9. Desactivar la opción oculta el overlay y persiste el estado.
  settingsList();
  await sleep(20);
  document.querySelector('.wm-ps3-controls-row').click();
  await sleep(20);
  check(calls.join(',') === 'set:true,set:false', 'Toggling again persists disabled state');
  check(document.getElementById('wm-ps3-controls').hidden, 'Disabling hides the overlay'); count++;

  document.getElementById('result').textContent = 'PASS: ' + count + ' PS3 controls scenarios';
} catch (error) { document.getElementById('result').textContent = 'FAIL: ' + error.stack; }
})();
</script>`);
try {
  const chrome = spawnSync(process.env.WALKMAN_TEST_CHROME || 'google-chrome', [
    '--headless', '--no-sandbox', '--disable-gpu', '--no-first-run',
    '--virtual-time-budget=15000',
    '--user-data-dir=' + path.join(directory, 'profile'), '--dump-dom', 'file://' + fixture
  ], { encoding: 'utf8', timeout: 30000, maxBuffer: 2 * 1024 * 1024 });
  if (chrome.error) throw chrome.error;
  const result = (chrome.stdout.match(/<pre id="result">([^<]*)<\/pre>/) || [])[1];
  if (chrome.status !== 0 || !result || !result.startsWith('PASS:')) {
    throw new Error(result || chrome.stderr);
  }
  console.log(result);
} finally {
  fs.rmSync(directory, { recursive: true, force: true });
}
