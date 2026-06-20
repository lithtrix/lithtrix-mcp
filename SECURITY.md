# Security & supply-chain

## Reporting

Contact **hello@lithtrix.ai** for responsible disclosure (use `SECURITY` or `abuse` in the subject).

## MCP tool definitions vs API

Official tool JSON endpoints are hosted on the Lithtrix API at **`GET /mcp/v1/lithtrix-*.json`** (canonical). Legacy **`GET /mcp/lithtrix-*.json`** aliases v1 with **`X-Lithtrix-Deprecation`** for one arc. To verify bytes shipped with **`lithtrix-mcp`** (or mirrored in CI) against what the operator serves, fetch:

- **`GET {API_BASE_URL}/v1/mcp/manifest`** — maps each MCP tool **`name`** to **SHA-256** over the verbatim JSON payload returned by the matching `/mcp/...json` route. Responses advertise **3600s** `Cache-Control` and a stable document **ETag** (304 when unchanged).

Treat manifest drift exactly like checksum drift for any mirrored definition.

## npm provenance

Releases SHOULD be published with npm provenance (CI OIDC-backed attestation):

```bash
npm publish --provenance --access public
```

until an equivalent attestation workflow is mandated by npm for this package. Prefer publishing from CI with **`NPM_TOKEN`** confined to **`automation`**-class tokens plus repository **branch protection**.

## Operational hygiene

Rotate registry tokens if they ever appear outside GitHub/GitLab secrets managers. MCP registry tokens (`.mcpregistry_*`) must remain untracked in git (`git grep`/`git ls-files`) and injected only via local env or vault.
