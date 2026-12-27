import test from "node:test";
import assert from "node:assert/strict";
import { roomDiff } from "./roomDiff.ts";
const mod = (fileName:string,size=20) => ({fileName,size,enabled:fileName.endsWith(".jar")});
const a=mod("a.jar"), b=mod("b.jar");
test("room diff compares size independent of order",()=>{
  assert.deepEqual(roomDiff([a,b],[b,a]),[]);
  assert.equal(roomDiff([a],[mod("a.jar",21)])[0].kind,"大小不同");
});
test("room diff preserves exact matches before pairing disabled mods",()=>{
  assert.deepEqual(roomDiff([mod("a.jar.dis"),a],[a]).map(x=>x.kind),["本机缺少"]);
  assert.equal(roomDiff([a],[mod("a.jar.disabled")])[0].kind,"启停不同");
});
test("room diff distinguishes extra and missing",()=>{
  assert.deepEqual(roomDiff([a],[b]).map(x=>x.kind),["本机缺少","本机独有"]);
});
test("room diff compares versions and ignores loader casing",()=>{
  const v={mcVersion:"1.21",loader:"Fabric",loaderVersion:"1",versionType:"release",optifineVersion:"",fabricApiVersion:""};
  assert.deepEqual(roomDiff([],[],v,{...v,id:"x",type:"release",installedAt:1,loader:"fabric",loaderVersion:"2",mcVersion:"1.20"}).map(x=>x.kind),["游戏版本","加载器版本"]);
});
