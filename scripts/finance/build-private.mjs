import {build} from 'esbuild'
import {readFile,mkdir,copyFile,writeFile} from 'node:fs/promises'
const out='build/finance'
await mkdir(out+'/api',{recursive:true})
await build({
 entryPoints:['scripts/finance/preview.tsx'],bundle:true,external:['/*.otf'],minify:true,
 define:{'import.meta.env.BASE_URL':JSON.stringify('/'),'process.env.NODE_ENV':JSON.stringify('production')},
 outfile:out+'/board.js',legalComments:'none',charset:'ascii'
})
for(const file of ['index.html','vercel.json','api/night.js','api/team.js','api/visits.js','api/pnl.js','api/marmoo.js','api/purchases.js','api/settlement.js','api/ingredients.js'])await copyFile('scripts/finance/'+file,out+'/'+file)
await writeFile(out+'/package.json',JSON.stringify({type:'module',private:true,dependencies:{'@vercel/functions':'^3.0.0'}}))


for (const file of ['marmoo_monster.png','marmoo_logo.png','PryvidSans-Regular.otf','PryvidSans-Semi.otf','PryvidSans-Heavy.otf'])await copyFile('public/'+file,out+'/'+file)
if(process.env.MARMOO_ARCHIVE_JSON){
 const seed=JSON.parse(await readFile(process.env.MARMOO_ARCHIVE_JSON,'utf8'))
 const file=out+'/api/marmoo.js'
 const source=await readFile(file,'utf8')
 await writeFile(file,source.replace('/*PRIVATE_ARCHIVE*/{}',()=>JSON.stringify(seed)))
}


for(const [env,target,marker] of [
 ['MARMOO_VISITS_JSON','visits','/*PRIVATE_ARCHIVE*/{}'],
 ['MARMOO_PNL_JSON','pnl','/*PRIVATE_ARCHIVE*/{}'],
 ['MARMOO_INGREDIENTS_JSON','ingredients','/*PRIVATE_ARCHIVE*/{}'],
 ['MARMOO_CARDS_JSON','ingredients','/*PRIVATE_CARDS*/[]'],
 ['MARMOO_PURCHASES_JSON','purchases','/*PRIVATE_ARCHIVE*/{}'],
 ['MARMOO_STATEMENTS_JSON','settlement','/*PRIVATE_SETTLEMENTS*/[]']
]){
 if(!process.env[env])continue
 const seed=JSON.parse(await readFile(process.env[env],'utf8'))
 const file=out+'/api/'+target+'.js'
 const source=await readFile(file,'utf8')
 await writeFile(file,source.replace(marker,()=>JSON.stringify(seed)))
}






