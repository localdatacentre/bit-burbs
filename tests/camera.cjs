const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
function section(start, end) {
  const first = html.indexOf(start);
  const last = html.indexOf(end, first + start.length);
  assert.ok(first >= 0 && last > first, `Missing camera source between ${start} and ${end}`);
  return html.slice(first, last);
}

const bounds = {left: 21, top: 30, width: 400, height: 700};
const handlers = new Map();
let layoutReads = 0, now = 0;
function element(id) {
  return {
    dataset: {}, setPointerCapture() {}, setAttribute() {}, after() {}, append() {},
    addEventListener(type, handler) { handlers.set(id + type, handler); },
    getBoundingClientRect() {
      layoutReads++;
      return id === '#nav' ? {top: bounds.top + 600} : bounds;
    }
  };
}
const camera = {cx: 140, cy: -150, z: 2.8};
const game = vm.createContext({
  V: camera, cv: element('#game'), overlay: element('#gameOverlay'), $: element, TW: 64, TH: 32, N: 192,
  performance: {now: () => now}, setTimeout, clearTimeout,
  clamp: (n, min, max) => Math.min(max, Math.max(min, n)),
  window: {addEventListener() {}, navigator: {}, matchMedia: () => ({matches: false}),
    visualViewport: {...bounds, offsetLeft: bounds.left, offsetTop: bounds.top}},
  directions: [[1,0],[0,1],[-1,0],[0,-1]],
  document: {addEventListener() {}, createElement: element, createElementNS: (_namespace, name) => element(name), documentElement: {style: {setProperty() {}}}}
});
const run = code => vm.runInContext(code, game);
run('let W=0,H=0,DPR=1,ROT=0,hudBottom=80,camAnim=null,placing=null; function layoutUI() {}');
run(section('function rotXY(', 'const vdepth') +
    section('let mapCenterY=', '/* ================= primitives') +
    section('let announcedScene=', 'function followPatrol(') +
    section('const pointers = new Map()', 'function pickTile(') +
    section("$('#zin').addEventListener", '/* ================= loop'));
run('resize()');
const {screenToWorld, stepZoomAnim} = game;
function sameWorldPoint(a, b) {
  assert.ok(Math.abs(a.x - b.x) < 1e-9 && Math.abs(a.y - b.y) < 1e-9,
    `World point moved from ${JSON.stringify(a)} to ${JSON.stringify(b)}`);
}
function pointer(type, id, x, y) {
  handlers.get('#game' + type)({type, target: game.cv, pointerId: id, clientX: x + bounds.left, clientY: y + bounds.top});
}
function finishZoom() {
  now += 200;
  stepZoomAnim();
}
layoutReads = 0;
const buttonFocus = screenToWorld(200, 340); // Midpoint of the HUD (80) and navigation (600).
handlers.get('#zinclick')();
finishZoom();
assert.equal(camera.z, 3.2);
sameWorldPoint(buttonFocus, screenToWorld(200, 340));
handlers.get('#zoutclick')();
finishZoom();
assert.equal(camera.z, 2.8);

const pinchFocus = screenToWorld(140, 200);
pointer('pointerdown', 1, 120, 200);
pointer('pointerdown', 2, 160, 200);
pointer('pointermove', 2, 360, 200);
assert.equal(camera.z, 4);
sameWorldPoint(pinchFocus, screenToWorld(240, 200));
pointer('pointerup', 2, 360, 200);
pointer('pointerup', 1, 120, 200);

handlers.get('#zoutclick')();
handlers.get('#zoutclick')();
finishZoom();
assert.equal(camera.z, 2.8);
const wheelFocus = screenToWorld(75, 220);
for (let i = 0; i < 10; i++) {
  handlers.get('#gamewheel')({clientX: 75 + bounds.left, clientY: 220 + bounds.top,
    deltaY: -100, preventDefault() {}});
}
assert.equal(camera.z, 4);
sameWorldPoint(wheelFocus, screenToWorld(75, 220));

const startX = camera.cx;
pointer('pointerdown', 3, 80, 200);
for (let x = 90; x <= 220; x += 5) pointer('pointermove', 3, x, 200);
pointer('pointerup', 3, 220, 200);
assert.equal(camera.cx, startX + 140);
assert.equal(layoutReads, 0, 'Map input should use the canvas and HUD geometry cached by resize');
// A standalone iPhone can report 879 drawable pixels on its 926px screen.
game.window.navigator.standalone = true;
game.window.screen = {width:428, height:926};
game.window.visualViewport = {width:428, height:879, offsetLeft:0, offsetTop:0};
game.getComputedStyle = () => ({getPropertyValue: () => '47px'});
assert.equal(game.readGameViewport().height, 879, 'Keep the camera inside the playable viewport');
assert.equal(game.readGameViewport().outsideBottom, 47, 'The system strip already provides clearance');
game.window.visualViewport.height = 926;
assert.equal(game.readGameViewport().outsideBottom, 0, 'An edge-to-edge app still reserves its gesture inset');
game.window.visualViewport.height = 610;
assert.equal(game.readGameViewport().outsideBottom, 0, 'Keyboard space is not the system strip');
game.window.navigator.standalone = false;
game.window.visualViewport.height = 879;
assert.equal(game.readGameViewport().outsideBottom, 0, 'Safari manages its own browser chrome');
console.log('Camera controls and standalone viewport bounds passed.');
