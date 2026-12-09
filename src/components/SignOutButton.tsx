"use client";

import { useState } from "react";

export function SignOutButton({ to = "/" }: { to?: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      className="link-quiet"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await fetch("/api/auth/logout", { method: "POST" });
        window.location.href = to;
      }}
    >
      Sign out
    </button>
  );
}
