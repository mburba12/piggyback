"use client";
import { useEffect, useState } from "react";
import { ActionForm, Submit } from "@/components/ActionForm";
import { createRequestAction, createTripAction } from "@/lib/actions/member";

function localInputValue(d: Date) {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

type GroupOpt = { id: string; name: string; visibility: string };

function Audience({ community, groups, initialGroup }: { community: string; groups: GroupOpt[]; initialGroup?: string }) {
  if (groups.length === 0) return null;
  return (
    <label className="field">
      <span>Who can see this?</span>
      <select name="groupId" defaultValue={initialGroup ?? ""}>
        <option value="">Everyone in {community}</option>
        {groups.map((g) => <option key={g.id} value={g.id}>{g.visibility === "PRIVATE" ? "🔒" : "👥"} Only {g.name}</option>)}
      </select>
    </label>
  );
}

export function PostForms({ initial, stores, restaurants, community, groups, initialGroup, canTransact, userFirstName, storeClosedMessage }: { initial: "trip" | "request"; stores: string[]; restaurants: string[]; community: string; groups: GroupOpt[]; initialGroup?: string; canTransact: boolean; userFirstName: string; storeClosedMessage?: string | null }) {
  const [mode, setMode] = useState(initial);
  const [kind, setKind] = useState<"STORE" | "RESTAURANT">("STORE");
  const [departure, setDeparture] = useState("");
  useEffect(() => setDeparture(localInputValue(new Date(Date.now() + 45 * 60_000))), []);
  const places = kind === "STORE" ? stores : restaurants;

  return (
    <>
      <div className="seg" role="tablist">
        <a className={mode === "trip" ? "on" : ""} onClick={() => setMode("trip")} role="tab">I&apos;m going</a>
        <a className={mode === "request" ? "on" : ""} onClick={() => setMode("request")} role="tab">I need something</a>
      </div>
      <div className="seg">
        <a className={kind === "STORE" ? "on" : ""} onClick={() => setKind("STORE")}>Store</a>
        <a className={kind === "RESTAURANT" ? "on" : ""} onClick={() => setKind("RESTAURANT")}>Restaurant</a>
      </div>

      {kind === "STORE" && storeClosedMessage && <div className="alert info">{storeClosedMessage}</div>}
      {!canTransact ? (
        <div className="card">
          <h3>Connect your payment account first</h3>
          <p className="muted">You&apos;re browsing. To {mode === "trip" ? "run trips and get paid" : "order"}, add a card to pay with (debit or credit) and a debit card to get paid to. Piggyback never sees your card or bank numbers.</p>
          <a href="/wallet/connect" className="btn">Connect payment account</a>
        </div>
      ) : mode === "trip" ? (
        <ActionForm action={createTripAction} key={`trip-${kind}`} hidden={{ kind }}>
          <label className="field">
            <span>{kind === "STORE" ? "Store" : "Restaurant"}</span>
            <select name="destination" defaultValue={places[0]}>{places.map((p) => <option key={p}>{p}</option>)}</select>
          </label>
          <label className="field"><span>Or somewhere else</span><input name="destinationOther" placeholder="Optional" /></label>
          <div className="grid2">
            <label className="field"><span>Leaving at</span><input type="datetime-local" value={departure} onChange={(e) => setDeparture(e.target.value)} required /></label>
            <label className="field">
              <span>{kind === "STORE" ? "Request slots" : "Max orders"}</span>
              <select name="maxSlots" defaultValue="3">{[1, 2, 3, 4, 5, 6].map((n) => <option key={n}>{n}</option>)}</select>
            </label>
          </div>
          {/* Browsers send datetime-local without a zone; send the device's offset-aware ISO instead. */}
          <input type="hidden" name="departureAt" value={departure ? new Date(departure).toISOString() : ""} />
          <label className="field"><span>Note (optional)</span><input name="note" placeholder="e.g. Back by 8, can carry a case of water" /></label>
          <Audience community={community} groups={groups} initialGroup={initialGroup} />
          <div className="alert info">
            {kind === "STORE"
              ? "Each requester's item is bought with a Piggyback virtual card for that store — you never spend your own money. You earn $5.50 per order."
              : "Requesters order and prepay in the restaurant's app — we check each confirmation shows it's paid. You never pay for food: just pick up and bring it back. You earn $5.00 per order."}
          </div>
          <Submit pendingText="Posting…">Post trip</Submit>
        </ActionForm>
      ) : (
        <ActionForm action={createRequestAction} key={`req-${kind}`} hidden={{ kind }}>
          <label className="field"><span>What do you need?</span><input name="title" placeholder={kind === "STORE" ? "Need Tide Pods" : "Need my Chipotle order picked up"} required /></label>
          <label className="field">
            <span>From</span>
            <select name="destination" defaultValue={places[0]}>{places.map((p) => <option key={p}>{p}</option>)}</select>
          </label>
          <label className="field"><span>Or somewhere else</span><input name="destinationOther" placeholder="Optional" /></label>
          {kind === "STORE" ? (
            <>
              <label className="field">
                <span>Product screenshot (required)</span>
                <input type="file" name="screenshot" accept="image/*" required />
              </label>
              <label className="field"><span>Product link (optional)</span><input name="productUrl" type="url" inputMode="url" placeholder="https://www.target.com/p/…" /></label>
            </>
          ) : (
            <>
              <div className="alert warn">
                <b>Food must be prepaid.</b> Order <b>and pay</b> in the restaurant&apos;s app first (not “pay at pickup”), then upload the confirmation that shows it&apos;s paid. Runners never pay for food. Post food requests only when you&apos;re ready — if nobody accepts in time, the Piggyback fees are refunded, but the restaurant order is between you and the restaurant.
              </div>
              <label className="field">
                <span>Order confirmation screenshot (required)</span>
                <input type="file" name="screenshot" accept="image/*" required />
              </label>
              <div className="grid2">
                <label className="field"><span>Order #</span><input name="orderNumber" placeholder="e.g. 4821" /></label>
                <label className="field"><span>Pickup name</span><input name="pickupName" defaultValue={userFirstName} /></label>
              </div>
              <label className="check"><input type="checkbox" name="prepaid" required /> <span><b>I already paid for this order in the restaurant&apos;s app.</b> It is not “pay at pickup”.</span></label>
            </>
          )}
          <div className="grid2">
            <label className="field">
              <span>Needed within</span>
              <select name="withinHours" defaultValue={kind === "STORE" ? "3" : "1"}>
                <option value="1">1 hour</option><option value="3">3 hours</option><option value="6">Tonight</option><option value="24">24 hours</option>
              </select>
            </label>
            {kind === "STORE" && <><label className="field"><span>Quantity</span><input type="number" name="itemCount" min={1} max={5} defaultValue={1} /></label><p className="muted" style={{ fontSize: 12, marginTop: -4 }}>Up to 5 items. No membership stores (Costco, Sam&apos;s Club) and no restricted items: alcohol, tobacco or vapes, cannabis, weapons, lottery tickets.</p></>}
          </div>
          <label className="field"><span>Details (optional)</span><input name="note" placeholder="Size, brand, flavor…" /></label>
          <Audience community={community} groups={groups} initialGroup={initialGroup} />
          <div className="alert info">
            Next you&apos;ll see the total and pay. Runners only see your request once it&apos;s paid. {kind === "STORE" ? "You pay the price limit up front; anything the runner doesn't spend is refunded automatically at delivery." : "You pay $8.00 flat: $5.00 to the driver, $3.00 to Piggyback (the food is already paid)."} Cancel any time before someone accepts for a full refund.
          </div>
          <Submit pendingText={kind === "STORE" ? "Reading your screenshot…" : "Checking your confirmation…"}>Continue to payment</Submit>
        </ActionForm>
      )}
    </>
  );
}
