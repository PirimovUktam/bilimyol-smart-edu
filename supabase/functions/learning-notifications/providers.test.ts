import { nativeAddress, readSubscription, webAddress } from "./providers.ts";

Deno.test("browser endpoints must belong to HTTPS push services", () => {
  for (
    const endpoint of [
      "https://fcm.googleapis.com/fcm/send/token",
      "https://updates.push.services.mozilla.com/wpush/v2/token",
      "https://web.push.apple.com/abc",
      "https://wns2.notify.windows.com/?token=abc",
    ]
  ) {
    if (webAddress(endpoint) !== endpoint) {
      throw new Error("Supported push endpoint rejected");
    }
  }
  for (
    const endpoint of [
      "https://fcm.googleapis.com.attacker.invalid/fcm/send/token",
      "https://fcm.googleapis.com/other",
      "https://fcm.googleapis.com:444/fcm/send/token",
      "https://user@fcm.googleapis.com/fcm/send/token",
      "https://127.0.0.1/fcm/send/token",
      "http://web.push.apple.com/abc",
    ]
  ) {
    if (webAddress(endpoint) !== null) {
      throw new Error("Unexpected push endpoint accepted");
    }
  }
});

Deno.test("registration accepts only expected key lengths and FCM token syntax", () => {
  const endpoint = "https://fcm.googleapis.com/fcm/send/token";
  if (
    !readSubscription({
      endpoint,
      keys: { p256dh: "A".repeat(87), auth: "a".repeat(22) },
    })
  ) {
    throw new Error("Valid registration shape rejected");
  }
  if (
    readSubscription({
      endpoint,
      keys: { p256dh: "too short", auth: "a".repeat(22) },
    })
  ) {
    throw new Error("Invalid encryption key shape accepted");
  }
  if (
    nativeAddress("fcm:abcdefghijklmnop") === null ||
    nativeAddress("https://example.invalid/token")
  ) {
    throw new Error("FCM token parsing differs from the contract");
  }
});
