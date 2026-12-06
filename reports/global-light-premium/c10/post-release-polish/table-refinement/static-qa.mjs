import {createServer} from 'node:http';
import {readFileSync,existsSync} from 'node:fs';
import {join,extname,normalize} from 'node:path';
const root='.dashboard-qa-table-refinement';
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.webmanifest':'application/manifest+json','.woff2':'font/woff2'};
createServer((req,res)=>{const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);if(path.includes('..')){res.writeHead(400);res.end();return}let f=join(root,normalize(path).replace(/^[/\\]+/,''));if(path==='/'||!existsSync(f))f=join(root,'index.html');try{const b=readFileSync(f);res.writeHead(200,{'Content-Type':mime[extname(f)]||'application/octet-stream','Cache-Control':'no-store'});res.end(b)}catch{res.writeHead(404);res.end()}}).listen(5182,'127.0.0.1',()=>console.log('LOCAL_STATIC_QA_READY'));
