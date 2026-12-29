import { describe, it, expect, afterEach } from "vitest";
import { buildApp } from "../../src/app.js";

describe("security plugin", () => {
  afterEach(() => {
    delete process.env.RATE_LIMIT_MAX;
    delete process.env.CORS_ORIGIN;
    delete process.env.TRUST_PROXY;
  });

  it("sets security headers from helmet", async () => {
    const app = await buildApp();
    const res = await app.inject({ method: "GET", url: "/health" });
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["x-frame-options"]).toBeDefined();
    await app.close();
  });

  it("rate-limits requests beyond the configured max", async () => {
    process.env.RATE_LIMIT_MAX = "2";
    const app = await buildApp();

    const first = await app.inject({ method: "GET", url: "/health" });
    const second = await app.inject({ method: "GET", url: "/health" });
    const third = await app.inject({ method: "GET", url: "/health" });

    expect(first.statusCode).toBe(200);
    expect(second.statusCode).toBe(200);
    expect(third.statusCode).toBe(429);
    await app.close();
  });

  it("rate-limits per client behind a trusted proxy", async () => {
    process.env.RATE_LIMIT_MAX = "1";
    process.env.TRUST_PROXY = "127.0.0.1";
    const app = await buildApp();
    const from = (ip: string) =>
      app.inject({ method: "GET", url: "/health", headers: { "x-forwarded-for": ip } });

    expect((await from("203.0.113.1")).statusCode).toBe(200);
    expect((await from("203.0.113.2")).statusCode).toBe(200);
    expect((await from("203.0.113.1")).statusCode).toBe(429);
    await app.close();
  });

  it("ignores X-Forwarded-For by default", async () => {
    process.env.RATE_LIMIT_MAX = "1";
    const app = await buildApp();
    const from = (ip: string) =>
      app.inject({ method: "GET", url: "/health", headers: { "x-forwarded-for": ip } });

    expect((await from("203.0.113.1")).statusCode).toBe(200);
    expect((await from("203.0.113.2")).statusCode).toBe(429);
    await app.close();
  });

  it("allows a DELETE preflight from an allowlisted origin", async () => {
    process.env.CORS_ORIGIN = "https://app.example.com";
    const app = await buildApp();
    const res = await app.inject({
      method: "OPTIONS",
      url: "/users",
      headers: { origin: "https://app.example.com", "access-control-request-method": "DELETE" },
    });
    expect(res.headers["access-control-allow-methods"]).toContain("DELETE");
    await app.close();
  });

  it("reflects an allowlisted CORS origin", async () => {
    process.env.CORS_ORIGIN = "https://app.example.com";
    const app = await buildApp();
    const res = await app.inject({
      method: "GET",
      url: "/health",
      headers: { origin: "https://app.example.com" },
    });
    expect(res.headers["access-control-allow-origin"]).toBe("https://app.example.com");
    await app.close();
  });
});
