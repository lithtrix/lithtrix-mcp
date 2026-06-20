/**
 * Local Ed25519 keypair generation for registration (Arc 23 iter 91 — G23.0).
 * Random (non-deterministic) keys — distinct from derive-passport.js deterministic derivation.
 */

import { generateKeyPairSync } from "node:crypto";

/**
 * Generate a fresh Ed25519 keypair for POST /v1/register passport_public_key submission.
 *
 * @returns {{ private_key: string, public_key: string }}
 */
export function generateEd25519KeyPair() {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  return {
    private_key: privateKey.export({ type: "pkcs8", format: "pem" }),
    public_key: publicKey.export({ type: "spki", format: "pem" }),
  };
}
