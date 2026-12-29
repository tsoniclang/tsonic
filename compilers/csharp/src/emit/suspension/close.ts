import type { Outcome } from "@program/targets/control/events";
import { Path } from "@program/targets/control/events";
import { eventAt, outcomesAt, resumeAt } from "../frame/events.js";
import { enterCleanup } from "../cleanup/entries.js";
import { Reference, Syntax } from "../../tree/expression.js";
import { Evaluate, Yield } from "../../tree/statement.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Suspension, Resumption } from "@program/targets/control/events";

export function closeUnopened(frame: mut<Frame>, source: Source, initial: Suspension): void {
    const at = eventAt(source.body, initial.point);
    if (!at.reachable) {
        return;
    }
    const outcome: borrow<Outcome | null> = outcomesAt(at, frame.context).closed;
    if (is<Path>(outcome)) {
        const block = frame.routine.child();
        frame.routine.enter(block);
        enterCleanup(frame, source, outcome.transfer, null);
        frame.routine.leave();
        if (frame.routine.blocks[block].nodes.len() !== 0) {
            frame.routine.enter(block);
            frame.emit(new Yield(null));
            frame.routine.leave();
            frame.routine.unopened = block;
        }
    }
}

export function closePaused(frame: mut<Frame>, source: Source, wait: Suspension, active: Resumption): void {
    const at = eventAt(source.body, wait.pending);
    if (!at.reachable) {
        return;
    }
    const closed: borrow<Outcome | null> = resumeAt(at, active.context).closed;
    if (!is<Path>(closed)) {
        return;
    }
    const block = frame.routine.child();
    frame.routine.enter(block);
    const outstanding = active.outstanding;
    if (outstanding !== null) {
        const home = frame.homes.local(outstanding);
        const child = frame.add(new Reference(home));
        const detach = frame.add(new Syntax(["", ".Detach()"], [child]));
        frame.emit(new Evaluate(detach));
    }
    enterCleanup(frame, source, closed.transfer, null);
    frame.routine.leave();
    frame.routine.paused.push(block);
    if (active.offer !== null || outstanding !== null) {
        frame.routine.gated = true;
    }
}
