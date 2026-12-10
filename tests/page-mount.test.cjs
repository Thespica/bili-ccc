const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

const source = readFileSync(path.join(__dirname, '..', 'bili-ccc.user.js'), 'utf8');

test('the Bilibili toolbar stays untouched until hydration, including after a root replacement', () => {
  let serverRendered = true;
  let notify;
  let observation;
  let scheduled;
  const placements = [];
  const wrapper = {};
  class Element {
    closest(selector) {
      return selector === '[data-server-rendered]' && serverRendered ? this : null;
    }
    before(node) {
      placements.push(this);
      node.nextElementSibling = this;
    }
  }
  let anchor = new Element();
  const document = {
    body: {}, readyState: 'complete', addEventListener() {},
    querySelector: selector => selector === '.bili-ccc-video-button-wrap' ? wrapper : null,
    querySelectorAll: selector => selector.endsWith('.video-tool-more') ? [anchor] : [],
  };
  // Start with a floating playback button. Moving it into the native toolbar
  // before hydration changes the same child list as inserting a new button.
  vm.runInNewContext(source, {
    navigator: { platform: '' }, crypto: { randomUUID: () => 'test' }, Element,
    location: new URL('https://www.bilibili.com/list/watchlater?bvid=BV17x411w7KC'),
    URLSearchParams, document, window: { addEventListener() {} },
    GM_addStyle() {}, GM_registerMenuCommand() {}, GM_getValue: (_key, value) => value,
    MutationObserver: class {
      constructor(callback) { notify = callback; }
      observe(_body, options) { observation = options; }
    },
    clearTimeout() {}, setInterval() {},
    setTimeout(callback) { scheduled = callback; return 1; },
  });
  function flush() {
    assert.equal(typeof scheduled, 'function');
    const callback = scheduled;
    scheduled = null;
    callback();
  }
  function hydrate() {
    serverRendered = false;
    assert.ok(observation.attributeFilter.includes('data-server-rendered'));
    notify([{ type: 'attributes', target: anchor, attributeName: 'data-server-rendered' }]);
    flush();
  }

  flush();
  assert.deepEqual(placements, []);
  assert.equal(scheduled, null);
  hydrate();
  assert.deepEqual(placements, [anchor]);

  const previousAnchor = anchor;
  anchor = new Element();
  serverRendered = true;
  notify([{ type: 'childList', target: anchor, removedNodes: [previousAnchor], addedNodes: [anchor] }]);
  flush();
  assert.deepEqual(placements, [previousAnchor]);
  hydrate();
  assert.deepEqual(placements, [previousAnchor, anchor]);
});
