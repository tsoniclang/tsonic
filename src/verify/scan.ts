import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import type { Body } from "../core/body.js";
import type { Build } from "../core/build.js";
import { bodyOfTarget, Call } from "../core/call.js";
import type { Compute } from "../core/compute.js";
import { Leave, ThrowExit } from "../core/control.js";
import { type Edge, wayClosed } from "../core/edge.js";
import type { BodyId, InstanceKey } from "../core/key.js";
import { rootScope, type ScopeId } from "../core/marks.js";
import type { OperationId, OperationRow } from "../core/operation.js";
import type { Parts } from "../core/parts.js";
import { Split } from "../core/split.js";
import type { Slot, SlotId } from "../core/slot.js";
import type { Transfer } from "../core/transfer.js";
import type { Reports } from "../diagnostics/reports.js";
import type { Facts } from "../flow/facts.js";
import type { Merge } from "../flow/paths.js";
import { type borrow, type ImplicitlyCopyable, is, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "../platform/list.js";
import type { TypeRow } from "../types/type-rows.js";
import { Course } from "./course.js";
import type { Summaries } from "./effects.js";
import type { Evidence } from "./evidence.js";
import { changing, Fallible, owning, uncertain } from "./fallible.js";
import { Forward } from "./forward.js";
import { computeFails } from "./outcome.js";
import { Ownership } from "./ownership.js";
import type { Recording } from "./recording.js";
import type { Rule } from "./rule.js";
import { remainder } from "./remainder.js";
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

// Whether a release lets an error out of the body. Null if the work is refused.
function leaks(course: Course, owned: IdList<TypeRow>, changed: IdList<TypeRow>, reports: mut<Reports>): boolean | null {
    const changes = uncertain(course, changed);
    if (!changes && !uncertain(course, owned)) return false;
    const suppliers = new Suppliers(course.body);
    const fallible = new Fallible(course, suppliers);
    if (!changes && !fallible.any) return false;
    let rule = new Ownership(course, suppliers);
    let walk = new Forward<Subject, State>(course.body);
    rule.begin(walk.facts);
    return walk.run(course, rule, reports) ? rule.escapes : null;
}

function addHooks(hooks: mut<IdList<InstanceKey>>, types: IdList<TypeRow>, evidence: Evidence): void {
    for (let position: uint32 = 0; position < types.count(); position += 1) {
        const rest = remainder(evidence, types.at(position));
        for (let arm: uint32 = 0; arm < rest.count(); arm += 1) {
            const found = evidence.hooks(rest.at(arm));
            for (let next: uint32 = 0; next < found.count(); next += 1) hooks.append(found.at(next));
        }
    }
}

// Notes what the releases of the body let out. False if the work is refused.
function releases(summaries: mut<Summaries>, id: BodyId, body: Body, evidence: Evidence, reports: mut<Reports>): boolean {
    const owned = owning(body);
    const changed = changing(body, evidence);
    const leaking = leaks(new Course(body, summaries.effects, evidence, false), owned, changed, reports);
    if (leaking === null) return false;
    if (leaking) {
        summaries.leak(id);
        return true;
    }
    let hooks = new IdList<InstanceKey>();
    addHooks(hooks, owned, evidence);
    addHooks(hooks, changed, evidence);
    if (hooks.count() === 0) return true;
    // Before the effects are solved, each cleanup method counts as one that can fail.
    const letting = leaks(new Course(body, summaries.effects, evidence, true), owned, changed, reports);
    if (letting === null) return false;
    if (!letting) return true;
    for (let position: uint32 = 0; position < hooks.count(); position += 1) summaries.release(id, hooks.at(position));
    return true;
}

// Notes what a body does by itself and what it calls. Everything with a body has been declared. False if the work is refused.
export function scan(summaries: mut<Summaries>, id: BodyId, body: Body, evidence: Evidence,
    reports: mut<Reports>): boolean {
    let calls = new Calls(body);
    let walk = new Forward<Slot, NoFact>(body);
    if (!walk.run(new Course(body, summaries.effects, evidence, false), calls, reports)) return false;
    if (!releases(summaries, id, body, evidence, reports)) return false;
    for (let position: uint32 = 0; position < rowCount(calls.callees); position += 1) {
        summaries.call(id, rowAt(calls.callees, position));
    }
    if (calls.fails) summaries.fail(id);
    return true;
}

// What a template can release, and what it calls. Which way leads there does not matter, because an instance can take ways that
// the template does not know yet.
export function doubts(summaries: mut<Summaries>, id: BodyId, body: Body, evidence: Evidence): void {
    for (let position: uint32 = 0; position < body.rows.operations.count(); position += 1) {
        const row = body.rows.operations.at(new Id<OperationRow>(position)).operation;
        const callee = is<Call>(row) ? bodyOfTarget(row.target) : null;
        if (callee !== null) summaries.relies(id, callee);
    }
    const owned = owning(body);
    const changed = changing(body, evidence);
    doubtful(summaries, id, owned, evidence);
    doubtful(summaries, id, changed, evidence);
}

function doubtful(summaries: mut<Summaries>, id: BodyId, types: IdList<TypeRow>, evidence: Evidence): void {
    let hooks = new IdList<InstanceKey>();
    addHooks(hooks, types, evidence);
    for (let position: uint32 = 0; position < hooks.count(); position += 1) summaries.relies(id, hooks.at(position));
    for (let position: uint32 = 0; position < types.count(); position += 1) {
        if (evidence.doubtful(types.at(position))) summaries.doubt(id);
    }
}
