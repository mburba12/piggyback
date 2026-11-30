"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireMember } from "../auth";
import * as groups from "../groups";
import type { FormState } from "./member";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const fail = (e: unknown): FormState => ({ error: e instanceof Error ? e.message : "Something went wrong" });

export async function createGroupAction(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireMember();
  let id: string;
  try {
    const g = await groups.createGroup({
      userId: me.id,
      communityId: me.membership.communityId,
      name: str(fd, "name"),
      description: str(fd, "description"),
      visibility: str(fd, "visibility"),
    });
    id = g.id;
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/groups");
  redirect(`/groups/${id}?created=1`);
}

export async function joinGroupAction(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireMember();
  let id: string;
  try {
    id = (await groups.joinPublicGroup(me.id, me.membership.communityId, str(fd, "groupId"))).id;
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/groups");
  redirect(`/groups/${id}`);
}

export async function joinByInviteAction(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireMember();
  let id: string;
  try {
    id = (await groups.joinByInvite(me.id, me.membership.communityId, str(fd, "code"))).id;
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/groups");
  redirect(`/groups/${id}?joined=1`);
}

/** Owner/member settings on the group page. */
export async function groupAction(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireMember();
  const groupId = str(fd, "groupId");
  try {
    switch (str(fd, "op")) {
      case "leave":
        await groups.leaveGroup(me.id, groupId);
        revalidatePath("/groups");
        redirect("/groups");
      case "visibility":
        await groups.setVisibility(me.id, groupId, str(fd, "visibility"));
        break;
      case "resetInvite":
        await groups.resetInvite(me.id, groupId);
        revalidatePath(`/groups/${groupId}`);
        return { ok: "New invite link created. The old link no longer works." };
      case "remove":
        await groups.removeMember(me.id, groupId, str(fd, "userId"));
        break;
      case "delete":
        await groups.deleteGroup(me.id, groupId);
        revalidatePath("/groups");
        redirect("/groups");
      default:
        return { error: "Unknown action" };
    }
  } catch (e) {
    if ((e as { digest?: string }).digest?.startsWith("NEXT_REDIRECT")) throw e;
    return fail(e);
  }
  revalidatePath(`/groups/${groupId}`);
  return { ok: "Saved" };
}
