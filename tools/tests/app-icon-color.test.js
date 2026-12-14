// Run: node tools/tests/app-icon-color.test.js (requires Google Chrome).
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const script = fs.readFileSync(path.join(__dirname, '../../app/src/main/assets/app-icon-color.js'), 'utf8');
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'walkman-iconc-test-'));
const fixture = path.join(directory, 'test.html');
fs.writeFileSync(fixture, `<!doctype html><body>
<pre id="result">RUNNING</pre>
<div id="items-container">
  <button type="button" class="list-item ps3-settings-row" data-ps3-setting="display">Ajustes de pantalla</button>
</div>
<section id="ps3-settings-content" hidden>
  <h2 id="ps3-settings-panel-title"></h2>
  <div id="ps3-settings-panel-body"></div>
</section>
<div id="list-view"></div>
<script>
const iconScript = ${JSON.stringify(script)};
const COLORS = [
  { id: 'purple', label: 'Púrpura', color: '#BF4DBF' },
  { id: 'red', label: 'Rojo', color: '#FF453A' },
  { id: 'orange', label: 'Naranja', color: '#FF9F0A' },
  { id: 'yellow', label: 'Amarillo', color: '#FFD60A' },
  { id: 'green', label: 'Verde', color: '#30D158' },
  { id: 'cyan', label: 'Cian', color: '#64D2FF' },
  { id: 'blue', label: 'Azul', color: '#0A84FF' },
  { id: 'indigo', label: 'Índigo', color: '#5E5CE6' },
  { id: 'pink', label: 'Rosa', color: '#FF375F' },
  { id: 'white', label: 'Blanco', color: '#F2F2F7' }
];
let current = 'purple';
let calls = [];
window.AndroidBridge = {
  listIconColors() { return JSON.stringify(COLORS); },
  getIconColor() { return current; },
  setIconColor(id) { current = id; calls.push(id); }
};
function check(condition, message) { if (!condition) throw new Error(message); }
const sleep = ms => new Promise(r => setTimeout(r, ms));
function runScript() { eval(iconScript); }
function resetScript() {
  delete window.__wmIconColorEmbedded;
  const g = document.getElementById('wm-icon-color-group');
  if (g) g.remove();
}
function menu() {
  const m = document.createElement('div');
  m.className = 'settings-menu';
  m.innerHTML = '<div class="settings-group"><div class="settings-group-label">Idioma</div></div>'
    + '<button class="settings-section-btn" type="button">Personalización</button>';
  return m;
}
(async () => {
try {
  let count = 0;

  // 1. Sin el menú de Ajustes en el DOM no se inyecta nada.
  runScript();
  await sleep(100);
  check(!document.getElementById('wm-icon-color-group'), 'No group without settings menu'); count++;

  // 2. Cuando aparece el menú (reintentos), la opción se inyecta antes del
  //    primer botón de sección.
  const m = menu();
  document.body.append(m);
  await sleep(900);
  const g = document.getElementById('wm-icon-color-group');
  check(g, 'Group appears once the settings menu exists'); count++;
  check(g.previousElementSibling && g.previousElementSibling.className === 'settings-group'
    && g.nextElementSibling && g.nextElementSibling.classList.contains('settings-section-btn'),
    'Group is inserted before the section buttons'); count++;

  // 3. Renderiza una muestra por color con etiqueta y estado inicial activo.
  const buttons = g.querySelectorAll('button');
  check(buttons.length === COLORS.length, 'One swatch per color'); count++;
  check(buttons[0].classList.contains('active')
    && !buttons[1].classList.contains('active'), 'Saved color starts active'); count++;
  check(buttons[6].getAttribute('aria-label') === 'Icono Azul'
    && buttons[6].style.background.includes('10, 132, 255'), 'Swatches carry label and color'); count++;
  check(g.querySelector('#wm-icon-color-hint').textContent.includes('launcher'),
    'Hint mentions the launcher'); count++;

  // 4. Al tocar una muestra se persiste, se marca activa y se avisa.
  buttons[6].click();
  await sleep(20);
  check(calls.join(',') === 'blue', 'Clicking a swatch persists the choice'); count++;
  check(buttons[6].classList.contains('active') && !buttons[0].classList.contains('active'),
    'Active mark follows the selection'); count++;
  check(g.querySelector('#wm-icon-color-hint').textContent.includes('Azul'),
    'Hint confirms the new color'); count++;

  // 5. Re-ejecutar el script no duplica el grupo.
  runScript();
  await sleep(100);
  check(document.querySelectorAll('#wm-icon-color-group').length === 1,
    'Re-running the script does not duplicate the group'); count++;

  // 6. Sin puente AndroidBridge no falla ni inyecta.
  resetScript();
  const savedBridge = window.AndroidBridge;
  delete window.AndroidBridge;
  runScript();
  await sleep(600);
  check(!document.getElementById('wm-icon-color-group'), 'No bridge means no injection'); count++;
  window.AndroidBridge = savedBridge;

  // 7. Lista de colores vacía: no se inyecta un grupo inútil.
  resetScript();
  window.AndroidBridge.listIconColors = () => '[]';
  runScript();
  await sleep(600);
  check(!document.getElementById('wm-icon-color-group'), 'Empty palette means no injection'); count++;

  // 8. Tema PS3-XMB: la fila «Color del icono» aparece en la lista de
  //    Ajustes del servidor (#items-container) con su data-ps3-setting.
  resetScript();
  window.AndroidBridge.listIconColors = () => JSON.stringify(COLORS);
  // Simulación del mecanismo de ps3-theme.js (el servidor real define esto
  // en el ámbito global): montar/devolver el panel de ajustes.
  window.ps3EmbeddedSettings = null;
  window.restorePS3SettingsPanel = function () {
    if (!window.ps3EmbeddedSettings) return;
    window.ps3EmbeddedSettings.nodes.forEach(function (entry) {
      entry.placeholder.parentNode.insertBefore(entry.node, entry.placeholder);
      entry.placeholder.remove();
      entry.node.classList.remove('ps3-embedded-settings', 'open');
    });
    window.ps3EmbeddedSettings = null;
  };
  window.closePS3SettingsPanel = function () {
    var key = window.ps3EmbeddedSettings && window.ps3EmbeddedSettings.key;
    window.restorePS3SettingsPanel();
    document.getElementById('ps3-settings-content').hidden = true;
    document.getElementById('list-view').classList.remove('ps3-settings-panel-open');
    var row = document.querySelector('#items-container .ps3-settings-row[data-ps3-setting="' + key + '"]');
    if (row) { row.classList.add('ps3-selected'); row.tabIndex = 0; }
  };
  document.body.dataset.theme = 'ps3';
  runScript();
  await sleep(200);
  const xmbRow = document.querySelector('.wm-icon-color-xmb-row');
  check(xmbRow, 'XMB row appears in the settings list'); count++;
  check(xmbRow && xmbRow.dataset.ps3Setting === 'iconColor',
    'XMB row carries data-ps3-setting'); count++;
  check(document.getElementById('items-container').firstElementChild === xmbRow,
    'XMB row is inserted at the top of the list'); count++;
  check(xmbRow && /Azul/.test(xmbRow.querySelector('.list-item-title').textContent),
    'XMB row title shows the current color'); count++;

  // 9. Al pulsar la fila (con ✕), el grupo se incrusta en el panel XMB
  //    reutilizando el mecanismo del servidor.
  calls.length = 0;
  xmbRow.classList.add('ps3-selected');
  xmbRow.click();
  const g2 = document.getElementById('wm-icon-color-group');
  check(g2 && g2.closest('#ps3-settings-panel-body') ===
    document.getElementById('ps3-settings-panel-body'),
    'Group is embedded in the XMB panel body'); count++;
  check(g2 && g2.classList.contains('ps3-embedded-settings') && g2.classList.contains('open'),
    'Group carries the embedded classes'); count++;
  check(!document.getElementById('ps3-settings-content').hidden
    && document.getElementById('list-view').classList.contains('ps3-settings-panel-open'),
    'XMB panel is shown'); count++;
  check(window.ps3EmbeddedSettings && window.ps3EmbeddedSettings.key === 'iconColor'
    && window.ps3EmbeddedSettings.nodes.length === 1,
    'ps3EmbeddedSettings registered for back handling'); count++;
  check(!document.querySelector('#items-container .ps3-selected'),
    'No row selected while the panel is open'); count++;
  check(document.activeElement && document.activeElement.classList.contains('wm-icon-color-swatch'),
    'First swatch receives focus'); count++;

  // 10. Las flechas del D-pad mueven el foco entre muestras.
  const swatches = g2.querySelectorAll('button.wm-icon-color-swatch');
  swatches[0].focus();
  swatches[0].dispatchEvent(new KeyboardEvent('keydown',
    { key: 'ArrowRight', bubbles: true, cancelable: true }));
  check(document.activeElement === swatches[1], 'Arrow moves focus to the next swatch'); count++;
  swatches[1].dispatchEvent(new KeyboardEvent('keydown',
    { key: 'ArrowLeft', bubbles: true, cancelable: true }));
  check(document.activeElement === swatches[0], 'ArrowLeft moves focus back'); count++;

  // 11. Elegir un color desde el panel persiste y actualiza el título de la fila.
  swatches[4].click();
  await sleep(20);
  check(calls.join(',') === 'green', 'Swatch click inside the panel persists'); count++;
  check(/Verde/.test(xmbRow.querySelector('.list-item-title').textContent),
    'XMB row title follows the new color'); count++;

  // 12. Cerrar (Atrás/Escape/✕) devuelve el grupo a .settings-menu y
  //     re-selecciona la fila.
  window.closePS3SettingsPanel();
  check(g2.closest('#ps3-settings-panel-body') === null
    && g2.closest('.settings-menu') !== null
    && !g2.classList.contains('ps3-embedded-settings'),
    'Close returns the group to the settings menu'); count++;
  check(xmbRow.classList.contains('ps3-selected'), 'Close re-selects the XMB row'); count++;

  // 13. openPS3Settings() reconstruye la lista con replaceChildren(): el
  //     observador debe reinjectar la fila.
  const items = document.getElementById('items-container');
  items.replaceChildren();
  await sleep(50);
  check(!document.querySelector('.wm-icon-color-xmb-row'),
    'Row disappears with the rebuilt list'); count++;
  const fresh = document.createElement('button');
  fresh.type = 'button';
  fresh.className = 'list-item ps3-settings-row';
  fresh.dataset.ps3Setting = 'sound';
  items.appendChild(fresh);
  await sleep(50);
  const rebuiltRow = document.querySelector('.wm-icon-color-xmb-row');
  check(rebuiltRow && rebuiltRow !== xmbRow, 'Row is re-injected after rebuild'); count++;
  rebuiltRow.click();
  check(g2.closest('#ps3-settings-panel-body') !== null,
    'Rebuilt row embeds the group again'); count++;
  window.closePS3SettingsPanel();

  // 14. Respaldo: si el servidor cambia el interior de su panel, la fila
  //     recorre los colores en cada toque.
  const savedRestore = window.restorePS3SettingsPanel;
  delete window.restorePS3SettingsPanel;
  calls.length = 0;
  rebuiltRow.click();
  await sleep(20);
  check(calls.join(',') === 'cyan', 'Fallback cycles to the next color'); count++;
  check(/Cian/.test(rebuiltRow.querySelector('.list-item-title').textContent),
    'Fallback updates the row title'); count++;
  window.restorePS3SettingsPanel = savedRestore;

  document.getElementById('result').textContent = 'PASS: ' + count + ' icon color scenarios';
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