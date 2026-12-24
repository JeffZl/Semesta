import { expect, it } from "vitest";

import { isPushService } from "./endpoints";

it("accepts the push services of the browsers", () => {
  for (const address of [
    "https://fcm.googleapis.com/fcm/send/abc",
    "https://updates.push.services.mozilla.com/wpush/v2/abc",
    "https://sg2p.notify.windows.com/w/?token=abc",
    "https://web.push.apple.com/abc",
  ])
    expect(isPushService(address), address).toBe(true);
});

it("refuses every other address", () => {
  for (const address of [
    "",
    "fcm.googleapis.com",
    "http://fcm.googleapis.com/abc",
    "https://fcm.googleapis.com:8443/abc",
    "https://fcm.googleapis.com@example.com/abc",
    "https://user@fcm.googleapis.com/abc",
    "https://fcm.googleapis.com.example.com/abc",
    "https://evilnotify.windows.com.example.com/",
    "https://notify.windows.com.evil.example/",
    "https://localhost/abc",
    "https://169.254.169.254/latest",
  ])
    expect(isPushService(address), address).toBe(false);
});
