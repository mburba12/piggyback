import { db } from "./db";
import { sendPush } from "./push";

/** In-app notification, plus a push to the member's phones when they have the store app (decision 131). */
export async function notify(userId: string, title: string, body: string, href?: string) {
  await db.notification.create({ data: { userId, title, body, href } });
  await sendPush(userId, { title, body, href });
}
