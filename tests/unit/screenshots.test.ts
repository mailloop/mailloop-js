/**
 * Screenshots resource, against a stubbed fetch. No API needed.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  MailloopClient,
  MailloopError,
  PermissionError,
  QuotaExceededError,
  RateLimitError,
} from "../../src/index.js";

const VARIANT = {
  client: "gmail-web",
  displayName: "Gmail (desktop web)",
  theme: "light",
  device: "desktop",
  fidelityTier: "B",
  engine: "blink",
  engineRendered: "blink",
  engineMismatch: false,
  darkSupported: false,
  available: true,
  rendered: true,
  url: "https://shots.example/signed.png?sig=abc",
  urlExpiresAt: "2026-09-17T18:00:00.000Z",
  width: 1200,
  height: 900,
  cssWidth: 1200,
  cssHeight: 900,
  renderedAt: "2026-09-17T17:30:00.000Z",
  expiresAt: "2026-09-24T17:30:00.000Z",
};

function json(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

function client() {
  return new MailloopClient({ apiKey: "ml_test_key", baseUrl: "https://api.test/v1" });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("screenshots", () => {
  it("lists the client catalogue without an email", async () => {
    const fetchMock = vi.fn(async () =>
      json({
        plan: "free",
        quota: { used: 0, limit: 20, enabled: true },
        clients: [{ id: "gmail-web", displayName: "Gmail (desktop web)", aliases: ["gmail"], available: true }],
      })
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await client().screenshots.listClients();

    expect(result.clients[0]?.id).toBe("gmail-web");
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.test/v1/email-clients");
    expect(init.method).toBe("GET");
  });

  it("lists variants for an email", async () => {
    const fetchMock = vi.fn(async () =>
      json({ emailId: "em_1", plan: "pro", quota: { used: 1, limit: 3000, enabled: true }, variants: [VARIANT] })
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await client().screenshots.list("sbx 1", "em/1");

    expect(result.variants[0]?.client).toBe("gmail-web");
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.test/v1/sandboxes/sbx%201/emails/em%2F1/screenshots");
    expect(init.method).toBe("GET");
  });

  it("renders one client and theme", async () => {
    const fetchMock = vi.fn(async () => json(VARIANT));
    vi.stubGlobal("fetch", fetchMock);

    const shot = await client().screenshots.create("sbx_1", "em_1", { client: "gmail-web", theme: "light" });

    expect(shot.url).toBe(VARIANT.url);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.test/v1/sandboxes/sbx_1/emails/em_1/screenshots");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual({ client: "gmail-web", theme: "light" });
  });

  it("tells a used-up quota apart from a rate limit", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json({ error: { code: "QUOTA_EXCEEDED", message: "This month's 20 email previews are used up" } }, 429))
    );
    await expect(client().screenshots.create("sbx_1", "em_1", { client: "gmail-web" })).rejects.toBeInstanceOf(
      QuotaExceededError
    );

    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        json({ error: { code: "RATE_LIMIT_EXCEEDED", message: "Too many renders" } }, 429, { "Retry-After": "12" })
      )
    );
    const error = await client()
      .screenshots.create("sbx_1", "em_1", { client: "gmail-web" })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(RateLimitError);
    expect((error as RateLimitError).retryAfter).toBe(12);
  });

  it("waits and retries when the organization's renders are all in flight", async () => {
    vi.useFakeTimers();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        json({ error: { code: "CONCURRENCY_LIMIT", message: "2 at a time" } }, 429, { "Retry-After": "3" })
      )
      .mockResolvedValueOnce(json({ error: { code: "RENDERER_BUSY", message: "busy" } }, 503, { "Retry-After": "2" }))
      .mockResolvedValueOnce(json(VARIANT));
    vi.stubGlobal("fetch", fetchMock);

    const pending = client().screenshots.create("sbx_1", "em_1", { client: "gmail-web" });
    await vi.advanceTimersByTimeAsync(3000);
    await vi.advanceTimersByTimeAsync(2000);
    const shot = await pending;

    expect(shot.url).toBe(VARIANT.url);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    vi.useRealTimers();
  });

  it("does not retry an ordinary rate limit or a used-up quota", async () => {
    const fetchMock = vi.fn(async () =>
      json({ error: { code: "RATE_LIMIT_EXCEEDED", message: "Too many renders" } }, 429, { "Retry-After": "40" })
    );
    vi.stubGlobal("fetch", fetchMock);
    await expect(client().screenshots.create("sbx_1", "em_1", { client: "gmail-web" })).rejects.toBeInstanceOf(
      RateLimitError
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("keeps the API's code on a plan refusal", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json({ error: { code: "PLAN_UPGRADE_REQUIRED", message: "Outlook previews require a paid plan" } }, 402))
    );
    const error = await client()
      .screenshots.create("sbx_1", "em_1", { client: "outlook-com" })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(MailloopError);
    expect((error as MailloopError).code).toBe("PLAN_UPGRADE_REQUIRED");
    expect((error as MailloopError).status).toBe(402);
  });

  it("keeps the API's specific code when the error class has a fixed one", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        json({ error: { code: "EMAIL_NOT_VERIFIED", message: "Confirm your email address to render" } }, 403)
      )
    );
    const error = await client()
      .screenshots.create("sbx_1", "em_1", { client: "gmail-web" })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(PermissionError);
    expect((error as PermissionError).details?.code).toBe("EMAIL_NOT_VERIFIED");
  });

  it("downloads the image without sending the API key to the storage host", async () => {
    const bytes = new Uint8Array([137, 80, 78, 71]);
    const fetchMock = vi.fn(async () => new Response(bytes, { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await client().screenshots.download(VARIANT);

    expect(Array.from(result)).toEqual([137, 80, 78, 71]);
    const call = fetchMock.mock.calls[0] as unknown as [string, RequestInit | undefined];
    expect(call[0]).toBe(VARIANT.url);
    expect(JSON.stringify(call[1] ?? {})).not.toContain("ml_test_key");
  });

  it("refuses to download a variant that was never rendered", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const error = await client()
      .screenshots.download({ url: null })
      .catch((e: unknown) => e);
    expect((error as MailloopError).code).toBe("NOT_RENDERED");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("explains an expired link", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("expired", { status: 403 })));
    const error = await client()
      .screenshots.download(VARIANT.url)
      .catch((e: unknown) => e);
    expect((error as MailloopError).code).toBe("DOWNLOAD_FAILED");
    expect((error as MailloopError).message).toMatch(/expired/);
  });
});
