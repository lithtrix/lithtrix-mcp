/**
 * lithtrix_keys_* MCP tools — scoped sub-key lifecycle (root Bearer only).
 */

import { z } from "zod";

const LITHTRIX_API_URL = process.env.LITHTRIX_API_URL ?? "https://lithtrix.ai";

const _SCOPE = z.enum([
  "read-only",
  "memory-only",
  "search-only",
  "commons-publish",
  "browse",
  "full",
]);

async function _json(url, options) {
  let response;
  try {
    response = await fetch(url, options);
  } catch (err) {
    return {
      ok: false,
      body: {
        error: `Network error contacting Lithtrix API: ${err.message}`,
      },
    };
  }
  const body = await response.json().catch(() => ({}));
  return { ok: response.ok, status: response.status, body };
}

export function registerKeysTools(server) {
  server.tool(
    "lithtrix_keys_list",
    "List scoped sub-keys for this agent (GET /v1/keys). Requires the **root** LITHTRIX_API_KEY.",
    {},
    async () => {
      const apiKey = process.env.LITHTRIX_API_KEY;
      if (!apiKey) {
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                error:
                  "LITHTRIX_API_KEY environment variable is not set. " +
                  "Use lithtrix_register first.",
              }),
            },
          ],
          isError: true,
        };
      }
      const url = new URL("/v1/keys", LITHTRIX_API_URL).toString();
      const { ok, body } = await _json(url, {
        headers: { Authorization: `Bearer ${apiKey}`, Accept: "application/json" },
      });
      if (!ok) {
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                error: body.message ?? "keys_list_failed",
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
    "lithtrix_keys_create_scoped",
    "Create a scoped child API key (POST /v1/keys). Requires root Bearer; returns one-time api_key.",
    {
      scope: _SCOPE.describe("Edge-enforced capability scope"),
    },
    async ({ scope }) => {
      const apiKey = process.env.LITHTRIX_API_KEY;
      if (!apiKey) {
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                error:
                  "LITHTRIX_API_KEY environment variable is not set. " +
                  "Use lithtrix_register first.",
              }),
            },
          ],
          isError: true,
        };
      }
      const url = new URL("/v1/keys", LITHTRIX_API_URL).toString();
      const { ok, body } = await _json(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ scope }),
      });
      if (!ok) {
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                error: body.message ?? "keys_create_failed",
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
    "lithtrix_keys_rotate",
    "Rotate a scoped sub-key (POST /v1/keys/{key_id}/rotate). Prior key honors grace_hours (default 24). Root Bearer.",
    {
      key_id: z.string().uuid().describe("Sub-key UUID from lithtrix_keys_list"),
      grace_hours: z
        .number()
        .int()
        .min(1)
        .max(168)
        .optional()
        .describe("Grace window for superseded key (hours)"),
    },
    async ({ key_id, grace_hours }) => {
      const apiKey = process.env.LITHTRIX_API_KEY;
      if (!apiKey) {
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                error:
                  "LITHTRIX_API_KEY environment variable is not set. " +
                  "Use lithtrix_register first.",
              }),
            },
          ],
          isError: true,
        };
      }
      const payload = grace_hours !== undefined ? { grace_hours } : {};
      const url = new URL(`/v1/keys/${key_id}/rotate`, LITHTRIX_API_URL).toString();
      const { ok, body } = await _json(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });
      if (!ok) {
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                error: body.message ?? "keys_rotate_failed",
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
    "lithtrix_keys_revoke",
    "Immediately revoke a scoped sub-key (DELETE /v1/keys/{key_id}). Root Bearer.",
    {
      key_id: z.string().uuid().describe("Sub-key UUID from lithtrix_keys_list"),
    },
    async ({ key_id }) => {
      const apiKey = process.env.LITHTRIX_API_KEY;
      if (!apiKey) {
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                error:
                  "LITHTRIX_API_KEY environment variable is not set. " +
                  "Use lithtrix_register first.",
              }),
            },
          ],
          isError: true,
        };
      }
      const url = new URL(`/v1/keys/${key_id}`, LITHTRIX_API_URL).toString();
      let response;
      try {
        response = await fetch(url, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${apiKey}`, Accept: "application/json" },
        });
      } catch (err) {
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                error: `Network error contacting Lithtrix API: ${err.message}`,
              }),
            },
          ],
          isError: true,
        };
      }
      if (response.status === 204) {
        return {
          content: [{ type: "text", text: JSON.stringify({ status: "revoked", key_id }) }],
        };
      }
      const body = await response.json().catch(() => ({}));
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({
              error: body.message ?? "keys_revoke_failed",
              error_code: body.error_code ?? "UNKNOWN",
            }),
          },
        ],
        isError: true,
      };
    },
  );
}
