import { useEffect } from "react";
import { flush, keepStorage } from "@/data/outbox";

/** Sends what waits in the outbox: when the app opens, when the internet returns, when the app is shown again, and every 30 seconds. */
export function OutboxRunner({ userId }: { userId: string }) {
  useEffect(() => {
    keepStorage();
    const go = () => { void flush(userId); };
    go();
    const id = setInterval(() => { if (document.visibilityState === "visible") go(); }, 30_000);
    window.addEventListener("online", go); window.addEventListener("focus", go);
    return () => { clearInterval(id); window.removeEventListener("online", go); window.removeEventListener("focus", go); };
  }, [userId]);
  return null;
}
