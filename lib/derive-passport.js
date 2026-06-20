/**
 * Deterministic Ed25519 passport derivation (Arc 22 iter 86 — D96).
 * MIT — same algorithm as lithtrix-api/app/services/passport_derivation.py
 */

import { createHmac, createPrivateKey, createPublicKey } from "node:crypto";

const DERIVATION_DOMAIN = Buffer.from("lithtrix.passport.v1", "utf8");

/** PKCS#8 PrivateKeyInfo prefix for raw 32-byte Ed25519 seed (matches Python cryptography). */
const ED25519_PKCS8_PREFIX = Buffer.from("302e020100300506032b657004220420", "hex");

function normalizeAgentId(agentId) {
  return String(agentId).trim().toLowerCase();
}

export function masterSeedBytesFromUtf8(passphrase) {
  return Buffer.from(passphrase, "utf8");
}

export function masterSeedBytesFromHex(hexStr) {
  return Buffer.from(hexStr.replace(/\s+/g, ""), "hex");
}

export function deriveEd25519Seed(masterSeedBytes, agentId) {
  const aid = normalizeAgentId(agentId);
  const msg = Buffer.concat([DERIVATION_DOMAIN, Buffer.from(aid, "utf8")]);
  return createHmac("sha512", masterSeedBytes).update(msg).digest().subarray(0, 32);
}

function seedToPrivateKeyPem(seed32) {
  const der = Buffer.concat([ED25519_PKCS8_PREFIX, seed32]);
  const privateKey = createPrivateKey({ key: der, format: "der", type: "pkcs8" });
  return privateKey.export({ type: "pkcs8", format: "pem" });
}

function privateKeyToPublicKeyPem(privateKeyPem) {
  const privateKey = createPrivateKey(privateKeyPem);
  const publicKey = createPublicKey(privateKey);
  return publicKey.export({ type: "spki", format: "pem" });
}

/**
 * @param {Buffer} masterSeedBytes
 * @param {string} agentId
 * @returns {{ private_key: string, public_key: string, agent_id: string, did: string }}
 */
export function derivePassportKeypairPem(masterSeedBytes, agentId) {
  const aid = normalizeAgentId(agentId);
  const seed = deriveEd25519Seed(masterSeedBytes, aid);
  const private_key = seedToPrivateKeyPem(seed);
  const public_key = privateKeyToPublicKeyPem(private_key);
  return {
    agent_id: aid,
    did: `did:lithtrix:${aid}`,
    private_key,
    public_key,
  };
}

export function derivePassportKeypairFromUtf8(passphrase, agentId) {
  return derivePassportKeypairPem(masterSeedBytesFromUtf8(passphrase), agentId);
}

export function derivePassportKeypairFromHex(hexStr, agentId) {
  return derivePassportKeypairPem(masterSeedBytesFromHex(hexStr), agentId);
}
