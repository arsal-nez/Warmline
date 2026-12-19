import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { liveEvent, publishLive } from "../../src/lib/publish.js";

const ORIGINAL_ENV = { ...process.env };

beforeEach(() => {
  process.env = { ...ORIGINAL_ENV };
});

afterEach(() => {
  process.env = { ...ORIGINAL_ENV };
  vi.unstubAllGlobals();
});

describe("publishLive", () => {
  it("posts the event to the configured /event endpoint with the api key", async () => {
    process.env.EVENTS_API_HTTP_ENDPOINT =
      "https://abc.appsync-api.us-east-1.amazonaws.com";
    process.env.EVENTS_API_KEY = "da2-secret";
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    vi.stubGlobal("fetch", fetchMock);

    const event = liveEvent("BUNDLE_CLAIMED", { bundleId: "b1" });
    await publishLive("point/p1", event);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://abc.appsync-api.us-east-1.amazonaws.com/event");
    expect(init.method).toBe("POST");
    expect(init.headers["x-api-key"]).toBe("da2-secret");
    const body = JSON.parse(init.body);
    expect(body.channel).toBe("point/p1");
    expect(body.events).toHaveLength(1);
    expect(JSON.parse(body.events[0])).toMatchObject({ type: "BUNDLE_CLAIMED" });
  });

  it("is a no-op when the endpoint/key are not configured", async () => {
    delete process.env.EVENTS_API_HTTP_ENDPOINT;
    delete process.env.EVENTS_API_KEY;
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      publishLive("point/p1", liveEvent("BUNDLE_UPDATED", {})),
    ).resolves.toBeUndefined();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("builds a live event with a timestamp", () => {
    const ev = liveEvent("NEED_POSTED", { needId: "n1" });
    expect(ev.type).toBe("NEED_POSTED");
    expect(ev.payload).toEqual({ needId: "n1" });
    expect(() => new Date(ev.at).toISOString()).not.toThrow();
  });
});
