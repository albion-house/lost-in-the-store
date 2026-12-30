import {build} from 'esbuild'
import {mkdir,copyFile} from 'node:fs/promises'
import {layout} from './src/showroom/layout.js'
const out = 'dist/chatgpt'
// The showroom's furniture pack, its index and its collision boxes, made from
// the layout on every build, and three.js from the copy in this repository.
const {colliders,pack,index} = layout()
const three = new URL('experiments/kit-showroom/vendor/three/',import.meta.url).pathname
const kit = {name:'kit',setup(b){
  b.onResolve({filter:/^kit:/},a=>({path:a.path,namespace:'kit'}))
  b.onLoad({filter:/.*/,namespace:'kit'},a=>a.path==='kit:pack'?{contents:pack,loader:'binary'}
    :{contents:JSON.stringify(a.path==='kit:index'?index:colliders),loader:'json'})
  b.onResolve({filter:/^three(\/addons\/.*)?$/},a=>({path:three+(a.path==='three'?'three.module.js':a.path.slice(6))}))
}}
const bundle = async (entry,more={}) => (await build({entryPoints:[entry],bundle:true,write:false,minify:true,plugins:[kit],...more})).outputFiles[0].text
const client = await bundle('src/client.js',{external:['/showroom.js*']})
const scene = await bundle('src/showroom/scene.js',{format:'esm'})
const classic = await bundle('src/classic/client.js')
await build({
  entryPoints:['src/worker.js'], outfile:'site/dist/server/index.js',
  format:'esm', bundle:true, loader:{'.html':'text','.css':'text','.png':'binary'}, plugins:[kit],
  define:{CLIENT:JSON.stringify(client),SCENE:JSON.stringify(scene),CLASSIC:JSON.stringify(classic)}
})
await mkdir(out+'/.openai',{recursive:true})
await mkdir(out+'/dist/server',{recursive:true})
for (const path of ['.openai/hosting.json','dist/server/index.js'])
  await copyFile('site/'+path,out+'/'+path)
