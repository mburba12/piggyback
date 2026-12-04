/**
 * Push notifications to the store apps (decision 131).
 *  - Android: Firebase Cloud Messaging HTTP v1, signed with a service account.
 *  - iPhone:  Apple Push Notification service, signed with a .p8 key.
 * Each side is off until its environment variables are set, so nothing breaks before setup.
 *
 *   FIREBASE_SERVICE_ACCOUNT  the service-account JSON from Firebase (one line)
 *   APNS_KEY                  contents of the AuthKey_XXXX.p8 file (\n for line breaks is fine)
 *   APNS_KEY_ID, APNS_TEAM_ID from the Apple developer account
 *   APNS_BUNDLE_ID            defaults to com.piggybackdelivery.app
 *   APNS_SANDBOX=1            for Xcode/debug builds (TestFlight and App Store use production)
 */
import { connect } from "node:http2";
import { SignJWT, importPKCS8 } from "jose";
import { db } from "./db";

export type PushMessage = { title: string; body: string; href?: string };
type Result = "sent" | "gone" | "failed";

const BUNDLE_ID = process.env.APNS_BUNDLE_ID || "com.piggybackdelivery.app";

export function pushConfigured() {
  return { android: Boolean(process.env.FIREBASE_SERVICE_ACCOUNT), ios: Boolean(process.env.APNS_KEY && process.env.APNS_KEY_ID && process.env.APNS_TEAM_ID) };
}

/** Send to every phone the member has the app on. Never throws: a failed push must not break the action that caused it. */
export async function sendPush(userId: string, msg: PushMessage): Promise<void> {
  const on = pushConfigured();
  if (!on.android && !on.ios) return;
  try {
    const devices = await db.pushDevice.findMany({ where: { userId } });
    const results = await Promise.all(
      devices.map(async (d) => {
        if (d.platform === "android" && on.android) return [d.token, await sendFcm(d.token, msg)] as const;
        if (d.platform === "ios" && on.ios) return [d.token, await sendApns(d.token, msg)] as const;
        return [d.token, "failed"] as const;
      }),
    );
    const gone = results.filter(([, r]) => r === "gone").map(([t]) => t);
    if (gone.length) await db.pushDevice.deleteMany({ where: { token: { in: gone } } });
  } catch (e) {
    console.error("[push]", e);
  }
}

// ───────────── Android (FCM) ─────────────

let fcmToken: { value: string; expires: number } | null = null;

async function fcmAccessToken(sa: { client_email: string; private_key: string; token_uri?: string }) {
  if (fcmToken && fcmToken.expires > Date.now() + 60_000) return fcmToken.value;
  const now = Math.floor(Date.now() / 1000);
  const assertion = await new SignJWT({ scope: "https://www.googleapis.com/auth/firebase.messaging" })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(sa.client_email)
    .setAudience(sa.token_uri || "https://oauth2.googleapis.com/token")
    .setIssuedAt(now)
    .setExpirationTime(now + 3600)
    .sign(await importPKCS8(sa.private_key, "RS256"));
  const res = await fetch(sa.token_uri || "https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
  });
  if (!res.ok) throw new Error(`FCM auth ${res.status}`);
  const j = (await res.json()) as { access_token: string; expires_in: number };
  fcmToken = { value: j.access_token, expires: Date.now() + j.expires_in * 1000 };
  return fcmToken.value;
}

async function sendFcm(token: string, msg: PushMessage): Promise<Result> {
  const sa = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT!);
  const res = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
    method: "POST",
    headers: { authorization: `Bearer ${await fcmAccessToken(sa)}`, "content-type": "application/json" },
    body: JSON.stringify({
      message: { token, notification: { title: msg.title, body: msg.body }, data: msg.href ? { href: msg.href } : {}, android: { priority: "high" } },
    }),
  });
  if (res.ok) return "sent";
  const text = await res.text();
  if (res.status === 404 || text.includes("UNREGISTERED")) return "gone";
  console.error("[push] FCM", res.status, text.slice(0, 200));
  return "failed";
}

// ───────────── iPhone (APNs) ─────────────

let apnsJwt: { value: string; made: number } | null = null;

async function apnsToken() {
  // Apple wants a fresh token at most every 20–60 minutes.
  if (apnsJwt && Date.now() - apnsJwt.made < 40 * 60_000) return apnsJwt.value;
  const key = await importPKCS8(process.env.APNS_KEY!.replace(/\\n/g, "\n"), "ES256");
  const value = await new SignJWT({})
    .setProtectedHeader({ alg: "ES256", kid: process.env.APNS_KEY_ID! })
    .setIssuer(process.env.APNS_TEAM_ID!)
    .setIssuedAt()
    .sign(key);
  apnsJwt = { value, made: Date.now() };
  return value;
}

async function sendApns(token: string, msg: PushMessage): Promise<Result> {
  const host = process.env.APNS_SANDBOX === "1" ? "https://api.sandbox.push.apple.com" : "https://api.push.apple.com";
  const jwt = await apnsToken();
  const payload = JSON.stringify({ aps: { alert: { title: msg.title, body: msg.body }, sound: "default" }, ...(msg.href ? { href: msg.href } : {}) });
  return new Promise<Result>((resolve) => {
    const session = connect(host);
    session.on("error", (e) => { console.error("[push] APNs", e.message); resolve("failed"); });
    const req = session.request({
      ":method": "POST",
      ":path": `/3/device/${token}`,
      authorization: `bearer ${jwt}`,
      "apns-topic": BUNDLE_ID,
      "apns-push-type": "alert",
      "apns-priority": "10",
      "content-type": "application/json",
    });
    let status = 0;
    let body = "";
    req.on("response", (h) => { status = Number(h[":status"]); });
    req.on("data", (c) => { body += c; });
    req.on("end", () => {
      session.close();
      if (status === 200) return resolve("sent");
      if (status === 410 || body.includes("BadDeviceToken") || body.includes("Unregistered")) return resolve("gone");
      console.error("[push] APNs", status, body.slice(0, 200));
      resolve("failed");
    });
    req.setTimeout(10_000, () => { req.close(); session.close(); resolve("failed"); });
    req.end(payload);
  });
}
