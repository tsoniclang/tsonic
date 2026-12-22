import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import type { Body } from "../core/body.js";
import { Call } from "../core/call.js";
import { Leave, ThrowExit } from "../core/control.js";
import type { Edge } from "../core/edge.js";
import type { InstanceId, InstanceKey } from "../core/key.js";
import { rootScope, type ScopeId } from "../core/marks.js";
import type { OperationId } from "../core/operation.js";
import type { Slot, SlotId } from "../core/slot.js";
import type { Reports } from "../diagnostics/reports.js";
import type { Facts } from "../flow/facts.js";
import type { Merge } from "../flow/paths.js";
import { type borrow, type ImplicitlyCopyable, is, type mut, type uint32 } from "../platform/core.js";
import type { Summaries } from "./effects.js";
import type { Evidence } from "./evidence.js";
import { Course, Forward } from "./forward.js";
import type { Recording } from "./recording.js";
import type { Rule } from "./rule.js";
import type { Departing } from "./waiting.js";

class NoFact implements ImplicitlyCopyable {
    constructor() {}
}

// Collects what can let an error out of the body. It needs no facts.
class Calls implements Rule<Slot, NoFact>, Merge<Slot, NoFact> {
    private readonly body: borrow<Body, body>;
    // The called functions whose errors get out, and whether another operation lets one out.
    callees: IdList<InstanceKey>;
    fails: boolean;

    constructor(body: Body) {
        this.body = body;
        this.callees = new IdList<InstanceKey>();
        this.fails = false;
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
        const target = is<Call>(row) ? row.target : null;
        if (is<Id<InstanceKey>>(target)) this.callees.append(target);
        else this.fails = true;
        return true;
    }

    record(this: mut<Calls>, recording: Recording): void {}

    arrive(this: mut<Calls>, facts: mut<Facts<Slot, NoFact>>, protect: OperationId, departing: Departing,
        reports: mut<Reports>): boolean {
        return true;
    }

    resume(this: mut<Calls>, facts: mut<Facts<Slot, NoFact>>, protect: OperationId, departing: Departing,
        reports: mut<Reports>): boolean {
        return true;
    }

    abandon(this: mut<Calls>, facts: mut<Facts<Slot, NoFact>>, scope: ScopeId, edge: Edge, reports: mut<Reports>): boolean {
        return true;
    }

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
    if (calls.fails) summaries.effects.fail(instance);
    return true;
}
