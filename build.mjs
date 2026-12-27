import {build} from 'esbuild'
import {mkdir,copyFile} from 'node:fs/promises'
const out = 'dist/chatgpt'
const client = await build({entryPoints:['src/client.js'],bundle:true,write:false,minify:true,alias:{'#platform':'./src/platform/site.js'}})
await build({
  entryPoints:['src/worker.js'], outfile:'site/dist/server/index.js',
  format:'esm', bundle:true, loader:{'.html':'text','.css':'text'},
  define:{CLIENT:JSON.stringify(client.outputFiles[0].text)}
})
await mkdir(out+'/.openai',{recursive:true})
await mkdir(out+'/dist/server',{recursive:true})
for (const path of ['.openai/hosting.json','dist/server/index.js'])
  await copyFile('site/'+path,out+'/'+path)
