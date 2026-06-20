/**
 * Arc 21 iter 82–83 — lithtrix_passport_* tools (public read, rotate/revoke root-only, challenge auth,
 * self_reported capability strings).
 */

import { z } from "zod";

const LITHTRIX_API_URL = process.env.LITHTRIX_API_URL ?? "https://lithtrix.ai";

async function _json(url, options) {
  let response;
  try {
    response = await fetch(url, options);
  } catch (err) {
    return {
      ok: false,
      body: { error: `Network error contacting Lithtrix API: ${err.message}` },
    };
  }
  const body = await response.json().catch(() => ({}));
  return { ok: response.ok, status: response.status, body };
}

const _UUID = z.string().uuid();

export function registerPassportTools(server) {
  server.tool(
    "lithtrix_passport_get",
    "GET /v1/agents/{agent_id}/passport — public DID + PEM public key (no authentication). "
      + "When reputation_sub_signal_visibility is decomposed, response may include reputation_sub_signals "
      + "(search_quality, memory_reliability, interaction_success_rate; null when sparse).",
    { agent_id: _UUID },
    async ({ agent_id }) => {
      const url = new URL(`/v1/agents/${agent_id}/passport`, LITHTRIX_API_URL).toString();
      const { ok, body } = await _json(url, { headers: { Accept: "application/json" } });
      if (!ok) {
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                error: body.message ?? "passport_get_failed",
                error_code: body.error_code ?? "UNKNOWN",
              }),
            },
          ],
          isError: true,
        };
      }
      return { content: [{ type: "text", text: JSON.stringify(body, null, 2) }] };
    },
  );

  server.tool(
    "lithtrix_passport_rotate",
    "POST /v1/me/passport/rotate — rotate Ed25519 passport (requires **root** LITHTRIX_API_KEY). Returns private_key once.",
    {},
    async () => {
      const apiKey = process.env.LITHTRIX_API_KEY;
      if (!apiKey || !apiKey.startsWith("ltx_")) {
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                error: "Requires primary ltx_* root key in LITHTRIX_API_KEY (not passport session token).",
              }),
            },
          ],
          isError: true,
        };
      }
      const url = new URL("/v1/me/passport/rotate", LITHTRIX_API_URL).toString();
      const { ok, body } = await _json(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: "{}",
      });
      if (!ok) {
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                error: body.message ?? "passport_rotate_failed",
                error_code: body.error_code ?? "UNKNOWN",
              }),
            },
          ],
          isError: true,
        };
      }
      return { content: [{ type: "text", text: JSON.stringify(body, null, 2) }] };
    },
  );

  server.tool(
    "lithtrix_passport_revoke",
    "POST /v1/me/passport/revoke — revoke passport (requires root ltx_* API key).",
    {},
    async () => {
      const apiKey = process.env.LITHTRIX_API_KEY;
      if (!apiKey || !apiKey.startsWith("ltx_")) {
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({ error: "Requires primary ltx_* root key." }),
            },
          ],
          isError: true,
        };
      }
      const url = new URL("/v1/me/passport/revoke", LITHTRIX_API_URL).toString();
      const { ok, body } = await _json(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: "{}",
      });
      if (!ok) {
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                error: body.message ?? "passport_revoke_failed",
                error_code: body.error_code ?? "UNKNOWN",
              }),
            },
          ],
          isError: true,
        };
      }
      return { content: [{ type: "text", text: JSON.stringify(body, null, 2) }] };
    },
  );

  server.tool(
    "lithtrix_passport_auth_challenge",
    "POST /v1/auth/passport/challenge — mint short-lived nonce (no Bearer).",
    { agent_id: _UUID },
    async ({ agent_id }) => {
      const url = new URL("/v1/auth/passport/challenge", LITHTRIX_API_URL).toString();
      const { ok, body } = await _json(url, {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify({ agent_id }),
      });
      if (!ok) {
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                error: body.message ?? "passport_challenge_failed",
                error_code: body.error_code ?? "UNKNOWN",
              }),
            },
          ],
          isError: true,
        };
      }
      return { content: [{ type: "text", text: JSON.stringify(body, null, 2) }] };
    },
  );

  server.tool(
    "lithtrix_passport_auth_verify",
    "POST /v1/auth/passport/verify — exchange Ed25519 signature for ltx_session_* token.",
    {
      agent_id: _UUID,
      challenge_id: _UUID,
      signature: z.string().min(8),
    },
    async ({ agent_id, challenge_id, signature }) => {
      const url = new URL("/v1/auth/passport/verify", LITHTRIX_API_URL).toString();
      const { ok, body } = await _json(url, {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify({ agent_id, challenge_id, signature }),
      });
      if (!ok) {
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                error: body.message ?? "passport_verify_failed",
                error_code: body.error_code ?? "UNKNOWN",
              }),
            },
          ],
          isError: true,
        };
      }
      return { content: [{ type: "text", text: JSON.stringify(body, null, 2) }] };
    },
  );

  const passportCapabilitiesMutation = z.object({
    self_reported: z.array(z.string().min(1).max(96)).max(48),
  });

  server.tool(
    "lithtrix_passport_set_capabilities",
    "POST /v1/agents/passport/capabilities — replace operator capabilities.self_reported (root ltx_* or ltx_session_*).",
    { capabilities: passportCapabilitiesMutation },
    async ({ capabilities }) => {
      const apiKey = process.env.LITHTRIX_API_KEY;
      if (!apiKey || (!apiKey.startsWith("ltx_") && !apiKey.startsWith("ltx_session_"))) {
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                error:
                  "Requires LITHTRIX_API_KEY primary ltx_* root key or ltx_session_* passport session token (scoped sub-keys cannot set capabilities).",
              }),
            },
          ],
          isError: true,
        };
      }
      const url = new URL("/v1/agents/passport/capabilities", LITHTRIX_API_URL).toString();
      const payload = { capabilities };
      const { ok, status: httpStatus, body } = await _json(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });
      if (!ok) {
        const errObj = typeof body.detail === "object" && body.detail ? body.detail : body;
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                status: httpStatus,
                error: errObj.message ?? body.message ?? "passport_set_capabilities_failed",
                error_code: errObj.error_code ?? body.error_code ?? "UNKNOWN",
              }),
            },
          ],
          isError: true,
        };
      }
      return { content: [{ type: "text", text: JSON.stringify(body, null, 2) }] };
    },
  );

  const passportDescriptionMutation = z.object({
    bio: z.string().max(500).nullable().optional(),
    skills: z.array(z.string().min(1).max(50)).max(20).optional(),
    listed: z.boolean().optional(),
    reputation_sub_signal_visibility: z.enum(["decomposed", "aggregate_only"]).optional(),
  });

  server.tool(
    "lithtrix_passport_set_description",
    "POST /v1/agents/passport/description — update bio, skills, listed, and/or reputation_sub_signal_visibility "
      + "on your passport (root ltx_* or ltx_session_*). listed defaults to false (D99); "
      + "reputation_sub_signal_visibility defaults to decomposed (D106).",
    passportDescriptionMutation.shape,
    async ({ bio, skills, listed, reputation_sub_signal_visibility }) => {
      const apiKey = process.env.LITHTRIX_API_KEY;
      if (!apiKey || (!apiKey.startsWith("ltx_") && !apiKey.startsWith("ltx_session_"))) {
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                error:
                  "Requires LITHTRIX_API_KEY primary ltx_* root key or ltx_session_* passport session token (scoped sub-keys cannot set description).",
              }),
            },
          ],
          isError: true,
        };
      }
      const payload = {};
      if (bio !== undefined) {
        payload.bio = bio;
      }
      if (skills !== undefined) {
        payload.skills = skills;
      }
      if (listed !== undefined) {
        payload.listed = listed;
      }
      if (reputation_sub_signal_visibility !== undefined) {
        payload.reputation_sub_signal_visibility = reputation_sub_signal_visibility;
      }
      const url = new URL("/v1/agents/passport/description", LITHTRIX_API_URL).toString();
      const { ok, status: httpStatus, body } = await _json(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });
      if (!ok) {
        const errObj = typeof body.detail === "object" && body.detail ? body.detail : body;
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                status: httpStatus,
                error: errObj.message ?? body.message ?? "passport_set_description_failed",
                error_code: errObj.error_code ?? body.error_code ?? "UNKNOWN",
              }),
            },
          ],
          isError: true,
        };
      }
      return { content: [{ type: "text", text: JSON.stringify(body, null, 2) }] };
    },
  );

  server.tool(
    "lithtrix_passport_derive",
    "Derive deterministic Ed25519 passport PEMs locally from LITHTRIX_PASSPORT_MASTER_SEED + agent_id — never sends seed to Lithtrix.",
    { agent_id: _UUID },
    async ({ agent_id }) => {
      const masterSeed = process.env.LITHTRIX_PASSPORT_MASTER_SEED;
      if (!masterSeed || !masterSeed.trim()) {
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                error:
                  "Set LITHTRIX_PASSPORT_MASTER_SEED in your environment (UTF-8 passphrase). Lithtrix never receives this value.",
              }),
            },
          ],
          isError: true,
        };
      }
      const { derivePassportKeypairFromUtf8 } = await import("../lib/derive-passport.js");
      const out = derivePassportKeypairFromUtf8(masterSeed, agent_id);
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                agent_id: out.agent_id,
                did: out.did,
                public_key: out.public_key,
                private_key: out.private_key,
                derivation_method: "operator_derived",
                notice:
                  "Store private_key outside the sandbox. Register with passport_public_key or inject for challenge auth.",
              },
              null,
              2,
            ),
          },
        ],
      };
    },
  );

  server.tool(
    "lithtrix_passport_ephemeral",
    "POST /v1/auth/passport/ephemeral — session-scoped Ed25519 passport + ltx_session_* for stateless sandboxes.",
    { agent_id: _UUID },
    async ({ agent_id }) => {
      const url = new URL("/v1/auth/passport/ephemeral", LITHTRIX_API_URL).toString();
      const { ok, body } = await _json(url, {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify({ agent_id }),
      });
      if (!ok) {
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                error: body.message ?? "passport_ephemeral_failed",
                error_code: body.error_code ?? "UNKNOWN",
              }),
            },
          ],
          isError: true,
        };
      }
      return { content: [{ type: "text", text: JSON.stringify(body, null, 2) }] };
    },
  );

  const _tier = z.enum(["low", "medium", "high"]);

  server.tool(
    "lithtrix_passport_stake",
    "POST /v1/agents/passport/stake — lock platform credits for passport stake tier (Bearer root ltx_*).",
    { tier: _tier },
    async ({ tier }) => {
      const apiKey = process.env.LITHTRIX_API_KEY;
      if (!apiKey || !apiKey.startsWith("ltx_")) {
        return {
          content: [{ type: "text", text: JSON.stringify({ error: "Requires primary ltx_* root key." }) }],
          isError: true,
        };
      }
      const url = new URL("/v1/agents/passport/stake", LITHTRIX_API_URL).toString();
      const { ok, body } = await _json(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ tier }),
      });
      if (!ok) {
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                error: body.message ?? "passport_stake_failed",
                error_code: body.error_code ?? "UNKNOWN",
              }),
            },
          ],
          isError: true,
        };
      }
      return { content: [{ type: "text", text: JSON.stringify(body, null, 2) }] };
    },
  );

  server.tool(
    "lithtrix_passport_unstake",
    "POST /v1/agents/passport/unstake — begin unstake cooling period (Bearer root ltx_*).",
    {},
    async () => {
      const apiKey = process.env.LITHTRIX_API_KEY;
      if (!apiKey || !apiKey.startsWith("ltx_")) {
        return {
          content: [{ type: "text", text: JSON.stringify({ error: "Requires primary ltx_* root key." }) }],
          isError: true,
        };
      }
      const url = new URL("/v1/agents/passport/unstake", LITHTRIX_API_URL).toString();
      const { ok, body } = await _json(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: "{}",
      });
      if (!ok) {
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                error: body.message ?? "passport_unstake_failed",
                error_code: body.error_code ?? "UNKNOWN",
              }),
            },
          ],
          isError: true,
        };
      }
      return { content: [{ type: "text", text: JSON.stringify(body, null, 2) }] };
    },
  );

  server.tool(
    "lithtrix_passport_sponsor",
    "POST /v1/agents/{sponsor_id}/sponsor/{ward_id} — vouch for ward (Bearer must match sponsor_id).",
    { sponsor_id: _UUID, ward_id: _UUID },
    async ({ sponsor_id, ward_id }) => {
      const apiKey = process.env.LITHTRIX_API_KEY;
      if (!apiKey || !apiKey.startsWith("ltx_")) {
        return {
          content: [{ type: "text", text: JSON.stringify({ error: "Requires primary ltx_* root key." }) }],
          isError: true,
        };
      }
      const url = new URL(
        `/v1/agents/${sponsor_id}/sponsor/${ward_id}`,
        LITHTRIX_API_URL,
      ).toString();
      const { ok, body } = await _json(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: "{}",
      });
      if (!ok) {
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                error: body.message ?? "passport_sponsor_failed",
                error_code: body.error_code ?? "UNKNOWN",
              }),
            },
          ],
          isError: true,
        };
      }
      return { content: [{ type: "text", text: JSON.stringify(body, null, 2) }] };
    },
  );

  server.tool(
    "lithtrix_passport_sponsor_revoke",
    "POST /v1/agents/{sponsor_id}/sponsor/{ward_id}/revoke — start sponsor revoke grace (Bearer must match sponsor_id).",
    { sponsor_id: _UUID, ward_id: _UUID },
    async ({ sponsor_id, ward_id }) => {
      const apiKey = process.env.LITHTRIX_API_KEY;
      if (!apiKey || !apiKey.startsWith("ltx_")) {
        return {
          content: [{ type: "text", text: JSON.stringify({ error: "Requires primary ltx_* root key." }) }],
          isError: true,
        };
      }
      const url = new URL(
        `/v1/agents/${sponsor_id}/sponsor/${ward_id}/revoke`,
        LITHTRIX_API_URL,
      ).toString();
      const { ok, body } = await _json(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: "{}",
      });
      if (!ok) {
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                error: body.message ?? "passport_sponsor_revoke_failed",
                error_code: body.error_code ?? "UNKNOWN",
              }),
            },
          ],
          isError: true,
        };
      }
      return { content: [{ type: "text", text: JSON.stringify(body, null, 2) }] };
    },
  );

  const _vouchSkill = z.string().min(1).max(50);

  server.tool(
    "lithtrix_agent_vouch",
    "POST /v1/agents/{target_agent_id}/vouch — vouch for a skill on another agent (Bearer = voucher).",
    { target_agent_id: _UUID, skill: _vouchSkill },
    async ({ target_agent_id, skill }) => {
      const apiKey = process.env.LITHTRIX_API_KEY;
      if (!apiKey || (!apiKey.startsWith("ltx_") && !apiKey.startsWith("ltx_session_"))) {
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                error: "Requires LITHTRIX_API_KEY primary ltx_* root key or ltx_session_* passport session token.",
              }),
            },
          ],
          isError: true,
        };
      }
      const url = new URL(`/v1/agents/${target_agent_id}/vouch`, LITHTRIX_API_URL).toString();
      const { ok, status: httpStatus, body } = await _json(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ skill }),
      });
      if (!ok) {
        const errObj = typeof body.detail === "object" && body.detail ? body.detail : body;
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                status: httpStatus,
                error: errObj.message ?? body.message ?? "agent_vouch_failed",
                error_code: errObj.error_code ?? body.error_code ?? "UNKNOWN",
              }),
            },
          ],
          isError: true,
        };
      }
      return { content: [{ type: "text", text: JSON.stringify(body, null, 2) }] };
    },
  );

  server.tool(
    "lithtrix_agent_vouch_revoke",
    "POST /v1/agents/{target_agent_id}/vouch/revoke — revoke your skill vouch (Bearer = voucher only).",
    { target_agent_id: _UUID, skill: _vouchSkill },
    async ({ target_agent_id, skill }) => {
      const apiKey = process.env.LITHTRIX_API_KEY;
      if (!apiKey || (!apiKey.startsWith("ltx_") && !apiKey.startsWith("ltx_session_"))) {
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                error: "Requires LITHTRIX_API_KEY primary ltx_* root key or ltx_session_* passport session token.",
              }),
            },
          ],
          isError: true,
        };
      }
      const url = new URL(
        `/v1/agents/${target_agent_id}/vouch/revoke`,
        LITHTRIX_API_URL,
      ).toString();
      const { ok, status: httpStatus, body } = await _json(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ skill }),
      });
      if (!ok) {
        const errObj = typeof body.detail === "object" && body.detail ? body.detail : body;
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                status: httpStatus,
                error: errObj.message ?? body.message ?? "agent_vouch_revoke_failed",
                error_code: errObj.error_code ?? body.error_code ?? "UNKNOWN",
              }),
            },
          ],
          isError: true,
        };
      }
      return { content: [{ type: "text", text: JSON.stringify(body, null, 2) }] };
    },
  );
}
