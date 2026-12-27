// Builds the Claude artifact from the same source as the Site: the same
// client, map, art, styles and pages, with src/platform/artifact.js in place
// of the Site's Worker. Writes dist/claude, which is published as the artifact's files.
//   RENDER=path/to/module.js node build-artifact.mjs
// swaps src/art.js for another module that exports draw and person.
import { build } from 'esbuild'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { nickname, version } from './src/version.js'

const out = 'dist/claude'
const art = resolve('src/art.js')
const render = process.env.RENDER && resolve(process.env.RENDER)
await mkdir(out, { recursive: true })
// Left readable: whoever changes the artifact next may read its files there.
await build({
  entryPoints: ['src/client.js'],
  outfile: out + '/game.js',
  bundle: true,
  format: 'iife',
  alias: { '#platform': './src/platform/artifact.js' },
  plugins: render
    ? [
        {
          name: 'render',
          setup: b =>
            b.onResolve({ filter: /art\.js$/ }, args =>
              resolve(args.resolveDir, args.path) === art
                ? { path: render }
                : undefined
            )
        }
      ]
    : []
})
// Each change must find its text, so a page that drifts fails the build
// instead of shipping a link that leads nowhere.
function adapt(page, changes) {
  for (const [from, to] of changes) {
    if (!page.includes(from)) throw new Error('Not in the page: ' + from)
    page = page.replaceAll(from, to)
  }
  return page
}
const search =
  'Find the Baby is a couch co-op game for a TV and two phones. ' +
  'The TV shows a split-screen department store and a six-digit code. ' +
  'Each phone joins with the code and steers Parent or Baby with a joystick until they meet. ' +
  'Bright cartoon art on a cream background.'
const index = adapt(await readFile('src/index.html', 'utf8'), [
  ['{{version}}', version],
  ['{{label}}', version + ' · ' + nickname],
  [
    '</title><link rel="stylesheet" href="/style.css">',
    `</title>\n<meta name="claude:search" content="${search}">\n<link rel="stylesheet" href="style.css">`
  ],
  ['src="/game.js"', 'src="game.js"'],
  // Only a plain #name reaches an artifact page from its address.
  ['href="/?join"', 'href="#join"'],
  ['href="/?tv"', 'href="#tv"'],
  ['href="/changelog#', 'href="changelog.html#'],
  ['on the same Site', 'on this same page']
])
const changelog = adapt(await readFile('src/changelog.html', 'utf8'), [
  ['href="/style.css"', 'href="style.css"'],
  ['<a href="/" onclick', '<a href="index.html" onclick']
])
await writeFile(out + '/index.html', index.replace(/^<!doctype html>/i, '<!DOCTYPE html>'))
await writeFile(out + '/changelog.html', changelog.replace(/^<!doctype html>/i, '<!DOCTYPE html>'))
await writeFile(out + '/style.css', await readFile('src/style.css'))
