import { describe, it, expect } from "vitest";
import { parseTrustProxy } from "../src/trust-proxy.js";

describe("parseTrustProxy", () => {
  it("trusts nothing when unset", () => {
    expect(parseTrustProxy(undefined)).toBe(false);
    expect(parseTrustProxy(" ")).toBe(false);
  });

  it("parses a list of addresses and CIDRs", () => {
    expect(parseTrustProxy("10.0.0.1, 172.16.0.0/12,fd00::/8")).toEqual([
      "10.0.0.1",
      "172.16.0.0/12",
      "fd00::/8",
    ]);
  });

  it("trusts as many hops as given", () => {
    const trust = parseTrustProxy("1") as (address: string, hop: number) => boolean;
    expect(trust("10.0.0.1", 0)).toBe(true);
    expect(trust("10.0.0.1", 1)).toBe(false);
  });

  it("rejects anything else", () => {
    for (const value of ["traefik", "10.0.0.0/33", "10.0.0.1/8/8", ",", "-1", "true"]) {
      expect(() => parseTrustProxy(value)).toThrow(/Invalid TRUST_PROXY/);
    }
  });
});
