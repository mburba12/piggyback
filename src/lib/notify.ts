import { db } from "./db";

/** In-app notification. Production adds web push (PWA) / SMS fan-out here. */
export async function notify(userId: string, title: string, body: string, href?: string) {
  await db.notification.create({ data: { userId, title, body, href } });
}
