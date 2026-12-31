import { type Frame, mark } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { type Arrive, type Ordered, OrderedStart, StepRef } from "@program/targets/control/cleanup";
import { type Departure, EntryKey, FinalizeAt } from "@program/targets/control/events";
import { rowAt, rowCount } from "@platform/list";
import { Reference, Syntax } from "../../tree/expression.js";
import { Try, If, Assign } from "../../tree/statement.js";
import { flag, applyChanges, writeEnd } from "./ends.js";
import { Enter, type ScopeRef, StatementRef } from "@core/bodies/structure";

export function suffix(frame: mut<Frame>, source: Source, region: Ordered, first: uint32, limit: uint32): void {
    const origin = frame.line;
    const blockAtEntry = frame.routine.current;
    let remaining: uint32 = 0;
    for (let i: uint32 = first; i < limit; i += 1) {
        const item = rowAt(region.ends, i);
        const more = item.fails && i + 1 < limit;
        if (more) {
            const block = frame.routine.child();
            const next = frame.routine.child();
            frame.emit(new Try(block, null, null, next));
            frame.routine.enter(block);
            remaining = next;
        }
        frame.line = mark(source, item.site);
        const guard = item.condition;
        if (guard !== null) {
            const yes = frame.routine.child();
            const test = flag(frame, guard, true);
            frame.emit(new If(test, yes, null));
            frame.routine.enter(yes);
        }
        applyChanges(frame, source, item.before);
        writeEnd(frame, source, item.work);
        if (guard !== null) {
            frame.routine.leave();
        }
        if (more) {
            frame.routine.leave();
            frame.routine.enter(remaining);
        }
    }
    frame.routine.enter(blockAtEntry);
    frame.line = origin;
}

export function selectNative(frame: mut<Frame>, departure: Departure, write: boolean): boolean {
    if (frame.waiting.len() === 0) {
        return false;
    }
    let found = false;
    for (let i: uint32 = 0; i <= rowCount(departure.continuation); i += 1) {
        const destination = i === 0 ? departure.arrival : rowAt(departure.continuation, i - 1);
        if (is<FinalizeAt>(destination)) {
            const selector: uint32 | null = frame.waiting.get(destination.body.position);
            if (selector !== null) {
                if (!write) {
                    return true;
                }
                found = true;
                const home = frame.add(new Reference(selector));
                const index = frame.add(new Syntax([`${destination.context}U`], []));
                frame.emit(new Assign(home, index, "="));
            }
        }
    }
    return found;
}

// A lexical finally runs after the departure code. No entry written in
// that code can follow a deferred end on the same path.
function explicitTail(frame: Frame, source: Source, scope: ScopeRef, start: EntryKey | Arrive): boolean {
    let next = start;
    while (is<EntryKey>(next)) {
        const step = rowAt(source.cleanup.entries, next.position);
        const owner = step.scope;
        if (
            rowCount(step.sample) !== 0 ||
            rowCount(step.changes) !== 0 ||
            is<StepRef>(step.start) ||
            (is<OrderedStart>(step.start) &&
                owner !== null &&
                owner.position !== scope.position &&
                !frame.protectedScopes.contains(owner.position))
        ) {
            return true;
        }
        next = step.success;
    }
    return false;
}

export function explicitEnds(frame: mut<Frame>, source: Source, scope: ScopeRef): boolean {
    for (let i: uint32 = 0; i < rowCount(source.cleanup.entries); i += 1) {
        const entry = rowAt(source.cleanup.entries, i);
        if (entry.scope === null || entry.scope.position !== scope.position || !is<OrderedStart>(entry.start)) {
            continue;
        }
        if (explicitTail(frame, source, scope, entry.success)) {
            return true;
        }
        const failure: borrow<Departure | null> = entry.onFailure;
        if (
            failure !== null &&
            (selectNative(frame, failure, false) ||
                explicitTail(frame, source, scope, source.cleanup.first(failure.entry)))
        ) {
            return true;
        }
    }
    return false;
}

export function protectedStarts(region: Ordered): (Enter | StatementRef)[] {
    let result: (Enter | StatementRef)[] = [];
    for (let i: uint32 = 0; i < rowCount(region.ends); i += 1) {
        const end = rowAt(region.ends, i);
        const active = end.activeFrom;
        if (active === null || end.condition !== null) {
            return [];
        }
        if (is<Enter>(active)) {
            result.push(active);
        } else if (is<StatementRef>(active.node)) {
            result.push(active.node);
        } else {
            return [];
        }
    }
    return move(result);
}
