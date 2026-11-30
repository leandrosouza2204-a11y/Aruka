import {readFileSync} from 'node:fs';
import {spawn} from 'node:child_process';
const url=new URL(process.env.VITE_SUPABASE_URL);if(!['127.0.0.1','localhost'].includes(url.hostname)||url.port!=='54321')throw Error('LOCAL_TARGET_REQUIRED');const source=readFileSync('scripts/lib/local-supabase-runtime.mjs','utf8');process.env.VITE_SUPABASE_ANON_KEY=source.match(/const DEFAULT_LOCAL_ANON_KEY\s*=\s*"([^"]+)"/)[1];
const child=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5173','--strictPort','--force'],{stdio:'inherit',env:process.env});process.on('SIGINT',()=>child.kill('SIGINT'));child.on('exit',code=>process.exit(code??1));
