import test from "node:test";
import assert from "node:assert/strict";
import { planMods, installPlan } from "./modPlan.ts";
import type { ContentVersionItem as Build } from "./types.ts";

const dep = (id: string, version: string | null = null, optional = false) => ({
  project_id: id, version_id: version, dependency_type: optional ? "optional" as const : "required" as const,
});
function build(id: string, dependencies: Build["dependencies"] = []): Build {
  return { id, dependencies, projectId: id, name: id, versionNumber: id, downloads: 0,
    gameVersions: ["1.21"], loaders: ["fabric"],
    files: [{ filename: id + ".jar", sha1: id, size: 10, primary: true, url: "https://example.org/" + id }] };
}
const main = build("main", [dep("api"),dep("base"),dep("extra",null,true)]);
const src = {
  list: async (id: string) => [build(id, id === "api" ? [dep("base"),dep("main")] : [])],
  pinned: async (id: string,v: string) => ({ ...build(id), id:v }),
};
test("transitive dependencies precede main, duplicates and cycles terminate",async()=>{
  const { rows, optional } = await planMods("main",main,"1.21","fabric",[],src);
  assert.deepEqual(rows.map(r=>r.project),["base","api","main"]);
  assert.ok(optional.has("extra"));
  const withExtra = await planMods("main",main,"1.21","fabric",[],src,new Set(["extra"]));
  assert.equal(withExtra.rows.length,4);
});
test("wrong loader and conflicting version pins are rejected",async()=>{
  await assert.rejects(planMods("main",main,"1.21","forge",[],src),/不匹配/);
  await assert.rejects(planMods("main",build("main",[dep("a","x"),dep("a","y")]),"1.21","fabric",[],src),/冲突/);
});
test("disabled and changed files prevent writes",async()=>{
  for (const local of [{name:"api.jar.disabled",enabled:false,sha1:"api"},{name:"api.jar",enabled:true,sha1:"changed"}]){
    const {rows} = await planMods("main",main,"1.21","fabric",[local],src);
    await assert.rejects(installPlan(rows,new Set(),async()=>assert.fail()),/冲突/);
  }
});
test("skip installed files by hash and retry only unfinished items",async()=>{
  const {rows}=await planMods("main",main,"1.21","fabric",[{name:"renamed.jar",enabled:true,sha1:"base"}],src);
  const done=new Set<string>(), ids:string[]=[];
  await assert.rejects(installPlan(rows,done,async row=>{ids.push(row.project);if(row.project==="main")throw Error("offline")}));
  await installPlan(rows,done,async row=>{ids.push(row.project)});
  assert.deepEqual(ids,["api","main","main"]);
});
test("unavailable dependencies cannot be silently skipped",async()=>{
  await assert.rejects(planMods("main",main,"1.21","fabric",[],{...src,list:async()=>[]}),/未找到/);
});
