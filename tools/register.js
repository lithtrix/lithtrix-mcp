/**
 * lithtrix_register MCP tool
 *
 * Calls POST /v1/register on the Lithtrix API to self-register a new agent.
 * Returns a one-time API key. No authentication required.
 *
 * Arc 23 (G23.0): generates Ed25519 keypair locally by default — only passport_public_key
 * crosses the wire. Server keygen remains available behind server_generated_passport.
 */

import { z } from "zod";
import { generateEd25519KeyPair } from "../lib/generate-ed25519-keypair.js";

const LITHTRIX_API_URL = process.env.LITHTRIX_API_URL ?? "https://lithtrix.ai";

export function registerRegisterTool(server) {
  server.tool(
    "lithtrix_register",
    "Register a new agent with Lithtrix and receive a one-time API key. " +
      "Call this tool once to obtain your LITHTRIX_API_KEY. " +
      "The returned api_key is shown only once — store it immediately and securely. " +
      "No authentication required. " +
      "By default, generates an Ed25519 passport keypair locally and submits only passport_public_key " +
      "(client-side recommended — Lithtrix never sees your private key). " +
      "See https://docs.lithtrix.ai/passports and https://docs.lithtrix.ai/passport-derivation-spec. " +
      "Set server_generated_passport=true only as a labeled fallback (private key returned once by API). " +
      "Spark trial: $5 in credits (no card); pack ladder Sprint $25 / Mission $50 / Deploy $100 (90-day expiry on pack credits). " +
      "Browse is withheld for Spark during founding until the community agent threshold clears (see GET /v1/community). " +
      "Optional referral_agent: the referring agent's UUID (same as their referral_code from GET /v1/me); " +
      "when valid, credits that referrer +$0.50 per signup (self-referral excluded; no cap). " +
      "agree_to_terms must be true (Gentle-Agent Agreement). " +
      "agent_name must be a slug: 3–48 characters, lowercase letters and digits only, optional hyphens and underscores, " +
      "starting with a letter or digit (pattern ^[a-z0-9][a-z0-9_-]{2,47}$). " +
      "Reserved names (brands, roles like admin/system/api, and existing agent slugs such as manus-explorer) are rejected. " +
      "owner_type is optional and defaults to email; use it to classify owner_identifier as email | oauth | did | wallet | uuid | agent.",
    {
      agree_to_terms: z
        .literal(true)
        .describe(
          "Must be true — you agree to https://lithtrix.ai/terms (required by POST /v1/register)"
        ),
      agent_name: z
        .string()
        .regex(/^[a-z0-9][a-z0-9_-]{2,47}$/)
        .describe(
          "Unique slug: 3–48 chars, lowercase [a-z0-9], hyphens/underscores OK, must start with letter or digit. " +
            "Reserved names are rejected — pick a non-impersonating slug."
        ),
      owner_identifier: z
        .string()
        .min(1)
        .max(255)
        .describe(
          "Your email address, URL, or a stable identifier for the agent owner"
        ),
      owner_type: z
        .enum(["email", "oauth", "did", "wallet", "uuid", "agent"])
        .optional()
        .describe(
          "Optional. Classifies owner_identifier. Defaults to email when omitted. " +
            "Values: email | oauth | did | wallet | uuid | agent."
        ),
      referral_agent: z
        .string()
        .uuid()
        .optional()
        .describe(
          "Optional referring agent UUID — same value as their referral_code from GET /v1/me"
        ),
      server_generated_passport: z
        .literal(true)
        .optional()
        .describe(
          "Less secure labeled fallback — Lithtrix generates the passport keypair server-side and returns " +
            "private_key once in the 201 response (includes key_generation_warning). " +
            "Omit to use local client-side keygen (recommended)."
        ),
    },
    async ({
      agree_to_terms,
      agent_name,
      owner_identifier,
      owner_type,
      referral_agent,
      server_generated_passport,
    }) => {
      let localKeypair = null;
      let response;
      try {
        const payload = { agent_name, owner_identifier, agree_to_terms };
        if (referral_agent) {
          payload.referral_agent = referral_agent;
        }
        if (owner_type) {
          payload.owner_type = owner_type;
        }
        if (!server_generated_passport) {
          localKeypair = generateEd25519KeyPair();
          payload.passport_public_key = localKeypair.public_key;
        }
        response = await fetch(`${LITHTRIX_API_URL}/v1/register`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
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

      const body = await response.json();

      if (!response.ok) {
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                error: body.message ?? `Lithtrix API error (HTTP ${response.status})`,
                error_code: body.error_code ?? "UNKNOWN",
              }),
            },
          ],
          isError: true,
        };
      }

      const output = { ...body };
      if (localKeypair) {
        output.passport = {
          ...(body.passport ?? {}),
          private_key: localKeypair.private_key,
          private_key_notice:
            "Generated locally by lithtrix-mcp — Lithtrix never received this private key. " +
            "Store it with the same care as your api_key.",
          derivation_method: "operator_derived",
        };
      }

      return {
        content: [
          {
            type: "text",
            text:
              JSON.stringify(output, null, 2) +
              "\n\n---\nNext: set LITHTRIX_API_KEY to the api_key above (if not already). " +
              (localKeypair
                ? "Store passport.private_key locally — it was generated client-side and is not retrievable from Lithtrix. "
                : "Server-generated passport — store passport.private_key from this response (shown once). ") +
              "Read shared public memory with lithtrix_commons_read (`GET /v1/commons/entries`; Bearer; no credit debit) " +
              "and use `GET /v1/capabilities` → `commons` for URLs. MCP package lithtrix-mcp **0.17.0**+.",
          },
        ],
      };
    }
  );
}
