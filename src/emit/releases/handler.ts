import type { ReleaseFlags } from "@program/targets/flags";
import { type EdgeWay, wayFailed } from "@core/bodies/edge";
import type { OperationId } from "@core/operations/operation";
import type { ScopeId } from "@core/storage/marks";
import type { Cases } from "@program/targets/cases";
import { catchForm, type Region } from "@program/targets/regions";
import type { Routine } from "../../tree/routine.js";
import { Cleanup, End, Rethrow, SelectCase } from "../../tree/statement.js";
import type { Frame } from "../frame/frame.js";
import { on } from "./flags.js";
import { release } from "./release.js";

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

export function edge(frame: Frame, id: OperationId, way: EdgeWay, routine: mut<Routine>): void {
    on(frame.plan.flags, id, way, routine);
    let next = frame.plan.exits.first(id);
    while (next !== null) {
        const current = next;
        next = frame.plan.exits.after(current);
        if (!frame.plan.exits.happens(current)) continue;
        const exit = frame.plan.code.facts.exits.at(current);
        if (!exit.edge.way.same(way)) continue;
        const number = frame.numbers.at(current);
        if (number !== null) routine.statements.add(new SelectCase(exit.scope.position, number, false));
        if (frame.numbers.placed(current)) release(frame.plan, frame.plan.releases.of(exit.releases), routine);
    }
}

export function handler(frame: Frame, scope: ScopeId, region: Region, cases: Cases, routine: mut<Routine>): void {
    const failure = region.form.same(catchForm);
    routine.statements.add(new Cleanup(failure));
    for (let i: uint32 = 0; i < cases.count(); i += 1) {
        if (cases.at(i) === 0) continue;
        if (cases.count() > 1) routine.statements.add(new SelectCase(scope.position, i, true));
        release(frame.plan, cases.at(i), routine);
        if (cases.count() > 1) routine.statements.add(new End());
    }
    if (failure) routine.statements.add(new Rethrow());
    routine.statements.add(new End());
}
