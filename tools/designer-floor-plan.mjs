// Local-only static design CLI. It imports the exact repository layout and
// simulation, never a duplicate of the showroom data.
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {resolve as resolvePath,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {createHash} from 'node:crypto'
import {STARTS, STORE, SHORTCUTS, ROUTE, BABY, PARENT} from '../src/showroom/kit.js'
import {auditFloor, NAMES, reach, refugeReach, CLASS, PATCH, PATCH_NAMES, practicalReach, practicalCatchArea, supportsPractical} from './designer-audit.mjs'

// Fingerprint both the generated colliders/design metadata and actual sim
// source. The report is tied to whatever checkout produced it, not a PR.
export function reportFingerprint(colliders) {
  const digest=createHash('sha256');
  digest.update(JSON.stringify({colliders, STARTS, STORE, SHORTCUTS, ROUTE, BABY, PARENT, reach, refugeReach, practicalReach, practicalCatchArea}));
  for (const path of ['../src/showroom/sim.js','../src/showroom/kit.js','../src/showroom/layout.js','../experiments/kit-showroom/showroom.js','../experiments/kit-showroom/physics.js'])
    digest.update(readFileSync(new URL(path, import.meta.url)));
  return digest.digest('hex').slice(0,12);
}
// Distinguish diagnostic/schema changes from the game-source fingerprint.
export function diagnosticFingerprint() {
  const digest = createHash('sha256')
  for (const path of ['./designer-audit.mjs','./designer-floor-plan.mjs'])
    digest.update(readFileSync(new URL(path, import.meta.url)))
  return digest.digest('hex').slice(0,12)
}
export function renderFloorPlan({colliders, report, fingerprint=reportFingerprint(colliders), auditFingerprint=diagnosticFingerprint(), store=STORE, starts:spawnPairs=STARTS, shortcuts:shortcutDefs=SHORTCUTS, route:normalRoute=ROUTE, label=''}) {
  const {w,d,step,stats,state,practical,practicalStats,roomStats,roomBounds,edgeCount}=report;
  const fmt=n=>n.toLocaleString('en-US');
  const area=n=>(n*step*step).toFixed(2);
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const f=n=>Number(n.toFixed(4));
  const colors=['#132432','#587a94','#1b9988','#fbbf24','#f43f5e','#aab8cf','#e68136'];
  const names=NAMES;
  // Horizontal run-length SVG paths keep the self-contained fine-grid
  // map compact without drawing nearly a million separate rectangles.
  function makePaths(samples, size) {
    const paths=Array.from({length:size},()=>[]);
    for(let z=0;z<d;z++)for(let x=0;x<w;){
      const v=samples[z*w+x],start=x;
      while(x<w&&samples[z*w+x]===v)x++;
      const l=f(Math.max(0,start*step-step/2)),rr=f(Math.min(store.w,(x-1)*step+step/2));
      const t=f(Math.max(0,z*step-step/2)),b=f(Math.min(store.d,z*step+step/2));
      if(rr>l&&b>t)paths[v].push('M'+l+' '+t+'H'+rr+'V'+b+'H'+l+'Z');
    }
    return paths.map(p=>p.join(''));
  }
  const paths=makePaths(state,NAMES.length);
  const reachLayers=paths.map((p,i)=>'<g id="state'+i+'"><path fill="'+colors[i]+'" d="'+p+'"/></g>').join('');
  const patchPaths=makePaths(practical,PATCH_NAMES.length);
  const practicalLayer='<defs><pattern id="broadPattern" patternUnits="userSpaceOnUse" width=".20" height=".20"><circle cx=".10" cy=".10" r=".027" fill="#a7f3d0"/></pattern><pattern id="crampedPattern" patternUnits="userSpaceOnUse" width=".15" height=".15"><path d="M-.03 .03L.12 .18M.03 -.03L.18 .12" stroke="#fff" stroke-width=".035"/></pattern></defs><g id="practical" style="display:none;pointer-events:none"><path d="'+patchPaths[PATCH.BROAD]+'" fill="url(#broadPattern)" opacity=".75"/><path d="'+patchPaths[PATCH.CRAMPED]+'" fill="url(#crampedPattern)" opacity=".93"/></g>';
  const low=colliders.filter(c=>c.y0<BABY.h&&c.y1>.06),high=colliders.filter(c=>c.y0>=BABY.h&&c.y0<PARENT.h&&c.y1>.06);
  const boxes=(ls,stroke,fill)=>ls.map(c=>'<rect x="'+c.x0+'" y="'+c.z0+'" width="'+f(c.x1-c.x0)+'" height="'+f(c.z1-c.z0)+'" stroke="'+stroke+'" stroke-width=".035" fill="'+fill+'"/>').join('');
  const shortcut=shortcutDefs.map(({path:[x,z,xx,zz],name},i)=>{
    const mx=(x+xx)/2,mz=(z+zz)/2;
    return '<g><title>'+esc((i+1)+'. '+name)+'</title><path d="M'+x+' '+z+'L'+xx+' '+zz+'" stroke="#fff" stroke-width=".13" stroke-linecap="round" opacity=".85"/><path d="M'+x+' '+z+'L'+xx+' '+zz+'" stroke="#a855f7" stroke-width=".09" stroke-dasharray=".17 .08"/><circle cx="'+mx+'" cy="'+mz+'" r=".29" fill="#54278b" stroke="white" stroke-width=".035"/><text x="'+mx+'" y="'+(mz+.085)+'" font-size=".25" text-anchor="middle" fill="white" font-weight="bold">'+(i+1)+'</text></g>'
  }).join('');
  const roomLabels=Object.entries(roomBounds).map(([n,b])=>{
    const x=(b.x0+b.x1)/2, mid=(b.z0+b.z1)/2;
    const z=mid<store.d/2 ? Math.min(b.z1,b.z0+.85) : Math.max(b.z0,b.z1-.8);
    return '<text x="'+x+'" y="'+z+'" text-anchor="middle" fill="#fff" stroke="#0d1721" stroke-width=".13" paint-order="stroke" font-size=".49" font-weight="bold">'+esc(n)+'</text>';
  }).join('');
  const route='<polyline points="'+normalRoute.map(p=>p.join(',')).join(' ')+'" fill="none" stroke="#d4e8ff" stroke-width=".05" stroke-dasharray=".22 .13" opacity=".86"/>';
  const starts=spawnPairs.map((start,i)=>['parent','baby'].map(role=>{const [x,z]=start[role],color=role==='parent'?'#93c5fd':'#6ee7b7';return '<g><title>'+role+' start '+(i+1)+'</title><circle cx="'+x+'" cy="'+z+'" r=".18" stroke="#101923" fill="'+color+'" stroke-width=".06"/><text x="'+(x+.24)+'" y="'+(z-.1)+'" font-size=".25" stroke="#101923" paint-order="stroke" stroke-width=".07" fill="'+color+'">'+(role==='parent'?'P':'B')+(i+1)+'</text></g>'}).join('')).join('');
  const grid=Array.from({length:Math.floor(store.w)+1},(_,i)=>'<path d="M'+i+' 0V'+store.d+'"/>').join('')+Array.from({length:Math.floor(store.d)+1},(_,i)=>'<path d="M0 '+i+'H'+store.w+'"/>').join('');
  const toggle=(id,label,color,checked=true)=>'<label class="toggle"><input type="checkbox" data-layer="'+id+'" '+(checked?'checked':'')+'><span class="swatch" style="background:'+color+'"></span>'+esc(label)+'</label>';
  const map='<svg id="map" role="img" aria-labelledby="map-title map-desc" viewBox="0 0 '+store.w+' '+store.d+'" xmlns="http://www.w3.org/2000/svg"><title id="map-title">Showroom reachability, top-down static diagnostics</title><desc id="map-desc">Departments in a '+store.w+' by '+store.d+' metre layout. Blue reachable by both players, green baby-only normal only, amber extended required, orange extended available, pink uncatchable. Purple numbered dashes show the designated baby routes. No actual player positions.</desc><rect width="'+store.w+'" height="'+store.d+'" fill="#132432"/>'+reachLayers+practicalLayer+'<g id="grid" opacity=".14" stroke="#d5e7f4" stroke-width=".015">'+grid+'</g><g id="lowboxes">'+boxes(low,'#c7d5df','rgba(13,23,33,.64)')+'</g><g id="highboxes">'+boxes(high,'#c5b3d5','none')+'</g><g id="route">'+route+'</g><g id="shortcuts">'+shortcut+'</g><g id="starts">'+starts+'</g><g id="labels">'+roomLabels+'</g><rect width="'+store.w+'" height="'+store.d+'" fill="none" stroke="#b7c9d8" stroke-width=".04"/></svg>';
  const metrics='<div class="metrics"><div><small>Normal only</small><strong>'+fmt(stats[2])+'</strong><span>baby-only positions</span></div><div class="amber"><small>Extended required</small><strong>'+fmt(stats[3])+'</strong><span>'+area(stats[3])+' m² sampled area</span></div><div class="orange"><small>Extended available</small><strong>'+fmt(stats[6])+'</strong><span>'+area(stats[6])+' m²; normal also works</span></div><div class="ok"><small>Impossible to catch</small><strong>'+fmt(stats[4])+'</strong><span>sampled positions</span></div><div><small>Baby-only shortcuts</small><strong>'+shortcutDefs.length+'</strong><span>designated routes (not tested here)</span></div></div>';
  const styles=':root{color-scheme:dark;--bg:#101923;--panel:#172735;--tx:#e4eef8;--muted:#a9bfce;--line:#354c60}*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--tx);font:15px/1.45 system-ui,sans-serif}main{max-width:1440px;margin:auto;padding:22px}h1{font-size:clamp(26px,4vw,44px);margin:0;letter-spacing:-.04em}h2{font-size:20px;margin:0 0 12px}header>p{color:var(--muted);margin:5px 0 15px}strong{display:block;font-size:25px}small{font-size:13px;text-transform:uppercase;letter-spacing:.05em;color:var(--muted)}.badge{display:inline-block;border:1px solid #6e8192;border-radius:99px;padding:4px 10px;color:#cbd5e1;font-size:12px;font-weight:600}.metrics{display:grid;grid-template-columns:repeat(5,1fr);gap:8px;margin:18px 0}.metrics>div,.panel{padding:14px;background:var(--panel);border:1px solid var(--line);border-radius:10px}.metrics span{font-size:13px;color:var(--muted)}.amber strong{color:#fbbf24}.orange strong{color:#fb923c}.ok strong{color:#6ee7b7}.layout{display:grid;grid-template-columns:minmax(0,3fr) minmax(240px,1fr);gap:14px;align-items:start}.mapwrap{border:1px solid var(--line);overflow:hidden;border-radius:10px;position:relative}.mapwrap svg{width:100%;display:block;height:auto}fieldset{border:0;padding:0;margin:8px 0 14px}legend{color:var(--muted);font-weight:bold;margin-bottom:3px}.toggle{display:flex;align-items:center;gap:8px;min-height:30px;font-size:14px}.toggle input{width:18px;height:18px;accent-color:#6ee7b7}.swatch{width:14px;height:14px;border:1px solid #b7c9d8;display:inline-block;border-radius:2px}.panel p{color:var(--muted);font-size:13px;margin:8px 0}button{padding:8px 12px;border:1px solid var(--line);background:#243e55;color:white;border-radius:5px;font:inherit}button:focus-visible,input:focus-visible{outline:3px solid #fbbf24;outline-offset:2px}.tables{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:14px}.scroll{overflow:auto}table{border-collapse:collapse;width:100%;font-size:13px}th,td{text-align:right;padding:7px;border-bottom:1px solid var(--line)}th:first-child,td:first-child{text-align:left}ol{padding-left:20px;font-size:14px}li{padding:3px 0}.foot{color:var(--muted);font-size:13px;margin-top:15px}.coordinate{padding:6px 8px;background:#0d1721;color:#e4eef8;border-top:1px solid var(--line);min-height:32px;font-size:13px}@media(max-width:850px){.layout,.tables{grid-template-columns:1fr}.metrics{grid-template-columns:repeat(2,1fr)}main{padding:13px}.toggle{min-height:40px}}';
  const rows=Object.entries(roomStats).map(([room,s])=>'<tr><td>'+esc(room)+'</td><td>'+fmt(s[1])+'</td><td>'+fmt(s[2])+'</td><td>'+fmt(s[3])+'</td><td>'+fmt(s[6])+'</td><td>'+fmt(s[4])+'</td></tr>').join('');
  const list=shortcutDefs.map((s,i)=>'<li>'+esc(s.name)+' <span style="color:#a9bfce">('+s.path.map(f).join(', ')+')</span></li>').join('');
  const toggles='<fieldset><legend>Reachability</legend>'+[0,1,2,3,6,4,5].map(i=>toggle('state'+i,names[i]+' ('+fmt(stats[i])+')',colors[i])).join('')+'</fieldset><fieldset><legend>Map overlays</legend>'+toggle('lowboxes','Solid (baby-height) colliders','#627688')+toggle('highboxes','Overhead (parent-height) colliders','#c5b3d5')+toggle('grid','1 metre grid','#566b7c')+toggle('route','Planned normal route','#d4e8ff')+toggle('shortcuts','Designated baby-only shortcuts','#a855f7')+toggle('starts','Design spawn pairs','#93c5fd')+toggle('labels','Department names','#ffffff')+toggle('practical','Practical catch stance overlay','#d4f6e7',false)+'</fieldset>';
  // Embedded class data is only static geometry; avoid external files or requests.
  const encoded=Buffer.from(state).toString('base64');
  const patchEncoded=Buffer.from(practical).toString('base64');
  const client='const data=Uint8Array.from(atob('+JSON.stringify(encoded)+'),c=>c.charCodeAt(0));const names='+JSON.stringify(names)+';const patch=Uint8Array.from(atob('+JSON.stringify(patchEncoded)+'),c=>c.charCodeAt(0));const patchNames='+JSON.stringify(PATCH_NAMES)+';const w='+w+',d='+d+',step='+step+';const map=document.getElementById("map");const out=document.getElementById("coordinate");function apply(input){document.getElementById(input.dataset.layer).style.display=input.checked?"":"none"}document.querySelectorAll("[data-layer]").forEach(input=>{input.addEventListener("change",()=>apply(input));apply(input)});document.getElementById("reset").addEventListener("click",()=>document.querySelectorAll("[data-layer]").forEach(input=>{input.checked=input.dataset.layer!=="practical";apply(input)}));function showCoordinate(e){const p=map.createSVGPoint();p.x=e.clientX;p.y=e.clientY;const q=p.matrixTransform(map.getScreenCTM().inverse());const x=Math.max(0,Math.min(w-1,Math.round(q.x/step))),z=Math.max(0,Math.min(d-1,Math.round(q.y/step)));out.textContent="X "+(x*step).toFixed(2)+" m · Z "+(z*step).toFixed(2)+" m · "+names[data[z*w+x]]+(patch[z*w+x]?" · "+patchNames[patch[z*w+x]]:"")}map.addEventListener("pointermove",showCoordinate);map.addEventListener("pointerdown",showCoordinate);map.addEventListener("pointerleave",e=>{if(e.pointerType!=="touch")out.textContent="Hover or tap the map for position classification."});';
  const html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Static showroom designer diagnostics</title><style>'+styles+'</style></head><body><main><header><span class="badge">OFFLINE · DEVELOPER ONLY</span><h1>Showroom reachability</h1><p>'+store.w+' × '+store.d+' m · '+(step*100)+' cm sample grid · source fingerprint '+esc(fingerprint)+' · audit '+esc(auditFingerprint)+(label?' · '+esc(label):'')+' · no live player information</p></header>'+metrics+'<div class="layout"><section aria-label="Floor plan"><div class="mapwrap">'+map+'<div class="coordinate" id="coordinate" aria-live="off">Hover or tap the map for position classification.</div></div><p class="foot">North is up. Purple numbers are intended baby shortcuts, not actual player trails. P/B labels mark fixed design start pairs.</p></section><aside class="panel"><h2>Layers</h2>'+toggles+'<button id="reset">Reset default layers</button><p>Amber means no normal catch witness; orange means normal and extended witnesses coexist. Pink means no certified catch. Turn on the practical overlay: mint dots mark broad ordinary stance, white hatching marks cramped stance. '+(supportsPractical?'Broad criterion: at least '+practicalCatchArea+' m² clear parent floor within '+practicalReach+' m. Broad '+fmt(practicalStats[1])+'; cramped '+fmt(practicalStats[2])+'.':'This checkout does not export a practical stance rule.')+'</p></aside></div><div class="tables"><section class="panel scroll"><h2>Department audit</h2><table><thead><tr><th>Department</th><th>Both</th><th>Normal only</th><th>Extended required</th><th>Extended available</th><th>Uncatchable</th></tr></thead><tbody>'+rows+'</tbody></table><p>Counts are grid samples, not square metres. '+edgeCount+' continuous edge witnesses were certified by collision-checked walks between parent-reachable samples.</p></section><section class="panel"><h2>Shortcut index</h2><ol>'+list+'</ol></section></div><p class="foot">Static collision diagnostic using this checkout’s generated collider layout and reunion function. Parent and baby reachability are four-connected flood fills from all starting pairs. At each baby-only sample we test normal catch witnesses, continuous resolved edge witnesses, then actual extended catches. Practical stance eligibility is assessed separately using the current runtime’s sample threshold. Furniture outlines are collision boxes, not art meshes. Sampling is not a mathematical proof of continuous geometry. This file has no server, no telemetry, no live input, and no game integration. Normal catch threshold: '+reach+' m; maximum catch threshold: '+refugeReach+' m. The listed shortcuts come from design metadata; their traversal is checked separately by game tests.</p></main><script>'+client+'</script></body></html>';

  return html;
}
// Separate geometry loading from the CLI's argument/output handling so the
// strict failure path can be exercised with a tiny synthetic level.
async function loadDesignerSource() {
  // Actual layout() packs model files as the Worker build does. Missing model
  // files must fail loudly rather than produce an incomplete diagnostic.
  const {layout}=await import('../src/showroom/layout.js');
  const {colliders}=layout();
  return {colliders, report:auditFloor({colliders})};
}
export async function run(args=process.argv.slice(2), loadSource=loadDesignerSource) {
  const usage='Usage: node tools/designer-floor-plan.mjs --out <directory> [--strict] [--label <snapshot>]';
  if (args.includes('--help')) { console.log(usage); return 0; }
  let out, strict=false, label='';
  for(let i=0;i<args.length;i++){
    if(args[i]==='--out' && !out && args[i+1] && !args[i+1].startsWith('--')) out=resolvePath(args[++i]);
    else if(args[i]==='--strict' && !strict) strict=true;
    else if(args[i]==='--label' && !label && args[i+1] && !args[i+1].startsWith('--')) label=args[++i];
    else throw Error(usage);
  }
  if(!out) throw Error(usage);
  const {colliders,report,store=STORE,starts=STARTS,shortcuts=SHORTCUTS,route=ROUTE}=await loadSource();
  const fingerprint=reportFingerprint(colliders);
  const auditFingerprint=diagnosticFingerprint();
  const html=renderFloorPlan({colliders,report,fingerprint,auditFingerprint,label,store,starts,shortcuts,route});
  mkdirSync(out,{recursive:true});
  writeFileSync(join(out,'designer-floor-plan.html'),html);
  const summary={fingerprint,auditFingerprint,label,step:report.step,reach,refugeReach,practicalReach,practicalCatchArea,stats:report.stats,names:NAMES,practicalStats:report.practicalStats,practicalNames:PATCH_NAMES,edgeCount:report.edgeCount,roomStats:report.roomStats,shortcuts:shortcuts.length,store};
  writeFileSync(join(out,'diagnostic-summary.json'),JSON.stringify(summary,null,2)+'\n');
  console.log(summary);
  console.log('Wrote local HTML and JSON to '+out);
  // Always produce the diagnostic for debugging; strict mode additionally
  // returns a nonzero status when the layout has any uncatchable sample.
  return strict && report.stats[CLASS.UNREACHABLE] ? 1 : 0;
}
if(process.argv[1] && resolvePath(process.argv[1])===fileURLToPath(import.meta.url))
  run().then(code=>{process.exitCode=code;}).catch(error=>{console.error(error.message);process.exitCode=1;});

