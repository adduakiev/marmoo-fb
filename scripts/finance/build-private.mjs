import {build} from 'esbuild'
import {mkdir,copyFile,writeFile} from 'node:fs/promises'
const out='build/finance'
await mkdir(out+'/api',{recursive:true})
await build({
 entryPoints:['scripts/finance/preview.tsx'],bundle:true,minify:true,
 define:{'import.meta.env.BASE_URL':JSON.stringify('/'),'process.env.NODE_ENV':JSON.stringify('production')},
 outfile:out+'/board.js',legalComments:'none',charset:'ascii'
})
for(const file of ['index.html','vercel.json','api/marmoo.js'])await copyFile('scripts/finance/'+file,out+'/'+file)
await writeFile(out+'/package.json',JSON.stringify({type:'module',private:true}))
