import { Id } from "../../base/identity/id.js";
import { Scope } from "../../core/operations/control.js";
import type { Fillers } from "../../core/bodies/fillers.js";
import type { Outcome } from "../../core/bodies/verified.js";
import type { OperationId, OperationRow } from "../../core/operations/operation.js";
import { Ways } from "../../core/bodies/ways.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type borrow, is, move, type mut, type uint32 } from "../../platform/core.js";
import { conditionsOf } from "../places/conditions.js";
import type { Course } from "../effects/course.js";
import { Fallible } from "../obligations/fallible.js";
import { Forward } from "./forward.js";
import { Ownership } from "./ownership.js";
import type { State } from "../state/state.js";
import type { Subject } from "../state/subjects.js";
import { Suppliers } from "../effects/suppliers.js";

// The ways that some type can take in a verified template. The walk is the one of the verification, with a course that asks
// for all types, so it also gets where only such a way leads. Its findings do not count: an instance makes its own.
// Null if the work is refused.
export function waysOf(course: Course, reports: mut<Reports>): Ways | null {
    const fillers: borrow<Fillers> = course.fillers;
    const conditions = conditionsOf(course, fillers, reports);
    if (conditions === null) return null;
    const suppliers = new Suppliers(course.body.rows, fillers);
    let fallible = new Fallible(course, suppliers);
    let rule = new Ownership(course, fallible, conditions, fillers);
    let walk = new Forward<Subject, State>(course.body, conditions);
    rule.begin(walk.facts);
    if (!walk.run(course, rule, reports)) return null;
    let ways = new Ways();
    for (let position: uint32 = 0; position < course.body.rows.operations.count(); position += 1) {
        const id = new Id<OperationRow>(position);
        const operation = course.body.rows.operations.at(id).operation;
        const outcome = walk.outcome(id);
        if (!outcome.reached) {
            ways.skip();
            continue;
        }
        const exit: uint32 = is<Scope>(operation) ? rule.fallible.first(operation.mark) : 0;
        ways.add(outcome.fails || rule.fallible.at(null, id), outcome.completes, exit);
    }
    return move(ways);
}

// Both ids use the renumbered operations of the retained template. A
// closed scope may lose failing exits or move its first one later.
export function includesWay(template: Ways, id: OperationId, outcome: Outcome, endFails: boolean, exit: uint32): boolean {
    if (id.position >= template.count()) return false;
    if (!outcome.reached) return !outcome.fails && !outcome.completes && !endFails && exit === 0;
    if (!template.reached(id)) return false;
    if ((outcome.fails || endFails) && !template.fails(id)) return false;
    if (outcome.completes && !template.completes(id)) return false;
    const first = template.exit(id);
    return exit === 0 || (first !== 0 && first <= exit);
}
