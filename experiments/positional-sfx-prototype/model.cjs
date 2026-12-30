// Standalone fixture; not a Worker or security boundary. Units are metres.
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.Positional=api;})(globalThis,function(){
const RANGES={tap:4,giggle:4,crash:6},TTL=1500,clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),opposite=r=>r==='a'?'b':'a';
function projected(e,p){const dx=e.x-p.x,dz=e.z-p.z,d=Math.hypot(dx,dz),R=RANGES[e.kind];if(e.occluded!==false||!R||d>=R)return null;return {d,gain:d<=1?1:((R-d)/(R-1))**2,pan:d===0?0:clamp((-Math.cos(p.h)*dx+Math.sin(p.h)*dz)/d,-1,1)*.6};}
function route(e,positions,mode){const out={a:null,b:null,tv:null};if(mode==='tv'){out.tv={gain:1,pan:0,d:0};return out;}for(const r of ['a','b'])out[r]=r===e.actor?{gain:1,pan:0,d:0}:projected(e,positions[r]);return out;}
class Fixture{constructor(){this.resetAll();}
resetAll(){this.round=1;this.seq=0;this.clock=0;this.mode='phones';this.positions={a:{x:0,z:0,h:0},b:{x:0,z:2,h:0}};this.devices={};for(const k of ['a','b','tv'])this.devices[k]={round:1,floor:0,seen:new Set(),active:true,mute:false,volume:.65,unlocked:false};}
emit(kind,actor,x,z,occluded=false,now=this.clock){if(!(kind in RANGES)||!['a','b'].includes(actor))throw Error('bad fixture');return {room:'fixture',round:this.round,seq:++this.seq,kind,actor,x,z,occluded,at:now};}
receive(e,k,now=this.clock){const d=this.devices[k];if(e.room!=='fixture'||e.round!==this.round||d.round!==this.round)return {reason:'wrong room/round'};if(e.seq<=d.floor||d.seen.has(e.seq))return {reason:'duplicate/snapshot'};d.seen.add(e.seq);if(now-e.at>TTL||now<e.at)return {reason:'stale event'};if(!d.active)return {reason:'background'};if(!d.unlocked)return {reason:'needs sound gesture'};if(d.mute||d.volume===0)return {reason:'muted'};const hit=route(e,this.positions,this.mode)[k];if(!hit)return {reason:'out of range / wall / route'};return {reason:'schedule',gain:hit.gain*d.volume,pan:hit.pan,d:hit.d,kind:e.kind};}
reconnect(k){const d=this.devices[k];d.active=true;d.unlocked=false;d.round=this.round;d.floor=this.seq;d.seen.clear();}
background(k){this.devices[k].active=false;this.devices[k].unlocked=false;}
nextRound(){this.round++;this.seq=0;for(const d of Object.values(this.devices)){d.round=this.round;d.floor=0;d.seen.clear();}}
}
function sound(ctx,kind,hit){if(!ctx||ctx.state!=='running'||hit.reason!=='schedule')return false;
 const t=ctx.currentTime,volume=ctx.createGain();volume.gain.value=clamp(hit.gain,0,1)*.26;
 const pan=typeof ctx.createStereoPanner==='function'?ctx.createStereoPanner():null;if(pan){pan.pan.value=hit.pan;volume.connect(pan);pan.connect(ctx.destination);}else volume.connect(ctx.destination);
 const slices=kind==='tap'?[[.00,.075,'triangle',180,90]]:kind==='crash'?[[0,.07,'square',220,50],[.04,.10,'triangle',85,40],[.11,.12,'triangle',54,32]]:[[0,.04,'triangle',480,580],[.07,.055,'triangle',600,430]];
 let last=0;for(const [begin,dur,wave,f1,f2] of slices){const o=ctx.createOscillator(),g=ctx.createGain(),now=t+begin;o.type=wave;o.frequency.setValueAtTime(f1,now);o.frequency.exponentialRampToValueAtTime(f2,now+dur);g.gain.setValueAtTime(.0001,now);g.gain.linearRampToValueAtTime(.6,now+.008);g.gain.exponentialRampToValueAtTime(.0001,now+dur);o.connect(g);g.connect(volume);o.start(now);o.stop(now+dur+.01);last=Math.max(last,begin+dur+.01);}return {gain:volume,pan,end:t+last};}
return {Fixture,projected,route,RANGES,TTL,sound};
});