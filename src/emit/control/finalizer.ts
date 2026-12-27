import { Caller, type Destination, Finalizer, type WaitingId } from "@core/bodies/release";
import { Breaking, Continuing, Returning } from "@core/bodies/ways";
import type { Verified } from "@core/bodies/verified";
import type { OperationId } from "@core/operations/operation";
import type { Routine } from "../../tree/routine.js";
import { BindWaiting, End, Passage, Resume, When } from "../../tree/statement.js";
import { jump } from "./jump.js";

export function binding(code: Verified, id: WaitingId): Passage {
    return new Passage(code.waiting(id).protect.position, id.position);
}

// Fault and Closed unwind through native handlers. A normal completion
// falls through. Only a leave needs a jump into the finalizer.
export function depart(code: Verified, to: Destination, leaving: boolean, routine: mut<Routine>): void {
    if (is<Finalizer>(to)) {
        const passage = binding(code, to.waiting);
        if (leaving) routine.statements.add(passage);
        else routine.statements.add(new BindWaiting(passage));
    } else if (leaving || is<Caller>(to)) jump(to, routine);
}

export function resume(code: Verified, guard: OperationId, routine: mut<Routine>): void {
    routine.statements.add(new Resume(guard.position));
    const run = code.continuations(guard);
    for (let i: uint32 = 0; i < run.count; i += 1) {
        const id = code.at(run, i);
        const waiting = code.waiting(id);
        if (!is<Returning | Breaking | Continuing>(waiting.reason)) continue;
        routine.statements.add(new When(binding(code, id)));
        depart(code, code.route(waiting.resume).to, true, routine);
        routine.statements.add(new End());
    }
}
