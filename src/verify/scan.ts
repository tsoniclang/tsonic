import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import type { Body } from "../core/body.js";
import { Call } from "../core/call.js";
import type { Edge } from "../core/edge.js";
import type { InstanceId, InstanceKey } from "../core/key.js";
import type { ScopeId } from "../core/marks.js";
import type { OperationId, OperationRow } from "../core/operation.js";
import type { Slot, SlotId } from "../core/slot.js";
import type { Reports } from "../diagnostics/reports.js";
import type { Facts } from "../flow/facts.js";
import type { Merge } from "../flow/paths.js";
import { type borrow, type ImplicitlyCopyable, is, type mut, type uint32 } from "../platform/core.js";
import type { Summaries } from "./effects.js";
import type { Evidence } from "./evidence.js";
import { Course, Forward } from "./forward.js";
import type { Rule } from "./rule.js";

class NoFact implements ImplicitlyCopyable {
    constructor() {}
}

// Collects the calls that are reached. It needs no facts.
class Calls implements Rule<Slot, NoFact>, Merge<Slot, NoFact> {
    private readonly body: borrow<Body, body>;
    callees: IdList<InstanceKey>;

    constructor(body: Body) {
        this.body = body;
        this.callees = new IdList<InstanceKey>();
    }

    take(this: mut<Calls>, facts: mut<Facts<Slot, NoFact>>, operation: OperationId, reports: mut<Reports>): boolean {
        const row = this.body.rows.operations.at(operation).operation;
        if (!is<Call>(row)) return true;
        const target = row.target;
        if (is<Id<InstanceKey>>(target)) this.callees.append(target);
        return true;
    }

    give(this: mut<Calls>, facts: mut<Facts<Slot, NoFact>>, operation: OperationId, reports: mut<Reports>): boolean { return true; }
    leave(this: mut<Calls>, facts: Facts<Slot, NoFact>, scope: ScopeId, edge: Edge, reports: mut<Reports>): boolean { return true; }

    forget(this: mut<Calls>, facts: mut<Facts<Slot, NoFact>>, scope: ScopeId, operation: OperationId, reports: mut<Reports>): boolean {
        return true;
    }

    mark(): uint32 { return this.callees.count(); }
    rewind(this: mut<Calls>, mark: uint32): void { this.callees.truncate(mark); }

    merge(this: mut<Calls>, key: SlotId, left: Id<NoFact> | null, right: Id<NoFact> | null): Id<NoFact> | null {
        return null;
    }
}

// Notes what a body does by itself and what it calls. Every instance has been declared. False if the work is refused.
export function scan(summaries: mut<Summaries>, instance: InstanceId, body: Body, evidence: Evidence,
    reports: mut<Reports>): boolean {
    let calls = new Calls(body);
    let walk = new Forward<Slot, NoFact>(body);
    if (!walk.run(new Course(body, summaries.effects, evidence), calls, reports)) return false;
    for (let position: uint32 = 0; position < calls.callees.count(); position += 1) {
        summaries.call(instance, calls.callees.at(position));
    }
    for (let row: uint32 = 0; row < body.rows.operations.count(); row += 1) {
        if (!walk.outcome(new Id<OperationRow>(row)).fails) continue;
        summaries.effects.fail(instance);
        break;
    }
    return true;
}
