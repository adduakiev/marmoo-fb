import {build} from 'esbuild'
import {readFile,mkdir,copyFile,writeFile} from 'node:fs/promises'
const out='build/finance'
await mkdir(out+'/api',{recursive:true})
await build({
 entryPoints:['scripts/finance/preview.tsx'],bundle:true,external:['/*.otf'],minify:true,
 define:{'import.meta.env.BASE_URL':JSON.stringify('/'),'process.env.NODE_ENV':JSON.stringify('production')},
 outfile:out+'/board.js',legalComments:'none',charset:'ascii'
})
for(const file of ['index.html','vercel.json','api/marmoo.js'])await copyFile('scripts/finance/'+file,out+'/'+file)
await writeFile(out+'/package.json',JSON.stringify({type:'module',private:true,dependencies:{'@vercel/functions':'^3.0.0'}}))


for (const file of ['marmoo_monster.png','marmoo_logo.png','PryvidSans-Regular.otf','PryvidSans-Semi.otf','PryvidSans-Heavy.otf'])await copyFile('public/'+file,out+'/'+file)
if(process.env.MARMOO_ARCHIVE_JSON){
 const seed=JSON.parse(await readFile(process.env.MARMOO_ARCHIVE_JSON,'utf8'))
 const file=out+'/api/marmoo.js'
 const source=await readFile(file,'utf8')
 await writeFile(file,source.replace('/*PRIVATE_ARCHIVE*/{}',()=>JSON.stringify(seed)))
}
