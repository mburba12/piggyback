import { redirect } from "next/navigation";
import { currentUserId } from "@/lib/auth";
import { inNativeApp } from "@/lib/native-app";
import { Landing } from "@/components/site/Landing";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Piggyback · Delivery from people already going",
  description: "Add your order to a trip someone nearby is already making. Pay the exact receipt plus a small fee, or earn by carrying orders on your own runs.",
};

/**
 * Signed-out visitors get the public homepage; members go straight to their feed.
 * Inside the store app the homepage (and its download badges) never shows: the app welcome screen instead (DECISIONS #129).
 */
export default async function Home() {
  if (await currentUserId()) redirect("/home");
  if (await inNativeApp()) redirect("/welcome");
  return <Landing />;
}
