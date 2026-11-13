import {readFileSync,realpathSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
const base=fileURLToPath(new URL('../../../web/',import.meta.url));
const types={html:'text/html; charset=utf-8',mjs:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',png:'image/png',woff2:'font/woff2',svg:'image/svg+xml'};
export function webAsset(path){const name=path==='/'||path==='/web/'||path==='/web'?'index.html':path.startsWith('/web/')?path.slice(5):null;if(!name||!name.split('/').every(part=>/^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)?$/.test(part)))return null;const type=types[name.split('.').at(-1)];if(!type)return null;try{const file=realpathSync(join(base,name));if(!file.startsWith(realpathSync(base)+'/'))return null;return{body:readFileSync(file),type}}catch{return null}}
