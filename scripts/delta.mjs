import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { deflateRawSync } from 'node:zlib';
import { execFileSync } from 'node:child_process';
import os from 'node:os';

const [base, target, output] = process.argv.slice(2);
if (!output) throw Error('Usage: node scripts/delta.mjs old-unpacked new-unpacked output.exe');
const version = JSON.parse(fs.readFileSync('package.json')).version;
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'osml-delta-'));
const blob = path.join(temp,'patch.bin');
const pieces = [];
const hash = data => createHash('sha256').update(data).digest('hex');
const int = n => { const b = Buffer.alloc(4); b.writeInt32LE(n); return b; };
const str = value => {const b=Buffer.from(value); return Buffer.concat([int(b.length),b]);};
const files = fs.readdirSync(target,{recursive:true}).filter(f=>fs.statSync(path.join(target,f)).isFile()).sort();
pieces.push(str(version),int(files.length));
for (const file of files) {
  const data = fs.readFileSync(path.join(target,file));
  const old = path.join(base,file);
  const source = fs.existsSync(old) ? fs.readFileSync(old) : Buffer.alloc(0);
  pieces.push(str(file),str(hash(data)),int(data.length));
  for(let offset=0; offset<data.length; offset+=65536){
    const block=data.subarray(offset,offset+65536);
    if(block.equals(source.subarray(offset,offset+block.length))) pieces.push(int(0));
    else pieces.push(int(block.length),block);
  }
}
try {
  fs.writeFileSync(blob,deflateRawSync(Buffer.concat(pieces),{level:9}));
  execFileSync(path.join(process.env.WINDIR,'Microsoft.NET/Framework64/v4.0.30319/csc.exe'),
    ['/nologo','/target:winexe','/optimize+','/codepage:65001','/resource:'+blob+',patch','/out:'+path.resolve(output),path.resolve('scripts/Delta.cs')],{stdio:'inherit'});
} finally {fs.rmSync(blob,{force:true});fs.rmdirSync(temp);}

