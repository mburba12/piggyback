import { beforeEach, describe, expect, it, vi } from "vitest";
import { generateKeyPairSync } from "node:crypto";

const devices = [
  { token: "fcm-token-good-aaaaaaaaaaaaaaaa", platform: "android", userId: "u1" },
  { token: "fcm-token-gone-aaaaaaaaaaaaaaaa", platform: "android", userId: "u1" },
];
const deleteMany = vi.fn();
vi.mock("@/lib/db", () => ({ db: { pushDevice: { findMany: async () => devices, deleteMany: (a: unknown) => deleteMany(a) } } }));

import { sendPush } from "@/lib/push";

describe("sendPush", () => {
  beforeEach(() => { deleteMany.mockReset(); vi.unstubAllGlobals(); delete process.env.FIREBASE_SERVICE_ACCOUNT; });

  it("does nothing before push is set up", async () => {
    const f = vi.fn(); vi.stubGlobal("fetch", f);
    await sendPush("u1", { title: "t", body: "b" });
    expect(f).not.toHaveBeenCalled();
  });

  it("sends through FCM and forgets uninstalled phones", async () => {
    const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    process.env.FIREBASE_SERVICE_ACCOUNT = JSON.stringify({ project_id: "pb", client_email: "x@pb.iam", private_key: privateKey.export({ type: "pkcs8", format: "pem" }) });
    const sent: { token: string; href?: string }[] = [];
    vi.stubGlobal("fetch", async (url: string, init: { body: string | URLSearchParams }) => {
      if (url.includes("oauth2")) return new Response(JSON.stringify({ access_token: "at", expires_in: 3600 }));
      const m = JSON.parse(init.body as string).message;
      sent.push({ token: m.token, href: m.data.href });
      return m.token.includes("gone") ? new Response('{"error":{"status":"NOT_FOUND","details":[{"errorCode":"UNREGISTERED"}]}}', { status: 404 }) : new Response("{}");
    });
    await sendPush("u1", { title: "Order picked up", body: "On the way", href: "/orders/1" });
    expect(sent).toHaveLength(2);
    expect(sent[0].href).toBe("/orders/1");
    expect(deleteMany).toHaveBeenCalledWith({ where: { token: { in: ["fcm-token-gone-aaaaaaaaaaaaaaaa"] } } });
  });
});
