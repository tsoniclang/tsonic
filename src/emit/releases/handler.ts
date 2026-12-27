import type { ReleaseFlags } from "@program/targets/flags";
import { type EdgeWay, wayCompleted, wayLeft, wayReleased, wayFailed } from "@core/bodies/edge";
import type { OperationId } from "@core/operations/operation";
import type { ScopeId } from "@core/storage/marks";
import type { Cases } from "@program/targets/cases";
import { catchForm, type Region } from "@program/targets/regions";
import type { Routine } from "../../tree/routine.js";
import { Cleanup, End, IfReleaseFailed, SelectCase } from "../../tree/statement.js";
import type { Frame } from "../frame/frame.js";
import { on } from "./flags.js";
import { propagate, release } from "./release.js";

export function guardsFailure(frame: Frame, id: OperationId): boolean {
    return (frame.plan.code.facts.operations.at(id).fails && needsHandler(frame, id, wayFailed)) ||
        (frame.plan.exits.shortensThrows(id) && needsHandler(frame, id, wayReleased));
}

// A collection operation can fail itself and release elements. The CLR
// unwinds once. Select all affected regions before their handlers run.
export function failed(frame: Frame, id: OperationId, routine: mut<Routine>): void {
    if (frame.plan.exits.shortensThrows(id)) released(frame, id, routine);
    if (frame.plan.code.facts.operations.at(id).fails) edge(frame, id, wayFailed, routine);
}

function released(frame: Frame, id: OperationId, routine: mut<Routine>): void {
    on(frame.plan.flags, id, wayReleased, routine);
    select(frame, id, wayReleased, routine);
}

function needsHandler(frame: Frame, id: OperationId, way: EdgeWay): boolean {
    const flags: borrow<ReleaseFlags> = frame.plan.flags;
    let link = flags.changes(id);
    while (link !== 0) {
        const item = flags.edge(link - 1);
        if (item.way.same(way)) return true;
        link = item.next;
    }
    let next = frame.plan.exits.first(id);
    while (next !== null) {
        const exit = frame.plan.code.facts.exits.at(next);
        if (exit.edge.way.same(way) && !frame.unconditional.has(exit.scope.position) && frame.numbers.at(next) !== null) return true;
        next = frame.plan.exits.after(next);
    }
    return false;
}

function select(frame: Frame, id: OperationId, way: EdgeWay, routine: mut<Routine>): void {
    let next = frame.plan.exits.first(id);
    while (next !== null) {
        const current = next;
        next = frame.plan.exits.after(current);
        const exit = frame.plan.code.facts.exits.at(current);
        if (!exit.edge.way.same(way) || frame.unconditional.has(exit.scope.position)) continue;
        const number = frame.numbers.at(current);
        if (number !== null) routine.statements.add(new SelectCase(exit.scope.position, number, false));
    }
}

export function edge(frame: Frame, id: OperationId, way: EdgeWay, routine: mut<Routine>): void {
    on(frame.plan.flags, id, way, routine);
    select(frame, id, way, routine);
    let throws = false;
    let next = frame.plan.exits.first(id);
    while (next !== null) {
        const current = next;
        next = frame.plan.exits.after(current);
        if (!frame.plan.exits.happens(current) || !frame.numbers.placed(current)) continue;
        const exit = frame.plan.code.facts.exits.at(current);
        if (!exit.edge.way.same(way)) continue;
        const list = frame.plan.releases.of(exit.releases);
        release(frame.plan, list, routine);
        if (frame.plan.releases.throws(list)) throws = true;
    }
    if ((way.same(wayCompleted) || way.same(wayLeft)) && frame.plan.exits.endThrows(id)) {
        // An in-place release has reported its result. A deferred list still
        // needs its selector before the jump through its enclosing finally.
        if (throws) routine.statements.add(new IfReleaseFailed());
        released(frame, id, routine);
        if (throws) routine.statements.add(new End());
    }
    if (throws) propagate(routine);
}

export function previous(frame: Frame, id: OperationId, routine: mut<Routine>): boolean {
    const before = frame.plan.code.facts.operations.at(id).previous;
    if (before === null) return false;
    const list = frame.plan.releases.of(before);
    release(frame.plan, list, routine);
    if (frame.plan.exits.replacedThrows(id)) {
        routine.statements.add(new IfReleaseFailed());
        released(frame, id, routine);
        routine.statements.add(new End());
    }
    return frame.plan.releases.throws(list);
}

// The operation that failed selects the cleanup before unwinding reaches
// the region. For a failure-only region -1 means a normal exit.
export function handler(frame: Frame, scope: ScopeId, region: Region, cases: Cases, routine: mut<Routine>): void {
    routine.statements.add(new Cleanup(null));
    const test = region.form.same(catchForm) || cases.count() > 1;
    for (let i: uint32 = 0; i < cases.count(); i += 1) {
        const list = cases.at(i);
        if (list === 0) continue;
        if (test) routine.statements.add(new SelectCase(scope.position, i, true));
        release(frame.plan, list, routine);
        if (frame.plan.releases.throws(list)) {
            const late = cases.late(i);
            if (late !== 0) {
                routine.statements.add(new IfReleaseFailed());
                release(frame.plan, late, routine);
                routine.statements.add(new End());
            }
            propagate(routine);
        }
        if (test) routine.statements.add(new End());
    }
    routine.statements.add(new End());
}
