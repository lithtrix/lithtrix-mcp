/**
 * Structured teaching errors (iter 125 — D133).
 * Shape: { status, error_code, message, what, fix, doc }
 */

const INVENTORY = {
  LITHTRIX_API_KEY_MISSING: {
    message: "LITHTRIX_API_KEY is not set.",
    what: "No LITHTRIX_API_KEY in environment.",
    fix:
      "Call lithtrix_register first; set LITHTRIX_API_KEY to the returned ltx_* root key.",
    doc: "https://docs.lithtrix.ai/getting-started",
  },
  PASSPORT_KEY_NOT_CONFIGURED: {
    message: "Passport private key not configured.",
    what: "No passport private key available to sign the delegation contract.",
    fix:
      "Set LITHTRIX_PASSPORT_MASTER_SEED and call lithtrix_passport_derive with your agent_id, " +
      "or set LITHTRIX_PASSPORT_PRIVATE_KEY to your Ed25519 PKCS#8 PEM. Ensure the matching public key is registered on your passport.",
    doc: "https://docs.lithtrix.ai/passports#operator-derived-keys",
  },
  PARENT_AGENT_ID_REQUIRED: {
    message: "parent_agent_id is required.",
    what: "parent_agent_id omitted but cannot be inferred.",
    fix: "Pass your agent_id from register or GET /v1/me as parent_agent_id.",
    doc: "https://docs.lithtrix.ai/swarm/spawn",
  },
  NETWORK_ERROR: {
    message: "Could not reach Lithtrix API.",
    what: "Network request to Lithtrix API failed.",
    fix: "Check LITHTRIX_API_URL (default https://api.lithtrix.ai) and network egress.",
    doc: "https://docs.lithtrix.ai",
  },
  ROOT_KEY_REQUIRED: {
    message: "Root ltx_* key required.",
    what: "Endpoint requires root ltx_* key; session or scoped key presented.",
    fix:
      "Use your primary ltx_* key from registration, not ltx_session_* or a spawned child key.",
    doc: "https://docs.lithtrix.ai/keys",
  },
  AGENT_ID_MISMATCH: {
    message: "Path agent id must match authenticated agent.",
    what: "Path parent_agent_id does not match authenticated agent.",
    fix: "Set parent_agent_id to your own agent_id (from GET /v1/me).",
    doc: "https://docs.lithtrix.ai/swarm/spawn",
  },
  PARENT_NOT_FOUND: {
    message: "Parent agent not found.",
    what: "Parent agent row not found.",
    fix: "Verify parent_agent_id UUID; re-register if this is a fresh sandbox.",
    doc: "https://docs.lithtrix.ai/swarm/spawn",
  },
  INVALID_SPAWN_REQUEST: {
    message: "Invalid spawn request.",
    what: "Spawn body invalid (e.g. unknown scope).",
    fix:
      "Use a valid scope: read-only, memory-only, search-only, commons-publish, browse, education-rei, education-aiva, full.",
    doc: "https://docs.lithtrix.ai/swarm/spawn#scopes",
  },
  SPAWN_FAILED: {
    message: "Spawn failed.",
    what: "Server could not create child agent.",
    fix: "Retry; if persistent, check service status.",
    doc: "https://lithtrix.ai/security.html",
  },
  PASSPORT_REQUIRED: {
    message: "Active passport required to delegate.",
    what: "Parent has no active passport to sign delegations.",
    fix:
      "Register with passport_public_key, or POST /v1/me/passport/rotate with a new keypair; use lithtrix_passport_derive + inject public key at register.",
    doc: "https://docs.lithtrix.ai/passports",
  },
  INVALID_DELEGATION_SIGNATURE: {
    message: "Delegation signature verification failed.",
    what: "Ed25519 signature does not verify against active passport public key.",
    fix:
      "Sign the exact canonical bytes (lithtrix.delegation.contract.v1 format). Ensure recipient_agent_id and task_id in signing material match the POST body. Re-derive key from the same seed used at register.",
    doc: "https://docs.lithtrix.ai/swarm/delegate#signing",
  },
  INVALID_DELEGATION_CONTRACT: {
    message: "Invalid delegation contract.",
    what: "Contract failed validation.",
    fix:
      'Rename the key to "contract" in your request body. Set conflict_policy to "last_writer_wins_audit" exactly. Ensure read_set/write_set are string arrays; ttl_seconds >= 1.',
    doc: "https://docs.lithtrix.ai/swarm/delegate#contract",
  },
  INVALID_TRACE_PATH: {
    message: "Invalid trace path.",
    what: "Trace events are appended at `/trace/events`, not `/trace`.",
    fix: "Change your endpoint to `POST /v1/tasks/{task_id}/trace/events`.",
    doc: "https://docs.lithtrix.ai/swarm/trace",
  },
  INSUFFICIENT_KEY_SCOPE: {
    message: "Insufficient key scope.",
    what: "This agent's key scope does not permit this action.",
    fix:
      "Check the scope this child was spawned with. Key scope is the outer bound — " +
      "delegation contract cannot grant permissions the key scope disallows. " +
      "To perform this action, spawn with a wider scope or add the surface to the child's spawn scope.",
    doc: "https://docs.lithtrix.ai/swarm/spawn",
  },
  RECIPIENT_NOT_FOUND: {
    message: "Recipient agent not found.",
    what: "recipient_agent_id not found.",
    fix: "Use child_agent_id from lithtrix_spawn, or a valid peer agent UUID.",
    doc: "https://docs.lithtrix.ai/swarm/delegate",
  },
  DELEGATION_CREATE_FAILED: {
    message: "Delegation create failed.",
    what: "Persist failed after verification.",
    fix: "Retry; contact security@lithtrix.ai if persistent.",
    doc: "https://lithtrix.ai/security.html",
  },
  DELEGATION_NOT_FOUND: {
    message: "Delegation not found.",
    what: "Delegation id not found.",
    fix: "Use delegation_id from the lithtrix_delegate response.",
    doc: "https://docs.lithtrix.ai/swarm/delegate",
  },
  DELEGATION_ACCESS_DENIED: {
    message: "Delegation access denied.",
    what: "Caller is not parent or recipient on this delegation.",
    fix:
      "Authenticate as the parent who created the delegation or the recipient_agent_id.",
    doc: "https://docs.lithtrix.ai/swarm/delegate",
  },
  TASK_NOT_FOUND: {
    message: "No delegation exists for this task.",
    what: "No delegation exists for this task_id.",
    fix: "Create a delegation first with lithtrix_delegate using the same task_id.",
    doc: "https://docs.lithtrix.ai/swarm/trace",
  },
  TASK_TRACE_ACCESS_DENIED: {
    message: "Task trace access denied.",
    what: "Caller is not parent or recipient on a delegation for this task.",
    fix:
      "Authenticate as the parent who delegated or the recipient_agent_id. Cross-tenant reads are denied by design (G-SW.4).",
    doc: "https://docs.lithtrix.ai/swarm/trace#participants",
  },
  TASK_TRACE_APPEND_FAILED: {
    message: "Task trace append failed.",
    what: "Append failed after auth.",
    fix: "Retry; include proposed_action and decision (required).",
    doc: "https://docs.lithtrix.ai/swarm/trace",
  },
  INVALID_API_KEY: {
    message: "Invalid API key.",
    what: "Bearer key missing or unknown.",
    fix: "Set Authorization: Bearer ltx_… from registration.",
    doc: "https://docs.lithtrix.ai/authentication",
  },
  SCOPE_DENIED: {
    message: "Scope denied for this route.",
    what: "Scoped sub-key lacks permission for route.",
    fix: "Use root ltx_* for spawn/delegate; child keys are scope-limited.",
    doc: "https://docs.lithtrix.ai/keys",
  },
  UNKNOWN: {
    message: "Request failed.",
    what: "An unexpected error occurred.",
    fix: "Check error_code and retry; see doc link.",
    doc: "https://docs.lithtrix.ai/swarm",
  },
};

/**
 * @param {string} errorCode
 * @param {{ message?: string, what?: string, fix?: string, doc?: string, sign_payload?: string }} [overrides]
 */
export function buildTeachingError(errorCode, overrides = {}) {
  const base = INVENTORY[errorCode] ?? INVENTORY.UNKNOWN;
  const err = {
    status: "error",
    error_code: errorCode,
    message: overrides.message ?? base.message,
    what: overrides.what ?? base.what,
    fix: overrides.fix ?? base.fix,
    doc: overrides.doc ?? base.doc,
  };
  if (overrides.sign_payload) {
    err.sign_payload = overrides.sign_payload;
  }
  return err;
}

export function mcpErrorResponse(errorCode, overrides = {}) {
  return {
    content: [{ type: "text", text: JSON.stringify(buildTeachingError(errorCode, overrides), null, 2) }],
    isError: true,
  };
}

/**
 * Map API error body to teaching error; preserve server fields when present.
 */
export function teachingErrorFromApiBody(body, fallbackCode = "UNKNOWN") {
  const detail = body?.detail && typeof body.detail === "object" ? body.detail : body;
  const code = detail?.error_code ?? body?.error_code ?? fallbackCode;
  return buildTeachingError(code, {
    message: detail?.message ?? body?.message,
    what: detail?.what,
    fix: detail?.fix,
    doc: detail?.doc,
    sign_payload: detail?.sign_payload,
  });
}
