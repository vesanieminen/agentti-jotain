'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const scope = 'https://example.org/agentti-jotain/';
const project = file => path.join(__dirname, '..', file);
const contents = file => fs.readFileSync(project(file), 'utf8');
const manifest = JSON.parse(contents('manifest.webmanifest'));

test('installed game uses the project URL, landscape orientation and valid launch icons', () => {
  const start = new URL(manifest.start_url, scope);
  assert.equal(start.href, scope);
  assert.equal(new URL(manifest.scope, scope).href, scope);
  assert.equal(manifest.id ? new URL(manifest.id, start.origin).href : start.href, scope);
  assert.equal(manifest.orientation, 'landscape');
  assert.equal(manifest.display, 'standalone');
  assert.ok(manifest.icons.some(icon => icon.purpose === 'maskable'));
  for (const icon of manifest.icons) {
    const png = fs.readFileSync(project(icon.src));
    assert.equal(png.toString('ascii', 1, 4), 'PNG');
    assert.equal(png.readUInt32BE(16) + 'x' + png.readUInt32BE(20), icon.sizes);
  }
});

test('offline install covers the whole game and isolates other Pages projects', async () => {
  const events = {}, stored = new Set(), deleted = [];
  let active, claimed = false;
  const self = {
    registration: {scope},
    clients: {claim() { claimed = true; }},
    addEventListener(name, callback) { events[name] = callback; }
  };
  const old = 'vaista:' + scope + ':old';
  const caches = {
    async open(name) {
      active = name;
      return {async addAll(requests) {
        for (const req of requests) {
          assert.ok(req.url.startsWith(scope));
          const file = req.url.slice(scope.length);
          assert.ok(fs.statSync(project(file)).size > 0);
          stored.add(file);
        }
      }};
    },
    async keys() { return [active, old, 'vaista:https://example.org/other/:old', 'other']; },
    async delete(name) { deleted.push(name); },
    async match(url, options) {
      assert.equal(options.cacheName, active);
      if (stored.has(url.slice(scope.length))) return url;
    }
  };
  vm.runInNewContext(contents('sw.js'), {self, caches, URL, Request});
  const lifecycle = event => new Promise(waitUntil => events[event]({waitUntil}));
  await lifecycle('install');
  const required = ['index.html', 'style.css', 'manifest.webmanifest',
    ...fs.readdirSync(project('.')).filter(name => name.endsWith('.js') && name !== 'sw.js'),
    ...fs.readdirSync(project('assets')).map(name => 'assets/' + name)];
  assert.deepEqual(stored, new Set(required));
  await lifecycle('activate');
  assert.deepEqual(deleted, [old]);
  assert.ok(claimed);

  function load(url, mode = 'navigate') {
    let served;
    events.fetch({request:{url, mode, method:'GET', headers:new Headers()},
      respondWith(response) { served = response; }});
    return served;
  }
  assert.equal(await load(scope + '?from=home'), scope + 'index.html');
  assert.equal(await load(scope + '#race=challenge'), scope + 'index.html');
  assert.equal(load('https://vaista-lava.vaadin-4025.chatgpt.site/v1/pasila', 'cors'), undefined);
  assert.equal(await load(scope + 'assets/vaista.mp3', 'cors'), scope + 'assets/vaista.mp3');
  assert.equal(await load(scope + 'assets/tulikoe.mp3', 'cors'), scope + 'assets/tulikoe.mp3');
  assert.equal(load('https://example.org/other/'), undefined);
  assert.equal(load(scope + 'unknown'), undefined);
});
