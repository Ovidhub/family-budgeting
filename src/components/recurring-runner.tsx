"use client";

import { useEffect } from "react";
import { runRecurringNow } from "@/lib/actions";

let checkedThisSession = false;

/** Posts due recurring transactions once per browser session, shortly after load. */
export function RecurringRunner() {
  useEffect(() => {
    if (checkedThisSession) return;
    checkedThisSession = true;
    const t = setTimeout(() => {
      runRecurringNow().catch(() => {});
    }, 1200);
    return () => clearTimeout(t);
  }, []);
  return null;
}
