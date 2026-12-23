import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { PairIndex } from "../base/pair-index.js";
import type { Body } from "../core/body.js";
import type { Build } from "../core/build.js";
import { bodyOfTarget, Call, elementUse } from "../core/call.js";
import type { Compute } from "../core/compute.js";
import { Leave, ThrowExit } from "../core/control.js";
import { type Edge, wayClosed } from "../core/edge.js";
import type { BodyId } from "../core/key.js";
import { rootScope, type ScopeId } from "../core/marks.js";
import type { OperationId, OperationRow } from "../core/operation.js";
import type { Parts } from "../core/parts.js";
import { Split } from "../core/split.js";
import { Slot, type SlotId } from "../core/slot.js";
import { type Transfer, Write } from "../core/transfer.js";
import type { Reports } from "../diagnostics/reports.js";
import type { Facts } from "../flow/facts.js";
import type { Merge } from "../flow/paths.js";
import { type borrow, type ImplicitlyCopyable, is, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "../platform/list.js";
import type { TypeRow } from "../types/type-rows.js";
import { Course } from "./course.js";
import type { Summaries } from "./effects.js";
import type { Evidence } from "./evidence.js";
import { Fallible, uncertain } from "./fallible.js";
import { Forward } from "./forward.js";
import { computeFails } from "./outcome.js";
import { Ownership } from "./ownership.js";
import type { Recording } from "./recording.js";
import type { Rule } from "./rule.js";
import type { State } from "./state.js";
import type { Subject } from "./subjects.js";
import { Suppliers } from "./suppliers.js";
import type { Departing } from "./waiting.js";

class NoFact implements ImplicitlyCopyable {
    constructor() {}
}

// Collects what can let an error out of the body. It needs no facts.
class Calls implements Rule<Slot, NoFact>, Merge<Slot, NoFact> {
    private readonly body: borrow<Body, body>;
    // The called functions whose errors get out, and whether another operation lets one out.
    callees: List<BodyId>;
    fails: boolean;

    constructor(body: Body) {
        this.body = body;
        this.callees = createList<BodyId>();
        this.fails = false;
    }

    skips(operation: OperationId): boolean {
        const row = this.body.rows.operations.at(operation).operation;
        if (is<Split>(row)) return !row.fails;
        return is<Transfer | Build | Parts>(row) || (is<Compute>(row) && !computeFails(row));
    }

    take(this: mut<Calls>, facts: mut<Facts<Slot, NoFact>>, operation: OperationId, reports: mut<Reports>): boolean { return true; }

    give(this: mut<Calls>, facts: mut<Facts<Slot, NoFact>>, operation: OperationId, reports: mut<Reports>): boolean { return true; }

    leave(this: mut<Calls>, facts: Facts<Slot, NoFact>, scope: ScopeId, edge: Edge, reports: mut<Reports>): boolean {
        if (!scope.same(rootScope())) return true;
        const row = this.body.rows.operations.at(edge.operation).operation;
        if (is<Leave>(row)) {
            if (is<ThrowExit>(row.exit)) this.fails = true;
            return true;
        }
        // Nobody inside of the program gets the error of an edge that closes the body.
        if (edge.way.same(wayClosed)) return true;
        const known = is<Call>(row) ? bodyOfTarget(row.target) : null;
        if (known === null) this.fails = true;
        else appendRow(this.callees, known);
        return true;
    }

    spills(scope: ScopeId | null, operation: OperationId): boolean { return false; }

    record(this: mut<Calls>, recording: Recording): void {}

    arrive(this: mut<Calls>, facts: mut<Facts<Slot, NoFact>>, protect: OperationId, departing: Departing,
        reports: mut<Reports>): boolean {
        return true;
    }

    resume(this: mut<Calls>, facts: mut<Facts<Slot, NoFact>>, protect: OperationId, departing: Departing,
        reports: mut<Reports>): boolean {
        return true;
    }

    abandon(this: mut<Calls>, facts: mut<Facts<Slot, NoFact>>, scope: ScopeId, edge: Edge, slot: SlotId, reports: mut<Reports>): boolean {
        return true;
    }

    end(key: SlotId): OperationId | null { return null; }

    quit(this: mut<Calls>, facts: mut<Facts<Slot, NoFact>>, scope: ScopeId, operation: OperationId, reports: mut<Reports>): boolean {
        return true;
    }

    forget(this: mut<Calls>, facts: mut<Facts<Slot, NoFact>>, scope: ScopeId, operation: OperationId, reports: mut<Reports>): boolean {
        return true;
    }

    enter(this: mut<Calls>, facts: mut<Facts<Slot, NoFact>>, choice: OperationId, taken: boolean): void {}

    mark(): uint32 { return rowCount(this.callees); }
    rewind(this: mut<Calls>, mark: uint32): void {
        while (rowCount(this.callees) > mark) popRow(this.callees);
    }

    merge(this: mut<Calls>, key: SlotId, left: Id<NoFact> | null, right: Id<NoFact> | null): Id<NoFact> | null {
        return null;
    }
}

// The cleanup methods of everything that the body can own.
function hooks(summaries: mut<Summaries>, id: BodyId, body: Body, evidence: Evidence): void {
    let seen = new PairIndex();
    for (let position: uint32 = 0; position < body.rows.slots.count(); position += 1) {
        const slot: Slot = body.rows.slots.at(new Id<Slot>(position));
        if (!slot.content.owned() || seen.insert(slot.type.position, 0, 0) !== null) continue;
        const found = evidence.hooks(slot.type);
        for (let next: uint32 = 0; next < found.count(); next += 1) summaries.release(id, found.at(next));
    }
}

// Whether a release lets an error out of the body. Null if the work is refused.
function leaks(course: Course, reports: mut<Reports>): boolean | null {
    if (!uncertain(course)) return false;
    const suppliers = new Suppliers(course.body);
    const fallible = new Fallible(course, suppliers);
    if (!fallible.any) return false;
    let rule = new Ownership(course, suppliers);
    let walk = new Forward<Subject, State>(course.body);
    rule.begin(walk.facts);
    return walk.run(course, rule, reports) ? rule.escapes : null;
}

// Notes what a body does by itself and what it calls. Everything with a body has been declared. False if the work is refused.
export function scan(summaries: mut<Summaries>, id: BodyId, body: Body, evidence: Evidence,
    reports: mut<Reports>): boolean {
    let calls = new Calls(body);
    let walk = new Forward<Slot, NoFact>(body);
    if (!walk.run(new Course(body, summaries.effects, evidence, false), calls, reports)) return false;
    const leaking = leaks(new Course(body, summaries.effects, evidence, false), reports);
    if (leaking === null) return false;
    if (leaking) summaries.leak(id);
    hooks(summaries, id, body, evidence);
    for (let position: uint32 = 0; position < rowCount(calls.callees); position += 1) {
        summaries.call(id, rowAt(calls.callees, position));
    }
    if (calls.fails) summaries.fail(id);
    return true;
}

// What a template can release, and what it calls. Which way leads there does not matter, because an instance can take ways that
// the template does not know yet.
export function doubts(summaries: mut<Summaries>, id: BodyId, body: Body, evidence: Evidence): void {
    let types = new IdList<TypeRow>();
    for (let position: uint32 = 0; position < body.rows.slots.count(); position += 1) {
        const slot: Slot = body.rows.slots.at(new Id<Slot>(position));
        if (slot.content.owned()) types.append(slot.type);
    }
    for (let position: uint32 = 0; position < body.rows.operations.count(); position += 1) {
        const row = body.rows.operations.at(new Id<OperationRow>(position)).operation;
        if (is<Write>(row)) types.append(body.rows.places.at(row.place).type);
        if (!is<Call>(row)) continue;
        const callee = bodyOfTarget(row.target);
        if (callee !== null) summaries.relies(id, callee);
        const target = elementUse(row.target);
        const element = target === null || !target.operation.effect.elements.releases ? null : evidence.element(target.type);
        if (element !== null) types.append(element);
    }
    let seen = new PairIndex();
    for (let position: uint32 = 0; position < types.count(); position += 1) {
        const type = types.at(position);
        if (seen.insert(type.position, 0, 0) !== null) continue;
        if (evidence.doubtful(type)) summaries.doubt(id);
        const found = evidence.hooks(type);
        for (let next: uint32 = 0; next < found.count(); next += 1) summaries.relies(id, found.at(next));
    }
}
