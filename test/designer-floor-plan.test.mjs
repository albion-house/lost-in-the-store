import test from 'node:test'
import assert from 'node:assert/strict'
import { auditFloor, CLASS, PATCH, reach, refugeReach, supportsPractical } from '../tools/designer-audit.mjs'
import { renderFloorPlan } from '../tools/designer-floor-plan.mjs'

const store = {w: 5, d: 5}
const starts = [{parent:[.4,.4,0],baby:[2.5,2.5,0]}]
const roomFor = () => 'Synthetic <room>'
const step = .1
const colliders = [{x0:1,x1:4,z0:1,z1:4,y0:.55,y1:1.8}]
const report = auditFloor({colliders,store,starts,roomFor,step})
const indexAt = (x,z) => Math.round(z/step)*report.w+Math.round(x/step)
const valueAt = (x,z) => report.state[indexAt(x,z)]

test('designer diagnostic classifies open floor and baby-only hiding spots', () => {
  assert.equal(valueAt(.4,.4), CLASS.BOTH)
  assert.equal(valueAt(1.3,2.5), CLASS.NORMAL)
  assert.equal(valueAt(2.1,2.5), refugeReach > reach ? CLASS.EXTENDED : CLASS.UNREACHABLE)
  if (supportsPractical) {
    assert.equal(valueAt(1.6,2.5), CLASS.EXTENDED_AVAILABLE)
    assert.equal(report.practical[indexAt(1.3,2.5)], PATCH.BROAD)
    assert.equal(report.practical[indexAt(1.6,2.5)], PATCH.CRAMPED)
  }
  assert.equal(valueAt(2.5,2.5), CLASS.UNREACHABLE)
  assert.equal(report.stats.reduce((a,b)=>a+b,0), report.w*report.d)
  assert.equal(report.stats[CLASS.PARENT_ONLY],0)
  assert.ok(report.stats[CLASS.BOTH] > 0 && report.stats[CLASS.NORMAL] > 0 && report.stats[CLASS.UNREACHABLE] > 0)
})

test('designer diagnostic rejects a blocked or out-of-bounds start', () => {
  assert.throws(() => auditFloor({colliders,store,starts:[{parent:[2,2,0],baby:[2,2,0]}],roomFor,step}),/Blocked parent start/)
  assert.throws(() => auditFloor({colliders,store,starts:[{parent:[-1,0,0],baby:[2,2,0]}],roomFor,step}),/Out-of-bounds parent start/)
})

test('offline HTML contains the exact layer keys, safe labels, and no external resources', () => {
  const html = renderFloorPlan({colliders,report,store,starts,shortcuts:[{path:[1,2,3,2],name:'<crawl>'}],route:[[.5,.5],[4.5,.5]],fingerprint:'fixture'})
  assert.match(html,/viewBox="0 0 5 5"/)
  assert.match(html,/Synthetic &lt;room&gt;/)
  assert.match(html,/&lt;crawl&gt;/)
  assert.doesNotMatch(html,/<crawl>|<room>|<(?:script|link|img|iframe)\b[^>]+(?:src|href)=/i)
  const inputIds=[...html.matchAll(/data-layer="([^"]+)"/g)].map(m=>m[1])
  assert.equal(inputIds.length,15)
  assert.equal(new Set(inputIds).size,15)
  for(const id of inputIds) assert.ok(html.includes('id="'+id+'"'), 'missing layer '+id)
  assert.match(html,/source fingerprint fixture/)
  assert.match(html,/Extended available/)
  assert.match(html,/Practical catch stance overlay/)
  assert.match(html,/crampedPattern/)
})

