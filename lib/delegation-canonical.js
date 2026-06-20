/**
 * Port of lithtrix-api/app/services/swarm_delegation_canonical.py (byte-identical).
 */

const CONTRACT_V1_PREFIX = "lithtrix.delegation.contract.v1\n";

function normalizeUuid(value) {
  const trimmed = String(value).trim();
  const hex = trimmed.replace(/-/g, "");
  if (!/^[0-9a-f]{32}$/i.test(hex)) {
    throw new Error(`invalid UUID: ${value}`);
  }
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`.toLowerCase();
}

export function normalizeDelegationContractV1(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("contract must be an object");
  }
  const readSet = raw.read_set;
  const writeSet = raw.write_set;
  if (!Array.isArray(readSet) || !readSet.every((x) => typeof x === "string")) {
    throw new Error("read_set must be a list of strings");
  }
  if (!Array.isArray(writeSet) || !writeSet.every((x) => typeof x === "string")) {
    throw new Error("write_set must be a list of strings");
  }
  let assumptions = raw.assumptions;
  if (assumptions === undefined || assumptions === null) assumptions = {};
  if (typeof assumptions !== "object" || Array.isArray(assumptions)) {
    throw new Error("assumptions must be an object");
  }
  let versionRefs = raw.version_refs;
  if (versionRefs === undefined || versionRefs === null) versionRefs = [];
  if (!Array.isArray(versionRefs) || !versionRefs.every((x) => typeof x === "string")) {
    throw new Error("version_refs must be a list of strings");
  }
  const ttlRaw = raw.ttl_seconds ?? 3600;
  const ttlSeconds = Number(ttlRaw);
  if (!Number.isInteger(ttlSeconds) || ttlSeconds < 1) {
    throw new Error("ttl_seconds must be an integer >= 1");
  }
  const conflictPolicy = String(raw.conflict_policy ?? "");
  if (conflictPolicy !== "last_writer_wins_audit") {
    throw new Error("conflict_policy must be last_writer_wins_audit");
  }
  return {
    read_set: [...readSet],
    write_set: [...writeSet],
    assumptions: { ...assumptions },
    version_refs: [...versionRefs],
    ttl_seconds: ttlSeconds,
    verifier_obligations: raw.verifier_obligations ?? null,
    conflict_policy: conflictPolicy,
  };
}

export function contractJsonLineV1(contract) {
  const normalized = normalizeDelegationContractV1(contract);
  const keys = Object.keys(normalized).sort();
  const sorted = {};
  for (const k of keys) sorted[k] = normalized[k];
  return JSON.stringify(sorted);
}

export function canonicalDelegationContractBytesV1(recipientAgentId, taskId, contract) {
  const recipient = normalizeUuid(recipientAgentId);
  const task = normalizeUuid(taskId);
  const contractLine = contractJsonLineV1(contract);
  const text = `${CONTRACT_V1_PREFIX}${recipient}\n${task}\n${contractLine}`;
  return Buffer.from(text, "utf8");
}

export function canonicalDelegationContractStringV1(recipientAgentId, taskId, contract) {
  return canonicalDelegationContractBytesV1(recipientAgentId, taskId, contract).toString("utf8");
}
