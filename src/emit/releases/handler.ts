import type { ReleaseFlags } from "@program/targets/flags";
import { type EdgeWay, wayCompleted, wayLeft, wayReleased, wayFailed } from "@core/bodies/edge";
import type { OperationId } from "@core/operations/operation";
import type { ScopeId } from "@core/storage/marks";
import type { Cases } from "@program/targets/cases";
import { catchForm, type Region } from "@program/targets/regions";
import type { Routine } from "../../tree/routine.js";
import { Cleanup, End, Rethrow, SelectCase } from "../../tree/statement.js";
import type { Frame } from "../frame/frame.js";
import { on } from "./flags.js";
import { propagate, release } from "./release.js";

export function needsHandler(frame: Frame, id: OperationId): boolean {
    const flags: borrow<ReleaseFlags> = frame.plan.flags;
    let link = flags.changes(id);
    while (link !== 0) {
        const item = flags.edge(link - 1);
        if (item.way.same(wayFailed)) return true;
        link = item.next;
    }
    let next = frame.plan.exits.first(id);
    while (next !== null) {
        const exit = frame.plan.code.facts.exits.at(next);
        if (exit.edge.way.same(wayFailed) && frame.numbers.at(next) !== null) return true;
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
        if (!exit.edge.way.same(way)) continue;
        const number = frame.numbers.at(current);
        if (number !== null) routine.statements.add(new SelectCase(exit.scope.position, number, false));
    }
}

export function edge(frame: Frame, id: OperationId, way: EdgeWay, routine: mut<Routine>): void {
    on(frame.plan.flags, id, way, routine);
    select(frame, id, way, routine);
    if ((way.same(wayCompleted) || way.same(wayLeft)) && frame.plan.exits.endThrows(id)) {
        select(frame, id, wayReleased, routine);
    }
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
    if (throws) propagate(routine);
}

export function previous(frame: Frame, id: OperationId, routine: mut<Routine>): boolean {
    const before = frame.plan.code.facts.operations.at(id).previous;
    if (before === null) return false;
    const list = frame.plan.releases.of(before);
    if (frame.plan.exits.replacedThrows(id)) select(frame, id, wayReleased, routine);
    release(frame.plan, list, routine);
    return frame.plan.releases.throws(list);
}

export function abandoned(cases: Cases): boolean {
    for (let i: uint32 = 0; i < cases.count(); i += 1) if (cases.late(i) !== 0) return true;
    return false;
}

function selected(frame: Frame, scope: ScopeId, cases: Cases, late: boolean, routine: mut<Routine>): void {
    for (let i: uint32 = 0; i < cases.count(); i += 1) {
        const list = late ? cases.late(i) : cases.at(i);
        if (list === 0) continue;
        if (cases.count() > 1) routine.statements.add(new SelectCase(scope.position, i, true));
        release(frame.plan, list, routine);
        if (frame.plan.releases.throws(list)) propagate(routine);
        if (cases.count() > 1) routine.statements.add(new End());
    }
}

export function handler(frame: Frame, scope: ScopeId, region: Region, cases: Cases, routine: mut<Routine>): void {
    const failure = region.form.same(catchForm);
    routine.statements.add(new Cleanup(failure));
    selected(frame, scope, cases, false, routine);
    if (failure) routine.statements.add(new Rethrow());
    routine.statements.add(new End());
    if (abandoned(cases)) {
        routine.statements.add(new Cleanup(true));
        selected(frame, scope, cases, true, routine);
        routine.statements.add(new Rethrow());
        routine.statements.add(new End());
    }
}
