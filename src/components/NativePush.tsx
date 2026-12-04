"use client";

import { useEffect } from "react";

/**
 * Inside the store app only: ask for notification permission once, send the phone's push token to
 * the server, and open the right page when a notification is tapped (decision 131). Does nothing in a browser.
 */
export function NativePush() {
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { Capacitor } = await import("@capacitor/core");
      if (!Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable("PushNotifications")) return;
      const { PushNotifications } = await import("@capacitor/push-notifications");
      const platform = Capacitor.getPlatform();
      // Android builds without Firebase crash on register(); they leave this marker out (capacitor.config.ts).
      if (platform === "android" && !navigator.userAgent.includes("PiggybackPush")) return;

      await PushNotifications.removeAllListeners();
      await PushNotifications.addListener("registration", ({ value }) => {
        fetch("/api/push/register", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: value, platform }) }).catch(() => {});
      });
      await PushNotifications.addListener("registrationError", (e) => console.warn("[push] registration failed", e));
      await PushNotifications.addListener("pushNotificationActionPerformed", ({ notification }) => {
        const href = (notification.data as { href?: string } | undefined)?.href;
        if (href && href.startsWith("/")) window.location.href = href;
      });

      let perm = await PushNotifications.checkPermissions();
      if (perm.receive === "prompt" || perm.receive === "prompt-with-rationale") perm = await PushNotifications.requestPermissions();
      if (cancelled || perm.receive !== "granted") return;
      await PushNotifications.register();
    })().catch((e) => console.warn("[push]", e));
    return () => { cancelled = true; };
  }, []);
  return null;
}
