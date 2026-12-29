import { isIP } from "node:net";

type TrustProxy = false | string[] | ((address: string, hop: number) => boolean);

/**
 * Parses TRUST_PROXY for Fastify's `trustProxy` option: a comma-separated list
 * of proxy IPs/CIDRs, or a number of proxy hops. Empty trusts no proxy, so a
 * client cannot spoof its address. Throws on anything else.
 */
export function parseTrustProxy(raw: string | undefined): TrustProxy {
  const value = (raw ?? "").trim();
  if (value === "") return false;
  if (/^\d+$/.test(value)) {
    // Fastify 5 treats a bare number as "trust nothing". Hop 0 is the socket peer.
    const hops = Number(value);
    return (_address, hop) => hop < hops;
  }
  const entries = value
    .split(",")
    .map((v) => v.trim())
    .filter((v) => v.length > 0);
  if (entries.length === 0 || !entries.every(isAddressOrCidr)) {
    throw new Error(`Invalid TRUST_PROXY "${value}": expected IPs/CIDRs or a hop count`);
  }
  return entries;
}

function isAddressOrCidr(entry: string): boolean {
  const [address, prefix, ...rest] = entry.split("/");
  const family = isIP(address);
  if (family === 0 || rest.length > 0) return false;
  if (prefix === undefined) return true;
  return /^\d+$/.test(prefix) && Number(prefix) <= (family === 4 ? 32 : 128);
}
