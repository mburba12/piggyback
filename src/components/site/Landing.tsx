import { StoreBadges, LoginButton, Footer, Logo } from "@/components/site/StoreBadges";
import { ThemeToggle } from "@/components/site/ThemeToggle";

/** Public homepage for signed-out visitors (picked from the landing templates, "L"). */
const rowA = ["🌮 tacos", "🧻 paper towels", "☕ iced coffee", "🍬 cough drops", "🍔 burgers", "🧴 shampoo", "🥤 smoothies", "🔋 batteries"];
const rowB = ["🍕 pizza", "🧺 laundry pods", "🥯 bagels", "🍪 cookies", "🎂 birthday candles", "🍜 ramen", "🧃 juice boxes", "🪥 toothpaste"];

const ways = [
  ["🛒", "Join a run", "Someone posts where they're headed and when. Add your order to their trip before they leave."],
  ["🙋", "Post a request", "Need something specific? Post it, and the first neighbor going that way can pick it up."],
  ["🚗", "Be the runner", "Already going? Post your trip, say how many orders you can carry, and earn on each one."],
];

const steps = [
  ["Find a trip", "Browse runs from people in your community and groups, or post what you need."],
  ["Add your order", "Up to 5 items. Paste a link or a screenshot so the runner knows exactly what to grab."],
  ["Pay up front", "Your card is held up to a price limit you see first. The runner never pays out of pocket."],
  ["Scan at handoff", "A quick QR scan confirms you got it. You're charged the real receipt, and the rest is released."],
];

const trust = [
  ["18+ only", "Everyone confirms their age at sign-up, and it's checked again before a runner gets paid."],
  ["Your card stays private", "Card and bank numbers live with our payment processor, never on our servers. Piggyback never holds your funds."],
  ["Receipt-exact pricing", "Store orders charge the exact receipt. The fee is recalculated on it and never goes above the quote."],
  ["QR handoff", "Orders are marked delivered only when you scan, so nothing is “delivered” that didn't arrive."],
  ["Ratings both ways", "Runners and customers rate each other after every trip. Problems can be reported or disputed."],
  ["Your people only", "You see trips from your own community, or a private group of friends, coworkers or neighbors."],
];

/** Runner fees per order: $5 for food pickups, $5.50 for store orders (DECISIONS #121). Amounts in cents. */
const stacks = [
  { title: "One trip for tacos", orders: 3, fee: 500 },
  { title: "One grocery run", orders: 4, fee: 550 },
];
const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;

const banned =["Alcohol", "Tobacco & vapes", "Cannabis & THC", "Weapons", "Lottery tickets", "Fireworks", "Prescription meds"];

const h2: React.CSSProperties = { fontSize: "clamp(32px,5.5vw,64px)", lineHeight: 0.95, letterSpacing: "-0.035em", margin: "0 0 28px", fontWeight: 800 };
const card: React.CSSProperties = { background: "var(--card)", borderRadius: 28, padding: 26 };
const wrap: React.CSSProperties = { maxWidth: 1180, margin: "0 auto", padding: "56px 24px" };

function Row({ items, reverse = false }: { items: string[]; reverse?: boolean }) {
  const all = [...items, ...items];
  return (
    <div style={{ overflow: "hidden", padding: "6px 0" }}>
      <div className={`pb-ticker${reverse ? " rev" : ""}`} style={{ display: "flex", gap: 12, width: "max-content" }}>
        {all.map((t, i) => <span key={i} className="lp-chip" style={{ padding: "14px 22px", borderRadius: 999, background: i % 3 === 0 ? "var(--accent)" : "var(--card)", fontSize: 20, fontWeight: 600, whiteSpace: "nowrap" }}>{t}</span>)}
      </div>
    </div>
  );
}

function Price({ tag, title, big, unit, lines, example }: { tag: string; title: string; big: string; unit: string; lines: string[]; example: string }) {
  return (
    <div className="lp-card" style={{ ...card, display: "flex", flexDirection: "column", gap: 14 }}>
      <span style={{ alignSelf: "flex-start", padding: "5px 12px", borderRadius: 999, background: "var(--accent)", color: "var(--brand)", fontSize: 13, fontWeight: 700 }}>{tag}</span>
      <h3 style={{ margin: 0, fontSize: 24 }}>{title}</h3>
      <div><span style={{ fontSize: 56, fontWeight: 800, letterSpacing: "-0.03em", lineHeight: 1 }}>{big}</span> <span style={{ color: "var(--muted)", fontWeight: 600 }}>{unit}</span></div>
      <ul style={{ margin: 0, paddingLeft: 18, color: "var(--muted)", display: "grid", gap: 6 }}>{lines.map((l) => <li key={l}>{l}</li>)}</ul>
      <div style={{ marginTop: "auto", padding: "12px 14px", borderRadius: 16, background: "var(--bg)", fontSize: 14 }}>{example}</div>
    </div>
  );
}

export function Landing() {
  return (
    <main className="lp" style={{ background: "var(--bg)", color: "var(--ink)", minHeight: "100vh", overflowX: "hidden" }}>
      <style>{`@keyframes pb-slide{from{transform:translateX(0)}to{transform:translateX(-50%)}}
.pb-ticker{animation:pb-slide 38s linear infinite}.pb-ticker.rev{animation-direction:reverse}
@media (prefers-reduced-motion:reduce){.pb-ticker{animation:none}}
.pb-navlinks a{color:var(--muted);text-decoration:none;font-weight:500}.pb-navlinks a:hover{color:var(--ink)}
@media (max-width:720px){.pb-navlinks{display:none!important}}`}</style>

      <nav style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "18px 24px", maxWidth: 1180, margin: "0 auto", gap: 16 }}>
        <span style={{ display: "flex", alignItems: "center", gap: 10, fontWeight: 600, fontSize: 20 }}><Logo />piggyback</span>
        <span style={{ display: "flex", alignItems: "center", gap: 24 }}>
          <span className="pb-navlinks" style={{ display: "flex", gap: 22, fontSize: 15 }}><a href="#how">How it works</a><a href="#pricing">Pricing</a><a href="#drive">Drive</a><a href="#safety">Safety</a></span>
          <LoginButton solid />
        </span>
      </nav>

      <section style={{ maxWidth: 1180, margin: "0 auto", padding: "48px 24px 36px" }}>
        <h1 style={{ fontSize: "clamp(44px,9vw,120px)", lineHeight: 0.92, letterSpacing: "-0.04em", margin: "0 0 24px", fontWeight: 800 }}>
          Whatever you<br />forgot, <span style={{ color: "var(--brand)" }}>someone&apos;s<br />already getting.</span>
        </h1>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 24, justifyContent: "space-between", alignItems: "center" }}>
          <p style={{ fontSize: 19, color: "var(--muted)", margin: 0, maxWidth: 520 }}>Piggyback connects you with people nearby who are already heading to a store or restaurant. Add your order to their trip, pay the exact receipt plus a small fee, and nobody makes a special drive.</p>
          <StoreBadges />
        </div>
      </section>

      <section aria-label="Things people pick up" style={{ padding: "8px 0 24px" }}>
        <Row items={rowA} />
        <Row items={rowB} reverse />
      </section>

      <section style={wrap}>
        <h2 style={h2}>Three ways to use it.</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(260px,1fr))", gap: 14 }}>
          {ways.map(([icon, t, d]) => (
            <div key={t} className="lp-card lp-pastel" style={card}><div className="lp-emoji" style={{ fontSize: 36 }}>{icon}</div><h3 style={{ margin: "12px 0 6px", fontSize: 24 }}>{t}</h3><p style={{ margin: 0, color: "var(--muted)", fontSize: 16 }}>{d}</p></div>
          ))}
        </div>
      </section>

      <section id="how" style={{ ...wrap, scrollMarginTop: 16 }}>
        <h2 style={h2}>How a run works.</h2>
        <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(230px,1fr))", gap: 24 }}>
          {steps.map(([t, d], i) => (
            <li key={t} className="lp-step" style={{ borderTop: "3px solid var(--brand)", paddingTop: 14 }}>
              <div style={{ fontSize: 64, fontWeight: 800, lineHeight: 1, color: "var(--brand)", letterSpacing: "-0.04em" }}>{String(i + 1).padStart(2, "0")}</div>
              <h3 style={{ margin: "10px 0 6px", fontSize: 22 }}>{t}</h3>
              <p style={{ margin: 0, color: "var(--muted)" }}>{d}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="pricing" style={{ ...wrap, scrollMarginTop: 16 }}>
        <h2 style={h2}>No markups. <span style={{ color: "var(--muted)" }}>Just one fee.</span></h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(300px,1fr))", gap: 14 }}>
          <Price tag="Fast food & drive-thru" title="Food pickups" big="$8" unit="flat per order"
            lines={["You order and pay the restaurant in its own app", "The runner picks it up and brings it to you", "$5 goes to the runner, $3 to Piggyback"]}
            example="Any size order → one $8.00 fee. The food itself is paid to the restaurant." />
          <Price tag="Grocery & big-box" title="Store runs" big="Receipt" unit="+ fees"
            lines={["You reimburse the exact receipt, no markup", "$5.50 runner fee", "Piggyback fee: $2.50 + 5% of receipt and runner fee"]}
            example="$40 receipt → $40 + $5.50 + $4.78 = $50.28 total" />
        </div>
      </section>

      <section id="drive" style={{ ...wrap, scrollMarginTop: 16 }}>
        <div className="lp-drive" style={{ borderRadius: 36, background: "var(--ink)", color: "var(--bg)", padding: "48px 32px", display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(280px,1fr))", gap: 32, alignItems: "center" }}>
          <div>
            <h2 style={{ ...h2, marginBottom: 16 }}>Going anyway? <span style={{ color: "var(--brand)" }}>Get paid for it.</span></h2>
            <p style={{ fontSize: 18, opacity: 0.75, margin: "0 0 14px", maxWidth: 460 }}>Carry several orders on one trip and get paid for each. You set when you leave and how many orders fit, from one coffee run to a car full of groceries.</p>
            <p style={{ fontSize: 18, opacity: 0.75, margin: 0, maxWidth: 460 }}>Customers pay up front, so you never cover anyone&apos;s order.</p>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            {[["×3", "orders on one trip, paid for each"], ["$5.50", "per store order"], ["Free", "weekly payout every Friday"], ["1%", "instant cash out (min $0.50)"]].map(([big, small]) => (
              <div key={small} className="lp-stat" style={{ borderRadius: 22, padding: 18, background: "rgba(127,127,127,.16)" }}>
                <div style={{ fontSize: 34, fontWeight: 800, letterSpacing: "-0.03em" }}>{big}</div>
                <div style={{ opacity: 0.75, fontSize: 14 }}>{small}</div>
              </div>
            ))}
          </div>
          <div style={{ gridColumn: "1 / -1", display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(260px,1fr))", gap: 12 }}>
            {stacks.map((s) => (
              <div key={s.title} style={{ borderRadius: 22, padding: "18px 20px", border: "1px dashed rgba(127,127,127,.45)" }}>
                <div style={{ fontWeight: 700, marginBottom: 8 }}>{s.title}</div>
                {Array.from({ length: s.orders }, (_, i) => (
                  <div key={i} style={{ display: "flex", justifyContent: "space-between", opacity: 0.75, fontSize: 15, padding: "2px 0" }}><span>Order {i + 1}</span><span>{money(s.fee)}</span></div>
                ))}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", borderTop: "1px dashed rgba(127,127,127,.45)", marginTop: 8, paddingTop: 8 }}>
                  <span style={{ fontWeight: 700 }}>You earn</span><span style={{ fontSize: 26, fontWeight: 800, color: "var(--brand)" }}>{money(s.fee * s.orders)}</span>
                </div>
                <div style={{ opacity: 0.6, fontSize: 13, marginTop: 4 }}>for a trip you were making anyway</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="safety" style={{ ...wrap, scrollMarginTop: 16 }}>
        <h2 style={h2}>Built on trust, <span style={{ color: "var(--brand)" }}>built to protect you.</span></h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(260px,1fr))", gap: 14 }}>
          {trust.map(([t, d]) => (
            <div key={t} className="lp-card lp-pastel" style={card}><h3 style={{ margin: "0 0 6px", fontSize: 20 }}>{t}</h3><p style={{ margin: 0, color: "var(--muted)" }}>{d}</p></div>
          ))}
        </div>
      </section>

      <section style={wrap}>
        <div className="lp-card" style={{ ...card, display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(280px,1fr))", gap: 24 }}>
          <div>
            <h3 style={{ margin: "0 0 8px", fontSize: 26 }}>Keep it small and simple.</h3>
            <p style={{ margin: 0, color: "var(--muted)" }}>Up to 5 items per order, so it fits on a trip someone was already taking. Membership-only stores like Costco and Sam&apos;s Club aren&apos;t available, since runners would need their own membership.</p>
          </div>
          <div>
            <div style={{ fontWeight: 700, marginBottom: 10 }}>Never allowed</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {banned.map((b) => <span key={b} className="lp-chip" style={{ padding: "8px 14px", borderRadius: 999, border: "1px solid var(--line)", background: "var(--bg)", fontSize: 14 }}>🚫 {b}</span>)}
            </div>
          </div>
        </div>
      </section>

      <section style={{ maxWidth: 1180, margin: "0 auto", padding: "40px 24px 64px", textAlign: "center" }}>
        <h2 style={{ ...h2, marginBottom: 14 }}>Your next errand is <span style={{ color: "var(--brand)" }}>already on someone&apos;s way.</span></h2>
        <p style={{ color: "var(--muted)", fontSize: 18, margin: "0 0 26px" }}>Free to join. You only pay when you order.</p>
        <StoreBadges center />
      </section>

      <ThemeToggle />
      <Footer />
    </main>
  );
}
