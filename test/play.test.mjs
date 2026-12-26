import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, rm } from 'node:fs/promises'
import { homedir } from 'node:os'
import { Miniflare } from 'miniflare'
import { chromium } from 'playwright'
import jsQR from 'jsqr'
import { PNG } from 'pngjs'

test(
  'TV, two phones, wall, reconnect and reunion',
  { timeout: 45000 },
  async t => {
    const base = homedir() + '/.cache/lost-in-the-store'
    await mkdir(base, { recursive: true })
    const scratch = await mkdtemp(base + '/play-')
    process.env.TMPDIR = scratch
    t.after(() => rm(scratch, { recursive: true, force: true }))
    const mf = new Miniflare({
      modules: true,
      scriptPath: 'site/dist/server/index.js',
      d1Databases: ['DB'],
      host: '127.0.0.1',
      compatibilityDate: '2026-06-01'
    })
    t.after(() => mf.dispose())
    const url = (await mf.ready).origin
    const browser = await chromium.launch()
    t.after(() => browser.close())
    const phone = {
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true
    }
    const tv = await browser.newPage({ viewport: { width: 1440, height: 900 } })
    const parent = await browser.newPage(phone),
      baby = await browser.newPage(phone)
    const errors = []
    for (const page of [tv, parent, baby]) {
      page.setDefaultTimeout(5000)
      page.on('pageerror', e => errors.push(e.message))
      page.on('websocket', ws =>
        assert.ok(ws.url().startsWith(url.replace('http', 'ws') + '/ws/'))
      )
      page.on('console', m => {
        if (m.type() === 'error') console.log(m.text())
      })
    }
    await tv.goto(url)
    const png = PNG.sync.read(await tv.locator('#qr svg').screenshot())
    const link = jsQR(new Uint8ClampedArray(png.data), png.width, png.height)
      .data
    const code = await tv.locator('#code').innerText()
    assert.match(code, /^\d{6}$/)
    assert.equal(link, url + '/?join=' + code)
    if (process.env.PREVIEW) await tv.screenshot({ path: base + '/tv.png' })
    await parent.goto(link)
    await parent.getByText('You’re Parent').waitFor()
    await baby.goto(url)
    await baby.getByLabel('Enter the TV code').fill(code)
    await baby.getByText('Join game').tap()
    await baby.getByText('You’re Baby').waitFor()
    await tv.locator('#goal').waitFor()
    const tap = (page, name) =>
      page.getByRole('button', { name, exact: true }).tap()
    const at = (index, tile) =>
      tv
        .locator('section')
        .nth(index)
        .locator('canvas[data-tile="' + tile + '"]')
        .waitFor()
    await tap(parent, 'left')
    await tv.waitForTimeout(350)
    await at(0, 14)
    await tap(parent, 'right')
    await at(0, 15)
    await parent.reload()
    await parent.getByText('You’re Parent').waitFor()
    await tv.reload()
    await at(0, 15)
    await tap(baby, 'left')
    await at(1, 101)
    for (const [dir, p, b] of [
      ['right', 16, 100],
      ['down', 29, 87],
      ['down', 42, 74],
      ['right', 43, 73],
      ['right', 44, 72],
      ['down', 57, 59],
      ['right', 58, 58]
    ]) {
      await Promise.all([
        tap(parent, dir),
        tap(baby, { right: 'left', down: 'up' }[dir])
      ])
      await Promise.all([at(0, p), at(1, b)])
    }
    for (const page of [tv, parent, baby])
      await page.getByText('Found each other!').waitFor()
    assert.deepEqual(errors, [])
  }
)
