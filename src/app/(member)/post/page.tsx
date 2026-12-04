import { PostForms } from "./PostForms";
import { STORES, RESTAURANTS } from "@/lib/constants";
import { requireMember } from "@/lib/auth";
import { myGroups } from "@/lib/groups";
import { accountType } from "@/lib/account";
import { storeRunsOpen, STORE_RUNS_CLOSED_MESSAGE } from "@/lib/cards/readiness";

/** Screenshot estimates search the web and can take a minute; give the server action room (Vercel max on Hobby). */
export const maxDuration = 300;

export default async function PostPage({ searchParams }: { searchParams: Promise<{ type?: string; group?: string }> }) {
  const { type, group } = await searchParams;
  const me = await requireMember();
  const groups = (await myGroups(me.id)).map((g) => ({ id: g.id, name: g.name, visibility: g.visibility }));
  return (
    <div className="screen">
      <h1>Post</h1>
      <p className="muted" style={{ marginBottom: 12 }}>Already going somewhere? Post a trip. Need something? Post a request.</p>
      <PostForms
        initial={type === "request" ? "request" : "trip"}
        stores={Object.keys(STORES)}
        restaurants={RESTAURANTS}
        community={me.membership.community.name}
        groups={groups}
        initialGroup={groups.some((g) => g.id === group) ? group : undefined}
        canTransact={accountType(me) === "VERIFIED"}
        userFirstName={me.name.split(" ")[0]}
        storeClosedMessage={(await storeRunsOpen()) ? null : STORE_RUNS_CLOSED_MESSAGE}
      />
    </div>
  );
}
