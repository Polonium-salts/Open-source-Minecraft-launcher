import test from "node:test";
import assert from "node:assert/strict";
import { findMatchingInstance } from "./modTarget.ts";

const fabric = { id: "fabric", mcVersion: "1.21.4", loader: "Fabric", type: "release", installedAt: 1 };
const forge = { ...fabric, id: "forge", loader: "forge", installedAt: 3 };

test("mod target rejects incompatible loaders and patch versions", () => {
  assert.equal(findMatchingInstance([forge], ["1.21.4"], ["fabric"]), undefined);
  assert.equal(findMatchingInstance([fabric], ["1.21.1"], ["fabric"]), undefined);
  assert.equal(findMatchingInstance([fabric, forge], ["1.21.4"], ["fabric"], "forge"), fabric);
});

test("multi-loader builds prefer the selected compatible instance, then newest", () => {
  const list = [fabric, forge];
  assert.equal(findMatchingInstance(list, ["v1.21.4"], ["fabric", "forge"], "fabric"), fabric);
  assert.equal(findMatchingInstance(list, ["1.21.4"], ["fabric", "forge"]), forge);
});
