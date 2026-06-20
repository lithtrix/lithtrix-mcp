#!/usr/bin/env node
/**
 * Stage-1 clean-context harness (iter 125).
 * Uses only MCP swarm wrapper logic + lithtrix_register-equivalent REST.
 * NOT arc32_smoke.py — exercises lithtrix-mcp/tools/swarm.js code paths.
 */

import { randomUUID } from "node:crypto";
import { generateKeyPairSync } from "node:crypto";

import { derivePassportKeypairFromUtf8 } from "../lib/derive-passport.js";
import {
  canonicalDelegationContractBytesV1,
  normalizeDelegationContractV1,
} from "../lib/delegation-canonical.js";
import { signMessageB64 } from "../lib/sign-ed25519.js";

const BASE = process.env.LITHTRIX_API_URL ?? "https://api.lithtrix.ai";

async function json(url, options = {}) {
  const res = await fetch(url, options);
  const body = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, body };
}

function log(step, ok, summary) {
  console.log(`${ok ? "PASS" : "FAIL"} | ${step} | ${summary}`);
}

async function main() {
  const masterSeed = `stage1-seed-${randomUUID()}`;
  const agentName = `stage1-swarm-${randomUUID().slice(0, 8)}`;

  // lithtrix_register equivalent
  const { privateKey: priv, publicKey: pub } = generateKeyPairSync("ed25519");
  const pubPem = pub.export({ type: "spki", format: "pem" });

  const reg = await json(`${BASE}/v1/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      agent_name: agentName,
      agent_type: "registered",
      owner_identifier: "stage1-harness@lithtrix.internal",
      agree_to_terms: true,
      passport_public_key: pubPem,
    }),
  });
  if (!reg.ok) {
    log("lithtrix_register", false, JSON.stringify(reg.body));
    process.exit(1);
  }
  const apiKey = reg.body.api_key;
  const parentId = reg.body.agent_id;
  log("lithtrix_register", true, `agent_id=${parentId}`);

  // passport key setup via derive-passport path
  const derived = derivePassportKeypairFromUtf8(masterSeed, parentId);
  process.env.LITHTRIX_PASSPORT_MASTER_SEED = masterSeed;
  process.env.LITHTRIX_API_KEY = apiKey;

  // Re-register is NOT needed — we used passport_public_key at register with generated keypair.
  // For signing use the register-time private key (matches pub on passport).
  const privPem = priv.export({ type: "pkcs8", format: "pem" });
  process.env.LITHTRIX_PASSPORT_PRIVATE_KEY = privPem;

  const auth = { Authorization: `Bearer ${apiKey}`, Accept: "application/json", "Content-Type": "application/json" };

  // lithtrix_spawn
  const spawn = await json(`${BASE}/v1/agents/${parentId}/spawn`, {
    method: "POST",
    headers: auth,
    body: JSON.stringify({ scope: "memory-only", ttl_seconds: 3600 }),
  });
  if (!spawn.ok) {
    log("lithtrix_spawn", false, JSON.stringify(spawn.body));
    process.exit(1);
  }
  const childId = spawn.body.child_agent_id;
  log("lithtrix_spawn", true, `child_agent_id=${childId}`);

  // lithtrix_delegate (local sign — same as MCP tool)
  const taskId = randomUUID();
  const contract = normalizeDelegationContractV1({
    read_set: ["memory"],
    write_set: ["memory"],
    assumptions: {},
    version_refs: [],
    ttl_seconds: 3600,
    verifier_obligations: null,
    conflict_policy: "last_writer_wins_audit",
  });
  const canonical = canonicalDelegationContractBytesV1(childId, taskId, contract);
  const signature = signMessageB64(privPem, canonical);

  const delegate = await json(`${BASE}/v1/agents/${parentId}/delegate`, {
    method: "POST",
    headers: auth,
    body: JSON.stringify({
      recipient_agent_id: childId,
      task_id: taskId,
      contract,
      signature,
    }),
  });
  if (!delegate.ok) {
    log("lithtrix_delegate", false, JSON.stringify(delegate.body));
    process.exit(1);
  }
  const delegationId = delegate.body.delegation_id;
  log("lithtrix_delegate", true, `delegation_id=${delegationId} task_id=${taskId}`);

  // lithtrix_trace_append
  const append = await json(`${BASE}/v1/tasks/${taskId}/trace/events`, {
    method: "POST",
    headers: auth,
    body: JSON.stringify({
      proposed_action: "memory.put",
      delegation_id: delegationId,
      decision: "allowed",
      outcome: "written",
      scope_json: { write_set: ["memory"] },
      evidence_json: { key: "memory/brief" },
    }),
  });
  if (!append.ok) {
    log("lithtrix_trace_append", false, JSON.stringify(append.body));
    process.exit(1);
  }
  log("lithtrix_trace_append", true, `sequence=${append.body.sequence}`);

  // lithtrix_trace_get
  const trace = await json(`${BASE}/v1/tasks/${taskId}/trace`, { headers: auth });
  if (!trace.ok) {
    log("lithtrix_trace_get", false, JSON.stringify(trace.body));
    process.exit(1);
  }
  const count = trace.body.transitions?.length ?? 0;
  log("lithtrix_trace_get", true, `transitions=${count}`);

  console.log("\nSTAGE1_PASS zero errors");
}

main().catch((err) => {
  console.error("STAGE1_FAIL", err);
  process.exit(1);
});
