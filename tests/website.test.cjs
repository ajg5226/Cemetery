const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const { JSDOM, VirtualConsole } = require('jsdom');

const siteRoot = path.resolve(__dirname, '../birdsboro-website-production');
const source = fs.readFileSync(path.join(siteRoot, 'index.html'), 'utf8');
const contactEndpoint = 'https://formspree.io/f/mvgjozzb';
const resourceEndpoint = 'https://formspree.io/f/mdkroayp';

// No external resources are loaded. Every fetch and download is intercepted.
async function fixture(t, options = {}) {
  const requests = [];
  const downloads = [];
  const scriptErrors = [];
  const mediaQueries = new Map();
  const console = new VirtualConsole();
  console.on('jsdomError', error => scriptErrors.push(error));
  const dom = new JSDOM(source, {
    url: 'https://birdsborocemetery.com/',
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    virtualConsole: console,
    beforeParse(window) {
      window.innerWidth = options.width || 390;
      window.scrollTo = () => {};
      window.matchMedia = query => {
        if (!mediaQueries.has(query)) {
          const listeners = new Set();
          const media = {
            media: query,
            get matches() {
              if (query.includes('prefers-reduced-motion')) return false;
              const max = query.match(/max-width:\s*(\d+)px/);
              const min = query.match(/min-width:\s*(\d+)px/);
              return (!max || window.innerWidth <= Number(max[1])) &&
                (!min || window.innerWidth >= Number(min[1]));
            },
            addListener(listener) { listeners.add(listener); },
            removeListener(listener) { listeners.delete(listener); },
            addEventListener(type, listener) { if (type === 'change') listeners.add(listener); },
            removeEventListener(type, listener) { if (type === 'change') listeners.delete(listener); },
          };
          mediaQueries.set(query, { media, listeners });
        }
        return mediaQueries.get(query).media;
      };
      // jsdom has no layout. Supply only visibility for keyboard focus filtering;
      // responsive appearance is checked separately in the real browser.
      window.HTMLElement.prototype.getClientRects = function () {
        return this.closest('[hidden]') ? [] : [{ x: 0, y: 0, width: 10, height: 10 }];
      };
      window.fetch = async (url, init) => {
        requests.push({ url, init });
        if (!options.fetch) throw new Error('Unexpected fetch in offline test');
        return options.fetch(url, init);
      };
      window.HTMLAnchorElement.prototype.click = function () {
        downloads.push({ href: this.href, filename: this.download });
      };
      if (options.fastTimeouts) {
        const original = window.setTimeout.bind(window);
        window.setTimeout = (callback, delay, ...args) =>
          original(callback, delay >= 10000 ? 0 : delay, ...args);
      }
    },
  });
  t.after(() => dom.window.close());
  if (dom.window.document.readyState === 'loading') {
    await new Promise(resolve => dom.window.document.addEventListener('DOMContentLoaded', resolve, { once: true }));
  }
  assert.deepEqual(scriptErrors, [], 'page initialization must not throw');
  function resizeTo(width) {
    const previous = new Map([...mediaQueries].map(([query, value]) => [query, value.media.matches]));
    dom.window.innerWidth = width;
    for (const [query, { media, listeners }] of mediaQueries) {
      if (previous.get(query) !== media.matches) {
        for (const listener of listeners) listener({ matches: media.matches, media: query });
      }
    }
    dom.window.dispatchEvent(new dom.window.Event('resize'));
  }
  return { window: dom.window, document: dom.window.document, requests, downloads, resizeTo };
}

function fillContact(document) {
  document.getElementById('contactName').value = 'Website QA';
  document.getElementById('contactEmail').value = 'qa@example.invalid';
  document.getElementById('contactMessage').value = 'Offline regression test only.';
}

function fillResource(document) {
  document.getElementById('modalName').value = 'Website QA';
  document.getElementById('modalEmail').value = 'qa@example.invalid';
}

function submitEvent(form) {
  return { preventDefault() {}, target: form, currentTarget: form };
}

test('shipped scripts, structured data, and same-origin assets are valid', () => {
  const dom = new JSDOM(source);
  try {
    const { document } = dom.window;
    for (const script of document.querySelectorAll('script')) {
      if (script.type === 'application/ld+json') JSON.parse(script.textContent);
      else if (!script.src) new vm.Script(script.textContent);
    }
    const ids = [...document.querySelectorAll('[id]')].map(element => element.id);
    assert.equal(new Set(ids).size, ids.length, 'element IDs must be unique');
    const references = new Set();
    for (const element of document.querySelectorAll('[src], [href]')) {
      for (const attribute of ['src', 'href']) {
        const value = element.getAttribute(attribute);
        if (value) references.add(value);
      }
    }
    for (const match of source.matchAll(/url\(\s*(['"]?)(.*?)\1\s*\)/g)) references.add(match[2]);
    for (const match of source.matchAll(/file:\s*['"]([^'"]+)['"]/g)) references.add(match[1]);
    const manifest = JSON.parse(fs.readFileSync(path.join(siteRoot, 'manifest.json'), 'utf8'));
    for (const icon of manifest.icons) references.add(icon.src);
    for (const reference of references) {
      if (reference.startsWith('#')) {
        if (reference.length > 1) assert.ok(document.getElementById(reference.slice(1)), `missing anchor ${reference}`);
        continue;
      }
      const url = new URL(reference, 'https://birdsborocemetery.com/');
      if (url.origin !== 'https://birdsborocemetery.com') continue;
      const relative = decodeURIComponent(url.pathname).replace(/^\//, '');
      if (relative) assert.ok(fs.existsSync(path.join(siteRoot, relative)), `missing local asset ${reference}`);
    }
  } finally {
    dom.window.close();
  }
});

test('forms provide POST fallbacks and required message validation without JavaScript', () => {
  const dom = new JSDOM(source);
  try {
    const { document } = dom.window;
    for (const [id, endpoint] of [['contactForm', contactEndpoint], ['modalForm', resourceEndpoint]]) {
      const form = document.getElementById(id);
      assert.equal(form.method.toLowerCase(), 'post');
      assert.equal(form.action, endpoint);
    }
    assert.equal(document.getElementById('contactMessage').required, true);
    for (const id of ['contactName', 'contactEmail', 'contactMessage']) {
      const field = document.getElementById(id);
      assert.ok((field.getAttribute('aria-describedby') || '').split(/\s+/).includes(`${id}Error`));
    }
  } finally {
    dom.window.close();
  }
});

test('invalid contact input stays on the page without sending a request', async t => {
  const { window, document, requests } = await fixture(t);
  await window.handleSubmit(submitEvent(document.getElementById('contactForm')));
  assert.equal(requests.length, 0);
  assert.equal(document.getElementById('contactName').getAttribute('aria-invalid'), 'true');
  assert.equal(document.activeElement.id, 'contactName');
});

test('successful contact submission posts once and displays confirmation', async t => {
  const { window, document, requests } = await fixture(t, { fetch: async () => ({ ok: true }) });
  fillContact(document);
  await window.handleSubmit(submitEvent(document.getElementById('contactForm')));
  assert.equal(requests.length, 1);
  assert.equal(requests[0].url, contactEndpoint);
  assert.equal(requests[0].init.method, 'POST');
  assert.equal(requests[0].init.body.get('message'), 'Offline regression test only.');
  assert.match(document.getElementById('contactStatus').textContent, /received|sent|thank you/i);
});

test('repeated contact submits while pending send only one request', async t => {
  let resolveRequest;
  const { window, document, requests } = await fixture(t, {
    fetch: () => new Promise(resolve => { resolveRequest = resolve; }),
  });
  fillContact(document);
  const form = document.getElementById('contactForm');
  const firstSubmission = window.handleSubmit(submitEvent(form));
  await window.handleSubmit(submitEvent(form));
  assert.equal(requests.length, 1);
  resolveRequest({ ok: true });
  await firstSubmission;
  assert.equal(form.querySelector('button[type="submit"]').disabled, false);
});

for (const [label, fetch] of [
  ['server rejection', async () => ({ ok: false, status: 500 })],
  ['network failure', async () => { throw new TypeError('Network unavailable'); }],
]) {
  test(`contact ${label} preserves the message and enables retry`, async t => {
    const { window, document } = await fixture(t, { fetch });
    fillContact(document);
    const form = document.getElementById('contactForm');
    await window.handleSubmit(submitEvent(form));
    assert.equal(document.getElementById('contactMessage').value, 'Offline regression test only.');
    assert.equal(form.querySelector('button[type="submit"]').disabled, false);
    assert.match(document.getElementById('contactStatus').textContent, /try|unable|could|error|failed/i);
    assert.doesNotMatch(document.getElementById('contactStatus').textContent, /we.ve received/i);
  });
}

test('a stalled contact request times out and leaves the form usable', { timeout: 3000 }, async t => {
  let signal;
  const { window, document } = await fixture(t, {
    fastTimeouts: true,
    fetch: (_url, init) => new Promise((_resolve, reject) => {
      signal = init.signal;
      signal.addEventListener('abort', () => reject(Object.assign(new Error('Timed out'), { name: 'AbortError' })), { once: true });
    }),
  });
  fillContact(document);
  const form = document.getElementById('contactForm');
  await window.handleSubmit(submitEvent(form));
  assert.equal(signal.aborted, true);
  assert.equal(form.querySelector('button[type="submit"]').disabled, false);
  assert.equal(document.getElementById('contactMessage').value, 'Offline regression test only.');
  assert.match(document.getElementById('contactStatus').textContent, /time|try|unable|could/i);
});

test('reopening resource downloads retains working fields and targets the selected guide', async t => {
  const { window, document, requests, downloads } = await fixture(t, { fetch: async () => ({ ok: true }) });
  for (const [key, filename] of [
    ['understanding-grief', 'Understanding-Grief-Guide.pdf'],
    ['honoring-loved-one', 'Honoring-Your-Loved-One.pdf'],
    ['first-steps', 'First-Steps-After-Loss.pdf'],
    ['pre-planning', 'Pre-Planning-Guide.pdf'],
  ]) {
    window.openModal(key);
    fillResource(document);
    const form = document.getElementById('modalForm');
    assert.equal(document.getElementById('resourceType').value, key);
    await window.handleDownload(submitEvent(form));
    assert.ok(document.getElementById('modalName'), 'download must preserve the reusable form');
    assert.ok(form.querySelector('button[type="submit"]'));
    assert.match(document.getElementById('modalDownloadLink').href, new RegExp(filename.replaceAll('.', '\\.')));
    assert.equal(document.getElementById('modalDownloadLink').hidden, false);
    assert.ok(downloads.some(download => download.href.endsWith(filename)), `download ${filename}`);
    window.closeModal();
  }
  assert.equal(requests.length, 4);
  assert.ok(requests.every(request => request.url === resourceEndpoint && request.init.method === 'POST'));
});

test('failed resource notification keeps a direct download available and reports the failure', async t => {
  const { window, document, downloads } = await fixture(t, { fetch: async () => ({ ok: false, status: 503 }) });
  window.openModal('understanding-grief');
  fillResource(document);
  await window.handleDownload(submitEvent(document.getElementById('modalForm')));
  assert.equal(document.getElementById('modalDownloadLink').hidden, false);
  assert.ok(downloads.some(download => download.href.endsWith('Understanding-Grief-Guide.pdf')));
  assert.match(document.getElementById('modalStatus').textContent, /unable|could|failed|not|try/i);
  assert.equal(document.querySelector('#modalForm button[type="submit"]').disabled, false);
});

test('closing and reopening a resource ignores the previous request result', async t => {
  let resolveRequest;
  const { window, document } = await fixture(t, {
    fetch: () => new Promise(resolve => { resolveRequest = resolve; }),
  });
  window.openModal('understanding-grief');
  fillResource(document);
  const firstSubmission = window.handleDownload(submitEvent(document.getElementById('modalForm')));
  window.closeModal();
  window.openModal('first-steps');
  const freshStatus = document.getElementById('modalStatus').textContent;
  resolveRequest({ ok: true });
  await firstSubmission;
  assert.equal(document.getElementById('resourceType').value, 'first-steps');
  assert.equal(document.getElementById('modalStatus').textContent, freshStatus);
  assert.equal(document.getElementById('modalOverlay').hidden, false);
  assert.equal(document.querySelector('#modalForm button[type="submit"]').disabled, false);
});

test('resource dialog manages focus and Escape returns it to the trigger', async t => {
  const { window, document } = await fixture(t);
  const trigger = document.querySelector('[onclick="openModal(\'understanding-grief\')"]');
  trigger.focus();
  trigger.click();
  const dialog = document.querySelector('#modalOverlay [role="dialog"]');
  assert.equal(dialog.getAttribute('aria-modal'), 'true');
  assert.ok(dialog.contains(document.activeElement));
  document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  assert.equal(document.getElementById('modalOverlay').hidden, true);
  assert.equal(document.activeElement, trigger);
});

test('Tab and Shift+Tab stay within the active resource dialog', async t => {
  const { window, document } = await fixture(t);
  window.openModal('understanding-grief');
  const first = document.querySelector('#modalOverlay .modal-close');
  const last = document.getElementById('modalDownloadLink');
  last.focus();
  document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
  assert.equal(document.activeElement, first);
  document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true }));
  assert.equal(document.activeElement, last);
});

test('mobile navigation hides closed links and unlocks scrolling on desktop resize', async t => {
  const { window, document, resizeTo } = await fixture(t);
  const menu = document.getElementById('mobileMenu');
  const toggle = document.getElementById('mobileToggle');
  assert.equal(menu.hidden, true);
  window.toggleMenu();
  assert.equal(menu.hidden, false);
  assert.equal(toggle.getAttribute('aria-expanded'), 'true');
  assert.equal(document.body.style.overflow, 'hidden');
  resizeTo(1024);
  assert.equal(menu.hidden, true);
  assert.equal(toggle.getAttribute('aria-expanded'), 'false');
  assert.equal(document.body.style.overflow, '');
});
