import { useCallback, useEffect, useState } from "react";
import { listOutbox, onOutboxChange, outboxStatus, type OutItem } from "@/data/outbox";

/** What waits in the phone's outbox for this person, kept up to date as it changes. */
export function useOutbox(userId: string) {
  const [items, setItems] = useState<OutItem[]>([]);
  const [status, setStatus] = useState(outboxStatus());
  const reload = useCallback(async () => { setItems(await listOutbox(userId)); setStatus(outboxStatus()); }, [userId]);
  useEffect(() => { void reload(); return onOutboxChange(() => void reload()); }, [reload]);
  return { items, waiting: items.filter((i) => i.state === "wait").length, bad: items.filter((i) => i.state === "bad").length, ...status };
}
