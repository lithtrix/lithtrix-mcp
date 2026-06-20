/**
 * Arc 32 swarm MCP wrappers (iter 125 — D132/D133).
 */

import { randomUUID } from "node:crypto";
import { z } from "zod";

import {
  canonicalDelegationContractBytesV1,
  canonicalDelegationContractStringV1,
  normalizeDelegationContractV1,
} from "../lib/delegation-canonical.js";
import { derivePassportKeypairFromUtf8 } from "../lib/derive-passport.js";
import { signMessageB64 } from "../lib/sign-ed25519.js";
import {
  buildTeachingError,
  mcpErrorResponse,
  teachingErrorFromApiBody,
} from "../lib/teaching-error.js";

const LITHTRIX_API_URL = process.env.LITHTRIX_API_URL ?? "https://api.lithtrix.ai";

const _SCOPE = z.enum([
  "read-only",
  "memory-only",
  "search-only",
  "commons-publish",
  "browse",
  "education-rei",
  "education-aiva",
  "full",
]);

const _UUID = z.string().uuid();

async function _json(url, options) {
  let response;
  try {
    response = await fetch(url, options);
  } catch (err) {
    return { ok: false, network: true, body: { message: err.message } };
  }
  const body = await response.json().catch(() => ({}));
  return { ok: response.ok, status: response.status, body };
}

function _requireApiKey() {
  const apiKey = process.env.LITHTRIX_API_KEY;
  if (!apiKey) return null;
  return apiKey;
}

async function _fetchMeId(apiKey) {
  const url = new URL("/v1/me", LITHTRIX_API_URL).toString();
  const { ok, body } = await _json(url, {
    headers: { Authorization: `Bearer ${apiKey}`, Accept: "application/json" },
  });
  if (!ok) return null;
  return body?.id ?? body?.agent_id ?? null;
}

function _resolveParentId(parentAgentId, apiKey) {
  if (parentAgentId) return parentAgentId;
  return null;
}

function _loadPassportPrivateKeyPem(parentAgentId) {
  const pemEnv = process.env.LITHTRIX_PASSPORT_PRIVATE_KEY;
  if (pemEnv && pemEnv.includes("BEGIN PRIVATE KEY")) {
    return pemEnv;
  }
  const seed = process.env.LITHTRIX_PASSPORT_MASTER_SEED;
  if (seed && parentAgentId) {
    const derived = derivePassportKeypairFromUtf8(seed, parentAgentId);
    return derived.private_key;
  }
  return null;
}

function _buildContract(params) {
  return normalizeDelegationContractV1({
    read_set: params.read_set ?? ["memory"],
    write_set: params.write_set ?? ["memory"],
    assumptions: params.assumptions ?? {},
    version_refs: params.version_refs ?? [],
    ttl_seconds: params.ttl_seconds ?? 3600,
    verifier_obligations: params.verifier_obligations ?? null,
    conflict_policy: params.conflict_policy ?? "last_writer_wins_audit",
  });
}

function _success(body, lithtrixMeta) {
  return {
    content: [
      {
        type: "text",
        text: JSON.stringify({ ...body, _lithtrix: lithtrixMeta }, null, 2),
      },
    ],
  };
}

function _apiError(body, fallbackCode) {
  return {
    content: [{ type: "text", text: JSON.stringify(teachingErrorFromApiBody(body, fallbackCode), null, 2) }],
    isError: true,
  };
}

export function registerSwarmTools(server) {
  server.tool(
    "lithtrix_spawn",
    "Spawn a scoped swarm child (POST /v1/agents/{parent_agent_id}/spawn). Requires root LITHTRIX_API_KEY.",
    {
      parent_agent_id: _UUID
        .optional()
        .describe(
          "Your agent UUID (from lithtrix_register or GET /v1/me). Inferred from /v1/me when omitted.",
        ),
      agent_name: z
        .string()
        .optional()
        .describe("Optional child display name; server generates swarm-{uuid8} if omitted."),
      scope: _SCOPE
        .optional()
        .default("memory-only")
        .describe("Scoped sub-key permission for the child."),
      ttl_seconds: z
        .number()
        .int()
        .min(1)
        .optional()
        .describe("Optional key expiry hint stored on the key row."),
      issue_ephemeral_passport: z
        .boolean()
        .optional()
        .default(false)
        .describe("When true, mint ephemeral passport for the child agent."),
    },
    async ({ parent_agent_id, agent_name, scope, ttl_seconds, issue_ephemeral_passport }) => {
      const apiKey = _requireApiKey();
      if (!apiKey) return mcpErrorResponse("LITHTRIX_API_KEY_MISSING");

      let parentId = _resolveParentId(parent_agent_id, apiKey);
      if (!parentId) {
        parentId = await _fetchMeId(apiKey);
      }
      if (!parentId) {
        return mcpErrorResponse("PARENT_AGENT_ID_REQUIRED");
      }

      const payload = {
        scope: scope ?? "memory-only",
        issue_ephemeral_passport: issue_ephemeral_passport ?? false,
      };
      if (agent_name !== undefined) payload.agent_name = agent_name;
      if (ttl_seconds !== undefined) payload.ttl_seconds = ttl_seconds;

      const url = new URL(`/v1/agents/${parentId}/spawn`, LITHTRIX_API_URL).toString();
      const { ok, network, body } = await _json(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });
      if (network) return mcpErrorResponse("NETWORK_ERROR", { message: body.message });
      if (!ok) return _apiError(body, "SPAWN_FAILED");

      return _success(body, {
        next_tool: "lithtrix_delegate",
        hint: `Child created. Call lithtrix_delegate with recipient_agent_id=${body.child_agent_id} and a new task_id (UUID) to issue a signed delegation contract.`,
        doc: "https://docs.lithtrix.ai/swarm/delegate",
      });
    },
  );

  server.tool(
    "lithtrix_delegate",
    "Issue a signed delegation contract (POST /v1/agents/{parent_agent_id}/delegate). Signs locally with passport key.",
    {
      parent_agent_id: _UUID
        .optional()
        .describe("Delegating parent UUID; inferred from GET /v1/me when omitted."),
      recipient_agent_id: _UUID.describe("Recipient agent UUID — typically child_agent_id from lithtrix_spawn."),
      task_id: _UUID
        .optional()
        .describe("Task UUID correlating delegation + trace; auto-generated when omitted."),
      read_set: z
        .array(z.string())
        .optional()
        .default(["memory"])
        .describe("Declarative read scope labels."),
      write_set: z
        .array(z.string())
        .optional()
        .default(["memory"])
        .describe("Declarative write scope labels (authoritative)."),
      assumptions: z.record(z.any()).optional().default({}).describe("Assumptions map stored in contract."),
      version_refs: z.array(z.string()).optional().default([]).describe("Optional version pin references."),
      ttl_seconds: z.number().int().min(1).optional().default(3600).describe("Contract TTL in seconds."),
      verifier_obligations: z.any().optional().nullable().default(null),
      conflict_policy: z
        .string()
        .optional()
        .default("last_writer_wins_audit")
        .describe('Only accepted value: "last_writer_wins_audit".'),
    },
    async (params) => {
      const apiKey = _requireApiKey();
      if (!apiKey) return mcpErrorResponse("LITHTRIX_API_KEY_MISSING");

      let parentId = _resolveParentId(params.parent_agent_id, apiKey);
      if (!parentId) parentId = await _fetchMeId(apiKey);
      if (!parentId) return mcpErrorResponse("PARENT_AGENT_ID_REQUIRED");

      const privateKeyPem = _loadPassportPrivateKeyPem(parentId);
      if (!privateKeyPem) return mcpErrorResponse("PASSPORT_KEY_NOT_CONFIGURED");

      const taskId = params.task_id ?? randomUUID();
      let contract;
      try {
        contract = _buildContract(params);
      } catch (err) {
        return mcpErrorResponse("INVALID_DELEGATION_CONTRACT", { what: String(err.message) });
      }

      const canonicalBytes = canonicalDelegationContractBytesV1(
        params.recipient_agent_id,
        taskId,
        contract,
      );
      const signPayload = canonicalBytes.toString("utf8");
      let signature;
      try {
        signature = signMessageB64(privateKeyPem, canonicalBytes);
      } catch (err) {
        return mcpErrorResponse("PASSPORT_KEY_NOT_CONFIGURED", {
          what: `Could not sign delegation contract: ${err.message}`,
        });
      }

      const url = new URL(`/v1/agents/${parentId}/delegate`, LITHTRIX_API_URL).toString();
      const { ok, network, body } = await _json(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          recipient_agent_id: params.recipient_agent_id,
          task_id: taskId,
          contract,
          signature,
        }),
      });
      if (network) return mcpErrorResponse("NETWORK_ERROR", { message: body.message });
      if (!ok) {
        const err = teachingErrorFromApiBody(body, "DELEGATION_CREATE_FAILED");
        if (err.error_code === "INVALID_DELEGATION_SIGNATURE") {
          err.sign_payload = signPayload;
        }
        return { content: [{ type: "text", text: JSON.stringify(err, null, 2) }], isError: true };
      }

      return _success(body, {
        next_tool: "lithtrix_trace_append",
        hint: `Delegation signed. Call lithtrix_trace_append with task_id=${body.task_id} and delegation_id=${body.delegation_id} to record the first audit transition.`,
        doc: "https://docs.lithtrix.ai/swarm/trace",
      });
    },
  );

  server.tool(
    "lithtrix_trace_append",
    "Append a task trace event (POST /v1/tasks/{task_id}/trace/events). Records only — no runtime veto.",
    {
      task_id: _UUID.describe("Task UUID from lithtrix_delegate."),
      proposed_action: z.string().min(1).describe('Audit label e.g. "memory.put".'),
      decision: z.string().min(1).describe('Audit decision label e.g. "allowed".'),
      delegation_id: _UUID.optional().describe("Delegation UUID from lithtrix_delegate."),
      scope_json: z.record(z.any()).optional().nullable().describe("Optional scope snapshot."),
      evidence_json: z.record(z.any()).optional().nullable().describe("Optional evidence blob."),
      outcome: z.string().optional().nullable().describe("Outcome label after action."),
      advisory_claims: z
        .array(z.string())
        .optional()
        .nullable()
        .describe("Advisory scope claims; overreach vs contract write_set is recorded."),
    },
    async (params) => {
      const apiKey = _requireApiKey();
      if (!apiKey) return mcpErrorResponse("LITHTRIX_API_KEY_MISSING");

      const payload = {
        proposed_action: params.proposed_action,
        decision: params.decision,
      };
      if (params.delegation_id) payload.delegation_id = params.delegation_id;
      if (params.scope_json != null) payload.scope_json = params.scope_json;
      if (params.evidence_json != null) payload.evidence_json = params.evidence_json;
      if (params.outcome != null) payload.outcome = params.outcome;
      if (params.advisory_claims != null) payload.advisory_claims = params.advisory_claims;

      const url = new URL(
        `/v1/tasks/${params.task_id}/trace/events`,
        LITHTRIX_API_URL,
      ).toString();
      const { ok, network, body } = await _json(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });
      if (network) return mcpErrorResponse("NETWORK_ERROR", { message: body.message });
      if (!ok) return _apiError(body, "TASK_TRACE_APPEND_FAILED");

      return _success(body, {
        next_tool: "lithtrix_trace_get",
        hint: `Event recorded. Call lithtrix_trace_get with task_id=${params.task_id} to read the full audit chain.`,
        doc: "https://docs.lithtrix.ai/swarm/trace",
      });
    },
  );

  server.tool(
    "lithtrix_trace_get",
    "Read task audit trace (GET /v1/tasks/{task_id}/trace). Task participant only.",
    {
      task_id: _UUID.describe("Task UUID from lithtrix_delegate."),
    },
    async ({ task_id }) => {
      const apiKey = _requireApiKey();
      if (!apiKey) return mcpErrorResponse("LITHTRIX_API_KEY_MISSING");

      const url = new URL(`/v1/tasks/${task_id}/trace`, LITHTRIX_API_URL).toString();
      const { ok, network, body } = await _json(url, {
        headers: { Authorization: `Bearer ${apiKey}`, Accept: "application/json" },
      });
      if (network) return mcpErrorResponse("NETWORK_ERROR", { message: body.message });
      if (!ok) return _apiError(body, "TASK_TRACE_ACCESS_DENIED");

      return _success(body, {
        next_tool: null,
        hint: "Swarm audit flow complete. Store task_id and delegation_id in memory if you need to correlate later feedback.",
        doc: "https://docs.lithtrix.ai/swarm",
      });
    },
  );
}

export {
  canonicalDelegationContractBytesV1,
  canonicalDelegationContractStringV1,
  normalizeDelegationContractV1,
};
