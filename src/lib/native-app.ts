import { headers } from "next/headers";

/** The App Store / Google Play shell adds this to its user agent (capacitor.config.ts appendUserAgent). */
export const NATIVE_APP_UA = "PiggybackApp";

/** True when the request comes from inside the Piggyback store app. */
export async function inNativeApp(): Promise<boolean> {
  return ((await headers()).get("user-agent") ?? "").includes(NATIVE_APP_UA);
}
