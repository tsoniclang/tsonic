import { Id } from "../../base/identity/id.js";
import { Scope } from "../../core/operations/control.js";
import type { Fillers } from "../../core/bodies/fillers.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { type Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import {
    type Action,
    type ActionId,
    Select,
    Possible,
    Replace,
    Shorten,
    type StartId,
} from "../../core/bodies/release.js";
import { Outcome, type Verified } from "../../core/bodies/verified.js";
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
    if (conditions === null) {
        return null;
    }
    const suppliers = new Suppliers(course.body.rows, fillers);
    let fallible = new Fallible(course, suppliers);
    let rule = new Ownership(course, fallible, conditions, fillers, null);
    let walk = new Forward<Subject, State>(course.body, conditions, false);
    rule.begin(walk.facts);
    if (!walk.run(course, rule, reports)) {
        return null;
    }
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
export function includesWay(
    template: Ways,
    id: OperationId,
    outcome: Outcome,
    endFails: boolean,
    exit: uint32,
): boolean {
    if (id.position >= template.count()) {
        return false;
    }
    if (!outcome.reached) {
        return !outcome.fails && !outcome.completes && !endFails && exit === 0;
    }
    if (!template.reached(id)) {
        return false;
    }
    if ((outcome.fails || endFails) && !template.fails(id)) {
        return false;
    }
    if (outcome.completes && !template.completes(id)) {
        return false;
    }
    const first = template.exit(id);
    return exit === 0 || (first !== 0 && first <= exit);
}

// Intervals end before their shared suffix. An arm of Select can fail
// before the common continuation, even when the other arm is empty.
function canFail(code: Verified, first: ActionId | null, after: ActionId | null): boolean {
    if (first === null) {
        return false;
    }
    let pending = new IdList<Action>();
    let seen = new PairIndex();
    pending.append(first);
    while (pending.count() !== 0) {
        const id = pending.pop();
        if (after !== null && after.same(id)) {
            continue;
        }
        if (seen.insert(id.position, 0, 0) !== null) {
            continue;
        }
        const action = code.action(id);
        if (is<Possible>(action.failure)) {
            return true;
        }
        const then = action.then;
        if (then !== null) {
            pending.append(then);
        }
        const work = action.work;
        if (!is<Select>(work)) {
            continue;
        }
        const yes = work.yes;
        const no = work.no;
        if (yes !== null) {
            pending.append(yes);
        }
        if (no !== null) {
            pending.append(no);
        }
    }
    return false;
}

function leaving(code: Verified, start: StartId, operation: OperationId, exits: mut<Uint32Vector>): void {
    const span = code.exits(start);
    for (let i: uint32 = 0; i < span.count; i += 1) {
        const row = code.exit(code.at(span, i));
        const known = exits.at(row.scope.position);
        if (known !== 0 && known <= operation.position + 1) {
            continue;
        }
        if (canFail(code, row.first, row.after)) {
            exits.replace(row.scope.position, operation.position + 1);
        }
    }
}

// Closed and template bodies have the same numbering after selection.
// Derive end failures from the checked actions, never from the superset.
export function checkWays(template: Ways, closed: Verified): boolean {
    const count = closed.body.rows.operations.count();
    if (count !== template.count()) {
        return false;
    }
    let exits = zeros(closed.body.rows.scopes.count());
    for (let i: uint32 = 0; i < count; i += 1) {
        const id = new Id<OperationRow>(i);
        const starts = closed.starts(id);
        let ends = false;
        for (let j: uint32 = 0; j < starts.count; j += 1) {
            const start = closed.at(starts, j);
            const answer = closed.answer(start);
            if (!is<Possible>(answer)) {
                continue;
            }
            const site = closed.start(start).site;
            if (is<Replace | Shorten>(site)) {
                if (canFail(closed, closed.route(answer.route).first, null)) {
                    ends = true;
                }
            } else {
                leaving(closed, start, id, exits);
            }
        }
        const outcome = new Outcome(closed.reached(id), closed.fails(id), closed.completes(id));
        const row = closed.body.row(id).operation;
        const exit: uint32 = is<Scope>(row) ? exits.at(row.mark.position) : 0;
        if (!includesWay(template, id, outcome, ends, exit)) {
            return false;
        }
    }
    return true;
}
