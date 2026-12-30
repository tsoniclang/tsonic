import type { Id } from "../../base/identity/id.js";
import type { Edge } from "../../core/bodies/edge.js";
import type { ScopeId } from "../../core/storage/marks.js";
import type { OperationId } from "../../core/operations/operation.js";
import type { SlotId } from "../../core/storage/slot.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Facts } from "../../flow/facts.js";
import type { mut, uint32 } from "../../platform/core.js";
import type { Recording } from "../state/recording.js";
import type { Departing } from "./waiting.js";

// The walk decides when each of these is called, and joins with the `Merge` of the same class.
// A rule never looks for the next operation. An answer of false means that a unit of work was refused.
export interface Rule<K, V> {
    // Whether the operation has nothing to do with this rule, also if it fails. Only the walk knows whether control can go on.
    skips(operation: OperationId): boolean;
    // The operation reads and takes its inputs. An error leaves it in this state.
    take(this: mut<this>, facts: mut<Facts<K, V>>, operation: OperationId, reports: mut<Reports>): boolean;
    // It has ended normally. Not called for an operation with blocks and for a `Leave`.
    give(this: mut<this>, facts: mut<Facts<K, V>>, operation: OperationId, reports: mut<Reports>): boolean;
    // An arm of the choice starts. `taken` says which one.
    enter(this: mut<this>, facts: mut<Facts<K, V>>, choice: OperationId, taken: boolean): void;
    // Control goes out of the scope by this edge. A waiting release affects the continuation and any failure.
    leave(this: mut<this>, facts: mut<Facts<K, V>>, scope: ScopeId, edge: Edge, reports: mut<Reports>): boolean;
    // Whether one of the releases that belong to the last `leave` of the scope can fail, or without a scope one that the
    // operation has done before it stored.
    spills(scope: ScopeId | null, operation: OperationId): boolean;
    // The operation after which nobody asks for the key. Null if the key lasts as long as the body.
    end(key: Id<K>): OperationId | null;
    // An edge goes on outside the scope because of this operation. The joins outside leave the keys of the scope out, so this
    // concerns only what refers to it.
    quit(
        this: mut<this>,
        facts: mut<Facts<K, V>>,
        scope: ScopeId,
        operation: OperationId,
        reports: mut<Reports>,
    ): boolean;
    // The same at the normal end of the scope. The facts go on, so the slots of the scope hold nothing any more.
    forget(
        this: mut<this>,
        facts: mut<Facts<K, V>>,
        scope: ScopeId,
        operation: OperationId,
        reports: mut<Reports>,
    ): boolean;
    // The active point before take, after commit for give, or at the
    // precise departure for leave. Entering a child changes the point.
    // Failed ends retain the operation which started the departure.
    record(this: mut<this>, recording: Recording): void;
    // An edge comes to a handler, or it waits for a finalizer. An error is in the slot now.
    arrive(
        this: mut<this>,
        facts: mut<Facts<K, V>>,
        protect: OperationId,
        departing: Departing,
        reports: mut<Reports>,
    ): boolean;
    // The finalizer has ended, and the edge goes on. An error is no longer in the slot.
    resume(
        this: mut<this>,
        facts: mut<Facts<K, V>>,
        protect: OperationId,
        departing: Departing,
        reports: mut<Reports>,
    ): boolean;
    // Control leaves a finalizer by this edge, and the return that waits with this slot does not go on. `scope` contains the
    // protected region, and it is left next.
    abandon(
        this: mut<this>,
        facts: mut<Facts<K, V>>,
        scope: ScopeId,
        edge: Edge,
        slot: SlotId,
        reports: mut<Reports>,
    ): boolean;
    // A release has failed after this return, and the error goes to a protected region of the body. So nobody gets the result in
    // the slot. It ends after everything else in `scope`, which is the body or the handler of the region.
    lose(
        this: mut<this>,
        facts: mut<Facts<K, V>>,
        scope: ScopeId,
        edge: Edge,
        slot: SlotId,
        reports: mut<Reports>,
    ): boolean;
    // How much the rule has recorded. A new round of a loop goes back to what was there at its start.
    mark(): uint32;
    rewind(this: mut<this>, mark: uint32): void;
}
