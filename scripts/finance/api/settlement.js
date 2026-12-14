// Only aggregate rows from the checked partner statement belong in this private bundle.
const reports=/*PRIVATE_SETTLEMENTS*/[]
export default function handler(req,res){
 res.setHeader('Cache-Control','private, no-store')
 if(process.env.VERCEL_ENV!=='preview'||req.method!=='GET')return res.status(403).end()
 return res.json({reports})
}

