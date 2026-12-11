import { describe, expect, it } from "vitest";
import { applyOutbox, findCustomers, fold, nearestCustomers, type AreaCustomer, type OutLite } from "./outboxView";
import type { Task } from "@/data/tasks";
import type { WorkSession } from "@/data/work";

const task = (id: string, status: Task["status"]): Task => ({
  id, code: "T-0001", task_date: "2026-12-11", area: "A", feeder_id: 1, target: 5, priority: "normal", notes: null, status, cancel_reason: null,
  created_by: null, created_at: "", transformer_ids: [], supervisor_id: "u", team_id: null,
});
const session = (id: string, taskId: string): WorkSession => ({
  id, task_id: taskId, supervisor_id: "u", started_at: "2026-12-11T05:00:00Z", start_lat: null, start_lng: null, start_accuracy: null,
  stopped_at: null, stop_kind: null, stop_lat: null, stop_lng: null, stop_accuracy: null, sent_late: false,
});
const start = (sid: string, at = "2026-12-11T06:00:00Z", state: OutLite["state"] = "wait"): OutLite => ({ id: "i" + sid, kind: "start", state, at, taskId: "t1", start: { sessionId: sid, fix: { lat: 33.7, lng: 44.6, acc: 12.4 } } });
const stop = (sid: string, stopKind: "break" | "finish", at = "2026-12-11T09:00:00Z"): OutLite => ({ id: "o" + sid, kind: "stop", state: "wait", at, taskId: "t1", stop: { sessionId: sid, stopKind, fix: null } });

describe("the outbox view", () => {
  it("changes nothing when nothing waits", () => {
    const tasks = [task("t1", "assigned")];
    expect(applyOutbox(tasks, [], [], "u").tasks).toBe(tasks);
  });
  it("a start waiting on the phone makes the task in progress with a running session", () => {
    const r = applyOutbox([task("t1", "assigned")], [], [start("s1")], "u");
    expect(r.tasks[0].status).toBe("in_progress");
    expect(r.sessions).toHaveLength(1);
    expect(r.sessions[0]).toMatchObject({ id: "s1", task_id: "t1", stopped_at: null, start_accuracy: 12 });
  });
  it("a break keeps the task in progress; finishing makes it done", () => {
    const brk = applyOutbox([task("t1", "assigned")], [], [start("s1"), stop("s1", "break")], "u");
    expect(brk.tasks[0].status).toBe("in_progress");
    expect(brk.sessions[0].stop_kind).toBe("break");
    const fin = applyOutbox([task("t1", "assigned")], [], [start("s1"), stop("s1", "finish")], "u");
    expect(fin.tasks[0].status).toBe("done");
  });
  it("a stop waiting for a session the database already has", () => {
    const r = applyOutbox([task("t1", "in_progress")], [session("s1", "t1")], [stop("s1", "finish")], "u");
    expect(r.sessions[0].stopped_at).toBe("2026-12-11T09:00:00Z");
    expect(r.tasks[0].status).toBe("done");
  });
  it("a start already in the database is not added twice, and a refused one never happened", () => {
    expect(applyOutbox([task("t1", "in_progress")], [session("s1", "t1")], [start("s1")], "u").sessions).toHaveLength(1);
    const bad = applyOutbox([task("t1", "assigned")], [], [start("s1", "2026-12-11T06:00:00Z", "bad")], "u");
    expect(bad.tasks[0].status).toBe("assigned");
    expect(bad.sessions).toHaveLength(0);
  });
});

const area: AreaCustomer[] = [
  { id: 1, name: "زينب عباس", account_no: "1001", meter_no: "55", kind: "regular", category: null, lat: 33.7300, lng: 44.6500, installed: null },
  { id: 2, name: "مصطفى حميد", account_no: "1002", meter_no: null, kind: "regular", category: null, lat: 33.7310, lng: 44.6500, installed: null },
  { id: 3, name: "علي", account_no: null, meter_no: null, kind: "encroachment", category: null, lat: 33.7400, lng: 44.6600, installed: null },
];
describe("the area kept on the phone", () => {
  it("lists the nearest customers first", () => {
    const r = nearestCustomers(area, { lat: 33.7301, lng: 44.65 }, 2);
    expect(r.map((c) => c.id)).toEqual([1, 2]);
    expect(r[0].distance_m).toBeLessThan(r[1].distance_m);
  });
  it("finds by every word, folding Arabic letters and digits", () => {
    expect(fold("أحمد ١٢٣")).toBe("احمد 123");
    expect(findCustomers(area, "زينب 1001", null).map((c) => c.id)).toEqual([1]);
    expect(findCustomers(area, "ميد مصطفي", null)).toHaveLength(0);
    expect(findCustomers(area, "  ", null)).toEqual([]);
    expect(findCustomers(area, "١٠٠٢", { lat: 33.731, lng: 44.65 })[0].distance_m).toBe(0);
  });
});
