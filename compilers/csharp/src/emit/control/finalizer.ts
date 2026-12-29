import { Caller, type ClosingId, Finalizer, ResumeWaiting, type RouteId, type WaitingId } from "@core/bodies/release";
import { Breaking, Continuing, Returning } from "@core/bodies/ways";
import type { Verified } from "@core/bodies/verified";
import type { Routine } from "../../tree/routine.js";
import { BindWaiting, Passage } from "../../tree/statement.js";
import { jump } from "./jump.js";

// Each waiting row also identifies the close which entered that finalizer.
// The native guard holds the selected row until replacement or resumption.
export function binding(code: Verified, id: WaitingId, closing: ClosingId | null): Passage {
    const waiting = code.waiting(id);
    const saved = waiting.closing;
    if (saved === null ? closing !== null : closing === null || !saved.same(closing)) {
        throw new Error("Finalizer entered under a different close");
    }
    return new Passage(waiting.protect.position, id.position);
}

// Only the last normal edge (or Empty) resumes a saved transfer. The native
// guard rethrows pending errors after binding the next finalizer, if any.
export function depart(code: Verified, route: RouteId, leaving: boolean, routine: mut<Routine>): void {
    let id = route;
    let abrupt = leaving;
    while (true) {
        const to = code.route(id).to;
        const arrival = code.arrival(id);
        if (is<ResumeWaiting>(to)) {
            const saved = code.waiting(to.waiting);
            id = saved.resume;
            abrupt = is<Returning | Breaking | Continuing>(saved.reason);
            continue;
        }
        if (is<Finalizer>(to)) {
            const current = arrival.waiting;
            if (current === null || !current.same(to.waiting)) {
                throw new Error("Missing finalizer arrival");
            }
            const passage = binding(code, current, arrival.closing);
            if (abrupt) {
                routine.finishes.insert(passage.guard);
                routine.add(passage);
            } else {
                routine.add(new BindWaiting(passage));
            }
        } else if (abrupt || is<Caller>(to)) {
            jump(to, routine);
        }
        return;
    }
}
