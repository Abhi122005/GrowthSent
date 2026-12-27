const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {runInNewContext} = require('node:vm');

const launcher = readFileSync(join(__dirname, '../growthsent_mcp/embed.js'), 'utf8');
const css = readFileSync(join(__dirname, '../growthsent_mcp/launcher.css'), 'utf8');

function harness(width = 1200, height = 800) {
  const nodes = [];
  function element(tag) {
    const e = {
      tag, attrs: {}, events: {}, children: [], style: {}, className: '', textContent: '',
      setAttribute(k, v) { this.attrs[k] = v; },
      addEventListener(k, f) { this.events[k] = f; },
      append(...children) { this.children.push(...children); },
      attachShadow() { return element('shadow-root'); },
      insertBefore(child, before) { this.children.splice(this.children.indexOf(before), 0, child); },
      focus() {},
      getBoundingClientRect() {
        const left = parseFloat(this.style.left) || width - 196;
        const top = parseFloat(this.style.top) || height - 62;
        return {left, top, width: 180, height: 46};
      },
    };
    nodes.push(e);
    return e;
  }
  const window = element('window');
  window.innerWidth = width; window.innerHeight = height;
  const document = {
    currentScript: {src: 'https://desk.example/p/1234/embed.js',
      getAttribute: k => k === 'data-config' ? '{}' : null},
    body: element('body'), createElement: element, querySelector: () => null,
  };
  runInNewContext(launcher, {document, window, location: {pathname: '/dashboard'}, URL, URLSearchParams});
  const host = nodes.find(e => e.attrs['data-growthsent-launcher'] !== undefined);
  const handle = nodes.find(e => e.className === 'handle');
  const toggle = nodes.find(e => e.tag === 'button' && e !== handle);
  return {nodes, window, host, handle, toggle};
}
const event = extra => ({preventDefault() {}, ...extra});

test('desktop drag moves and clamps the launcher inside the viewport', () => {
  const {host, handle} = harness();
  handle.events.pointerdown(event({button: 0, pointerId: 1, clientX: 1010, clientY: 744}));
  handle.events.pointermove(event({pointerId: 1, clientX: 5000, clientY: -500}));
  assert.equal(host.style.left, '1012px'); // 1200 - 180 - 8 margin
  assert.equal(host.style.top, '8px');
  assert.equal(host.style.right, 'auto');
  handle.events.pointerup(event({pointerId: 1}));
});

test('keyboard arrows move, shift moves further, Home and double-click reset', () => {
  const {host, handle} = harness();
  handle.events.keydown(event({key: 'ArrowLeft'}));
  assert.equal(host.style.left, '988px');
  handle.events.keydown(event({key: 'ArrowUp', shiftKey: true}));
  assert.equal(host.style.top, '674px');
  handle.events.keydown(event({key: 'Home'}));
  assert.equal(host.style.left, '');
  assert.equal(host.style.bottom, '');
  handle.events.keydown(event({key: 'ArrowLeft'}));
  handle.events.dblclick(event({}));
  assert.equal(host.style.left, '');
});

test('resize clamps on desktop and restores mobile anchoring', () => {
  const x = harness();
  x.handle.events.keydown(event({key: 'ArrowLeft'}));
  x.window.innerWidth = 800; x.window.innerHeight = 500;
  x.window.events.resize();
  assert.equal(x.host.style.left, '612px');
  assert.equal(x.host.style.top, '446px');
  x.window.innerWidth = 390;
  x.window.events.resize();
  assert.equal(x.host.style.left, '');
  assert.match(css, /@media \(max-width:640px\)\{\.handle\{display:none\}\}/);
});

test('mobile ignores drag and keyboard, toggle still opens sandboxed panel', () => {
  const {nodes, host, handle, toggle} = harness(390, 844);
  handle.events.pointerdown(event({button: 0, pointerId: 1, clientX: 200, clientY: 800}));
  handle.events.pointermove(event({pointerId: 1, clientX: 50, clientY: 50}));
  handle.events.keydown(event({key: 'ArrowLeft'}));
  assert.equal(host.style.left, undefined);
  toggle.events.click();
  const frame = nodes.find(e => e.tag === 'iframe');
  assert.ok(frame);
  assert.match(frame.attrs.sandbox, /allow-scripts/);
  assert.equal(toggle.attrs['aria-expanded'], 'true');
});
