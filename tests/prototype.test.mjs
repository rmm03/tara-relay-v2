import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { createContext, runInContext, Script } from 'node:vm'
import { appServer } from '../tools/serve.mjs'

const source = new URL('../dist/', import.meta.url)
const read = name => readFileSync(new URL(name, source), 'utf8')
const sample = JSON.parse(readFileSync(new URL('../reference/baguio.json', import.meta.url)))
const scripts = [...read('index.html').matchAll(/<script src="([^"]+)"/g)].map(m => m[1])

// Only enough DOM for the demo's state transitions and HTML template functions.
// The responsive layout, native dialogs and pointer gestures need browser checks.
function boot(search = '', storage = new Map()) {
  const elements = new Map()
  const timers = new Map()
  function element(selector) {
    if (!elements.has(selector)) {
      elements.set(selector, {
        style: { setProperty() {} }, classList: { add() {}, remove() {} },
        clientWidth: 390, clientHeight: 460, scrollTop: 0,
        append() {}, addEventListener() {},
        close() { this.open = false }, showModal() { this.open = true }
      })
    }
    return elements.get(selector)
  }
  const context = createContext({
    URLSearchParams, structuredClone, location: {search},
    window: {addEventListener() {}},
    document: {querySelector: element, querySelectorAll: () => [], body: element('body'), addEventListener() {}},
    matchMedia: () => ({matches: true}),
    localStorage: {getItem: key => storage.get(key) ?? null, setItem: (k,v) => storage.set(k,v)},
    setInterval: (fn, ms) => timers.set(ms, fn), setTimeout() {}, clearTimeout() {}
  })
  const run = (script, filename = 'test') => runInContext(script, context, {filename, timeout: 2000})
  scripts.forEach(file => run(read(file), file))
  return {run, timers, storage, html: () => element('#app').innerHTML}
}

test('local server returns every shipped asset and both entry pages', async t => {
  const server = appServer()
  await new Promise((resolve,reject) => server.once('error', reject).listen(0,'127.0.0.1',resolve))
  t.after(() => new Promise(resolve => server.close(resolve)))
  const root = 'http://127.0.0.1:' + server.address().port + '/'
  for (const name of readdirSync(source)) {
    const res = await fetch(root + name)
    assert.equal(res.status, 200, name)
    assert.deepEqual(Buffer.from(await res.arrayBuffer()), readFileSync(new URL(name, source)))
  }
  assert.equal(await (await fetch(root + '?view=trip&tab=vote')).text(), read('index.html'))
  assert.equal((await fetch(root+'README.md')).status,404)
  assert.equal((await fetch(root+'absent.js')).status,404)
  assert.equal((await fetch(root,{method:'POST'})).status,405)
  const gallery = read('screens.html').match(/<script>([\s\S]+?)<\/script>/)
  assert.ok(gallery)
  new Script(gallery[1], {filename:'screens.html'})
})

test('five views and three trip subviews render from their public URLs', () => {
  for (const [query, label] of [
    ['home','Up next'], ['map','Demo map'], ['trip','Add stop'], ['wallet','Total trip expenses'],
    ['connect','Convoy radio'], ['trip&tab=packing','Checklist'], ['trip&tab=vote','Where to next?'],
    ['trip&tab=memories','Trip album']
  ]) {
    const app = boot('?view='+query)
    assert.ok(app.html().includes(label), query)
    assert.doesNotMatch(app.html(), /undefined|NaN/)
  }
})

test('independent demo speeds update, pause and recover', () => {
  const {run, timers} = boot()
  const speeds = () => Array.from(run('[speed(0),speed(1),speed(2)]'))
  assert.deepEqual(speeds(), sample.expected.speedKmh)
  timers.get(3000)()
  assert.notDeepEqual(speeds(), sample.expected.speedKmh)
  run("act('sharing')")
  assert.equal(run('speed(0)'), '—')
  assert.equal(typeof run('speed(1)'), 'number')
  run("act('network')")
  assert.deepEqual(speeds(), ['—','—','—'])
  run("act('network');act('sharing')")
  assert.ok(speeds().every(Number.isFinite))
})

test('Baguio wallet, fuel and next stop match the supplied trip', () => {
  const {run} = boot()
  assert.equal(run('total() * 100'), sample.expected.tripCentavos)
  assert.deepEqual(Array.from(run('[0,1,2].map(i => balance(i)*100)')), Object.values(sample.expected.netCentavos))
  assert.equal(run('Math.round(estimate() * 100)'), sample.expected.fuelCentavos)
  assert.equal(run('next()[0]'), 'Rosario')
})

test('packing, voting and the demo alert survive a page reload', () => {
  const {run,storage} = boot()
  assert.equal(run('packed()'), 3)
  run("act('check:3');act('vote:0');act('signal:0')")
  const loaded = boot('?view=connect', storage)
  assert.equal(loaded.run('packed()'), 4)
  assert.equal(loaded.run('s.votes[0][1]'), 3)
  assert.match(loaded.html(), /I need to refuel/)
  loaded.run("act('vote:0')")
  assert.equal(loaded.run('s.votes[0][1]'), 2)
})
