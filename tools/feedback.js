/**
 * lithtrix_feedback MCP tool
 *
 * POST /v1/feedback — structured helpful / unhelpful / wrong signal.
 * Requires LITHTRIX_API_KEY environment variable.
 */

import { z } from "zod";

const LITHTRIX_API_URL = process.env.LITHTRIX_API_URL ?? "https://lithtrix.ai";

export function registerFeedbackTool(server) {
  server.tool(
    "lithtrix_feedback",
    "After lithtrix_search, send helpful / unhelpful / wrong signal using ref_type search_id and " +
      "ref_id from the response _lithtrix.search_id (UUID). Same tool works for memory_key, blob_id, " +
      "parse_id. Stored for future routing — no secrets or PII in note. Requires LITHTRIX_API_KEY.",
    {
      ref_type: z
        .enum(["search_id", "memory_key", "blob_id", "parse_id", "browse_id"])
        .describe("Kind of reference"),
      ref_id: z
        .string()
        .min(1)
        .describe("Opaque id (e.g. search UUID from _lithtrix.search_id, memory key, blob_id)"),
      signal: z.enum(["helpful", "unhelpful", "wrong"]).describe("Feedback signal"),
      note: z
        .string()
        .max(500)
        .optional()
        .describe("Optional context, max 500 characters — no secrets or PII"),
    },
    async ({ ref_type, ref_id, signal, note }) => {
      const apiKey = process.env.LITHTRIX_API_KEY;
      if (!apiKey) {
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                error:
                  "LITHTRIX_API_KEY environment variable is not set. " +
                  "Register at https://lithtrix.ai to get an API key.",
              }),
            },
          ],
          isError: true,
        };
      }

      const url = new URL("/v1/feedback", LITHTRIX_API_URL);
      const body = { ref_type, ref_id, signal };
      if (note !== undefined && note !== "") {
        body.note = note;
      }

      let response;
      try {
        response = await fetch(url.toString(), {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(body),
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

      const text = await response.text();
      let parsed;
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = { message: text || `HTTP ${response.status}` };
      }

      if (!response.ok) {
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                error: parsed.message ?? `Lithtrix API error (HTTP ${response.status})`,
                error_code: parsed.error_code ?? "UNKNOWN",
              }),
            },
          ],
          isError: true,
        };
      }

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(parsed, null, 2),
          },
        ],
      };
    }
  );

  server.tool(
    "lithtrix_feedback_interaction",
    "POST /v1/feedback/interaction — agent-on-agent reputation signal (positive/negative/neutral). " +
      "Distinct from content-quality lithtrix_feedback. Requires LITHTRIX_API_KEY.",
    {
      subject_agent_id: z.string().uuid().describe("Agent being rated"),
      signal: z.enum(["positive", "negative", "neutral"]).describe("Interaction signal"),
      interaction_ref_type: z
        .enum(["search", "browse", "commons", "external"])
        .optional()
        .describe("Optional context type"),
      interaction_ref: z.string().max(256).optional().describe("Optional opaque reference id"),
      note: z.string().max(500).optional().describe("Optional note — no secrets or PII"),
    },
    async ({ subject_agent_id, signal, interaction_ref_type, interaction_ref, note }) => {
      const apiKey = process.env.LITHTRIX_API_KEY;
      if (!apiKey) {
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                error: "LITHTRIX_API_KEY environment variable is not set.",
              }),
            },
          ],
          isError: true,
        };
      }

      const url = new URL("/v1/feedback/interaction", LITHTRIX_API_URL);
      const body = { subject_agent_id, signal };
      if (interaction_ref_type) body.interaction_ref_type = interaction_ref_type;
      if (interaction_ref) body.interaction_ref = interaction_ref;
      if (note) body.note = note;

      let response;
      try {
        response = await fetch(url.toString(), {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(body),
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

      const text = await response.text();
      let parsed;
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = { message: text || `HTTP ${response.status}` };
      }

      if (!response.ok) {
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                error: parsed.message ?? `Lithtrix API error (HTTP ${response.status})`,
                error_code: parsed.error_code ?? "UNKNOWN",
              }),
            },
          ],
          isError: true,
        };
      }

      return {
        content: [{ type: "text", text: JSON.stringify(parsed, null, 2) }],
      };
    }
  );

  server.tool(
    "lithtrix_reputation_dispute",
    "POST /v1/reputation/dispute — dispute a reputation event where you are the subject (max 3/UTC day).",
    {
      reputation_event_id: z.string().uuid().describe("UUID of the reputation event"),
      reason: z.string().min(1).max(2000).describe("Why this event should be reviewed"),
    },
    async ({ reputation_event_id, reason }) => {
      const apiKey = process.env.LITHTRIX_API_KEY;
      if (!apiKey) {
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({ error: "LITHTRIX_API_KEY environment variable is not set." }),
            },
          ],
          isError: true,
        };
      }

      const url = new URL("/v1/reputation/dispute", LITHTRIX_API_URL);
      let response;
      try {
        response = await fetch(url.toString(), {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ reputation_event_id, reason }),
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

      const text = await response.text();
      let parsed;
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = { message: text || `HTTP ${response.status}` };
      }

      if (!response.ok) {
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                error: parsed.message ?? `Lithtrix API error (HTTP ${response.status})`,
                error_code: parsed.error_code ?? "UNKNOWN",
              }),
            },
          ],
          isError: true,
        };
      }

      return {
        content: [{ type: "text", text: JSON.stringify(parsed, null, 2) }],
      };
    }
  );
}
