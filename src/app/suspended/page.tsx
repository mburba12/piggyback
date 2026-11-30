import { logoutAction } from "@/lib/actions/account";
import { currentUser } from "@/lib/auth";

export default async function SuspendedPage() {
  const user = await currentUser();
  return (
    <div className="app auth">
      <div className="screen">
        <div className="hero">
          <div className="mark">⏸️</div>
          <h1>Account suspended</h1>
          <p className="muted">{user?.suspendedReason ?? "Your account is paused while the Piggyback team reviews a report."}</p>
          <p className="muted">Questions? Contact support from your school email.</p>
        </div>
        <form action={logoutAction}><button className="btn secondary">Sign out</button></form>
      </div>
    </div>
  );
}
