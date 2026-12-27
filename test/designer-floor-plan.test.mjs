import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import vm from 'node:vm'
import { blocked, BABY, PARENT } from '../src/showroom/kit.js'
import { auditFloor, CLASS, PATCH, reach, refugeReach, supportsPractical } from '../tools/designer-audit.mjs'
import { renderFloorPlan, diagnosticFingerprint } from '../tools/designer-floor-plan.mjs'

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

test('off-grid blocked starts are rejected even when their rounded sample is free', () => {
  const wall = [{x0:1,x1:2,z0:1,z1:2,y0:0,y1:3}]
  const parentStart = [.705,1.5,0]
  const babyStart = [.835,1.5,0]
  assert.ok(blocked(wall,PARENT,...parentStart))
  assert.equal(blocked(wall,PARENT,.7,1.5),null)
  assert.ok(blocked(wall,BABY,...babyStart))
  assert.equal(blocked(wall,BABY,.825,1.5),null)
  assert.throws(() => auditFloor({colliders:wall,store,starts:[{parent:parentStart,baby:[3,3,0]}],roomFor,step:.025}),/Blocked parent start/)
  assert.throws(() => auditFloor({colliders:wall,store,starts:[{parent:[3,3,0],baby:babyStart}],roomFor,step:.025}),/Blocked baby start/)
  const shiftedWall=[{...wall[0],x0:.995}]
  assert.equal(blocked(shiftedWall,PARENT,.69,1.5),null)
  assert.ok(blocked(shiftedWall,PARENT,.7,1.5))
  assert.throws(() => auditFloor({colliders:shiftedWall,store,starts:[{parent:[.69,1.5,0],baby:[3,3,0]}],roomFor,step:.025}),/Rounded parent start is blocked/)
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
  assert.ok(html.includes(' · audit '+diagnosticFingerprint()))
  assert.match(html,/Extended available/)
  assert.match(html,/Practical catch stance overlay/)
  assert.match(html,/crampedPattern/)
})

test('touch tap annotates the coordinate and persists after implicit touch leave', () => {
  const html=renderFloorPlan({colliders,report,store,starts,shortcuts:[],route:[],fingerprint:'fixture'})
  const ids=[...html.matchAll(/data-layer="([^"]+)"/g)].map(m=>m[1])
  const node=()=>({checked:true,style:{},listeners:{},textContent:'',
    addEventListener(name,fn){this.listeners[name]=fn}})
  const nodes=Object.fromEntries([...ids,'map','coordinate','reset'].map(id=>[id,node()]))
  const inputs=ids.map(id=>({...node(),checked:id!=='practical',dataset:{layer:id}}))
  nodes.map.createSVGPoint=()=>({x:0,y:0,matrixTransform(){return this}})
  nodes.map.getScreenCTM=()=>({inverse:()=>({})})
  const document={getElementById:id=>nodes[id],querySelectorAll:()=>inputs}
  vm.runInNewContext(html.match(/<script>([\s\S]*)<\/script>/)[1],{document,atob,Uint8Array,Math})

  // Tap without any pointermove; touch release often dispatches pointerleave.
  nodes.map.listeners.pointerdown({clientX:2.5,clientY:2.5,pointerType:'touch'})
  assert.match(nodes.coordinate.textContent,/X 2.50 m · Z 2.50 m · Uncatchable/)
  const annotation=nodes.coordinate.textContent
  nodes.map.listeners.pointerleave({pointerType:'touch'})
  assert.equal(nodes.coordinate.textContent,annotation)

  nodes.map.listeners.pointermove({clientX:.4,clientY:.4,pointerType:'mouse'})
  assert.match(nodes.coordinate.textContent,/Both can reach/)
  nodes.map.listeners.pointerleave({pointerType:'mouse'})
  assert.equal(nodes.coordinate.textContent,'Hover or tap the map for position classification.')
  for (const input of inputs) {
    input.checked=false; input.listeners.change()
    assert.equal(nodes[input.dataset.layer].style.display,'none')
  }
  nodes.reset.listeners.click()
  for (const input of inputs)
    assert.equal(nodes[input.dataset.layer].style.display,input.dataset.layer==='practical'?'none':'')
})

test('strict CLI writes both diagnostics even when unreachable samples make the exit status 1', () => {
  const dir=mkdtempSync(join(tmpdir(),'designer-strict-'))
  const auditURL=new URL('../tools/designer-audit.mjs',import.meta.url).href
  const cliURL=new URL('../tools/designer-floor-plan.mjs',import.meta.url).href
  const script=`
    import { auditFloor } from ${JSON.stringify(auditURL)}
    import { run } from ${JSON.stringify(cliURL)}
    const colliders=${JSON.stringify(colliders)}, store=${JSON.stringify(store)}, starts=${JSON.stringify(starts)}
    const report=auditFloor({colliders,store,starts,roomFor:()=> 'Synthetic',step:.1})
    process.exitCode=await run(process.argv.slice(1),async()=>({colliders,report,store,starts,shortcuts:[],route:[]}))
  `
  try {
    // Same argument parsing, source-to-report path, output writes and status
    // as the CLI entry point; only art-dependent layout loading is injected.
    for (const strict of [true,false]) {
      const out=join(dir,strict?'strict':'report-only')
      const child=spawnSync(process.execPath,['--input-type=module','-e',script,'--','--out',out,...(strict?['--strict']:[])],{encoding:'utf8'})
      assert.equal(child.status,strict?1:0,child.stderr)
      const summary=JSON.parse(readFileSync(join(out,'diagnostic-summary.json'),'utf8'))
      const html=readFileSync(join(out,'designer-floor-plan.html'),'utf8')
      assert.ok(summary.stats[CLASS.UNREACHABLE]>0)
      assert.equal(summary.auditFingerprint,diagnosticFingerprint())
      assert.match(html,/Impossible to catch/)
      assert.ok(html.includes(summary.auditFingerprint))
    }
  } finally {
    rmSync(dir,{recursive:true,force:true})
  }
})
