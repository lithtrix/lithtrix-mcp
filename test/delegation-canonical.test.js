import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";

import {
  canonicalDelegationContractBytesV1,
  normalizeDelegationContractV1,
} from "../lib/delegation-canonical.js";

const RECIPIENT = "22222222-2222-2222-2222-222222222222";
const TASK = "33333333-3333-3333-3333-333333333333";
const CONTRACT = {
  read_set: ["memory:swarm:brief"],
  write_set: ["memory:team/a"],
  assumptions: {},
  version_refs: [],
  ttl_seconds: 3600,
  verifier_obligations: null,
  conflict_policy: "last_writer_wins_audit",
};

test("canonical bytes match Python swarm_delegation_canonical fixture", () => {
  const normalized = normalizeDelegationContractV1(CONTRACT);
  const jsBytes = canonicalDelegationContractBytesV1(RECIPIENT, TASK, normalized);

  const py = spawnSync(
    "python3",
    [
      "-c",
      `
import json, sys
from app.services.swarm_delegation_canonical import (
    canonical_delegation_contract_bytes_v1,
    normalize_delegation_contract_v1,
)
contract = json.loads(sys.argv[1])
recipient = sys.argv[2]
task = sys.argv[3]
normalized = normalize_delegation_contract_v1(contract)
print(canonical_delegation_contract_bytes_v1(recipient, task, normalized).decode("utf-8"))
`.trim(),
      JSON.stringify(CONTRACT),
      RECIPIENT,
      TASK,
    ],
    { cwd: new URL("../../lithtrix-api", import.meta.url).pathname, encoding: "utf8" },
  );
  assert.equal(py.status, 0, py.stderr || py.stdout);
  const pyText = py.stdout.trim();
  assert.equal(jsBytes.toString("utf8"), pyText);
});
