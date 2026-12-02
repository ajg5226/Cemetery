const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const { JSDOM, VirtualConsole } = require('jsdom');

const siteRoot = path.resolve(__dirname, '../birdsboro-website-production');
const source = fs.readFileSync(path.join(siteRoot, 'index.html'), 'utf8');
const siteOrigin = 'https://birdsborocemetery.com';
const contactEndpoint = 'https://formspree.io/f/mvgjozzb';

// No external resources are loaded. Form requests are intercepted; only local
// fragment navigation is exercised, so these tests cannot send messages.
async function fixture(t, options = {}) {
  const requests = [];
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
  return { window: dom.window, document: dom.window.document, requests, resizeTo };
}

function fillContact(document) {
  document.getElementById('contactName').value = 'Website QA';
  document.getElementById('contactEmail').value = 'qa@example.invalid';
  document.getElementById('contactMessage').value = 'Offline regression test only.';
}

function submitEvent(form) {
  return { preventDefault() {}, target: form, currentTarget: form };
}

function shippedFiles(directory = siteRoot) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const filename = path.join(directory, entry.name);
    return entry.isDirectory() ? shippedFiles(filename) : [filename];
  });
}

function pageURL(filename) {
  return new URL(path.relative(siteRoot, filename).split(path.sep).join('/'), `${siteOrigin}/`);
}

function localFile(url) {
  const filename = path.join(siteRoot, decodeURIComponent(url.pathname));
  return url.pathname.endsWith('/') ? path.join(filename, 'index.html') : filename;
}

function cssReferences(css) {
  const references = [];
  for (const match of css.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^\s)]+))\s*\)/g)) {
    references.push(match[1] ?? match[2] ?? match[3]);
  }
  for (const match of css.matchAll(/@import\s+["']([^"']+)["']/g)) references.push(match[1]);
  return references;
}

function nextEvent(target, type) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      target.removeEventListener(type, listener);
      reject(new Error(`Timed out waiting for ${type}`));
    }, 1500);
    function listener(event) {
      clearTimeout(timeout);
      resolve(event);
    }
    target.addEventListener(type, listener, { once: true });
  });
}

test('every shipped page, stylesheet, manifest and same-origin destination is valid', () => {
  const documents = new Map();
  const files = shippedFiles();
  try {
    for (const filename of files.filter(filename => filename.endsWith('.html'))) {
      const dom = new JSDOM(fs.readFileSync(filename, 'utf8'), { url: pageURL(filename).href });
      documents.set(filename, dom);
    }

    function checkReference(reference, base) {
      assert.ok(reference.trim() && reference !== '#', `${base.pathname}: empty destination`);
      const url = new URL(reference, base);
      assert.notEqual(url.protocol, 'javascript:', `${base.pathname}: script URL is not a destination`);
      if (url.origin !== siteOrigin) return;
      const filename = localFile(url);
      assert.ok(fs.existsSync(filename), `${base.pathname}: missing ${reference}`);
      assert.ok(fs.statSync(filename).isFile(), `${base.pathname}: destination is not a file: ${reference}`);
      if (url.hash && documents.has(filename)) {
        assert.ok(documents.get(filename).window.document.getElementById(decodeURIComponent(url.hash.slice(1))),
          `${base.pathname}: missing fragment ${reference}`);
      }
    }

    for (const [filename, dom] of documents) {
      const { document } = dom.window;
      const base = pageURL(filename);
      for (const script of document.querySelectorAll('script')) {
        if (script.type === 'application/ld+json') JSON.parse(script.textContent);
        else if (!script.src) new vm.Script(script.textContent, { filename });
      }
      const ids = [...document.querySelectorAll('[id]')].map(element => element.id);
      assert.equal(new Set(ids).size, ids.length, `${base.pathname}: duplicate element IDs`);
      for (const element of document.querySelectorAll('[aria-labelledby], [aria-describedby], [aria-controls]')) {
        for (const attribute of ['aria-labelledby', 'aria-describedby', 'aria-controls']) {
          for (const id of (element.getAttribute(attribute) || '').split(/\s+/).filter(Boolean)) {
            assert.ok(document.getElementById(id), `${base.pathname}: missing accessibility reference ${id}`);
          }
        }
      }
      for (const element of document.querySelectorAll('[src], [href], [action], [poster]')) {
        for (const attribute of ['src', 'href', 'action', 'poster']) {
          if (element.hasAttribute(attribute)) checkReference(element.getAttribute(attribute), base);
        }
      }
      for (const element of document.querySelectorAll('style, [style]')) {
        for (const reference of cssReferences(element.tagName === 'STYLE' ? element.textContent : element.getAttribute('style'))) {
          checkReference(reference, base);
        }
      }
    }
    for (const filename of files.filter(filename => filename.endsWith('.css'))) {
      for (const reference of cssReferences(fs.readFileSync(filename, 'utf8'))) checkReference(reference, pageURL(filename));
    }
    const manifest = JSON.parse(fs.readFileSync(path.join(siteRoot, 'manifest.json'), 'utf8'));
    const manifestURL = new URL('/manifest.json', siteOrigin);
    checkReference(manifest.start_url, manifestURL);
    for (const icon of manifest.icons || []) checkReference(icon.src, manifestURL);
    for (const filename of files.filter(filename => filename.endsWith('.woff2'))) {
      assert.equal(fs.readFileSync(filename).subarray(0, 4).toString('ascii'), 'wOF2', `${filename}: invalid WOFF2 file`);
    }
  } finally {
    for (const dom of documents.values()) dom.window.close();
  }
});

test('contact form has a POST fallback, native validation and permanent visible labels without JavaScript', () => {
  const dom = new JSDOM(source, { url: `${siteOrigin}/` });
  try {
    const { document } = dom.window;
    const form = document.getElementById('contactForm');
    assert.equal(form.method.toLowerCase(), 'post');
    assert.equal(form.action, contactEndpoint);
    assert.equal(document.querySelectorAll('form').length, 1, 'guides must not add a capture form');
    for (const field of form.querySelectorAll('input:not([type="hidden"]), select, textarea')) {
      const label = document.querySelector(`label[for="${field.id}"]`);
      assert.ok(label?.textContent.trim(), `${field.id}: missing visible label`);
      assert.equal(label.classList.contains('sr-only'), false, `${field.id}: label cannot be screen-reader only`);
      assert.equal(label.closest('[hidden], [aria-hidden="true"]'), null);
      assert.notEqual(dom.window.getComputedStyle(label).display, 'none');
      assert.notEqual(dom.window.getComputedStyle(label).visibility, 'hidden');
      if (!field.required) assert.match(label.textContent, /optional/i, `${field.id}: identify optional fields`);
    }
    for (const id of ['contactName', 'contactEmail', 'contactMessage']) {
      const field = document.getElementById(id);
      assert.equal(field.required, true);
      assert.ok((field.getAttribute('aria-describedby') || '').split(/\s+/).includes(`${id}Error`));
    }
    assert.equal(form.checkValidity(), false);
    fillContact(document);
    assert.equal(form.checkValidity(), true);
    assert.equal(document.documentElement.classList.contains('js-enabled'), false);
    assert.notEqual(dom.window.getComputedStyle(document.querySelector('.nav-links')).display, 'none');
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

test('all four guides are directly readable and downloadable without JavaScript or personal information', () => {
  const dom = new JSDOM(source, { url: `${siteOrigin}/` });
  try {
    const { document } = dom.window;
    const cards = [...document.querySelectorAll('#resources .resource-card')];
    assert.equal(cards.length, 4);
    const destinations = new Set();
    assert.equal(document.getElementById('modalOverlay'), null);
    assert.equal(document.querySelector('#resources form, #resources button'), null);
    for (const card of cards) {
      const title = card.querySelector('h3').textContent.trim();
      const links = [...card.querySelectorAll('a[href]')];
      const htmlLink = links.find(link => new URL(link.href).pathname.endsWith('.html'));
      const pdfLink = links.find(link => new URL(link.href).pathname.endsWith('.pdf'));
      assert.ok(htmlLink, `${title}: missing readable guide`);
      assert.ok(pdfLink, `${title}: missing printable guide`);
      assert.equal(pdfLink.hasAttribute('download'), true);
      for (const link of [htmlLink, pdfLink]) {
        assert.equal(link.closest('[hidden], [inert]'), null);
        assert.equal(link.hasAttribute('onclick'), false, `${title}: direct access must not require a handler`);
        assert.ok((link.getAttribute('aria-label') || link.textContent).includes(title), `${title}: distinguish the guide link`);
        assert.equal(new URL(link.href).origin, siteOrigin);
        destinations.add(link.href);
      }
      const guide = new JSDOM(fs.readFileSync(localFile(new URL(htmlLink.href)), 'utf8'), { url: htmlLink.href });
      try {
        assert.equal(guide.window.document.querySelectorAll('h1').length, 1);
        assert.ok(guide.window.document.querySelector('main')?.textContent.trim());
        assert.equal(guide.window.document.querySelectorAll('form, script').length, 0, `${title}: content must work without capture or JavaScript`);
        assert.ok([...guide.window.document.querySelectorAll('a[href]')].some(link => link.href === pdfLink.href), `${title}: readable version must link to its PDF`);
      } finally {
        guide.window.close();
      }
      assert.equal(fs.readFileSync(localFile(new URL(pdfLink.href))).subarray(0, 5).toString('ascii'), '%PDF-', `${title}: download must be a PDF`);
    }
    assert.equal(destinations.size, 8, 'each guide needs distinct HTML and PDF destinations');
  } finally {
    dom.window.close();
  }
});

test('native FAQs open without JavaScript, allow natural content height and match their structured data', () => {
  const dom = new JSDOM(source);
  try {
    const { document } = dom.window;
    const details = [...document.querySelectorAll('#faq details')];
    const schema = [...document.querySelectorAll('script[type="application/ld+json"]')]
      .map(script => JSON.parse(script.textContent)).find(data => data['@type'] === 'FAQPage');
    assert.ok(schema?.mainEntity.length > 0);
    assert.equal(details.length, schema.mainEntity.length);
    const normalize = value => value.replace(/\s+/g, ' ').trim();
    for (const item of details) {
      const summary = item.querySelector(':scope > summary');
      const answer = item.querySelector('.faq-answer');
      assert.equal(item.firstElementChild, summary, 'native summary must be the first child');
      assert.ok(answer?.textContent.trim());
      assert.equal(summary.hasAttribute('role'), false, 'preserve native summary semantics');
      assert.equal(answer.hasAttribute('aria-hidden'), false, 'native state should control visibility');
      summary.click();
      assert.equal(item.open, true);
      const style = dom.window.getComputedStyle(answer);
      assert.ok(['', 'none'].includes(style.maxHeight), 'expanded answers must not have a fixed height cap');
      assert.ok(['', 'auto'].includes(style.height), 'answers must grow with enlarged or longer text');
      assert.ok(!['hidden', 'clip'].includes(style.overflow), 'answer text must not be clipped');
      summary.click();
      assert.equal(item.open, false);
      const question = normalize([...summary.childNodes]
        .filter(node => node.nodeType !== 1 || node.getAttribute('aria-hidden') !== 'true')
        .map(node => node.textContent).join(' '));
      const schemaQuestion = schema.mainEntity.find(entry => normalize(entry.name) === question);
      assert.ok(schemaQuestion, `missing structured FAQ: ${question}`);
      assert.equal(normalize(answer.textContent), normalize(schemaQuestion.acceptedAnswer.text));
    }
  } finally {
    dom.window.close();
  }
});

test('privacy, terms and the missing-page fallback provide accessible routes back to the site', () => {
  const home = new JSDOM(source, { url: `${siteOrigin}/` });
  try {
    const footerDestinations = [...home.window.document.querySelectorAll('.footer-legal a')].map(link => new URL(link.href).pathname);
    assert.ok(footerDestinations.includes('/privacy.html'));
    assert.ok(footerDestinations.includes('/terms.html'));
    for (const filename of ['privacy.html', 'terms.html', '404.html']) {
      const url = new URL(filename, `${siteOrigin}/`);
      const dom = new JSDOM(fs.readFileSync(path.join(siteRoot, filename), 'utf8'), { url: url.href });
      try {
        const { document } = dom.window;
        assert.equal(document.documentElement.lang, 'en');
        assert.equal(document.querySelectorAll('main').length, 1);
        assert.equal(document.querySelectorAll('h1').length, 1);
        assert.ok(document.querySelector('a[href="#main-content"]'));
        assert.ok(document.querySelector('nav[aria-label] a[href="/"]'));
        assert.ok(document.querySelector('a[href="tel:+16105828627"]'));
        assert.equal(document.querySelectorAll('script').length, 0);
        if (filename === '404.html') {
          assert.match(document.querySelector('meta[name="robots"]').content, /noindex/);
          assert.ok(document.querySelector('a[href="/#resources"]'));
          assert.ok([...document.querySelectorAll('a[href]')].some(link => /(^|\.)google\.com$/.test(new URL(link.href).hostname)));
        } else {
          assert.equal(document.querySelector('link[rel="canonical"]').href, url.href);
        }
      } finally {
        dom.window.close();
      }
    }
  } finally {
    home.window.close();
  }
});

test('mobile menu traps keyboard focus, closes with Escape and restores its trigger', async t => {
  const { window, document } = await fixture(t);
  const menu = document.getElementById('mobileMenu');
  const toggle = document.getElementById('mobileToggle');
  toggle.focus();
  toggle.click();
  assert.equal(menu.hidden, false);
  assert.equal(menu.getAttribute('aria-modal'), 'true');
  assert.ok(menu.contains(document.activeElement));
  assert.equal(document.getElementById('main-content').inert, true);
  const controls = [...menu.querySelectorAll('button, a[href]')];
  const first = controls[0], last = controls[controls.length - 1];
  last.focus();
  document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
  assert.equal(document.activeElement, first);
  document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true }));
  assert.equal(document.activeElement, last);
  document.getElementById('contactName').focus();
  assert.ok(menu.contains(document.activeElement), 'focus cannot escape the active menu');
  document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  assert.equal(menu.hidden, true);
  assert.equal(menu.inert, true);
  assert.equal(toggle.getAttribute('aria-expanded'), 'false');
  assert.equal(document.getElementById('main-content').inert, false);
  assert.equal(document.body.style.overflow, '');
  assert.equal(document.activeElement, toggle);
});

test('mobile navigation works at tablet width and unlocks scrolling on desktop resize', async t => {
  const { document, resizeTo } = await fixture(t, { width: 1024 });
  const menu = document.getElementById('mobileMenu');
  const toggle = document.getElementById('mobileToggle');
  assert.equal(menu.hidden, true);
  assert.equal(menu.hasAttribute('inert'), true);
  document.body.style.overflow = 'auto';
  toggle.click();
  assert.equal(menu.hidden, false);
  assert.equal(toggle.getAttribute('aria-expanded'), 'true');
  assert.equal(document.body.style.overflow, 'hidden');
  resizeTo(1280);
  assert.equal(menu.hidden, true);
  assert.equal(toggle.getAttribute('aria-expanded'), 'false');
  assert.equal(document.body.style.overflow, 'auto', 'restore the previous scroll setting');
  assert.equal(document.activeElement, document.querySelector('.nav-logo'));
  toggle.click();
  assert.equal(menu.hidden, true, 'desktop must not open an invisible mobile menu');
});

test('section links retain native hashes and browser history while closing mobile navigation', { timeout: 6000 }, async t => {
  const { window, document, requests } = await fixture(t);
  const initialHistoryLength = window.history.length;
  const menu = document.getElementById('mobileMenu');
  document.getElementById('mobileToggle').click();
  const aboutLink = menu.querySelector('a[href="#about"]');
  let changed = nextEvent(window, 'hashchange');
  const click = new window.MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
  assert.equal(aboutLink.dispatchEvent(click), true);
  assert.equal(click.defaultPrevented, false, 'native navigation must not be cancelled');
  await changed;
  assert.equal(window.location.hash, '#about');
  assert.equal(menu.hidden, true);
  assert.equal(document.activeElement, document.getElementById('about'));
  assert.equal(window.history.length, initialHistoryLength + 1);
  changed = nextEvent(window, 'hashchange');
  document.querySelector('.nav-links a[href="#resources"]').dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));
  await changed;
  assert.equal(window.location.hash, '#resources');
  assert.equal(window.history.length, initialHistoryLength + 2);
  changed = nextEvent(window, 'hashchange');
  window.history.back();
  await changed;
  assert.equal(window.location.hash, '#about', 'Back should return to the previous section');
  assert.equal(requests.length, 0);
});

test('modified section clicks are not intercepted or moved into the main page', async t => {
  const { window, document } = await fixture(t);
  document.getElementById('mobileToggle').click();
  const menu = document.getElementById('mobileMenu');
  const active = document.activeElement;
  const link = menu.querySelector('a[href="#contact"]');
  let applicationCancelled;
  // Observe application behavior, then suppress jsdom's synthetic new-tab default.
  link.addEventListener('click', event => { applicationCancelled = event.defaultPrevented; event.preventDefault(); }, { once: true });
  link.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true, button: 0, ctrlKey: true }));
  assert.equal(applicationCancelled, false);
  assert.equal(menu.hidden, false);
  assert.equal(document.activeElement, active);
  assert.equal(window.location.hash, '');
});
