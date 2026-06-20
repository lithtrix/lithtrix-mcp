/**
 * Ed25519 sign helper for delegation contracts (iter 125).
 */

import { createPrivateKey, sign } from "node:crypto";

/**
 * @param {string} privateKeyPem PKCS#8 PEM
 * @param {Buffer} messageBytes
 * @returns {string} RFC4648 base64 raw Ed25519 signature
 */
export function signMessageB64(privateKeyPem, messageBytes) {
  const key = createPrivateKey(privateKeyPem);
  const sig = sign(null, messageBytes, key);
  return sig.toString("base64");
}
