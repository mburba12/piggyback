"use server";
import { requireAdmin } from "../auth";
import { runCommand } from "../admin/console";

export async function consoleAction(line: string) {
  const admin = await requireAdmin();
  return runCommand(admin.id, String(line ?? "").slice(0, 500));
}
