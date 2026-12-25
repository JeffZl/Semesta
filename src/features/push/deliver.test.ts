import { beforeEach, expect, it, vi } from "vitest";

const { rpc, remove, send } = vi.hoisted(() => ({ rpc: vi.fn(), remove: vi.fn(), send: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ after: vi.fn() }));
vi.mock("@/lib/supabase/service", () => ({
  createServiceSupabase: () => ({ rpc, from: () => ({ delete: () => ({ eq: remove }) }) }),
}));
vi.mock("web-push", async (original) => ({ ...(await original<typeof import("web-push")>()), sendNotification: send }));

import { WebPushError } from "web-push";

import { deliverPush } from "./deliver";

const row = (locale: string, endpoint = "https://fcm.googleapis.com/fcm/send/abc") => ({
  notification_id: `message-${locale}`,
  message_key: "event_changed",
  params: { title: "Seminar Uji", to: "2026-03-04T06:00:00Z", location: "Aula" },
  subscription_id: `browser-${locale}`,
  endpoint,
  p256dh: "key",
  auth: "secret",
  locale,
});

beforeEach(() => {
  vi.stubEnv("VAPID_PUBLIC_KEY", "public");
  vi.stubEnv("VAPID_PRIVATE_KEY", "private");
  vi.stubEnv("VAPID_SUBJECT", "https://semesta.example.com");
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  for (const mock of [rpc, remove, send]) mock.mockReset();
});

it("writes every message in the language of the browser, with the time in Jakarta", async () => {
  rpc.mockResolvedValue({ data: ["id", "en", "zh"].map((locale) => row(locale)), error: null });
  await deliverPush();
  // They are sent together, so the order depends on which texts load first.
  const sent = send.mock.calls.map(([, payload]) => JSON.parse(payload as string));
  expect(sent).toHaveLength(3);
  const messages = ["id", "en", "zh-Hans"].map((wanted) => sent.find(({ lang }) => lang === wanted));
  expect(messages[0].body).toMatch(/^Acara Seminar Uji berubah: Rabu, 4 Maret.*13[.:]00, di Aula\.$/);
  expect(messages[1].body).toMatch(/^The event Seminar Uji has changed: Wednesday.*March.*13:00, at Aula\.$/);
  expect(messages[2].body).toMatch(/^活动“Seminar Uji”有变更：.*13:00，地点：Aula。$/);
  expect(messages[0]).toMatchObject({ title: "Semesta", url: "/api/notifications/message-id", tag: "message-id" });
});

it("forgets a browser that is gone, and keeps one that only failed", async () => {
  rpc.mockResolvedValue({ data: [row("id"), row("en")], error: null });
  send.mockImplementation(async (_browser, payload: string) => {
    const [message, status] = JSON.parse(payload).lang === "id" ? (["gone", 410] as const) : (["busy", 503] as const);
    throw new WebPushError(message, status, {}, "", "https://fcm.googleapis.com/fcm/send/abc");
  });
  await deliverPush();
  expect(remove.mock.calls).toEqual([["id", "browser-id"]]);
});

it("never sends to another address, and does nothing without keys", async () => {
  rpc.mockResolvedValue({ data: [row("id", "https://example.com/push")], error: null });
  await deliverPush();
  expect(send).not.toHaveBeenCalled();
  vi.stubEnv("VAPID_PRIVATE_KEY", "");
  rpc.mockClear();
  await deliverPush();
  expect(rpc).not.toHaveBeenCalled();
});
