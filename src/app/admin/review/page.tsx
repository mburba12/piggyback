import Link from "next/link";
import { db } from "@/lib/db";
import { formatCents } from "@/lib/pricing";
import { ActionForm, Submit } from "@/components/ActionForm";
import {
  approvePayoutAction,
  rejectPayoutAction,
  reviewFlagAction,
  setChargebackStatusAction,
  setReportStatusAction,
  unlockUserAction,
} from "@/lib/actions/admin";

const FLAG_LABEL: Record<string, string> = {
  EXCESSIVE_ORDERS: "Excessive orders",
  EXCESSIVE_CANCELLATIONS: "Excessive cancellations",
  SHARED_SOURCE: "Multiple accounts, same device/network",
  UNUSUAL_PAYOUT: "Unusual payout",
  PAYMENT_FAILED: "Repeated payment failures",
  CHARGEBACK: "Chargeback",
};

/** One queue for everything that needs a human: suspicious users, payouts, chargebacks, reports, lockouts. */
export default async function ReviewQueue() {
  const [flags, payouts, chargebacks, reports, locked] = await Promise.all([
    db.fraudFlag.findMany({
      where: { status: "OPEN" },
      include: { user: true },
      orderBy: { createdAt: "desc" },
    }),

    db.payout.findMany({
      where: { status: "PENDING_REVIEW" },
      include: { user: true },
      orderBy: { createdAt: "asc" },
    }),

    db.chargeback.findMany({
      where: { status: "OPEN" },
      orderBy: { createdAt: "desc" },
    }),

    db.report.findMany({
      where: { status: "OPEN" },
      include: { filer: true, subject: true },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),

    db.user.findMany({
      where: { lockedUntil: { gt: new Date() } },
    }),
  ]);

  const cbUserIds = chargebacks
    .map((c) => c.userId)
    .filter((id): id is string => id !== null);

  const cbUsers = new Map(
    (
      await db.user.findMany({
        where: { id: { in: cbUserIds } },
      })
    ).map((u) => [u.id, u])
  );

  const empty =
    !flags.length &&
    !payouts.length &&
    !chargebacks.length &&
    !reports.length &&
    !locked.length;

  return (
    <>
      <h1>Review queue</h1>

      <p className="muted">
        Suspicious users, payouts waiting for approval, chargebacks,
        reports and locked accounts.
      </p>

      {empty && (
        <div className="card">
          All clear — nothing needs review.
        </div>
      )}

      {payouts.length > 0 && (
        <h2>Payouts waiting for approval ({payouts.length})</h2>
      )}

      {payouts.map((p) => (
        <div key={p.id} className="card">
          <div className="row between">
            <div>
              <b>{formatCents(p.amountCents)}</b>{" "}
              {p.method === "INSTANT" ? "instant" : "weekly"} →{" "}
              <Link href={`/admin/users/${p.userId}`}>
                {p.user.name}
              </Link>

              <div className="muted">
                {p.reviewReason} · {p.destinationLabel} ·{" "}
                {p.createdAt.toLocaleString()}
              </div>
            </div>

            <div className="inline-form">
              <form action={approvePayoutAction.bind(null, p.id)}>
                <button className="btn sm ok">
                  Approve & send
                </button>
              </form>

              <ActionForm
                action={rejectPayoutAction}
                hidden={{ payoutId: p.id }}
                className="inline-form"
              >
                <input
                  name="reason"
                  placeholder="Reason"
                />
                <Submit className="btn sm danger">
                  Reject
                </Submit>
              </ActionForm>
            </div>
          </div>
        </div>
      ))}

      {flags.length > 0 && (
        <h2>Suspicious activity ({flags.length})</h2>
      )}

      {flags.map((f) => (
        <div key={f.id} className="card">
          <div className="row between">
            <div>
              <span className="pill warn">
                {FLAG_LABEL[f.kind] ?? f.kind}
              </span>{" "}
              <Link href={`/admin/users/${f.userId}`}>
                <b>{f.user.name}</b>
              </Link>{" "}
              <span className="muted">
                {f.user.email}
              </span>

              <pre
                className="muted"
                style={{
                  whiteSpace: "pre-wrap",
                  fontFamily: "inherit",
                  margin: "6px 0 0",
                }}
              >
                {f.detail}
              </pre>
            </div>

            <div className="inline-form">
              <form
                action={reviewFlagAction.bind(
                  null,
                  f.id,
                  "CLEARED"
                )}
              >
                <button className="btn sm secondary">
                  Clear
                </button>
              </form>

              <form
                action={reviewFlagAction.bind(
                  null,
                  f.id,
                  "ACTIONED"
                )}
              >
                <button className="btn sm">
                  Mark actioned
                </button>
              </form>
            </div>
          </div>
        </div>
      ))}

      {chargebacks.length > 0 && (
        <h2>Chargebacks ({chargebacks.length})</h2>
      )}

      {chargebacks.map((c) => (
        <div key={c.id} className="card row between">
          <div>
            <b>{formatCents(c.amountCents)}</b> ·{" "}
            <Link href={`/admin/orders?id=${c.orderId}`}>
              order
            </Link>{" "}
            ·{" "}
            {c.userId ? (
              <>
                customer{" "}
                <Link href={`/admin/users/${c.userId}`}>
                  {cbUsers.get(c.userId)?.name ??
                    "Unknown"}
                </Link>
              </>
            ) : (
              <>customer unknown</>
            )}

            <div className="muted">
              {c.reason} · {c.providerRef} · runner
              earnings on hold
            </div>
          </div>

          <div className="inline-form">
            <form
              action={setChargebackStatusAction.bind(
                null,
                c.id,
                "WON"
              )}
            >
              <button className="btn sm ok">
                Won
              </button>
            </form>

            <form
              action={setChargebackStatusAction.bind(
                null,
                c.id,
                "LOST"
              )}
            >
              <button className="btn sm danger">
                Lost
              </button>
            </form>

            <form
              action={setChargebackStatusAction.bind(
                null,
                c.id,
                "ACCEPTED"
              )}
            >
              <button className="btn sm secondary">
                Accept
              </button>
            </form>
          </div>
        </div>
      ))}

      {reports.length > 0 && (
        <h2>Reports ({reports.length})</h2>
      )}

      {reports.map((r) => (
        <div
          key={r.id}
          className="card row between"
        >
          <div>
            <Link href={`/admin/users/${r.subjectId}`}>
              <b>{r.subject.name}</b>
            </Link>{" "}
            <span className="muted">
              reported by {r.filer.name}
            </span>

            <div>“{r.reason}”</div>
          </div>

          <div className="inline-form">
            <form
              action={setReportStatusAction.bind(
                null,
                r.id,
                "REVIEWED"
              )}
            >
              <button className="btn sm secondary">
                Reviewed
              </button>
            </form>

            <form
              action={setReportStatusAction.bind(
                null,
                r.id,
                "ACTIONED"
              )}
            >
              <button className="btn sm">
                Actioned
              </button>
            </form>
          </div>
        </div>
      ))}

      {locked.length > 0 && (
        <h2>
          Locked accounts ({locked.length})
        </h2>
      )}

      {locked.map((u) => (
        <div
          key={u.id}
          className="card row between"
        >
          <div>
            <Link href={`/admin/users/${u.id}`}>
              <b>{u.name}</b>
            </Link>{" "}
            <span className="muted">
              {u.email} · locked until{" "}
              {u.lockedUntil?.toLocaleTimeString()}
            </span>
          </div>

          <form
            action={unlockUserAction.bind(
              null,
              u.id
            )}
          >
            <button className="btn sm secondary">
              Unlock
            </button>
          </form>
        </div>
      ))}
    </>
  );
}